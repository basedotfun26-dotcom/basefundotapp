import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? "0.0.0.0",
  databaseUrl: process.env.DATABASE_URL ?? "",
  baseRpcUrl: process.env.BASE_RPC_URL ?? "https://mainnet.base.org",
  baseWsUrl: process.env.BASE_WS_URL ?? "wss://base.publicnode.com",
  factoryAddress: (process.env.FACTORY_ADDRESS ?? "0x0000000000000000000000000000000000000000") as `0x${string}`,
  startBlock: BigInt(process.env.START_BLOCK ?? "0"),
  corsOrigin: process.env.CORS_ORIGIN ?? "*",
  serveWeb: process.env.SERVE_WEB === "true",
  webDir: process.env.WEB_DIR ?? "../web/.next",
  webPublicDir: process.env.WEB_PUBLIC_DIR ?? "../web/public",
};

if (!config.databaseUrl) {
  console.warn("[basefun-api] DATABASE_URL not set; DB calls will fail.");
}
