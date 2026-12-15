#!/usr/bin/env tsx
/**
 * Postgres migration runner for the Multiventures product.
 *
 * Applies db_migrations_postgres/*.sql in filename order against DATABASE_URL
 * (its own `pragnya` database). Idempotent via the `_migrations` ledger table
 * created by 0001_schema.sql: every applied file is recorded, and re-runs skip
 * recorded names. Each file runs in a single transaction, so a failed file
 * applies nothing and a retry is safe.
 *
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts            # apply pending
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts --status   # list files + applied flags
 *   DATABASE_URL=postgresql://... npx tsx scripts/migrate-postgres.ts --check    # in-memory Postgres par validate (DB untouched)
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';

const DIR = join(process.cwd(), 'db_migrations_postgres');
const LEDGER = '_migrations';

function loadFiles(): { name: string; sql: string }[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(DIR, name), 'utf8') }));
}

/**
 * SQL file ko single statements me todta hai. Neon HTTP driver ek prepared
 * statement me multiple commands nahi leta ("cannot insert multiple commands
 * into a prepared statement"), isliye har statement alag bhejna padta hai.
 * String literals ('...' / "..."), line/block comments aur dollar-quoted
 * strings ke andar ke semicolons ko separator nahi mana jata.
 */
export function splitStatements(sqlText: string): string[] {
  const statements: string[] = [];
  let current = '';
  let i = 0;
  let quote: "'" | '"' | null = null;
  let dollarTag: string | null = null;
  let lineComment = false;
  let blockComment = false;

  const push = () => {
    const trimmed = current.trim();
    // Sirf comments/whitespace wala hissa skip karo.
    const withoutComments = trimmed
      .replace(/--[^\n]*/g, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .trim();
    if (withoutComments.length > 0) statements.push(trimmed);
    current = '';
  };

  while (i < sqlText.length) {
    const ch = sqlText[i];
    const next = sqlText[i + 1] ?? '';

    if (lineComment) {
      current += ch;
      if (ch === '\n') lineComment = false;
      i += 1;
      continue;
    }
    if (blockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += next;
        i += 2;
        blockComment = false;
        continue;
      }
      i += 1;
      continue;
    }
    if (dollarTag) {
      if (sqlText.startsWith(dollarTag, i)) {
        current += dollarTag;
        i += dollarTag.length;
        dollarTag = null;
        continue;
      }
      current += ch;
      i += 1;
      continue;
    }
    if (quote) {
      current += ch;
      if (ch === quote) {
        if (next === quote) {
          current += next;
          i += 2;
          continue;
        }
        quote = null;
      }
      i += 1;
      continue;
    }

    if (ch === '-' && next === '-') {
      lineComment = true;
      current += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      blockComment = true;
      current += ch;
      i += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      current += ch;
      i += 1;
      continue;
    }
    if (ch === '$') {
      const match = /^\$[A-Za-z_][A-Za-z0-9_]*\$|^\$\$/.exec(sqlText.slice(i));
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        i += dollarTag.length;
        continue;
      }
    }
    if (ch === ';') {
      push();
      i += 1;
      continue;
    }
    current += ch;
    i += 1;
  }
  push();
  return statements;
}

async function appliedNames(url: string): Promise<Set<string>> {
  try {
    const sql = neon(url, { fullResults: true }) as any;
    // fullResults driver { rows, rowCount } object deta hai — array nahi.
    const result: any = await sql.query(`SELECT name FROM ${LEDGER}`);
    const rows: any[] = Array.isArray(result?.rows) ? result.rows : Array.isArray(result) ? result : [];
    return new Set(rows.map((r: any) => String(r.name)));
  } catch {
    return new Set();
  }
}

async function main(): Promise<number> {
  const mode = process.argv[2] || 'apply';
  const files = loadFiles();

  if (mode === '--check') {
    // In-memory Postgres (PGlite) par saari files apply karke validate karta
    // hai — asal database ko bilkul nahi chhuta. PGlite devDependency me hai,
    // isliye ye mode CI/dev me chalta hai.
    let PGliteCtor: any;
    try {
      PGliteCtor = ((await import('@electric-sql/pglite')) as any).PGlite;
    } catch {
      console.error('--check ke liye @electric-sql/pglite chahiye (devDependency install karein)');
      return 1;
    }
    const pglite = new PGliteCtor();
    try {
      for (const file of files) await pglite.exec(file.sql);
      console.log(`check ok: ${files.length} files`);
    } catch (error: any) {
      console.error('check failed:', error?.message || error);
      return 1;
    }
    return 0;
  }

  const url = process.env.DATABASE_URL || '';
  if (!url) {
    console.error('DATABASE_URL is not set');
    return 1;
  }
  const done = await appliedNames(url);

  if (mode === '--status') {
    for (const f of files) console.log(`${done.has(f.name) ? 'applied ' : 'pending '} ${f.name}`);
    return 0;
  }

  let applied = 0;
  for (const file of files) {
    if (done.has(file.name)) continue;
    const sql = neon(url, { fullResults: true }) as any;
    const statements = splitStatements(file.sql);
    try {
      await sql.transaction((txn: any) => [
        ...statements.map((statement) => txn.query(statement)),
        txn.query(
          `INSERT INTO ${LEDGER} (name) VALUES ($1) ON CONFLICT (name) DO NOTHING`,
          [file.name]
        ),
      ]);
      console.log(`applied ${file.name}`);
      applied += 1;
    } catch (error: any) {
      console.error(`failed ${file.name}: ${error?.message || error}`);
      return 1;
    }
  }
  console.log(applied === 0 ? 'already up to date' : `applied ${applied} file(s)`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
