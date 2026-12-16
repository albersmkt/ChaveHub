import { readFileSync } from 'node:fs'
import { randomInt } from 'node:crypto'
import { db } from './db.js'

try {
  await db.unsafe(readFileSync('manual.sql', 'utf8'))
  await db.unsafe(readFileSync('presence.sql', 'utf8'))
  await db.unsafe(readFileSync('incidents.sql', 'utf8'))
  await db.unsafe(readFileSync('rooms.sql', 'utf8'))
  // Os registros de acesso são gerados no banco de destino, sem exposição no build.
  await db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(290002)`
    const done =
      await sql`select 1 from chavehub.audit_logs where action='seed_test_employees_v1' limit 1`
    if (done.length) return

    for (const name of [
      'Ana Silva (Teste)',
      'Bruno Costa (Teste)',
      'Carla Lima (Teste)',
    ]) {
      let created
      for (let attempt = 0; attempt < 100 && !created; attempt++) {
        const code = String(randomInt(100000)).padStart(5, '0')
        ;[created] =
          await sql`insert into chavehub.employees(code,name,email,job,sector,active)
          values(${code},${name},'','Docente','Testes',true)
          on conflict (code) do nothing returning code,name,job,sector,active`
      }
      if (!created)
        throw Error('Não foi possível reservar um registro de teste livre.')
      await sql`insert into chavehub.audit_logs(actor,action,entity,after_data)
        values('Sistema','seed_test_employees_v1',${'employees/' + created.code},${sql.json(created)})`
    }
  })
} finally {
  await db.end()
}
