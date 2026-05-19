// Pyth Hermes Base feed IDs for the markets Avantis supports.
// Returns a fresh price update payload that can be passed as `priceUpdateData` to Avantis.
export const PYTH_FEED_IDS: Record<number, string> = {
  // BTC/USD
  0: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
  // ETH/USD
  1: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
  // SOL/USD
  2: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
};

const HERMES = "https://hermes.pyth.network";

export async function fetchPythUpdate(pairIndex: number): Promise<`0x${string}`[]> {
  const id = PYTH_FEED_IDS[pairIndex];
  if (!id) return [];
  try {
    const url = `${HERMES}/v2/updates/price/latest?ids%5B%5D=${id}&encoding=hex&parsed=false`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const json = (await res.json()) as { binary: { data: string[] } };
    return json.binary.data.map((s) => (s.startsWith("0x") ? s : `0x${s}`) as `0x${string}`);
  } catch {
    return [];
  }
}
