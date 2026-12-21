/**
 * SQLite data-access layer built on Node's built-in `node:sqlite` (no native build step).
 *
 * All SQL goes through this module: prepared statements are cached, booleans
 * are normalised and transactions are explicit (`db.tx(() => ...)`), using
 * savepoints so nested calls are safe.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { config } from '../config';
import { MIGRATIONS } from './schema';

type Param = string | number | bigint | null | boolean | undefined;
type Params = Record<string, Param> | Param[];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

function normalise(params?: Params): unknown[] {
  if (params === undefined) return [];
  const fix = (v: Param) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
  if (Array.isArray(params)) return params.map(fix);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(params)) out[k] = fix(v);
  return [out];
}

export class Database {
  readonly raw: DatabaseSync;
  private readonly cache = new Map<string, StatementSync>();
  private depth = 0;

  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.raw = new DatabaseSync(file);
    this.raw.exec('PRAGMA foreign_keys = ON;');
    if (file !== ':memory:') this.raw.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');
  }

  private stmt(sql: string): StatementSync {
    let s = this.cache.get(sql);
    if (!s) {
      s = this.raw.prepare(sql);
      this.cache.set(sql, s);
    }
    return s;
  }

  get<T = Row>(sql: string, params?: Params): T | undefined {
    return this.stmt(sql).get(...(normalise(params) as [])) as T | undefined;
  }

  all<T = Row>(sql: string, params?: Params): T[] {
    return this.stmt(sql).all(...(normalise(params) as [])) as T[];
  }

  run(sql: string, params?: Params): { changes: number; lastInsertRowid: number } {
    const r = this.stmt(sql).run(...(normalise(params) as []));
    return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
  }

  exec(sql: string): void {
    this.raw.exec(sql);
  }

  /** Run `fn` atomically. Nested calls become savepoints. */
  tx<T>(fn: () => T): T {
    const name = `sp_${this.depth}`;
    if (this.depth === 0) this.raw.exec('BEGIN IMMEDIATE');
    else this.raw.exec(`SAVEPOINT ${name}`);
    this.depth++;
    try {
      const result = fn();
      this.depth--;
      if (this.depth === 0) this.raw.exec('COMMIT');
      else this.raw.exec(`RELEASE ${name}`);
      return result;
    } catch (err) {
      this.depth--;
      if (this.depth === 0) this.raw.exec('ROLLBACK');
      else this.raw.exec(`ROLLBACK TO ${name}; RELEASE ${name}`);
      throw err;
    }
  }

  migrate(): void {
    this.raw.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')))`);
    const applied = new Set(this.all<{ version: number }>('SELECT version FROM schema_migrations').map((r) => r.version));
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      this.tx(() => {
        this.raw.exec(m.sql);
        this.run('INSERT INTO schema_migrations (version, name) VALUES (?, ?)', [m.version, m.name]);
      });
    }
  }

  close(): void {
    this.cache.clear();
    this.raw.close();
  }
}

let instance: Database | null = null;

export function getDb(): Database {
  if (!instance) {
    instance = new Database(config.databasePath);
    instance.migrate();
  }
  return instance;
}

/** Replace the singleton (tests use a fresh in-memory DB). */
export function setDb(db: Database | null): void {
  instance = db;
}

export const nowIso = () => new Date().toISOString();

export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}
