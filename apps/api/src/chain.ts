import { createPublicClient, http, webSocket } from "viem";
import { base } from "viem/chains";
import { config } from "./config.js";

export const publicClient = createPublicClient({
  chain: base,
  transport: http(config.baseRpcUrl, { batch: true, retryCount: 3 }),
});

export const wsClient = config.baseWsUrl
  ? createPublicClient({ chain: base, transport: webSocket(config.baseWsUrl) })
  : null;

export const AVANTIS = {
  Trading: "0x44914408af82bC9983bbb330e3578E1105e11d4e",
  TradingStorage: "0x8a311D7048c35985aa31C131B9A13e03a5f7422d",
  PairStorage: "0x5db3772136e5557EFE028Db05EE95C84D76faEC4",
  PairInfos: "0x81F22d0Cc22977c91bEfE648C9fddf1f2bd977e5",
  PriceAggregator: "0x64e2625621970F8cfA17B294670d61CB883dA511",
  USDC: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
} as const;
