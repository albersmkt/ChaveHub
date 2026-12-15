import postgres from 'postgres'
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from 'node:crypto'
import { existsSync } from 'node:fs'
if (!process.env.VERCEL && existsSync('.env')) process.loadEnvFile()
if (!process.env.DATABASE_URL) throw Error('Configure DATABASE_URL')
export const db = postgres(process.env.DATABASE_URL, {
  max: 3,
  prepare: false,
  idle_timeout: 10,
})
export const digest = (v: string) =>
  createHash('sha256').update(v).digest('hex')
export function hash(v: string, s = randomBytes(16).toString('hex')) {
  return s + ':' + scryptSync(v, s, 64).toString('hex')
}
export function valid(v: string, h: string) {
  let x = hash(v, h?.split(':')[0])
  return !!h && timingSafeEqual(Buffer.from(x), Buffer.from(h))
}
