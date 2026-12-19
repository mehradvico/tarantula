import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { H3Event } from 'h3'
import { adminAction, localDemo } from './adminSession'

type Collection = 'reports' | 'experiments' | 'experiment-versions' | 'push-deliveries' | 'growth-snapshots'
  | 'growth-versions' | 'goals' | `vendor-links:${string}`
export interface Document<T> { id: string; revision: number; updated: string; value: T }
type Row = Omit<Document<unknown>, 'value'> & { value: string }
const databases = new Map<string, DatabaseSync>()

function open(event: H3Event) {
  const { workspaceFile } = useRuntimeConfig(event)
  const configured = String(workspaceFile) || (localDemo(event) ? '.data/workspace.sqlite' : '')
  if (!configured) throw createError({ statusCode: 503, statusMessage: 'workspace_unconfigured' })
  const path = resolve(configured)
  const existing = databases.get(path)
  if (existing) return existing
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const sqlite = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite')
  const database = new sqlite.DatabaseSync(path)
  try {
    database.exec(`
      PRAGMA busy_timeout = 2500;
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL,
        updated TEXT NOT NULL, value TEXT NOT NULL,
        PRIMARY KEY (collection, id)
      ) STRICT;
    `)
    databases.set(path, database)
    return database
  } catch (error) {
    database.close()
    throw error
  }
}

function unpack<T>(row: Row): Document<T> {
  return { ...row, value: JSON.parse(row.value) as T }
}

export function workspace(event: H3Event, collection: Collection) {
  const database = open(event)
  return {
    get<T>(id: string) {
      const row = database.prepare('SELECT id, revision, updated, value FROM documents WHERE collection = ? AND id = ?')
        .get(collection, id) as Row | undefined
      return row && unpack<T>(row)
    },
    list<T>(limit = 100) {
      const rows = database.prepare('SELECT id, revision, updated, value FROM documents WHERE collection = ? ORDER BY updated DESC, id LIMIT ?')
        .all(collection, limit) as Row[]
      return rows.map(unpack<T>)
    },
    save<T>(id: string, revision: number, value: T): Document<T> {
      const updated = new Date().toISOString()
      const data = JSON.stringify(value)
      const result = revision === 0
        ? database.prepare('INSERT INTO documents VALUES (?, ?, 1, ?, ?) ON CONFLICT DO NOTHING').run(collection, id, updated, data)
        : database.prepare('UPDATE documents SET revision = revision + 1, updated = ?, value = ? WHERE collection = ? AND id = ? AND revision = ?')
          .run(updated, data, collection, id, revision)
      if (result.changes !== 1) throw createError({ statusCode: 409, statusMessage: 'workspace_revision_conflict' })
      return { id, revision: revision + 1, updated, value }
    },
    remove(id: string, revision: number) {
      const result = database.prepare('DELETE FROM documents WHERE collection = ? AND id = ? AND revision = ?').run(collection, id, revision)
      if (result.changes !== 1) throw createError({ statusCode: 409, statusMessage: 'workspace_revision_conflict' })
    },
    transaction<T>(task: () => T): T {
      database.exec('BEGIN IMMEDIATE')
      try {
        const result = task()
        database.exec('COMMIT')
        return result
      } catch (error) {
        database.exec('ROLLBACK')
        throw error
      }
    },
  }
}

export function workspaceAction(event: H3Event) {
  if (!localDemo(event)) return adminAction(event)
  if (getRequestHeader(event, 'origin') !== `http://${getRequestHeader(event, 'host')}`) {
    throw createError({ statusCode: 403, statusMessage: 'invalid_admin_origin' })
  }
  setHeader(event, 'Cache-Control', 'no-store')
}

export function revisionOf(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw createError({ statusCode: 400, statusMessage: 'invalid_revision' })
  }
  return value
}
