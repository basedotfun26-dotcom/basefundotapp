"use client";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { api, formatPct, formatPrice, type Market } from "@/lib/api";
import { MarketIcon } from "./MarketIcon";
import { pinCoinFirst } from "@/lib/pinned";

const CATS: { key: Market["category"] | "all"; label: string }[] = [
  { key: "all", label: "ALL" },
  { key: "crypto", label: "CRYPTO" },
  { key: "forex", label: "FX" },
  { key: "commodities", label: "COMMS" },
  { key: "indices", label: "INDICES" },
  { key: "stocks", label: "STOCKS" },
];

export function MarketsSidebar() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();

  // External toggle hook used by the top nav button on mobile.
  useEffect(() => {
    const handler = () => setDrawerOpen((s) => !s);
    window.addEventListener("toggle-markets-drawer", handler);
    return () => window.removeEventListener("toggle-markets-drawer", handler);
  }, []);
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  // Token detail pages own their own layout; hide the markets sidebar there.
  if (pathname?.startsWith("/t/")) return null;

  return (
    <>
      {/* Desktop / tablet (md+): always-visible sidebar */}
      <aside className="hidden md:flex flex-col w-[200px] lg:w-[240px] shrink-0 border-r border-line bg-ink-100/70 backdrop-blur-sm h-[calc(100vh-64px-36px)] sticky top-[100px]">
        <Body />
      </aside>

      {/* Mobile drawer */}
      <div
        className={`md:hidden fixed inset-0 z-40 transition-opacity duration-200 ${drawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onClick={() => setDrawerOpen(false)}
      >
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
        <aside
          className={`absolute left-0 top-0 bottom-0 w-[80%] max-w-[300px] bg-ink-100 border-r border-line shadow-2xl transition-transform duration-200 ${drawerOpen ? "translate-x-0" : "-translate-x-full"} flex flex-col`}
          onClick={(e) => e.stopPropagation()}
        >
          <Body />
        </aside>
      </div>
    </>
  );
}

function Body() {
  const { data, isLoading } = useQuery({
    queryKey: ["markets"],
    queryFn: () => api.markets(),
    refetchInterval: 30_000,
  });
  const [filter, setFilter] = useState<Market["category"] | "all">("all");
  const [query, setQuery] = useState("");

  const markets = useMemo(() => {
    const all = data?.markets ?? [];
    let m = all;
    if (filter !== "all") m = m.filter((x) => x.category === filter);
    if (query) {
      const q = query.toLowerCase();
      m = m.filter((x) => x.base.toLowerCase().includes(q) || x.display.toLowerCase().includes(q));
    }
    // Pin $COIN (Coinbase) at the very top of every tab — even when the user is on a
    // non-stocks tab. The query filter still applies (typing "btc" hides COIN).
    if (!query) {
      const coin = all.find((x) => x.base === "COIN" && x.category === "stocks");
      if (coin && !m.some((x) => x.base === "COIN")) m = [coin, ...m];
      else m = pinCoinFirst(m);
    } else {
      m = pinCoinFirst(m);
    }
    return m;
  }, [data, filter, query]);

  return (
    <>
      <div className="px-4 py-3 border-b border-line flex items-center justify-between">
        <span className="label">Markets</span>
        <span className="text-[10px] text-muted font-mono num">{markets.length}</span>
      </div>

      <div className="px-3 py-2 border-b border-line">
        <div className="relative">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="input py-1.5 text-xs pl-7"
          />
          <svg className="absolute left-2 top-1/2 -translate-y-1/2 text-muted" width="12" height="12" viewBox="0 0 24 24" fill="none">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      <div className="px-2 py-2 border-b border-line overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {CATS.map((c) => (
            <button
              key={c.key}
              onClick={() => setFilter(c.key)}
              className={`text-[9px] font-mono px-2 py-1 rounded transition-colors tracking-wider ${
                filter === c.key ? "bg-base-500/15 text-base-300 border border-base-500/40" : "text-muted hover:text-white"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="h-10 skeleton rounded" />
            ))}
          </div>
        ) : (
          markets.map((m) => (
            // Markets in the sidebar are read-only price tickers — clicking goes nowhere
            // by design. (Previously we linked out to Avantis; that confused users who
            // expected to land on a basefun token page.)
            <div
              key={m.index}
              className="grid grid-cols-[auto,1fr,auto] items-center gap-2.5 px-3 py-2 border-b border-line/60"
            >
              <MarketIcon m={m} size={26} />
              <div className="min-w-0">
                <div className="text-[12px] font-semibold truncate">{m.base}</div>
                <div className={`text-[10px] font-mono ${m.change24h !== null && m.change24h >= 0 ? "text-success" : "text-danger"}`}>
                  {formatPct(m.change24h)}
                </div>
              </div>
              <div className="text-[11px] font-mono text-soft num text-right">{formatPrice(m.price)}</div>
            </div>
          ))
        )}
      </div>
    </>
  );
}
