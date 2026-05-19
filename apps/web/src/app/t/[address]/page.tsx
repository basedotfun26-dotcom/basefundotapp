"use client";
import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  api, formatUSDC, formatUSDCCompact, formatTokens, shortAddr, formatPct,
  formatPrice, safeImageURI,
  type Market, type CandleInterval, CANDLE_INTERVALS,
} from "@/lib/api";
import { TradeBox } from "@/components/TradeBox";
import { PriceChart } from "@/components/PriceChart";
import { MarketIcon } from "@/components/MarketIcon";

type ChartTab = "price" | "mcap";
type ActivityTab = "trades" | "holders";

export default function TokenPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = use(params);
  const [chartTab, setChartTab] = useState<ChartTab>("mcap");
  const [chartInterval, setChartInterval] = useState<CandleInterval>("5m");
  const [activityTab, setActivityTab] = useState<ActivityTab>("trades");

  const { data: tok, isLoading } = useQuery({
    queryKey: ["token", address],
    queryFn: () => api.token(address),
    refetchInterval: 4_000,
  });
  const { data: trades } = useQuery({
    queryKey: ["trades", address],
    queryFn: () => api.trades(address),
    refetchInterval: 5_000,
  });
  const { data: candles } = useQuery({
    queryKey: ["candles", address, chartInterval, chartTab],
    queryFn: () => api.candles(address, chartInterval, chartTab),
    refetchInterval: 10_000,
  });
  const { data: holdersResp } = useQuery({
    queryKey: ["holders", address],
    queryFn: () => api.holders(address),
    refetchInterval: 15_000,
    enabled: activityTab === "holders",
  });
  const { data: earnings } = useQuery({
    queryKey: ["earnings", address],
    queryFn: () => api.earnings(address),
    refetchInterval: 15_000,
  });
  const { data: marketsResp } = useQuery({
    queryKey: ["markets"],
    queryFn: () => api.markets(),
    refetchInterval: 60_000,
  });
  const market: Market | undefined = marketsResp?.markets.find((m) => m.index === tok?.pairIndex);

  if (isLoading) return <LoadingState />;
  if (!tok) return <NotFound />;

  const reserveStr = formatUSDC(tok.liveReserveUSDC ?? tok.reserveUSDC);
  const reserveNum = Number(reserveStr);
  const reserveDisplay = formatUSDCCompact(tok.liveReserveUSDC ?? tok.reserveUSDC);
  const pct = Math.min(100, (reserveNum / 10_000) * 100);
  const mcDisplay = formatUSDCCompact(tok.liveMarketCapUSDC ?? "4000000000");

  // 24h delta of underlying market drives the "%" headline next to MC (matches alt.fun).
  const headlineDelta = market?.change24h ?? null;
  const dirCls = tok.buyLong ? "text-success" : "text-danger";
  const underlying = market?.display.replace("/USD", "") ?? `#${tok.pairIndex}`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr,360px] gap-4 animate-fadeUp">
      <div className="space-y-4 min-w-0">
        {/* ============== Header card (alt.fun style) ============== */}
        <div className="panel p-5 sm:p-6">
          <div className="flex items-start gap-4">
            {safeImageURI(tok.imageURI) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={safeImageURI(tok.imageURI)!}
                alt=""
                className="w-16 h-16 rounded-md object-cover border border-line2 bg-ink-300"
              />
            ) : (
              <div className="w-16 h-16 rounded-md bg-gradient-to-br from-base-700/40 to-ink-400 border border-line2 flex items-center justify-center text-base font-mono font-semibold text-base-300">
                {tok.symbol.slice(0, 4)}
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <h1 className="text-2xl font-display font-bold tracking-tight">{tok.symbol}</h1>
                <span className="text-muted text-sm">/</span>
                <span className="flex items-center gap-1.5 text-sm text-soft font-mono">
                  {market && <MarketIcon m={market} size={16} />}
                  {underlying}
                </span>
                <span className={`text-sm font-mono font-semibold ${dirCls}`}>
                  {tok.leverage}× {tok.buyLong ? "Long" : "Short"}
                </span>
              </div>
              <div className="text-[13px] text-muted mt-0.5 flex items-center gap-2 flex-wrap">
                <span>{tok.name}</span>
                {tok.verified === "verified" && (
                  <a
                    href={`https://basescan.org/address/${tok.address}#code`}
                    target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold text-success border border-success/30 bg-success/10 hover:bg-success/15"
                    title="Source code verified on BaseScan"
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                      <path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    VERIFIED
                  </a>
                )}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                By{" "}
                <a
                  className="hover:text-white"
                  href={`https://basescan.org/address/${tok.creator}`}
                  target="_blank" rel="noreferrer"
                >
                  {shortAddr(tok.creator)} ↗
                </a>
              </div>
            </div>

            {/* CA copy + share. Mobile: icons-only so they fit alongside the logo. */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => navigator.clipboard?.writeText(tok.address)}
                className="text-[11px] font-mono bg-ink-200 border border-line2 rounded-md px-2 sm:px-2.5 py-1.5 hover:border-base-500/50 transition-colors"
                title="Copy contract address"
              >
                <span className="hidden sm:inline">CA: </span>
                <span className="text-base-300">{tok.address.slice(0, 4)}…{tok.address.slice(-4)}</span>
                <span className="ml-1 sm:ml-1.5 text-muted">⧉</span>
              </button>
              <button
                onClick={() => navigator.share?.({ url: `https://basefun.app/t/${tok.address}`, title: tok.symbol })
                  .catch(() => navigator.clipboard?.writeText(`https://basefun.app/t/${tok.address}`))}
                className="btn-outline btn-sm font-mono uppercase tracking-wider"
                aria-label="Share"
              >
                <span className="hidden sm:inline">Share </span>↗
              </button>
            </div>
          </div>
        </div>

        {/* ============== Chart card with tabs + curve progress footer ============== */}
        <div className="panel overflow-hidden">
          {/* Tabs row */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4 pb-2 border-b border-line">
            <div className="flex items-center gap-1">
              <ChartTabButton active={chartTab === "price"} onClick={() => setChartTab("price")}>
                PRICE
              </ChartTabButton>
              <ChartTabButton active={chartTab === "mcap"} onClick={() => setChartTab("mcap")}>
                MARKET CAP
              </ChartTabButton>
            </div>
            <span className="flex items-center gap-1.5 text-[10px] font-mono text-success">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-success animate-pulseDot" />
              LIVE
            </span>
          </div>

          {/* Interval selector row */}
          <div className="flex items-center gap-1 overflow-x-auto px-5 py-2 border-b border-line">
            {CANDLE_INTERVALS.map((iv) => (
              <button
                key={iv.value}
                onClick={() => setChartInterval(iv.value)}
                className={`text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-md transition-colors shrink-0 ${
                  chartInterval === iv.value
                    ? "bg-base-500/15 text-base-300 border border-base-500/40"
                    : "text-muted hover:text-soft border border-transparent"
                }`}
              >
                {iv.label}
              </button>
            ))}
          </div>

          {/* Big headline metric (alt.fun style) */}
          <div className="px-5 pt-4">
            <div className="text-[10px] font-mono uppercase tracking-wider text-muted">
              {chartTab === "mcap" ? "Market Cap" : "Token Price"}
            </div>
            <div className="flex items-baseline gap-3 mt-1">
              <div className="text-3xl sm:text-4xl font-display font-bold tracking-tight num">
                {chartTab === "mcap"
                  ? mcDisplay
                  : formatPrice(Number(tok.liveSpotPriceUSDC ?? tok.spotPriceUSDC) / 1e6)}
              </div>
              {headlineDelta !== null && (
                <div
                  className={`font-mono text-sm font-semibold num ${
                    headlineDelta >= 0 ? "text-success" : "text-danger"
                  }`}
                >
                  {formatPct(headlineDelta)} <span className="text-muted font-normal">24h</span>
                </div>
              )}
            </div>
          </div>

          {/* Chart. priceFormat=1e6 USDC values for both series. */}
          <div className="px-2 py-3">
            <PriceChart candles={candles?.candles ?? []} series={chartTab} />
          </div>

          {/* Curve progress footer (alt.fun's hallmark) */}
          <div className="border-t border-line px-5 py-3 flex items-center gap-4">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted shrink-0">
              Curve
            </span>
            <span className="font-mono num text-[13px] text-white shrink-0">
              ${reserveStr}
            </span>
            <div className="flex-1 h-1.5 bg-white/[0.05] rounded-full overflow-hidden">
              <div
                className="h-full bg-grad-base transition-all duration-700 ease-out"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-mono text-[12px] text-muted shrink-0 num">$10.0K</span>
          </div>
        </div>

        {/* ============== Description + stats card ============== */}
        {(tok.description || tok.socialX || tok.socialTelegram || tok.socialWebsite || tok.socialGithub || tok.socialGitbook) && (
          <div className="panel p-5">
            {tok.description && (
              <>
                <div className="text-[10px] font-mono uppercase tracking-wider text-muted mb-2">Description</div>
                <p className="text-sm text-soft leading-relaxed whitespace-pre-wrap">{tok.description}</p>
              </>
            )}

            <div className="flex flex-wrap items-end justify-between gap-6 mt-4 pt-4 border-t border-line">
              <div className="flex gap-8">
                <Stat label="Vol 24hr" value={formatUSDCCompact(reserveRawFor24h(trades?.trades ?? []))} />
                <Stat
                  label="Leverage boost"
                  value={
                    market?.change24h != null
                      ? `${(market.change24h * tok.leverage * (tok.buyLong ? 1 : -1)).toFixed(2)}%`
                      : "—"
                  }
                  valueClass={
                    market?.change24h != null && market.change24h * (tok.buyLong ? 1 : -1) >= 0
                      ? "text-success"
                      : "text-danger"
                  }
                />
              </div>
              {(tok.socialX || tok.socialTelegram || tok.socialWebsite || tok.socialGithub || tok.socialGitbook) && (
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-muted mb-1.5 text-right">
                    Socials
                  </div>
                  <div className="flex gap-2">
                    {tok.socialX && <SocialLink href={tok.socialX} label="X" />}
                    {tok.socialTelegram && <SocialLink href={tok.socialTelegram} label="TG" />}
                    {tok.socialWebsite && <SocialLink href={tok.socialWebsite} label="Web" />}
                    {tok.socialGithub && <SocialLink href={tok.socialGithub} label="GH" />}
                    {tok.socialGitbook && <SocialLink href={tok.socialGitbook} label="Docs" />}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============== Earnings card ============== */}
        <div className="panel p-5">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">
                Creator earnings
              </div>
              <div className="text-2xl sm:text-3xl font-display font-bold tracking-tight num mt-1">
                ${earnings ? formatUSDC(earnings.creatorEarnedUSDC) : "0.00"}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                0.5% of every buy &amp; sell, paid <span className="text-success">automatically</span> to the creator. No claim needed.
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-mono uppercase tracking-wider text-muted">Total volume</div>
              <div className="font-mono num text-sm text-white mt-1">
                ${earnings ? formatUSDC(earnings.totalVolumeUSDC) : "0.00"}
              </div>
              <div className="text-[11px] text-muted mt-1 font-mono">
                {earnings?.tradeCount ?? 0} trades
              </div>
            </div>
          </div>
          {earnings?.creatorFeeRecipient && (
            <div className="mt-3 pt-3 border-t border-line text-[11px] font-mono text-muted">
              Paid to{" "}
              <a
                className="text-base-300 hover:text-white"
                href={`https://basescan.org/address/${earnings.creatorFeeRecipient}`}
                target="_blank" rel="noreferrer"
              >
                {shortAddr(earnings.creatorFeeRecipient)} ↗
              </a>
            </div>
          )}
        </div>

        {/* ============== Trades / Holders table (alt.fun style) ============== */}
        <div className="panel overflow-hidden">
          <div className="flex items-center gap-1 px-5 pt-4 pb-2 border-b border-line">
            <button
              onClick={() => setActivityTab("trades")}
              className={`text-[12px] font-mono uppercase tracking-wider font-semibold pb-2 -mb-px transition-colors ${
                activityTab === "trades"
                  ? "text-white border-b-2 border-base-500"
                  : "text-muted hover:text-soft border-b-2 border-transparent"
              }`}
            >
              Trades {trades ? `(${trades.trades.length})` : ""}
            </button>
            <button
              onClick={() => setActivityTab("holders")}
              className={`text-[12px] font-mono uppercase tracking-wider font-semibold pb-2 -mb-px ml-4 transition-colors ${
                activityTab === "holders"
                  ? "text-white border-b-2 border-base-500"
                  : "text-muted hover:text-soft border-b-2 border-transparent"
              }`}
            >
              Holders {holdersResp ? `(${holdersResp.holders.length})` : ""}
            </button>
          </div>
          {activityTab === "trades" ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    <th className="text-left px-5 py-3 font-semibold">Account</th>
                    <th className="text-left font-semibold">Type</th>
                    <th className="text-right font-semibold">USDC</th>
                    <th className="text-right font-semibold">Tokens</th>
                    <th className="text-right font-semibold">Time</th>
                    <th className="text-right font-semibold px-5">Txn</th>
                  </tr>
                </thead>
                <tbody>
                  {!trades || trades.trades.length === 0 ? (
                    <tr><td colSpan={6} className="px-5 py-10 text-center text-muted text-sm">No trades yet.</td></tr>
                  ) : trades.trades.map((t) => (
                    <tr key={t.id} className="border-t border-line/60 hover:bg-white/[0.02]">
                      <td className="px-5 py-3 font-mono text-[12px] text-white">
                        <a
                          className="hover:text-base-300 inline-flex items-center gap-1"
                          href={`https://basescan.org/address/${t.trader}`}
                          target="_blank" rel="noreferrer"
                        >
                          {shortAddr(t.trader)}
                          <span className="text-muted text-[10px]">⧉</span>
                        </a>
                      </td>
                      <td className={`font-mono text-[12px] font-semibold ${t.side === "BUY" ? "text-success" : "text-danger"}`}>
                        {t.side === "BUY" ? "Buy" : "Sell"}
                      </td>
                      <td className="text-right num font-mono text-[12px]">${formatUSDC(t.usdcAmount)}</td>
                      <td className="text-right num text-[12px] font-mono text-base-300">
                        {compactTokens(t.tokenAmount)}
                      </td>
                      <td className="text-right text-muted text-[11px] font-mono">{timeAgo(new Date(t.blockTime))}</td>
                      <td className="text-right px-5">
                        <a
                          href={`https://basescan.org/tx/${t.txHash}`}
                          target="_blank" rel="noreferrer"
                          className="text-[11px] font-mono text-muted hover:text-base-300"
                        >
                          {t.txHash.slice(0, 6)}…{t.txHash.slice(-4)} ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[10px] font-mono uppercase tracking-wider text-muted">
                    <th className="text-left px-5 py-3 font-semibold w-12">#</th>
                    <th className="text-left font-semibold">Holder</th>
                    <th className="text-right font-semibold">Tokens</th>
                    <th className="text-right font-semibold px-5">% of circulating</th>
                  </tr>
                </thead>
                <tbody>
                  {!holdersResp || holdersResp.holders.length === 0 ? (
                    <tr><td colSpan={4} className="px-5 py-10 text-center text-muted text-sm">No holders yet.</td></tr>
                  ) : holdersResp.holders.map((h, i) => (
                    <tr key={h.address} className="border-t border-line/60 hover:bg-white/[0.02]">
                      <td className="px-5 py-3 font-mono text-[11px] text-muted">{i + 1}</td>
                      <td className="font-mono text-[12px] text-white">
                        <a
                          className="hover:text-base-300 inline-flex items-center gap-1"
                          href={`https://basescan.org/address/${h.address}`}
                          target="_blank" rel="noreferrer"
                        >
                          {shortAddr(h.address)}
                          <span className="text-muted text-[10px]">⧉</span>
                        </a>
                      </td>
                      <td className="text-right num text-[12px] font-mono text-base-300">
                        {compactTokens(h.balance)}
                      </td>
                      <td className="text-right px-5 font-mono text-[12px] num text-white">
                        {h.percent.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="lg:sticky lg:top-[100px] h-fit">
        <TradeBox token={tok} />
      </div>
    </div>
  );
}

function ChartTabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 text-[11px] font-mono uppercase tracking-wider font-semibold border-b-2 -mb-px transition-colors ${
        active ? "text-white border-base-500" : "text-muted border-transparent hover:text-soft"
      }`}
    >
      {children}
    </button>
  );
}

function Stat({ label, value, valueClass = "" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <div className="text-[10px] font-mono uppercase tracking-wider text-muted">{label}</div>
      <div className={`text-base font-mono num font-semibold mt-0.5 ${valueClass}`}>{value}</div>
    </div>
  );
}

function SocialLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank" rel="noreferrer"
      className="inline-flex items-center justify-center w-7 h-7 rounded border border-line2 text-[10px] font-mono text-soft hover:border-base-500 hover:text-base-300 transition-colors"
      title={href}
    >
      {label}
    </a>
  );
}

function reserveRawFor24h(trades: { usdcAmount: string; blockTime: string }[]): string {
  const cutoff = Date.now() - 86_400_000;
  let sum = 0n;
  for (const t of trades) {
    if (+new Date(t.blockTime) >= cutoff) sum += BigInt(t.usdcAmount);
  }
  return sum.toString();
}

function compactTokens(v: string): string {
  const n = Number(BigInt(v) / 10n ** 18n);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}

function LoadingState() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr,360px] gap-4">
      <div className="space-y-4">
        <div className="panel p-6 h-32 skeleton" />
        <div className="panel h-[420px] skeleton" />
        <div className="panel h-40 skeleton" />
      </div>
      <div className="panel h-96 skeleton" />
    </div>
  );
}

function NotFound() {
  return (
    <div className="panel p-12 text-center">
      <div className="text-2xl font-display font-bold mb-2">Token not found</div>
      <p className="text-muted text-sm mb-6">This token doesn&apos;t exist on basefun yet.</p>
      <Link href="/" className="btn-secondary inline-flex">← Back to tokens</Link>
    </div>
  );
}

function timeAgo(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return `${Math.floor(s)}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
