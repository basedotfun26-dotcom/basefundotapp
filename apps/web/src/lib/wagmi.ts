import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { base } from "wagmi/chains";
import { http } from "viem";
import { BASE_RPC_URL, WC_PROJECT_ID } from "./config";

export const wagmiConfig = getDefaultConfig({
  appName: "basefun",
  // RainbowKit v2 uses Reown (WalletConnect v2) under the hood. Set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID.
  projectId: WC_PROJECT_ID || "basefun-dev",
  chains: [base],
  transports: { [base.id]: http(BASE_RPC_URL) },
  ssr: true,
});
