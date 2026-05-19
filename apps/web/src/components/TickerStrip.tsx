"use client";
import { useQuery } from "@tanstack/react-query";
import { api, formatPct, formatPrice } from "@/lib/api";
import { MarketIcon } from "./MarketIcon";

export function TickerStrip() {
  const { data } = useQuery({
    queryKey: ["markets-ticker"],
    queryFn: () => api.markets(),
    refetchInterval: 30_000,
  });
  // Show items from every category that have a price. Order: crypto first, then forex,
  // commodities, indices, stocks (so the strip is recognisable and visually grouped).
  const items = [...(data?.markets ?? [])]
    .filter((m) => m.price !== null)
    .sort((a, b) => CAT_ORDER[a.category] - CAT_ORDER[b.category]);

  if (items.length === 0) {
    return (
      <div className="h-10 border-y border-line bg-ink-100 overflow-hidden">
        <div className="h-full flex items-center px-4 text-[11px] text-muted">Loading markets…</div>
      </div>
    );
  }
  // duplicate for seamless marquee
  const seq = [...items, ...items];
  return (
    <div className="h-10 border-y border-line bg-ink-100 overflow-hidden relative group">
      <div className="absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-ink-100 to-transparent z-10 pointer-events-none" />
      <div className="absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-ink-100 to-transparent z-10 pointer-events-none" />
      <div
        className="flex h-full items-center gap-7 whitespace-nowrap animate-marquee group-hover:[animation-play-state:paused] motion-reduce:animate-none"
        style={{ width: "max-content" }}
      >
        {seq.map((m, i) => (
          <div key={`${m.index}-${i}`} className="flex items-center gap-2 text-[12px] font-mono">
            <MarketIcon m={m} size={16} />
            <span className="text-soft">{m.base}</span>
            <span className="text-white num">{formatPrice(m.price)}</span>
            <span
              className={`num ${m.change24h !== null && m.change24h >= 0 ? "text-success" : "text-danger"}`}
            >
              {formatPct(m.change24h)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

const CAT_ORDER: Record<string, number> = {
  crypto: 0,
  forex: 1,
  commodities: 2,
  indices: 3,
  stocks: 4,
};
