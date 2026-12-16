import { db, hash, valid, digest } from '../db.js'
import { randomBytes, randomInt } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
class Failure extends Error {}
function check(ok: any, msg = 'Dados inválidos. Confira os campos.') {
  if (!ok) throw new Failure(msg)
}
const str = (x: any) => (typeof x === 'string' ? x.trim() : '')
const fields = {
  employees: 'code name email job sector active',
  rooms: 'code name description kind location active notes minutes',
  keys: 'code name room slot kind state notes',
  admin_users: 'email name role active',
}
const pick = (row, keys) =>
  Object.fromEntries(keys.split(' ').map((k) => [k, row[k] ?? '']))
function employee(row) {
  const e = pick(row, fields.employees)
  check(
    /^\d{5}$/.test(str(e.code)) &&
      str(e.name) &&
      typeof e.active === 'boolean' &&
      (!e.email || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.email)),
  )
  return e
}
const deny = 'Identificação inválida ou acesso não autorizado.'
export default async function handler(
  req: IncomingMessage & { body?: any },
  res: ServerResponse,
) {
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    check(
      req.method === 'POST' &&
        req.headers['content-type'] === 'application/json' &&
        (!req.headers.origin ||
          new URL(req.headers.origin).host === req.headers.host),
      deny,
    )
    let b = req.body
    if (!b) {
      let raw = ''
      req.setEncoding('utf8')
      for await (const c of req) {
        raw += c
        check(raw.length < 2000000)
      }
      b = JSON.parse(raw)
    }
    const { action: a, code, row: r, table: t } = b
    const token = digest(
      req.headers.cookie?.match(/(?:^|; )ch=([a-f0-9]+)/)?.[1] || '',
    )
    let attemptId = ''
    if (['login', 'identify', 'move', 'verifyCode'].includes(a)) {
      const ip = process.env.VERCEL
        ? req.headers['x-vercel-forwarded-for'] ||
          req.headers['x-forwarded-for']
        : req.socket.remoteAddress
      const bucket = a === 'verifyCode' ? 'presence:' + ip : String(ip)
      attemptId = digest(bucket)
      const [x] =
        await db`insert into chavehub.attempts values(${attemptId},1,now()+interval '1 minute') on conflict(id) do update set n=case when attempts.until_at<now() then 1 else attempts.n+1 end,until_at=case when attempts.until_at<now() then excluded.until_at else attempts.until_at end returning n`
      check(
        x.n <= (a === 'verifyCode' ? 15 : 45),
        'Muitas tentativas. Aguarde um minuto.',
      )
    }
    const result = await db.begin(async (sql: any) => {
      await sql`set local search_path=chavehub`
      await sql`set local time zone 'America/Sao_Paulo'`
      const [cfg] = await sql`select minutes,grace,deadline from settings`
      if (a === 'mode') return { secure: false }
      if (a === 'login') {
        const [user] =
          await sql`select * from admin_users where email=${str(b.email).toLowerCase()} and active`
        check(valid(str(b.password), user?.secret), deny)
        const key = randomBytes(32).toString('hex')
        await sql`delete from sessions where expires<now()`
        await sql`insert into sessions values(${digest(key)},${user.email},now()+interval '8 hours')`
        res.setHeader(
          'Set-Cookie',
          'ch=' +
            key +
            '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800' +
            (process.env.VERCEL ? '; Secure' : ''),
        )
        return {}
      }
      const [u] =
        await sql`select email,name,role from sessions join admin_users using(email) where token=${token} and expires>now() and active`
      const root = u?.role === 'Superadministrador',
        manage = root || u?.role === 'Gestor',
        operate = manage || u?.role === 'Operador'
      if (a === 'counterCode') {
        check(operate, deny)
        const digits = String(randomInt(1000000)).padStart(6, '0')
        // Uma única janela de 30 segundos para todos os monitores e instâncias.
        const [current] =
          await sql`insert into counter_code as c values(1,${digits},date_bin('30 seconds',statement_timestamp(),timestamptz 'epoch')+interval '30 seconds')
          on conflict(id) do update set digits=case when c.expires>statement_timestamp() then c.digits
          when c.digits=excluded.digits then lpad(((excluded.digits::int+1)%1000000)::text,6,'0') else excluded.digits end,
          expires=greatest(c.expires,excluded.expires)
          returning digits, floor(extract(epoch from expires-clock_timestamp())*1000)::int as remaining`
        return current
      }
      if (a === 'verifyCode') {
        const message =
          'Código incorreto ou vencido. Confira o painel e tente novamente.'
        check(typeof code === 'string' && /^\d{6}$/.test(code), message)
        const pass = randomBytes(32).toString('hex')
        const [issued] =
          await sql`insert into portal_access select ${digest(pass)},clock_timestamp()+interval '2 minutes' from counter_code where digits=${code} and expires>clock_timestamp() returning token`
        check(issued, message)
        await sql`update attempts set n=greatest(0,n-1) where id=${attemptId}`
        await sql`delete from portal_access where expires<=now()`
        return { pass, validMs: 120000 }
      }
      if (a === 'endAccess') {
        await sql`delete from portal_access where token=${digest(str(b.pass))}`
        return {}
      }
      let actor = u?.email
      async function log(entity, before, after, reason = '', action = a) {
        await sql`insert into audit_logs(actor,action,entity,before_data,after_data,reason) values(${actor},${action},${String(entity)},${before ? sql.json(before) : null},${after ? sql.json(after) : null},${reason})`
      }
      async function checkout(
        key: string,
        code: string | null,
        holder: string,
        purpose: string | null = null,
      ) {
        return await sql`insert into transactions(key,employee,holder,room,place,label,shift,due,purpose,issued_by)
 select k.code,${code},${holder},r.code,r.name,k.name,
 coalesce((select name from shifts where date_trunc('minute',localtimestamp)::time between start_at and end_at limit 1),'Fora de turno'),
 least(now()+make_interval(mins=>coalesce(r.minutes,s.minutes)),(current_date+s.deadline + case when localtime>s.deadline then interval '1 day' else interval '0' end)::timestamptz)+make_interval(mins=>s.grace),${purpose},${purpose ? actor : null}
 from keys k join rooms r on k.room=r.code cross join settings s where k.code=${key} and k.state='Disponível' and r.active for share of k,r on conflict do nothing returning *`
      }
      if (a === 'manual') {
        check(manage, deny)
        const purpose = str(b.purpose)
        let holder = str(b.holder)
        if (code) {
          const [employee] =
            await sql`select name from employees where code=${code} and active for share`
          check(employee, 'Escolha um funcionário ativo.')
          holder = employee.name
        }
        check(
          holder && holder.length <= 120 && purpose && purpose.length <= 300,
          'Informe o responsável e o motivo da retirada.',
        )
        const [movement] = await checkout(
          str(b.key),
          code || null,
          holder,
          purpose,
        )
        check(movement, 'Chave indisponível. Confira a situação da sala.')
        await log('Movimento ' + movement.id, null, movement, purpose)
        return { success: true }
      }
      if (['identify', 'move'].includes(a)) {
        if (!b.assisted) {
          const key = digest(str(b.pass))
          // A confirmação consome a autorização na mesma transação das chaves.
          const [grant] =
            a === 'move'
              ? await sql`delete from portal_access where token=${key} and expires>clock_timestamp() returning token`
              : await sql`select token from portal_access where token=${key} and expires>clock_timestamp()`
          if (!grant)
            return {
              expired: true,
              error: 'Acesso encerrado. Digite o código atual do painel.',
            }
        }
        check(typeof code === 'string' && /^\d{5}$/.test(code), deny)
        const [e] =
          await sql`select code,name from employees where code=${code} and active for update`
        if (b.assisted) {
          check(operate && e, deny)
        } else {
          actor = code
          check(e, deny)
        }
        const back = b.direction === 'back'
        check(back || b.direction === 'out')
        if (a === 'identify') {
          const options = back
            ? await sql`select id,key as code,label as name,place,room from transactions where employee=${code} and finished is null`
            : await sql`select k.code,k.name,r.name as place,k.slot,k.room from keys k join rooms r on k.room=r.code where r.active and k.state='Disponível' and not exists(select 1 from transactions where key=k.code and finished is null) order by case when r.code ~ '^[0-9]+$' then r.code::numeric end, r.name,k.code`
          return { name: e.name, options }
        }
        check(
          Array.isArray(b.items) && b.items.length > 0 && b.items.length <= 100,
        )
        const reports = b.reports ?? []
        check(Array.isArray(reports) && reports.length <= b.items.length)
        check(
          back || !reports.length,
          'Registre ocorrências somente na devolução.',
        )
        const notesByRoom = new Map<string, string>()
        for (const report of reports) {
          const notes = str(report?.notes)
          check(
            notes && notes.length <= 1000,
            'Descreva a ocorrência em até 1.000 caracteres.',
          )
          check(
            typeof report.room === 'string' && !notesByRoom.has(report.room),
          )
          notesByRoom.set(report.room, notes)
        }
        for (const item of b.items.sort((x, y) =>
          String(x.code).localeCompare(y.code),
        )) {
          const key = str(item.code)
          let m
          if (back) {
            ;[m] =
              await sql`update transactions set finished=now(),returned_by=${code} where id=${item.id} and key=${key} and employee=${code} and finished is null returning *`
          } else {
            ;[m] = await checkout(key, code, e.name)
          }
          check(
            m,
            'Chave indisponível ou movimentação já concluída. Consulte novamente.',
          )
          await log('Movimento ' + m.id, null, m)
          const notes = notesByRoom.get(m.room)
          if (notes) {
            const kind = 'Na devolução'
            const [incident] =
              await sql`insert into incidents(key,kind,notes,actor,movement)
              values(${m.key},${kind},${notes},${code},${m.id}) returning *`
            await log(
              m.key,
              null,
              { ...incident, place: m.place },
              '',
              'incident',
            )
            notesByRoom.delete(m.room)
          }
        }
        check(
          !notesByRoom.size,
          'A sala da ocorrência mudou. Confira as chaves selecionadas.',
        )
        return { success: true }
      }
      check(u, deny)
      if (a === 'logout') {
        await sql`delete from sessions where token=${token}`
        return {}
      }
      if (a === 'dashboard') {
        await sql`insert into notifications(movement) select id from transactions where finished is null and due<now() on conflict do nothing`
        return {
          u,
          now: new Date(),
          cfg: root ? cfg : null,
          shifts: root ? await sql`select * from shifts order by start_at` : [],
          keys: await sql`select k.*,r.name as place,r.active from keys k join rooms r on r.code=k.room order by case when k.code ~ '^[0-9]+$' then k.code::numeric end, k.code`,
          moves: await sql`select * from transactions order by id desc`,
          employees: manage
            ? await sql`select code,name,email,job,sector,active,created from employees order by name`
            : [],
          rooms: manage
            ? await sql`select * from rooms order by case when code ~ '^[0-9]+$' then code::numeric end, name`
            : [],
          incidents: operate
            ? await sql`select i.*,coalesce(t.place,r.name) as place,coalesce(t.room,k.room) as room,e.name as reporter
            from incidents i left join transactions t on t.id=i.movement
            left join keys k on k.code=i.key left join rooms r on r.code=k.room
            left join employees e on i.movement is not null and e.code=i.actor order by i.id desc`
            : [],
          admin_users: root
            ? await sql`select email,name,role,active from admin_users`
            : [],
          logs: root
            ? await sql`select * from audit_logs order by id desc limit 500`
            : [],
        }
      }
      if (a === 'resolveIncident') {
        check(operate && Number.isInteger(b.id), deny)
        const [resolved] =
          await sql`update incidents set resolved_at=now(),resolved_by=${actor}
          where id=${b.id} and movement is not null and resolved_at is null returning *`
        check(resolved, 'Ocorrência já resolvida ou não encontrada.')
        await log(resolved.key, null, resolved)
        return {}
      }
      if (a === 'incident') {
        check(operate && str(r.notes) && str(r.kind), deny)
        await sql`insert into incidents(key,kind,notes,actor) values(${r.key},${r.kind},${r.notes},${actor})`
        await log(r.key, null, r)
        return {}
      }
      check(manage, deny)
      if (a === 'deleteRoom') {
        check(
          str(code) && Array.isArray(b.keys) && b.confirm === true,
          'Confirme a exclusão.',
        )
        const [room] =
          await sql`select * from rooms where code=${code} for update`
        check(room, 'Sala não encontrada. Atualize a lista.')
        const keys =
          await sql`select * from keys where room=${code} order by code for update`
        const codes = keys.map((k) => k.code)
        check(
          room.name === b.name &&
            JSON.stringify([...codes].sort()) === JSON.stringify(b.keys.sort()),
          'O cadastro mudou. Feche e confira os dados novamente.',
        )
        const [history] =
          await sql`select count(*) as total, bool_or(finished is null) as pending
          from transactions where room=${code} or key=any(${codes}::text[])`
        check(
          !history.pending,
          'Há uma chave em uso. Registre a devolução antes de inativar a sala.',
        )
        const incidents =
          await sql`select 1 from incidents where key=any(${codes}::text[]) limit 1`
        check(
          Number(history.total) === 0 && !incidents.length,
          'Há movimentações ou ocorrências registradas. Para preservar o histórico, use Editar e desmarque Ativo.',
        )
        await sql`delete from keys where room=${code}`
        await sql`delete from rooms where code=${code}`
        await log('rooms/' + code, { room, keys }, null)
        return {}
      }
      if (a === 'adjust') {
        check(str(b.reason) && ['extend', 'close', 'correct'].includes(b.op))
        const [old] =
          await sql`select * from transactions where id=${b.id} for update`
        check(old)
        let changed
        if (b.op === 'extend') {
          check(+b.minutes > 0 && !old.finished)
          ;[changed] =
            await sql`update transactions set due=greatest(now(),due)+make_interval(mins=>${b.minutes}) where id=${b.id} returning *`
        } else if (b.op === 'close') {
          check(!old.finished, 'Esta devolução já foi registrada.')
          check(b.received === 'yes', 'Confirme o recebimento da chave física.')
          if (!old.employee) {
            const delivered = str(b.delivered)
            check(
              delivered && delivered.length <= 120,
              'Informe quem entregou a chave.',
            )
            ;[changed] =
              await sql`update transactions set finished=now(),returned_name=${delivered} where id=${b.id} returning *`
          } else {
            ;[changed] =
              await sql`update transactions t set finished=now(), returned_by=e.code from employees e where t.id=${b.id} and e.code=${code} and (e.active or e.code=t.employee) returning t.*`
          }
          check(changed, 'Selecione quem entregou a chave.')
        } else {
          check(root && old.employee, deny)
          ;[changed] =
            await sql`update transactions set employee=e.code,holder=e.name from employees e where e.code=${code} and id=${b.id} returning transactions.*`
        }
        check(changed)
        await log(b.id, old, changed, b.reason)
        return {}
      }
      if (a === 'config') {
        check(root, deny)
        const before = await sql`select * from shifts`
        check(b.shifts?.length === 3)
        for (const v of b.shifts)
          check(
            (
              await sql`update shifts set start_at=${v.start_at},end_at=${v.end_at} where name=${v.name} returning name`
            ).length,
          )
        check(
          !(
            await sql`select 1 from shifts a join shifts b on a.name<>b.name and a.start_at between b.start_at and b.end_at`
          ).length,
          'Turnos sobrepostos.',
        )
        const [newCfg] =
          await sql`update settings set ${sql(pick(r, 'minutes grace deadline'))} returning minutes,grace,deadline`
        await log(
          'Configurações',
          { cfg, before },
          { newCfg, shifts: b.shifts },
        )
        return {}
      }
      if (a === 'import') {
        check(Array.isArray(b.rows) && b.rows.length <= 1000)
        const rejected: any[] = [],
          seen = new Set()
        let count = 0
        for (const [i, row] of b.rows.entries()) {
          try {
            const e = employee(row)
            check(
              !row.error && !seen.has(e.code),
              row.error || 'Duplicado no arquivo',
            )
            seen.add(e.code)
            const [old] =
              await sql`select code,name,email,job,sector,active from employees where code=${e.code} for update`
            check(!old || b.update, 'Já cadastrado')
            if (!b.preview) {
              if (old)
                await sql`update employees set ${sql(e)} where code=${e.code}`
              else await sql`insert into employees ${sql(e)}`
              await log(e.code, old, e)
            }
            count++
          } catch (err) {
            if (!(err instanceof Failure)) throw err
            rejected.push({
              linha: i + 2,
              registro: row.code,
              motivo: err.message,
            })
          }
        }
        return { count, rejected }
      }
      check(
        a === 'save' &&
          Object.hasOwn(fields, t) &&
          (root || ['employees', 'rooms', 'keys'].includes(t)),
        deny,
      )
      const user = t === 'admin_users',
        id = user ? 'email' : 'code'
      const entries =
        t === 'keys' && b.batch ? String(r.code).split(',') : [r[id]]
      check(entries.length <= 100)
      for (const value of entries) {
        const data = t === 'employees' ? employee(r) : pick(r, fields[t])
        data[id] = str(value)
        if (user) data.email = data.email.toLowerCase()
        check(data[id] && str(data.name) && (!user || data.email !== actor))
        if (t === 'rooms' && !data.minutes) data.minutes = null
        const [old] =
          await sql`select ${sql(fields[t].split(' '))} from ${sql(t)} where ${sql(id)}=${data[id]} for update`
        check(
          !!old === !!b.edit,
          'Código já cadastrado ou registro inexistente.',
        )
        const write = { ...data }
        if (user) {
          check(old || str(r.password))
          if (str(r.password)) {
            check(str(r.password).length >= 12)
            write.secret = hash(str(r.password))
          }
          await sql`delete from sessions where email=${data.email}`
        }
        if (old)
          await sql`update ${sql(t)} set ${sql(write)} where ${sql(id)}=${data[id]}`
        else await sql`insert into ${sql(t)} ${sql(write)}`
        if (
          t === 'keys' &&
          old?.state !== data.state &&
          ['Extraviada', 'Manutenção'].includes(data.state)
        )
          await sql`insert into incidents(key,kind,notes,actor) values(${data.code},${data.state},${data.notes},${actor})`
        await log(t + '/' + data[id], old, data)
        if (t === 'rooms' && r.firstKey === 'on') {
          const key = {
            code: str(r.keyCode) || data.code,
            room: data.code,
            name: 'Principal',
            slot: str(r.keySlot),
            kind: 'Principal',
            state: 'Disponível',
            notes: '',
          }
          check(
            !(await sql`select 1 from keys where room=${data.code}`).length,
            'Este ambiente já tem uma chave. Atualize o cadastro.',
          )
          const created =
            await sql`insert into keys ${sql(key)} on conflict (code) do nothing returning code`
          check(
            created.length,
            'Código de chave já usado. Informe outro código ou desmarque a criação da chave.',
          )
          await log('keys/' + key.code, null, key)
        }
      }
      return {}
    })
    res.end(JSON.stringify(result))
  } catch (err) {
    res.statusCode = 400
    if (!(err instanceof Failure)) console.error('Erro API', (err as any)?.code)
    res.end(
      JSON.stringify({
        error:
          err instanceof Failure
            ? err.message
            : 'Operação não confirmada. Confira os dados e tente novamente.',
      }),
    )
  }
}
