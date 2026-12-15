import { readFileSync } from 'node:fs'
import { db } from './db.js'

try {
  await db.unsafe(readFileSync('rooms.sql', 'utf8'))
} finally {
  await db.end()
}
