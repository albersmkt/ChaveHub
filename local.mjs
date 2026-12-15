import Pg from 'embedded-postgres'
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
const rand = () => randomBytes(20).toString('hex')
if (!existsSync('.env'))
  writeFileSync(
    '.env',
    `DATABASE_URL=postgres://postgres:${rand()}@127.0.0.1:55432/postgres
ADMIN_EMAIL=admin@localhost.test
ADMIN_PASSWORD=${rand()}
`,
    { flag: 'wx', mode: 0o600 },
  )
process.loadEnvFile()
const u = new URL(process.env.DATABASE_URL)
if (u.hostname !== '127.0.0.1' || u.port !== '55432')
  throw Error('Use apenas com banco local')
const pg = new Pg({
  databaseDir: '.pg',
  user: 'postgres',
  password: u.password,
  port: 55432,
  persistent: true,
  autoRehydrateSymlinks: true,
})
if (!existsSync('.pg/PG_VERSION')) await pg.initialise()
await pg.start()
