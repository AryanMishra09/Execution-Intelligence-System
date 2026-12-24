import { AsyncLocalStorage } from 'node:async_hooks';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';

export type Row = Record<string, any>;
export interface Queryable { q<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]> }

/** One Db is bound to one PostgreSQL schema. Every scenario run gets a new one. */
export class Db implements Queryable {
  readonly schema: string;
  private pool: pg.Pool;
  /** Long locks have their own connections. Otherwise many waiting callers could block the one that holds the lock. */
  private lockPool: pg.Pool;
  private current = new AsyncLocalStorage<Queryable>();

  constructor(url: string, schema: string) {
    if (!/^[a-z][a-z0-9_]*$/.test(schema)) throw new Error(`Invalid schema name: ${schema}`);
    this.schema = schema;
    this.pool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}`, max: 10 });
    this.lockPool = new pg.Pool({ connectionString: url, options: `-c search_path=${schema}`, max: 10 });
  }

  /** Inside `tx`, every query of the same call belongs to that transaction. */
  async q<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    const open = this.current.getStore();
    return open ? open.q<T>(sql, params) : this.outside<T>(sql, params);
  }

  /** Saved at once, even if the transaction around it is undone later. */
  async outside<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.pool.query(sql, params)).rows as T[];
  }

  get inTransaction(): boolean { return this.current.getStore() !== undefined; }

  /**
   * Runs fn in a transaction: all of its changes are kept, or none. With a lock name, only one caller at a time holds
   * that lock. A call inside another transaction joins it, and its lock is held until the outer one ends.
   */
  async tx<T>(fn: (t: Queryable) => Promise<T>, lock?: string, long = false): Promise<T> {
    const take = (t: Queryable) => t.q('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`${this.schema}:${lock}`]);
    const outer = this.current.getStore();
    if (outer) {
      if (lock) await take(outer);
      return fn(outer);
    }
    const client = await (long ? this.lockPool : this.pool).connect();
    let last: Promise<unknown> = Promise.resolve();
    // One connection answers one query at a time.
    const t: Queryable = { q: <R extends Row>(sql: string, params: unknown[] = []) => { const run = last.then(() => client.query(sql, params)); last = run.catch(() => {}); return run.then((r) => r.rows as R[]); } };
    let broken: Error | undefined;
    try {
      await client.query('BEGIN');
      if (lock) await take(t);
      const result = await this.current.run(t, () => fn(t));
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch((e: Error) => { broken = e; });
      throw error;
    } finally {
      client.release(broken);
    }
  }

  async migrate(): Promise<void> {
    await this.q(`CREATE SCHEMA IF NOT EXISTS ${this.schema}`);
    await this.q('CREATE TABLE IF NOT EXISTS schema_migration (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
    const folder = new URL('../migrations/', import.meta.url);
    for (const name of readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()) {
      await this.tx(async (t) => {
        if ((await t.q('SELECT 1 FROM schema_migration WHERE name = $1', [name])).length) return;
        await t.q(readFileSync(new URL(name, folder), 'utf8'));
        await t.q('INSERT INTO schema_migration (name) VALUES ($1)', [name]);
      }, 'migrate');
    }
  }

  async drop(): Promise<void> { await this.q(`DROP SCHEMA IF EXISTS ${this.schema} CASCADE`); }
  async close(): Promise<void> { await Promise.all([this.pool.end(), this.lockPool.end()]); }
}
