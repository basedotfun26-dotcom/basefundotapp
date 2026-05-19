"use client";
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { api, formatUSDC, formatUSDCCompact, shortAddr, type ApiTrade } from "@/lib/api";

export function ActivityRail() {
  const { address, isConnected } = useAccount();
  const { data: positionsResp } = useQuery({
    queryKey: ["positions", address],
    queryFn: () => api.positions(address!),
    refetchInterval: 6_000,
    enabled: !!address && isConnected,
  });
  const positions = positionsResp?.positions ?? [];
  const portfolioValue = positions.reduce((s, p) => s + BigInt(p.valueUSDC), 0n);

  const { data: tokens } = useQuery({
    queryKey: ["tokens-for-activity"],
    queryFn: () => api.tokens({ limit: 8, sort: "new" }),
    refetchInterval: 8_000,
  });
  const [feed, setFeed] = useState<(ApiTrade & { tokenSymbol: string; tokenAddress: string })[]>([]);

  useEffect(() => {
    let cancelled = false;
    const list = tokens?.tokens ?? [];
    if (list.length === 0) return;
    (async () => {
      const all: (ApiTrade & { tokenSymbol: string; tokenAddress: string })[] = [];
      for (const tok of list.slice(0, 8)) {
        try {
          const r = await api.trades(tok.address, 6);
          for (const t of r.trades) all.push({ ...t, tokenSymbol: tok.symbol, tokenAddress: tok.address });
        } catch {}
      }
      if (cancelled) return;
      all.sort((a, b) => +new Date(b.blockTime) - +new Date(a.blockTime));
      setFeed(all.slice(0, 30));
    })();
    return () => { cancelled = true; };
  }, [tokens]);

  return (
    // Visible from lg upwards (≥1024). Below that there's just not enough horizontal room
    // without sacrificing the main content column. Mobile users still get live activity inline.
    <aside className="hidden lg:flex flex-col w-[260px] xl:w-[280px] shrink-0 border-l border-line bg-ink-100/70 backdrop-blur-sm h-[calc(100vh-64px-36px)] sticky top-[100px]">
      <div className="px-4 py-3 border-b border-line flex items-center justify-between">
        <span className="label">My positions</span>
      </div>
      <div className="border-b border-line text-[12px]">
        {!isConnected ? (
          <div className="px-4 py-3 text-muted">Connect wallet to view</div>
        ) : (
          <>
            <div className="px-4 py-3 flex items-center justify-between border-b border-line">
              <div>
                <div className="text-muted text-[10px] uppercase tracking-wider">Portfolio</div>
                <div className="font-mono num text-[14px] text-white mt-0.5">
                  ${formatUSDC(portfolioValue.toString())}
                </div>
              </div>
              <div className="text-right">
                <div className="text-muted text-[10px] uppercase tracking-wider">Wallet</div>
                <div className="font-mono text-[11px] text-soft mt-0.5">{shortAddr(address!)}</div>
              </div>
            </div>
            {positions.length === 0 ? (
              <div className="px-4 py-3 text-muted text-[11px]">No positions yet.</div>
            ) : (
              positions.map((p) => {
                const dirCls = p.buyLong ? "text-success" : "text-danger";
                return (
                  <Link
                    key={p.address}
                    href={`/t/${p.address}`}
                    className="grid grid-cols-[1fr,auto] gap-1 px-4 py-2.5 hover:bg-white/[0.04] border-b border-line/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[12px] truncate">{p.symbol}</span>
                        <span className={`font-mono text-[10px] font-semibold ${dirCls}`}>
                          {p.leverage}× {p.buyLong ? "L" : "S"}
                        </span>
                      </div>
                      <div className="text-[10px] text-muted font-mono num">
                        {Number(BigInt(p.balance) / 10n ** 18n).toLocaleString()} tokens
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-[12px] num text-white">
                        ${formatUSDCCompact(p.valueUSDC)}
                      </div>
                      {p.graduated && <div className="text-[9px] text-warning font-mono">GRAD</div>}
                    </div>
                  </Link>
                );
              })
            )}
          </>
        )}
      </div>

      <div className="px-4 py-3 border-b border-line flex items-center justify-between">
        <span className="label">Recent trades</span>
        <span className="flex items-center gap-1.5 text-[10px] text-success font-mono">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-success animate-pulseDot" /> LIVE
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {feed.length === 0 ? (
          <div className="p-4 text-[12px] text-muted">No trades yet.</div>
        ) : feed.map((t) => (
          <Link
            key={t.id}
            href={`/t/${t.tokenAddress}`}
            className="grid grid-cols-[1fr,auto] gap-1 px-4 py-2.5 hover:bg-white/[0.04] border-b border-line/60 transition-colors"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-[12px]">{t.tokenSymbol}</span>
                <span className="text-[9px] text-muted font-mono">{timeAgo(new Date(t.blockTime))}</span>
              </div>
              <div className="text-[10px] text-muted font-mono">{shortAddr(t.trader)}</div>
            </div>
            <div className={`font-mono text-[12px] num text-right ${t.side === "BUY" ? "text-success" : "text-danger"}`}>
              {t.side === "BUY" ? "+" : "−"}${formatUSDC(t.usdcAmount, 0)}
            </div>
          </Link>
        ))}
      </div>
    </aside>
  );
}

function timeAgo(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return `${Math.floor(s)}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}
