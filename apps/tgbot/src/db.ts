import pg from "pg";
import { config } from "./config.js";
import { log } from "./logger.js";

const { Pool } = pg;

export const pool = new Pool({ connectionString: config.databaseUrl });

/** Create the TgBotCursor table on boot. Idempotent — safe across restarts.
 * We use raw SQL (not Prisma) because the bot is a standalone service and
 * doesn't ship a Prisma client. Schema is owned exclusively by the bot. */
export async function ensureSchema(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "TgBotCursor" (
      "id" TEXT PRIMARY KEY,
      "lastTokenId" TEXT,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS "TgBotSent" (
      "tokenAddress" TEXT PRIMARY KEY,
      "messageId" BIGINT,
      "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  log.info("tgbot schema ensured");
}

export type TokenRow = {
  id: string;
  address: string;
  symbol: string;
  name: string;
  imageURI: string | null;
  description: string;
  socialX: string | null;
  socialTelegram: string | null;
  socialWebsite: string | null;
  socialGithub: string | null;
  socialGitbook: string | null;
  pairIndex: number;
  leverage: number;
  buyLong: boolean;
  createdAt: Date;
};

/** Returns tokens we haven't announced yet, ordered oldest first. */
export async function findUnsentTokens(limit = 25): Promise<TokenRow[]> {
  const { rows } = await pool.query<TokenRow>(
    `SELECT t.id, t.address, t.symbol, t.name, t."imageURI",
            t.description, t."socialX", t."socialTelegram",
            t."socialWebsite", t."socialGithub", t."socialGitbook",
            t."pairIndex", t.leverage, t."buyLong", t."createdAt"
       FROM "Token" t
       LEFT JOIN "TgBotSent" s ON s."tokenAddress" = t.address
      WHERE s."tokenAddress" IS NULL
      ORDER BY t."createdAt" ASC
      LIMIT $1`,
    [limit],
  );
  return rows;
}

export async function markSent(tokenAddress: string, messageId: number | null): Promise<void> {
  await pool.query(
    `INSERT INTO "TgBotSent" ("tokenAddress", "messageId", "sentAt")
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT ("tokenAddress") DO UPDATE
       SET "messageId" = EXCLUDED."messageId",
           "sentAt" = CURRENT_TIMESTAMP`,
    [tokenAddress, messageId],
  );
}
