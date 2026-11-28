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

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL is not set. Add your Neon connection string in Vercel → Settings → Environment Variables, then redeploy.");
  }
}

async function init(): Promise<DB> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-serverless");
    const pool = new Pool({ connectionString: url });
    const db = drizzle({ client: pool, schema }) as unknown as DB;
    if (process.env.SKIP_AUTO_MIGRATE !== "1") {
      // first request after a deploy creates/updates the tables and seeds the menu (idempotent)
      const { migrate } = await import("drizzle-orm/neon-serverless/migrator");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await migrate(db as any, { migrationsFolder: path.join(process.cwd(), "drizzle") });
      await ensureSeeded(db);
    }
    return db;
  }
  // serverless hosts have a read-only filesystem, so the embedded dev database can't run there
  if (process.env.VERCEL) throw new DatabaseNotConfiguredError();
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
