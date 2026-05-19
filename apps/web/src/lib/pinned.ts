import type { Market } from "./api";

/**
 * Pin the Coinbase Global Inc stock ($COIN) at the top of any markets list.
 *
 * Rationale: basefun runs on Base (Coinbase L2) and the project visually leans on the
 * Coinbase brand. Surfacing $COIN first across every category tab + the search results
 * + the create-token market picker gives users a one-tap entry to the equity that best
 * represents the underlying business.
 *
 * The function is a no-op when COIN isn't present in the input (e.g. server didn't
 * return stocks yet, or the user filtered to a non-stocks tab).
 */
export function pinCoinFirst(list: Market[]): Market[] {
  const i = list.findIndex((m) => m.base === "COIN" && m.category === "stocks");
  if (i <= 0) return list; // either absent or already first
  const head = list[i];
  return [head, ...list.slice(0, i), ...list.slice(i + 1)];
}
