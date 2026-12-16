import { SCHEMA_SQL, SCHEMA_VERSION, DEV_AUTH_SQL } from "./schema";

export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Queryable {
  kind: "pg" | "pglite";
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Postgres NUMERIC arrives as a string from some drivers. Always go through this. */
export function num(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : num(value);
}

async function createPg(url: string): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 3),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: process.env.DATABASE_SSL === "disable" ? false : { rejectUnauthorized: false },
  });
  return {
    kind: "pg",
    async query<T = Row>(sql: string, params: unknown[] = []) {
      const res = await pool.query(sql, params as unknown[]);
      return res.rows as T[];
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const q: Queryable = {
          async query<R = Row>(sql: string, params: unknown[] = []) {
            const res = await client.query(sql, params as unknown[]);
            return res.rows as R[];
          },
        };
        const out = await fn(q);
        await client.query("commit");
        return out;
      } catch (err) {
        await client.query("rollback").catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

async function createPglite(dataDir: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite(dataDir);
  await pg.waitReady;
  return {
    kind: "pglite",
    async query<T = Row>(sql: string, params: unknown[] = []) {
      const res = await pg.query<T>(sql, params as unknown[]);
      return res.rows;
    },
    async tx<T>(fn: (q: Queryable) => Promise<T>) {
      return pg.transaction(async (t) => {
        const q: Queryable = {
          async query<R = Row>(sql: string, params: unknown[] = []) {
            const res = await t.query<R>(sql, params as unknown[]);
            return res.rows;
          },
        };
        return fn(q);
      });
    },
    async close() {
      await pg.close();
    },
  };
}

async function migrate(db: Db, withDevAuth: boolean) {
  let current = 0;
  try {
    const rows = await db.query<{ version: number }>("select version from schema_meta where id = 1");
    current = rows[0] ? num(rows[0].version) : 0;
  } catch {
    current = 0; // table does not exist yet
  }
  if (current < SCHEMA_VERSION) {
    const statements = SCHEMA_SQL.split(/;\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await db.query(stmt);
    }
    await db.query(
      `insert into schema_meta (id, version) values (1, $1)
       on conflict (id) do update set version = excluded.version`,
      [SCHEMA_VERSION],
    );
  }
  if (withDevAuth) {
    await db.query(DEV_AUTH_SQL.trim().replace(/;$/, ""));
  }
}

export function isProductionLike(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Local dev mode: no Supabase keys, PGlite database, built-in email+password login. */
export function usesLocalDev(): boolean {
  return !process.env.DATABASE_URL;
}

const globalForDb = globalThis as unknown as { __ptDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (!globalForDb.__ptDb) {
    globalForDb.__ptDb = (async () => {
      const url = process.env.DATABASE_URL;
      let db: Db;
      if (url) {
        db = await createPg(url);
        await migrate(db, false);
      } else {
        const dir = process.env.PGLITE_DIR ?? ".data/pglite";
        db = await createPglite(dir);
        await migrate(db, true);
      }
      return db;
    })().catch((err) => {
      globalForDb.__ptDb = undefined; // allow retry on next request
      throw err;
    });
  }
  return globalForDb.__ptDb;
}

/** For tests: a fresh in-memory database with the full schema. */
export async function createTestDb(): Promise<Db> {
  const db = await createPglite("memory://");
  await migrate(db, true);
  return db;
}
