import { execFileSync } from 'node:child_process'
function run(target) {
  execFileSync('npm', ['run', target], { stdio: 'inherit' })
}
if (process.env.VERCEL_ENV === 'production' && !process.env.DATABASE_URL)
  throw Error('Configure DATABASE_URL na Vercel')
run('build')
if (
  process.env.VERCEL_ENV === 'production' &&
  process.env.CHAVEHUB_SETUP === '1'
)
  run('setup')

if (process.env.VERCEL_ENV === 'production') run('seed')
