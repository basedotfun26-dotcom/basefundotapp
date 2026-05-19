import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { config } from "./config.js";

export const account = privateKeyToAccount(config.keeperPrivateKey);

export const publicClient = createPublicClient({
  chain: base,
  transport: http(config.rpcUrl, { retryCount: 3 }),
});

export const walletClient = createWalletClient({
  account,
  chain: base,
  transport: http(config.rpcUrl, { retryCount: 3 }),
});
