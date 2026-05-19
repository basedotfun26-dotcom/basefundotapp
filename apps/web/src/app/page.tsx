"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api, formatUSDC, formatUSDCCompact, formatPct, safeImageURI, type ApiToken, type Market } from "@/lib/api";
import { Hero } from "@/components/Hero";
import { MarketIcon } from "@/components/MarketIcon";

type Tab = "trending" | "new" | "graduated";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeInner />
    </Suspense>
  );
}

function HomeInner() {
  const sp = useSearchParams();
  const q = sp.get("q") ?? "";
  const [tab, setTab] = useState<Tab>("trending");
  const [marketFilter, setMarketFilter] = useState<"all" | "crypto" | "forex" | "commodities" | "indices" | "stocks">("all");
  const [leverageFilter, setLeverageFilter] = useState<"all" | "2" | "3" | "5">("all");
  const [directionFilter, setDirectionFilter] = useState<"all" | "long" | "short">("all");

  const { data, isLoading } = useQuery({
    queryKey: ["tokens", tab, q],
    queryFn: () => api.tokens({
      limit: 80,
      sort: tab === "new" ? "new" : "reserve",
      graduated: tab === "graduated" ? true : undefined,
      search: q || undefined,
    }),
    refetchInterval: 5_000,
  });
  const { data: marketsResp } = useQuery({
    queryKey: ["markets-cat"],
    queryFn: () => api.markets(),
    refetchInterval: 60_000,
  });
  const marketByIndex = useMemo(() => new Map((marketsResp?.markets ?? []).map((m) => [m.index, m])), [marketsResp]);

  const filtered = useMemo(() => {
    let list = data?.tokens ?? [];
    if (marketFilter !== "all") list = list.filter((t) => marketByIndex.get(t.pairIndex)?.category === marketFilter);
    if (leverageFilter !== "all") list = list.filter((t) => t.leverage === parseInt(leverageFilter));
    if (directionFilter !== "all") list = list.filter((t) => directionFilter === "long" ? t.buyLong : !t.buyLong);
    return list;
  }, [data, marketFilter, leverageFilter, directionFilter, marketByIndex]);

  return (
    <div className="space-y-5 animate-fadeUp">
      <Hero />

      {/* Tabs */}
      <div className="border-b border-line flex items-end gap-1">
        {(["trending", "new", "graduated"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-3 text-[12px] font-mono uppercase tracking-wider font-semibold transition-colors border-b-2 ${
              tab === t ? "text-white border-base-500" : "text-muted hover:text-soft border-transparent"
            }`}
          >
            {t}
          </button>
        ))}
        <div className="ml-auto pb-2 text-[10px] text-muted font-mono">
          {filtered.length} tokens
        </div>
      </div>

      {/* Filter row */}
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect
          label="MARKET"
          value={marketFilter}
          options={[
            { value: "all", label: "All" },
            { value: "crypto", label: "Crypto" },
            { value: "forex", label: "Forex" },
            { value: "commodities", label: "Commodities" },
            { value: "indices", label: "Indices" },
            { value: "stocks", label: "Stocks" },
          ]}
          onChange={(v) => setMarketFilter(v as typeof marketFilter)}
        />
        <FilterSelect
          label="LEVERAGE"
          value={leverageFilter}
          options={[
            { value: "all", label: "All" },
            { value: "2", label: "2x" },
            { value: "3", label: "3x" },
            { value: "5", label: "5x" },
          ]}
          onChange={(v) => setLeverageFilter(v as typeof leverageFilter)}
        />
        <FilterSelect
          label="DIRECTION"
          value={directionFilter}
          options={[
            { value: "all", label: "All" },
            { value: "long", label: "Long" },
            { value: "short", label: "Short" },
          ]}
          onChange={(v) => setDirectionFilter(v as typeof directionFilter)}
        />
        {q && (
          <span className="chip-base ml-1">
            search: {q}
          </span>
        )}
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] font-mono uppercase tracking-wider text-muted border-b border-line">
                <th className="text-left px-3 sm:px-5 py-3 font-semibold">Altcoin</th>
                <th className="text-left px-2 py-3 font-semibold">Underlying</th>
                <th className="hidden xs:table-cell text-right px-2 py-3 font-semibold">24h</th>
                <th className="hidden md:table-cell text-left px-2 py-3 font-semibold w-[200px]">Progress</th>
                <th className="text-right px-3 sm:px-5 py-3 font-semibold">Mcap</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} />)
                : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 sm:py-16 text-center">
                      <div className="text-muted text-sm">
                        {data?.tokens?.length === 0
                          ? "No tokens yet — be the first to launch."
                          : "No tokens match these filters."}
                      </div>
                      {data?.tokens?.length === 0 && (
                        <Link
                          href="/create"
                          className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-md border border-base-500/50 bg-base-500/10 text-base-300 font-mono text-[12px] uppercase tracking-wider hover:bg-base-500/20 transition-colors"
                        >
                          + Launch token
                        </Link>
                      )}
                    </td>
                  </tr>
                ) : filtered.map((t) => (
                  <TokenRow key={t.address} t={t} market={marketByIndex.get(t.pairIndex)} />
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function FilterSelect({ label, value, options, onChange }: {
  label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void;
}) {
  return (
    <label className="inline-flex items-center bg-ink-200 border border-line2 rounded-md overflow-hidden text-[11px]">
      <span className="px-2.5 py-1.5 text-muted font-mono uppercase tracking-wider border-r border-line2">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-transparent px-2.5 py-1.5 outline-none uppercase text-white"
      >
        {options.map((o) => <option key={o.value} value={o.value} className="bg-ink-300">{o.label}</option>)}
      </select>
    </label>
  );
}

function SkeletonRow() {
  return (
    <tr className="border-b border-line">
      <td className="px-3 sm:px-5 py-3"><div className="flex items-center gap-3"><div className="skeleton w-10 h-10 rounded" /><div className="space-y-1"><div className="skeleton w-24 h-4 rounded" /><div className="skeleton w-12 h-3 rounded" /></div></div></td>
      <td className="px-2"><div className="skeleton w-20 h-5 rounded" /></td>
      <td className="hidden xs:table-cell px-2"><div className="skeleton w-12 h-4 rounded ml-auto" /></td>
      <td className="hidden md:table-cell px-2"><div className="skeleton w-full h-2 rounded" /></td>
      <td className="px-3 sm:px-5"><div className="skeleton w-16 h-4 rounded ml-auto" /></td>
    </tr>
  );
}

function TokenRow({ t, market }: { t: ApiToken; market?: Market }) {
  const reserveRaw = t.liveReserveUSDC ?? t.reserveUSDC;
  const reserveNum = Number(formatUSDC(reserveRaw));
  const pct = Math.min(100, (reserveNum / 10_000) * 100);
  const mc = formatUSDCCompact(t.liveMarketCapUSDC ?? "4000000000"); // $4k initial fallback
  const underlying = market?.display.replace("/USD", "") ?? `#${t.pairIndex}`;
  const dirCls = t.buyLong ? "text-success" : "text-danger";

  return (
    <tr className="border-b border-line/60 hover:bg-white/[0.03] transition-colors group">
      {/* ALTCOIN: square avatar + ticker + name */}
      <td className="px-3 sm:px-5 py-3.5">
        <Link href={`/t/${t.address}`} className="flex items-center gap-3">
          {safeImageURI(t.imageURI) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeImageURI(t.imageURI)!}
              alt=""
              className="w-11 h-11 rounded-md object-cover border border-line2 bg-ink-300"
            />
          ) : (
            <div className="w-11 h-11 rounded-md bg-gradient-to-br from-base-700/40 to-ink-400 border border-line2 flex items-center justify-center font-mono text-[12px] font-semibold text-base-300">
              {t.symbol.slice(0, 3)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[15px] text-white tracking-tight">{t.symbol}</span>
              {t.graduated && <span className="chip-warning">graduated</span>}
            </div>
            <div className="text-[11px] text-muted truncate max-w-[200px]">{t.name}</div>
          </div>
        </Link>
      </td>

      {/* UNDERLYING: icon + base + leverage label */}
      <td className="px-2">
        <div className="flex items-center gap-2">
          {market && <MarketIcon m={market} size={20} />}
          <span className="font-mono text-[12px] text-white">{underlying}</span>
          <span className={`font-mono text-[11px] font-semibold ${dirCls}`}>
            {t.leverage}× {t.buyLong ? "Long" : "Short"}
          </span>
        </div>
      </td>

      {/* 24H CHANGE: underlying market's 24h change */}
      <td className="hidden xs:table-cell px-2 text-right">
        <span
          className={`font-mono text-[13px] font-semibold ${
            market && market.change24h !== null && market.change24h >= 0 ? "text-success" : "text-danger"
          }`}
        >
          {market ? formatPct(market.change24h) : "—"}
        </span>
      </td>

      {/* PROGRESS: thin bar, alt.fun style */}
      <td className="hidden md:table-cell px-2">
        <div className="h-1.5 bg-white/[0.05] rounded-full overflow-hidden w-full">
          <div
            className="h-full bg-grad-base transition-all duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </td>

      {/* MCAP: compact */}
      <td className="px-3 sm:px-5 text-right font-mono text-[13px] font-semibold num text-white">
        {mc}
      </td>
    </tr>
  );
}
