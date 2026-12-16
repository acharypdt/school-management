/**
 * Postgres adapter for the D1-shaped database access used across the API.
 *
 * Every route talks to `MiniD1` (prepare/bind/first/all/run/batch) from
 * api/db.ts. Instead of rewriting ~500 call sites, this adapter executes the
 * same SQL on Neon Postgres and returns D1-compatible results, including the
 * `.meta.changes` field callers check after UPDATE/DELETE.
 *
 * SQL stays text with `?` placeholders (D1 style); they are converted to
 * Postgres `$1, $2, ...` here. Both products now share ONE database (the
 * root app's Neon Postgres): MV tables live in `public` alongside root
 * tables, with `students`/`exams` merged into superset tables (see
 * db_migrations_postgres/0001_schema.sql) so there are no name collisions.
 */
import { neon } from '@neondatabase/serverless';

type Row = Record<string, any>;

export interface D1Result {
  results: Row[];
  success: boolean;
  meta: { changes: number; last_row_id: number };
}

interface PgTxn {
  query(sql: string, params?: unknown[]): unknown;
}

interface NeonLike {
  query(sql: string, params?: unknown[]): Promise<any>;
  transaction(run: (txn: PgTxn) => unknown[]): Promise<any[]>;
}

const globalForAdapter = globalThis as typeof globalThis & {
  __multiventuresNeon?: Map<string, NeonLike>;
};

function getSql(connectionString: string): NeonLike {
  if (!globalForAdapter.__multiventuresNeon) globalForAdapter.__multiventuresNeon = new Map();
  const cache = globalForAdapter.__multiventuresNeon;
  const existing = cache.get(connectionString);
  if (existing) return existing;
  // fullResults: rows + rowCount (D1 ka meta.changes) + command.
  const created = neon(connectionString, { fullResults: true }) as unknown as NeonLike;
  cache.set(connectionString, created);
  return created;
}

/**
 * SQLite `?` placeholders → Postgres `$n`. String literals aur comments ke andar
 * ke `?` ko chhodta hai, kyunki kai queries me JSON/Hindi text hota hai.
 */
export function toPostgresPlaceholders(sql: string): string {
  let out = '';
  let n = 0;
  let i = 0;
  let quote: "'" | '"' | null = null;

  while (i < sql.length) {
    const ch = sql[i];
    if (quote) {
      out += ch;
      if (ch === quote) {
        if (sql[i + 1] === quote) {
          out += sql[i + 1];
          i += 2;
          continue;
        }
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? sql.length : end;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === '?') {
      n += 1;
      out += `$${n}`;
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function toD1Result(result: any): D1Result {
  const rows: Row[] = normalizeInt8Rows(result);
  return {
    results: rows,
    success: true,
    meta: { changes: Number(result?.rowCount ?? 0), last_row_id: 0 },
  };
}

/**
 * Neon HTTP driver int8 (BIGINT) columns ko string deta hai (precision-safe
 * default). D1/SQLite par ye numbers aate the, isliye code me `!!row.is_active`,
 * `row.is_trial`, COUNT(*) arithmetic jaisi jagah string "0" truthy hokar
 * galat behave karti thi (jaise saare subscription plans trial filter ho jana).
 * fullResults ke fields[].dataTypeID (20 = int8) dekhkar safe integers ko
 * wapas number banate hain — TEXT columns (phone/aadhaar jaise) untouched.
 */
function normalizeInt8Rows(result: any): Row[] {
  const rows: Row[] = Array.isArray(result?.rows)
    ? result.rows
    : Array.isArray(result)
      ? result
      : [];
  const fields: any[] | undefined = Array.isArray(result?.fields) ? result.fields : undefined;
  if (!fields || fields.length === 0 || rows.length === 0) return rows;

  const int8Fields = fields.filter((f) => f?.dataTypeID === 20 && typeof f?.name === 'string');
  if (int8Fields.length === 0) return rows;

  return rows.map((row) => {
    if (!row || typeof row !== 'object') return row;
    let out: Row | null = null;
    for (const field of int8Fields) {
      const value = row[field.name];
      if (typeof value === 'string' && /^-?\d+$/.test(value)) {
        const num = Number(value);
        if (Number.isSafeInteger(num)) {
          out ??= { ...row };
          out[field.name] = num;
        }
      }
    }
    return out ?? row;
  });
}

/**
 * Postgres error me query ka sirf pehla hissa aata hai; isliye hint dete hain ki
 * kaunsi D1/SQLite-only SQL Postgres par fail hoti hai.
 */
function describePgError(error: unknown, query: string): Error {
  const message = error instanceof Error ? error.message : String(error);
  const hint = /INSERT\s+OR\s+(IGNORE|REPLACE)/i.test(query)
    ? ' (SQLite-only INSERT OR ...; Postgres me ON CONFLICT use karein)'
    : /datetime\s*\(/i.test(query)
      ? ' (SQLite datetime(); Postgres me now() use karein)'
      : '';
  return new Error(`Postgres query failed: ${message}${hint}`);
}

export class PgStatement {
  private params: unknown[] = [];

  constructor(
    private readonly sql: NeonLike,
    readonly text: string
  ) {}

  bind(...values: unknown[]): PgStatement {
    this.params = values;
    return this;
  }

  get parameters(): unknown[] {
    return this.params;
  }

  /** `?` placeholders को Postgres `$n` में बदली हुई SQL. */
  toSql(): string {
    return toPostgresPlaceholders(this.text);
  }

  /** D1: pehli row ya null (optional column name ke saath us column ki value). */
  async first<T = Row>(column?: string): Promise<T | null> {
    const { results } = await this.all();
    const row = results[0];
    if (!row) return null;
    return (column ? row[column] : row) as T;
  }

  /** D1: saari rows `{ results }` में। */
  async all(): Promise<D1Result> {
    try {
      const result: any = await this.sql.query(this.toSql(), this.params);
      // Driver fullResults deta hai ({ rows, rowCount }); legacy shape (array) bhi chalta rahe.
      const rows = normalizeInt8Rows(result);
      return { results: rows, success: true, meta: { changes: 0, last_row_id: 0 } };
    } catch (error) {
      throw describePgError(error, this.text);
    }
  }

  /** D1: `{ results, meta: { changes } }` — INSERT/UPDATE/DELETE ke baad changes padha jata hai. */
  async run(): Promise<D1Result> {
    try {
      return toD1Result(await this.sql.query(this.toSql(), this.params));
    } catch (error) {
      throw describePgError(error, this.text);
    }
  }
}

export class PgDatabase {
  constructor(private readonly sql: NeonLike) {}

  prepare(query: string): PgStatement {
    return new PgStatement(this.sql, query);
  }

  /**
   * D1 batch = ek transaction. Neon HTTP driver non-interactive transaction
   * deta hai, isliye saari queries ek saath jaati hain (sab ya kuch bhi nahi).
   */
  async batch(statements: PgStatement[]): Promise<D1Result[]> {
    try {
      const results = await this.sql.transaction((txn) =>
        statements.map((statement) => txn.query(statement.toSql(), statement.parameters))
      );
      return results.map(toD1Result);
    } catch (error) {
      throw describePgError(
        error,
        statements.map((statement) => statement.text).join('; ').slice(0, 400)
      );
    }
  }
}

/** Connection string se reusable adapter (driver globalThis par cached hai)। */
export function createPgDatabase(connectionString: string): PgDatabase {
  return new PgDatabase(getSql(connectionString));
}
