// Prisma client for the keeper. Uses the project's shared Postgres but only writes
// to Keeper* tables — see prisma/schema.prisma. Required env: DATABASE_URL.
//
// We share the database with the api/web service, which means we can't use
// `prisma db push` to materialize our schema — it would try to drop the api's
// tables (Token, Image, IndexerCursor, …) that aren't in our Prisma model. So
// we run idempotent CREATE TABLE IF NOT EXISTS statements at boot instead.
import { PrismaClient } from "../node_modules/.prisma/keeper-client/index.js";
import { log } from "./logger.js";

export const prisma = new PrismaClient({
  log: ["warn", "error"],
});

/** Create Keeper* tables if they don't exist. Safe to call repeatedly. */
export async function ensureKeeperSchema(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "KeeperLT" (
      "address" TEXT PRIMARY KEY,
      "pairIndex" INTEGER NOT NULL,
      "leverage" TEXT NOT NULL,
      "buyLong" BOOLEAN NOT NULL,
      "lastProcessedBlock" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "KeeperPendingMint" (
      "txHash" TEXT PRIMARY KEY,
      "ltAddress" TEXT NOT NULL,
      "usdc" TEXT NOT NULL,
      "blockNumber" TEXT NOT NULL,
      "status" TEXT NOT NULL DEFAULT 'pending',
      "attempts" INTEGER NOT NULL DEFAULT 0,
      "lastError" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await prisma.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "KeeperPendingMint_ltAddress_status_idx"
      ON "KeeperPendingMint"("ltAddress", "status")
  `);
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "KeeperCursor" (
      "id" TEXT PRIMARY KEY,
      "lastFactoryBlock" TEXT NOT NULL,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  // Verify the tables actually landed — Prisma can swallow DDL failures silently
  // when the migration cache thinks the schema is "in sync".
  const rows = (await prisma.$queryRawUnsafe<{ name: string }[]>(
    `SELECT table_name AS name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'Keeper%'`,
  )) as unknown as { name: string }[];
  const names = new Set(rows.map((r) => r.name));
  const required = ["KeeperLT", "KeeperPendingMint", "KeeperCursor"];
  const missing = required.filter((t) => !names.has(t));
  if (missing.length > 0) {
    throw new Error(`keeper schema ensure failed; missing tables: ${missing.join(", ")}`);
  }
  log.info({ tables: required }, "keeper schema ensured");
}
