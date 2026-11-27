import "server-only";
import path from "node:path";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { ensureSeeded } from "./seed";

export type DB = PgliteDatabase<typeof schema>;
/** Transaction handle — same query API as DB. */
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
export type DBorTx = DB | Tx;

const g = globalThis as unknown as { __indyDb?: Promise<DB> };

/**
 * Neon when DATABASE_URL is set (production), otherwise an embedded PGlite
 * database in ./.data/pglite that migrates and seeds itself (local dev / tests).
 */
export function getDb(): Promise<DB> {
  if (!g.__indyDb) {
    g.__indyDb = init().catch((err) => {
      g.__indyDb = undefined;
      throw err;
    });
  }
  return g.__indyDb;
}

async function init(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const pool = new Pool({ connectionString: url });
    return drizzle({ client: pool, schema }) as unknown as DB;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  if (!dir.startsWith("memory://")) {
    const fs = await import("node:fs");
    fs.mkdirSync(path.dirname(dir), { recursive: true });
  }
  const client = new PGlite(dir);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  await ensureSeeded(db);
  return db;
}
