import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { execFileSync } from 'node:child_process'
import postgres from 'postgres'
import { randomUUID } from 'node:crypto'
process.loadEnvFile()
const url = new URL(process.env.DATABASE_URL!)
assert.equal(url.host, '127.0.0.1:55432')
const parent = postgres(url.toString())
const name = 'test_' + Date.now()
test('Fluxo completo em banco isolado', async (ctx) => {
  await parent`create database ${parent(name)}`
  url.pathname = '/' + name
  process.env.DATABASE_URL = url.toString()
  process.env.ADMIN_PASSWORD = randomUUID()
  execFileSync('node', ['--import', 'tsx', 'setup.ts'])
  const { default: handler } = await import('./api/hub.js')
  const { db } = await import('./db.js')
  const server = createServer(handler).listen(0, '127.0.0.1')
  ctx.after(async () => {
    server.close()
    await db.end()
    await parent`drop database ${parent(name)}`
    await parent.end()
  })
  await new Promise((resolve) => server.once('listening', resolve))
  let cookie = ''
  async function request(action, data = {}, auth = true) {
    const res = await fetch(
      'http://127.0.0.1:' + (server.address() as any).port,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: auth ? cookie : '',
        },
        body: JSON.stringify({ action, ...data }),
      },
    )
    if (res.headers.has('set-cookie'))
      cookie = res.headers.get('set-cookie')!.split(';')[0]
    return (await res.json()) as any
  }
  let pass = ''
  async function api(action, data = {}, auth = true) {
    if (!['identify', 'move'].includes(action))
      return request(action, data, auth)
    if (!pass) {
      const panel = await request('counterCode')
      const access = await request('verifyCode', { code: panel.digits }, false)
      assert.equal(access.validMs, 120000)
      pass = access.pass
    }
    const result = await request(action, { ...data, pass }, auth)
    if (result.success) pass = ''
    return result
  }
  assert.ok((await api('dashboard')).error)
  assert.deepEqual(
    await api('login', {
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
    {},
  )
  assert.ok((await request('counterCode', {}, false)).error)
  const panel = await request('counterCode')
  assert.match(panel.digits, /^[0-9]{6}$/)
  assert.ok(panel.remaining > 0 && panel.remaining <= 30000)
  await db`update chavehub.counter_code set expires=now()-interval '1 second'`
  assert.ok((await request('verifyCode', { code: panel.digits }, false)).error)
  const fresh = await request('counterCode')
  assert.notEqual(fresh.digits, panel.digits)
  const expired = await request('verifyCode', { code: fresh.digits }, false)
  assert.ok(expired.pass)
  await db`update chavehub.portal_access set expires=now()-interval '1 second'`
  const save = (table, row) => api('save', { table, row })
  const rows = ['00001', '00002', '123'].map((code) => ({
    code,
    name: 'Teste',
    active: true,
  }))
  assert.equal((await api('import', { rows })).count, 2)
  assert.equal((await api('import', { rows })).rejected.length, 3)
  assert.deepEqual(
    await save('rooms', { code: 'R', name: 'Sala', active: true }),
    {},
  )
  for (const code of ['A', 'B'])
    assert.deepEqual(
      await save('keys', { code, name: code, room: 'R', state: 'Disponível' }),
      {},
    )
  const room = { code: 'A', name: 'Laboratório', active: false, firstKey: 'on' }
  assert.match((await save('rooms', room)).error, /Código de chave/)
  assert.deepEqual(await save('rooms', { ...room, keyCode: 'LAB' }), {})
  assert.deepEqual(
    await save('rooms', { ...room, code: 'C', keySlot: '09' }),
    {},
  )
  const saved = await api('dashboard')
  assert.equal(saved.keys.find((k) => k.code === 'C').slot, '09')
  assert.equal(saved.keys.find((k) => k.code === 'LAB').room, 'A')
  assert.equal(saved.logs[0].entity, 'keys/C')
  assert.ok(
    (
      await api('save', {
        table: 'rooms',
        edit: true,
        row: { ...room, code: 'C', keyCode: 'D' },
      })
    ).error,
  )
  const out = { code: '00001', direction: 'out', items: [{ code: 'A' }] }
  for (const action of ['identify', 'move']) {
    assert.ok((await request(action, out, false)).expired)
    assert.ok(
      (await request(action, { ...out, pass: expired.pass }, false)).expired,
    )
    assert.ok((await request(action, { ...out, assisted: true }, false)).error)
  }
  assert.ok((await request('identify', { ...out, assisted: true })).options)
  assert.ok((await api('identify', { ...out, code: '123' })).error)
  assert.equal((await api('identify', out)).options.length, 2)
  const canceled = pass
  await request('endAccess', { pass }, false)
  assert.ok(
    (await request('identify', { ...out, pass: canceled }, false)).expired,
  )
  pass = ''
  await api('identify', out, false)
  const firstPass = pass
  const race = await Promise.all(
    rows.slice(0, 2).map(({ code }) => api('move', { ...out, code }, false)),
  )
  assert.equal(race.filter((x) => x.success).length, 1)
  assert.ok(
    (await api('move', { ...out, items: [{ code: 'B' }, { code: 'Z' }] }))
      .error,
  )
  assert.ok(
    (await request('identify', { ...out, pass: firstPass }, false)).expired,
  )
  const d = await api('dashboard')
  assert.equal(d.moves.length, 1)
  const m = d.moves[0],
    back = {
      direction: 'back',
      items: [{ code: 'A', id: m.id }],
      code: m.employee,
    }
  assert.ok(
    (
      await api('move', {
        ...back,
        code: m.employee === '00001' ? '00002' : '00001',
      })
    ).error,
  )
  const removeRoom = (code, name, keys) =>
    api('deleteRoom', { code, name, keys, confirm: true })
  assert.match((await removeRoom('R', 'Sala', ['A', 'B'])).error, /em uso/)
  assert.ok((await api('move', back)).success)
  assert.match((await removeRoom('R', 'Sala', ['A', 'B'])).error, /histórico/)
  assert.ok((await api('move', back)).error)
  assert.ok(
    (await api('adjust', { op: 'correct', id: m.id, code: '00002' })).error,
  )
  assert.deepEqual(
    await api('adjust', {
      op: 'correct',
      id: m.id,
      code: '00002',
      reason: 'Teste',
    }),
    {},
  )
  assert.equal((await api('dashboard')).logs[0].reason, 'Teste')
  assert.deepEqual(
    await api('config', { row: { ...d.cfg, secure: true }, shifts: d.shifts }),
    {},
  )
  assert.equal((await api('mode')).secure, false)
  assert.ok((await api('reset', { code: out.code })).error)
  assert.ok((await api('pin', { code: out.code })).error)
  assert.equal((await api('identify', out, false)).options.length, 2)
  const seed = () => execFileSync('node', ['--import', 'tsx', 'seed.ts'])
  seed()
  const samples = (await api('dashboard')).employees.filter(
    (e) => e.sector === 'Testes',
  )
  assert.equal(samples.length, 3)
  for (const { code, name } of samples) {
    assert.match(code, /^[0-9]{5}$/)
    const data = { code, direction: 'out', items: [{ code: '1' }] }
    assert.equal((await api('identify', data, false)).name, name)
    assert.ok((await api('move', data, false)).success)
    const back = { code, direction: 'back' }
    const { options } = await api('identify', back, false)
    assert.equal(options[0].code, '1')
    assert.ok((await api('move', { ...back, items: options }, false)).success)
  }
  assert.deepEqual(
    await api('save', {
      table: 'employees',
      edit: true,
      row: { ...samples[0], active: false },
    }),
    {},
  )
  seed()
  const repeated = (await api('dashboard')).employees.filter(
    (e) => e.sector === 'Testes',
  )
  assert.equal(repeated.length, 3)
  assert.equal(repeated.find((e) => e.code === samples[0].code).active, false)
  const { describeLog } = await import('./src/Audit.tsx')
  assert.ok(
    (
      await api(
        'move',
        { code: samples[1].code, direction: 'out', items: [{ code: '2' }] },
        false,
      )
    ).success,
  )
  const open = (await api('dashboard')).moves[0]
  const close = {
    op: 'close',
    id: open.id,
    reason: 'Recebida pelo Patrimônio',
    code: samples[2].code,
  }
  assert.ok((await api('adjust', close)).error)
  assert.deepEqual(
    await api('adjust', {
      ...close,
      op: 'extend',
      minutes: 15,
      reason: 'Aula em andamento',
    }),
    {},
  )
  assert.deepEqual(await api('adjust', { ...close, received: 'yes' }), {})
  assert.ok((await api('adjust', { ...close, received: 'yes' })).error)
  const audit = (await api('dashboard')).logs.map((x) =>
    describeLog(x, new Map(samples.map((e) => [e.code, e.name]))),
  )
  assert.equal(audit[0].title, 'Devolução registrada pela gestão')
  assert.ok(audit[0].summary.includes(samples[2].name))
  assert.equal(audit[1].title, 'Prazo prorrogado')
  assert.equal(audit[2].title, 'Retirada')
  assert.ok(audit.some((x) => x.title === 'Devolução'))
  assert.ok(!JSON.stringify(audit).includes('undefined'))
  const numbers = Array.from({ length: 29 }, (_, i) => String(i + 1))
  const options = (await api('identify', out)).options
  assert.deepEqual(
    options.slice(0, 29).map((x) => x.code),
    numbers,
  )
  assert.deepEqual(
    options.slice(0, 29).map((x) => x.place),
    numbers.map((n) => 'Sala ' + n),
  )
  const sala = (await api('dashboard')).rooms.find((x) => x.code === '1')
  assert.equal(sala.description, '')
  assert.deepEqual(
    await api('save', {
      table: 'rooms',
      edit: true,
      row: { ...sala, description: 'Aulas' },
    }),
    {},
  )
  seed()
  const after = await api('dashboard')
  assert.equal(after.rooms.find((x) => x.code === '1').description, 'Aulas')
  assert.equal(after.keys.filter((x) => numbers.includes(x.room)).length, 29)
  assert.ok(
    (await api('deleteRoom', { code: '29', name: 'Sala 29', keys: ['29'] }))
      .error,
  )
  assert.match((await removeRoom('29', 'Sala 29', [])).error, /mudou/)
  assert.deepEqual(await removeRoom('29', 'Sala 29', ['29']), {})
  seed()
  const deleted = await api('dashboard')
  assert.ok(
    !deleted.rooms.some((x) => x.code === '29') &&
      !deleted.keys.some((x) => x.room === '29'),
  )
  assert.equal(deleted.logs[0].before_data.keys[0].code, '29')
  assert.deepEqual(
    await save('rooms', { code: 'X', name: 'Vazia', active: true }),
    {},
  )
  assert.deepEqual(await removeRoom('X', 'Vazia', []), {})
  assert.deepEqual(
    await api('incident', {
      row: { key: '28', kind: 'Teste', notes: 'Teste' },
    }),
    {},
  )
  assert.match((await removeRoom('28', 'Sala 28', ['28'])).error, /ocorrências/)
  const manual = {
    key: '10',
    holder: 'Técnico de teste',
    purpose: 'Manutenção do ar-condicionado',
  }
  assert.ok((await api('manual', manual, false)).error)
  assert.ok((await api('manual', { ...manual, purpose: ' ' })).error)
  const attempts = await Promise.all([
    api('manual', manual),
    api('manual', manual),
  ])
  assert.equal(attempts.filter((x) => x.success).length, 1)
  const service = await api('dashboard')
  const job = service.moves[0]
  assert.equal(job.employee, null)
  assert.equal(job.purpose, manual.purpose)
  assert.equal(job.issued_by, service.u.email)
  assert.equal(describeLog(service.logs[0], new Map()).title, 'Retirada manual')
  assert.ok(
    (await api('move', { ...out, items: [{ code: '10' }] }, false)).error,
  )
  assert.ok(
    (await api('adjust', { ...close, id: job.id, received: 'yes' })).error,
  )
  assert.deepEqual(
    await api('adjust', {
      ...close,
      id: job.id,
      received: 'yes',
      delivered: manual.holder,
    }),
    {},
  )
  const returned = await api('dashboard')
  assert.equal(returned.moves[0].returned_name, manual.holder)
  assert.ok(!describeLog(returned.logs[0], new Map()).summary.includes('false'))
  assert.ok((await api('manual', { ...manual, code: samples[0].code })).error)
  assert.ok((await api('manual', { ...manual, code: samples[1].code })).success)
  const regular = (await api('dashboard')).moves[0]
  assert.equal(regular.holder, samples[1].name)
  assert.ok(
    (
      await api(
        'move',
        {
          direction: 'back',
          code: regular.employee,
          items: [{ code: '10', id: regular.id }],
        },
        false,
      )
    ).success,
  )
  const reportMove = { ...out, items: [{ code: '3' }, { code: '4' }] }
  const report = { room: '4', notes: 'Cadeira quebrada e cabo solto' }
  const initial = await api('dashboard')
  assert.match(
    (await api('move', { ...reportMove, reports: [report] }, false)).error,
    /somente na devolução/,
  )
  assert.equal((await api('dashboard')).moves.length, initial.moves.length)
  assert.ok((await api('move', reportMove, false)).success)
  const beforeReports = await api('dashboard')
  assert.equal(beforeReports.incidents.length, initial.incidents.length)
  const returning = {
    direction: 'back',
    code: out.code,
    items: reportMove.items.map(({ code }) => ({
      code,
      id: beforeReports.moves.find((m) => m.key === code && !m.finished).id,
    })),
  }

  for (const invalid of [
    { ...report, notes: '  ' },
    { ...report, room: '5' },
    { ...report, notes: 'x'.repeat(1001) },
  ]) {
    assert.ok(
      (await api('move', { ...returning, reports: [invalid] }, false)).error,
    )
  }
  const unchanged = await api('dashboard')
  assert.equal(unchanged.moves.length, beforeReports.moves.length)
  assert.equal(unchanged.incidents.length, beforeReports.incidents.length)
  assert.ok(
    (await api('move', { ...returning, reports: [report] }, false)).success,
  )
  const reported = await api('dashboard')
  const issue = reported.incidents[0]
  assert.equal(reported.incidents.length, beforeReports.incidents.length + 1)
  assert.equal(issue.key, '4')
  assert.equal(issue.actor, out.code)
  assert.equal(issue.place, 'Sala 4')
  assert.equal(issue.kind, 'Na devolução')
  assert.equal(issue.movement, returning.items[1].id)
  assert.equal(issue.notes, report.notes)
  assert.equal(issue.resolved_at, null)
  assert.ok((await api('resolveIncident', { id: issue.id }, false)).error)
  assert.deepEqual(await api('resolveIncident', { id: issue.id }), {})
  assert.ok((await api('resolveIncident', { id: issue.id })).error)
  const received = await api('dashboard')
  assert.equal(received.incidents[0].resolved_by, received.u.email)
  assert.equal(
    describeLog(received.logs[0], new Map()).title,
    'Ocorrência resolvida',
  )
  const viewer = {
    name: 'Viewer',
    email: 'v@example.org',
    password: randomUUID(),
    role: 'Visualizador',
    active: true,
  }
  assert.deepEqual(await save('admin_users', viewer), {})
  await api('login', viewer)
  assert.match(
    (await api('resolveIncident', { id: issue.id })).error,
    /não autorizado/,
  )
  assert.ok((await api('counterCode')).error)
  assert.ok((await api('manual', manual)).error)
  assert.ok((await removeRoom('27', 'Sala 27', ['27'])).error)
  assert.ok((await save('employees', rows[0])).error)
  assert.equal((await api('dashboard')).logs.length, 0)
  await api('logout')
  assert.ok((await api('dashboard')).error)
})
