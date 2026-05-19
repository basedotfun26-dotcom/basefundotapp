// Resolve API base URL with a safety net.
// Accept: absolute URLs (https://…), or paths starting with a single "/" (e.g. "/api").
// Anything else (empty, "//api" mangled by MSYS, etc.) falls back to "/api".
function resolveApiUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_URL || "").trim();
  if (!raw) return "/api";
  if (raw.startsWith("http://") || raw.startsWith("https://")) return raw.replace(/\/$/, "");
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/api";
}
export const API_URL = resolveApiUrl();
export const FACTORY_ADDRESS =
  (process.env.NEXT_PUBLIC_FACTORY_ADDRESS as `0x${string}`) ||
  "0x0000000000000000000000000000000000000000";
export const LT_FACTORY_ADDRESS =
  (process.env.NEXT_PUBLIC_LT_FACTORY_ADDRESS as `0x${string}`) ||
  "0x0000000000000000000000000000000000000000";
export const BASE_RPC_URL =
  process.env.NEXT_PUBLIC_BASE_RPC_URL || "https://mainnet.base.org";
export const WC_PROJECT_ID = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "";

export const LEVERAGES = [
  { value: 2, label: "2x" },
  { value: 3, label: "3x" },
  { value: 5, label: "5x" },
] as const;

export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as `0x${string}`;
// Uniswap V2 Router on Base mainnet (used for swaps post-graduation).
export const UNI_V2_ROUTER = "0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24" as `0x${string}`;

export const MAX_IMAGE_BYTES = 512 * 1024;
