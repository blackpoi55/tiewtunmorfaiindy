/**
 * Run once against Neon (production): applies migrations and seeds the menu + admin account.
 *   DATABASE_URL=postgres://... npm run db:setup
 */
import "dotenv/config";
import path from "node:path";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import * as schema from "../src/db/schema";
import { ensureSeeded } from "../src/db/seed";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await ensureSeeded(db as any);
  await pool.end();
  console.log("Database ready.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
