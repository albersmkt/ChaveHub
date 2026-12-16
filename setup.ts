import { db, hash } from './db.js'
import { readFileSync } from 'node:fs'
await db.unsafe(readFileSync('schema.sql', 'utf8'))
await db.unsafe(readFileSync('manual.sql', 'utf8'))
await db.unsafe(readFileSync('presence.sql', 'utf8'))
await db.unsafe(readFileSync('incidents.sql', 'utf8'))
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env
if (ADMIN_EMAIL && ADMIN_PASSWORD && ADMIN_PASSWORD.length >= 12)
  await db`insert into chavehub.admin_users values(${ADMIN_EMAIL.trim().toLowerCase()},'Administrador','Superadministrador',${hash(ADMIN_PASSWORD)},true) on conflict do nothing`
if (!(await db`select 1 from chavehub.admin_users where active`).length)
  throw Error('Defina ADMIN_EMAIL e ADMIN_PASSWORD (12+ caracteres)')
await db.end()
