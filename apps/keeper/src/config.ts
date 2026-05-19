import "dotenv/config";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

export const config = {
  keeperPrivateKey: req("KEEPER_PRIVATE_KEY") as `0x${string}`,
  // LT registry source — keeper reads LT list and LTDeployed events from here.
  ltFactoryAddress: req("LT_FACTORY_ADDRESS") as `0x${string}`,
  // FactoryV2 — the entrypoint for migrateToUniV2 once a curve graduates.
  // Optional so the keeper can run in LT-only mode for backfill/recovery.
  factoryAddress: (process.env.FACTORY_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  // Block at which LTFactory was deployed. Used only on a cold boot (no rows in
  // KeeperCursor) so the first scan picks up any LT created before the keeper booted.
  ltFactoryStartBlock: BigInt(process.env.LT_FACTORY_START_BLOCK ?? "0"),
  // Same Postgres the api/indexer uses — the keeper reads the Token table to
  // find which curves to watch for graduation.
  databaseUrl: process.env.DATABASE_URL ?? "",
  rpcUrl: process.env.BASE_RPC_URL ?? "https://mainnet.base.org",
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS ?? 15_000),
  logLevel: process.env.LOG_LEVEL ?? "info",
  healthFloorPct: Number(process.env.HEALTH_FLOOR_PCT ?? 90),
};

export const AVANTIS = {
  Trading: "0x44914408af82bC9983bbb330e3578E1105e11d4e",
  TradingStorage: "0x8a311D7048c35985aa31C131B9A13e03a5f7422d",
  PairInfos: "0x81F22d0Cc22977c91bEfE648C9fddf1f2bd977e5",
  USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
} as const;
