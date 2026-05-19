import { API_URL } from "./config";

export type CandleInterval =
  | "1m" | "5m" | "15m" | "30m" | "1h"
  | "1d" | "4d" | "1w" | "30d" | "1mo";

export const CANDLE_INTERVALS: { value: CandleInterval; label: string }[] = [
  { value: "1m",  label: "1m" },
  { value: "5m",  label: "5m" },
  { value: "15m", label: "15m" },
  { value: "30m", label: "30m" },
  { value: "1h",  label: "1H" },
  { value: "1d",  label: "1D" },
  { value: "4d",  label: "4D" },
  { value: "1w",  label: "1W" },
  { value: "30d", label: "30D" },
  { value: "1mo", label: "1M" },
];

export type ApiToken = {
  id: string;
  address: `0x${string}`;
  curveAddress: `0x${string}`;
  creator: `0x${string}`;
  name: string;
  symbol: string;
  imageURI: string;
  description: string;
  socials: string;
  socialX: string | null;
  socialTelegram: string | null;
  socialWebsite: string | null;
  socialGithub: string | null;
  socialGitbook: string | null;
  pairIndex: number;
  leverage: number;
  buyLong: boolean;
  createdAt: string;
  graduated: boolean;
  verified?: string; // "pending" | "verified" | "failed"
  reserveUSDC: string;
  spotPriceUSDC: string;
  tokensSoldFromCurve: string;
  liveReserveUSDC?: string;
  liveSpotPriceUSDC?: string;
  liveMarketCapUSDC?: string;
};

export type ApiTrade = {
  id: string;
  txHash: string;
  side: "BUY" | "SELL";
  trader: `0x${string}`;
  usdcAmount: string;
  tokenAmount: string;
  reserveAfter: string;
  blockNumber: number;
  blockTime: string;
};

export type Market = {
  index: number;
  symbol: string;
  display: string;
  base: string;
  category: "crypto" | "forex" | "commodities" | "indices" | "stocks";
  price: number | null;
  change24h: number | null;
};

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store", ...init });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`API ${res.status}: ${path}${text ? ` — ${text.slice(0, 200)}` : ""}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  tokens: (params: { limit?: number; graduated?: boolean; sort?: "new" | "reserve" | "volume"; search?: string } = {}) => {
    const q = new URLSearchParams();
    if (params.limit) q.set("limit", String(params.limit));
    if (params.graduated !== undefined) q.set("graduated", String(params.graduated));
    if (params.sort) q.set("sort", params.sort);
    if (params.search) q.set("search", params.search);
    return http<{ tokens: ApiToken[]; nextCursor: string | null }>(`/tokens?${q.toString()}`);
  },
  token: (address: string) => http<ApiToken>(`/tokens/${address}`),
  trades: (address: string, limit = 50) =>
    http<{ trades: ApiTrade[] }>(`/tokens/${address}/trades?limit=${limit}`),
  candles: (
    address: string,
    interval: CandleInterval = "5m",
    series: "price" | "mcap" = "price",
  ) =>
    http<{
      candles: { time: number; open: string; high: string; low: string; close: string; volume: string }[];
      series: "price" | "mcap";
      interval: CandleInterval;
    }>(`/tokens/${address}/candles?interval=${interval}&series=${series}`),
  holders: (address: string, limit = 100) =>
    http<{ holders: { address: string; balance: string; percent: number }[]; circulatingSupply: string }>(
      `/tokens/${address}/holders?limit=${limit}`,
    ),
  earnings: (address: string) =>
    http<{
      creatorFeeRecipient: string;
      totalVolumeUSDC: string;
      creatorEarnedUSDC: string;
      tradeCount: number;
    }>(`/tokens/${address}/earnings`),
  positions: (wallet: string) =>
    http<{
      positions: {
        address: string;
        symbol: string;
        name: string;
        imageURI: string;
        leverage: number;
        buyLong: boolean;
        graduated: boolean;
        balance: string;
        spotPriceUSDC: string;
        valueUSDC: string;
      }[];
    }>(`/positions/${wallet}`),
  stats: () => http<{ tokens: number; graduated: number }>(`/stats`),
  markets: () => http<{ markets: Market[] }>(`/markets`),
  updateSocials: (address: string, body: Record<string, string | null>) =>
    http<ApiToken>(`/tokens/${address}/socials`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  uploadImage: async (file: Blob, uploader?: string): Promise<{ id: string; url: string }> => {
    const res = await fetch(`${API_URL}/upload`, {
      method: "POST",
      headers: {
        "content-type": file.type || "application/octet-stream",
        ...(uploader ? { "x-uploader": uploader } : {}),
      },
      body: file,
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`upload failed ${res.status}: ${t}`);
    }
    return res.json();
  },
};

/** Compact USDC formatter for table cells: $3.5K, $1.2M, $999 */
export function formatUSDCCompact(v: string | bigint | undefined): string {
  if (v === undefined) return "—";
  const n = typeof v === "bigint" ? v : BigInt(v || "0");
  const dollars = Number(n) / 1_000_000;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(2)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}K`;
  if (dollars >= 1) return `$${dollars.toFixed(2)}`;
  return `$${dollars.toFixed(4)}`;
}

export function formatUSDC(v: string | bigint, digits = 2): string {
  const n = typeof v === "bigint" ? v : BigInt(v || "0");
  const whole = n / 1_000_000n;
  const frac = (n % 1_000_000n).toString().padStart(6, "0").slice(0, digits);
  return digits ? `${whole}.${frac}` : whole.toString();
}

export function formatTokens(v: string | bigint, digits = 2): string {
  const n = typeof v === "bigint" ? v : BigInt(v || "0");
  const D = 10n ** 18n;
  const whole = n / D;
  const frac = (n % D).toString().padStart(18, "0").slice(0, digits);
  return digits ? `${whole}.${frac}` : whole.toString();
}

export function shortAddr(a: string): string {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

/** Return a token's imageURI only if it's a safe scheme (http(s) or our own
 * /api/img path). Defends against malicious creators setting
 * `imageURI = "javascript:..."` or `"data:text/html,..."` directly via the
 * contract bypassing the upload flow. */
export function safeImageURI(uri: string | null | undefined): string | null {
  if (!uri) return null;
  const trimmed = uri.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/img/")) return trimmed;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) return trimmed;
  // Allow data:image/* but nothing else (data:text/html is the XSS vector).
  if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(trimmed)) return trimmed;
  return null;
}

export function formatPrice(p: number | null): string {
  if (p === null || p === undefined) return "—";
  if (p >= 1000) return `$${p.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  if (p >= 1) return `$${p.toFixed(3)}`;
  if (p >= 0.01) return `$${p.toFixed(4)}`;
  return `$${p.toPrecision(3)}`;
}

export function formatPct(p: number | null): string {
  if (p === null || p === undefined) return "—";
  const sign = p >= 0 ? "+" : "";
  return `${sign}${p.toFixed(2)}%`;
}
