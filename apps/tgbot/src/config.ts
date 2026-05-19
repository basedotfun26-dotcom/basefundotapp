import "dotenv/config";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const config = {
  botToken: req("TELEGRAM_BOT_TOKEN"),
  chatId: req("TELEGRAM_CHAT_ID"),
  topicId: Number(process.env.TELEGRAM_TOPIC_ID ?? "0"),
  databaseUrl: req("DATABASE_URL"),
  siteUrl: process.env.SITE_URL ?? "https://basefun.app",
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS ?? 10_000),
  logLevel: process.env.LOG_LEVEL ?? "info",
};
