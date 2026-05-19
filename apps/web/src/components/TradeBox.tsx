"use client";
import { useMemo, useState } from "react";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import type { ApiToken } from "@/lib/api";
import { formatUSDC } from "@/lib/api";
import { CURVE_ABI, ERC20_ABI, UNI_V2_ROUTER_ABI } from "@/lib/abis";
import { USDC_BASE, UNI_V2_ROUTER } from "@/lib/config";

type Mode = "buy" | "sell";

export function TradeBox({ token }: { token: ApiToken }) {
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const [mode, setMode] = useState<Mode>("buy");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  // Slippage tolerance, in % (1 = 1%). Default 1% matches the Avantis slippage we already pass on-chain.
  const [slippagePct, setSlippagePct] = useState<number>(1);
  const [showSettings, setShowSettings] = useState(false);
  const [customSlippage, setCustomSlippage] = useState<string>("");

  // After the curve graduates we route swaps through Uniswap V2 instead of the
  // bonding curve. The TradeBox UI stays the same; only the contract changes.
  const useUni = token.graduated;
  const swapSpender = useUni ? UNI_V2_ROUTER : token.curveAddress;

  const { writeContractAsync } = useWriteContract();

  const { data: usdcBalance } = useReadContract({
    address: USDC_BASE,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 8_000 },
  });
  const { data: tokenBalance } = useReadContract({
    address: token.address,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address, refetchInterval: 8_000 },
  });
  const { data: usdcAllowance, refetch: refetchAllowance } = useReadContract({
    address: USDC_BASE,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, swapSpender] : undefined,
    query: { enabled: !!address },
  });
  const { data: tokenAllowance, refetch: refetchTokenAllowance } = useReadContract({
    address: token.address,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, swapSpender] : undefined,
    query: { enabled: !!address },
  });

  const balanceLabel = useMemo(() => {
    if (mode === "buy") {
      return `${usdcBalance ? (Number(usdcBalance) / 1e6).toFixed(2) : "0.00"} USDC`;
    }
    return `${tokenBalance ? (Number(tokenBalance) / 1e18).toFixed(2) : "0.00"} ${token.symbol}`;
  }, [mode, usdcBalance, tokenBalance, token.symbol]);

  const spotUSDC = Number(formatUSDC(token.liveSpotPriceUSDC ?? token.spotPriceUSDC, 6)) || 0;

  // Pull live Uni V2 reserves so the post-graduation quote uses the real pool.
  // Cheap call (one eth_call), pair address derived on the fly.
  const { data: uniReserves } = useReadContract({
    address: UNI_V2_ROUTER,
    abi: UNI_V2_ROUTER_ABI,
    functionName: "getAmountsOut",
    args: useUni
      ? mode === "buy"
        ? [1_000_000n, [USDC_BASE, token.address] as const]
        : [10n ** 18n, [token.address, USDC_BASE] as const]
      : undefined,
    query: { enabled: useUni, refetchInterval: 10_000 },
  });

  // Estimate the output of the trade with both a human label (for the UI) AND
  // the raw bigint (for the on-chain minOut computation). We used to regex the
  // label back into a number, which broke when the token symbol contained a
  // digit (e.g. "PEPE2" leaked the "2" into the parsed amount).
  const estimate = useMemo<{ label: string; raw: bigint } | null>(() => {
    const n = parseFloat(amount);
    if (!n || n <= 0) return null;
    if (useUni) {
      const amounts = uniReserves as readonly bigint[] | undefined;
      if (!amounts || amounts.length < 2) return null;
      const outPerUnit = amounts[amounts.length - 1];
      if (mode === "buy") {
        // outPerUnit = tokens (1e18) per 1 USDC (1e6). Scale by n × 1e6 / 1e6.
        const usdcIn = BigInt(Math.floor(n * 1e6));
        const tokensOut = (outPerUnit * usdcIn) / 1_000_000n;
        const tokensOutFloat = Number(tokensOut) / 1e18;
        return {
          label: `~${tokensOutFloat.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${token.symbol}`,
          raw: tokensOut,
        };
      }
      // outPerUnit = USDC (1e6) per 1 whole token (1e18). Scale by n tokens.
      const tokensIn = BigInt(Math.floor(n * 1e18));
      const usdcOut = (outPerUnit * tokensIn) / (10n ** 18n);
      const usdcOutFloat = Number(usdcOut) / 1e6;
      return {
        label: `~$${usdcOutFloat.toFixed(2)} USDC`,
        raw: usdcOut,
      };
    }
    // Pre-graduation: bonding-curve linear estimate from spot price.
    if (spotUSDC === 0) return null;
    if (mode === "buy") {
      const net = n * 0.99; // 1.00% fee
      const tokensFloat = net / spotUSDC;
      const tokensRaw = BigInt(Math.floor(tokensFloat * 1e18));
      return {
        label: `~${tokensFloat.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${token.symbol}`,
        raw: tokensRaw,
      };
    }
    const usdcOut = n * spotUSDC * 0.99;
    return {
      label: `~$${usdcOut.toFixed(2)} USDC`,
      raw: BigInt(Math.floor(usdcOut * 1_000_000)),
    };
  }, [amount, mode, spotUSDC, token.symbol, useUni, uniReserves]);

  function fillMax() {
    if (mode === "buy" && usdcBalance) {
      setAmount((Number(usdcBalance) / 1e6).toFixed(2));
    } else if (mode === "sell" && tokenBalance) {
      setAmount((Number(tokenBalance) / 1e18).toFixed(4));
    }
  }
  function fillPercent(p: number) {
    const bal = mode === "buy"
      ? (usdcBalance ? Number(usdcBalance) / 1e6 : 0)
      : (tokenBalance ? Number(tokenBalance) / 1e18 : 0);
    if (!bal) return;
    setAmount((bal * p).toFixed(mode === "buy" ? 2 : 4));
  }
  /** For BUY only: set a fixed USDC amount (alt.fun's quick-buy chips). */
  function fillUsdcAmount(usd: number) {
    setAmount(usd.toFixed(2));
  }
  function setSlippage(v: number) {
    setSlippagePct(Math.max(0.1, Math.min(50, v)));
    setCustomSlippage("");
  }

  async function submit() {
    setError(null); setHash(null);
    if (!isConnected || !address) { setError("Connect a wallet first."); return; }
    const n = parseFloat(amount);
    if (!n || n <= 0) { setError("Enter an amount."); return; }

    setBusy(true);
    try {
      // Slippage factor: (10000 - slippageBps) / 10000. Default 1% → 0.99.
      const slipBps = Math.round(slippagePct * 100);
      const slipNumerator = BigInt(Math.max(0, 10_000 - slipBps));

      if (mode === "buy") {
        const usdcAmt = BigInt(Math.floor(n * 1_000_000));
        if (usdcAmt <= 0n) throw new Error("Enter an amount greater than zero.");
        if ((usdcAllowance as bigint ?? 0n) < usdcAmt) {
          const aHash = await writeContractAsync({
            address: USDC_BASE,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [swapSpender, 2n ** 256n - 1n],
          });
          setHash(aHash);
          await refetchAllowance();
        }
        if (useUni) {
          // Post-graduation: swap USDC -> token via Uniswap V2.
          // Quote on-chain so the minOut reflects current pair reserves
          // (not the stale curve spot price).
          const path = [USDC_BASE, token.address] as const;
          let minOut = 0n;
          try {
            if (!publicClient) throw new Error("rpc");
            const amounts = (await publicClient.readContract({
              address: UNI_V2_ROUTER,
              abi: UNI_V2_ROUTER_ABI,
              functionName: "getAmountsOut",
              args: [usdcAmt, path as unknown as readonly `0x${string}`[]],
            })) as readonly bigint[];
            const out = amounts[amounts.length - 1] ?? 0n;
            minOut = (out * slipNumerator) / 10_000n;
          } catch {}
          const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
          const bHash = await writeContractAsync({
            address: UNI_V2_ROUTER,
            abi: UNI_V2_ROUTER_ABI,
            functionName: "swapExactTokensForTokens",
            args: [usdcAmt, minOut, path as unknown as readonly `0x${string}`[], address, deadline],
          });
          setHash(bHash);
        } else {
          // Pre-graduation: buy on the bonding curve.
          const estTokens = estimate?.raw ?? 0n;
          const minOut = (estTokens * slipNumerator) / 10_000n;
          const bHash = await writeContractAsync({
            address: token.curveAddress,
            abi: CURVE_ABI,
            functionName: "buy",
            args: [usdcAmt, minOut],
          });
          setHash(bHash);
        }
      } else {
        // SELL: pre-grad trims 1 wei on full-bag (rounding edge in _quoteSell);
        // post-grad sends the full balance through Uni V2.
        let tokenAmt = BigInt(Math.floor(n * 1e18));
        const fullBag = (tokenBalance as bigint | undefined) ?? 0n;
        if (!useUni && fullBag > 0n && tokenAmt >= fullBag) tokenAmt = fullBag - 1n;
        if (useUni && fullBag > 0n && tokenAmt > fullBag) tokenAmt = fullBag;
        if ((tokenAllowance as bigint ?? 0n) < tokenAmt) {
          const aHash = await writeContractAsync({
            address: token.address,
            abi: ERC20_ABI,
            functionName: "approve",
            args: [swapSpender, 2n ** 256n - 1n],
          });
          setHash(aHash);
          await refetchTokenAllowance();
        }
        if (useUni) {
          const path = [token.address, USDC_BASE] as const;
          let minOut = 0n;
          try {
            if (!publicClient) throw new Error("rpc");
            const amounts = (await publicClient.readContract({
              address: UNI_V2_ROUTER,
              abi: UNI_V2_ROUTER_ABI,
              functionName: "getAmountsOut",
              args: [tokenAmt, path as unknown as readonly `0x${string}`[]],
            })) as readonly bigint[];
            const out = amounts[amounts.length - 1] ?? 0n;
            minOut = (out * slipNumerator) / 10_000n;
          } catch {}
          const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);
          const sHash = await writeContractAsync({
            address: UNI_V2_ROUTER,
            abi: UNI_V2_ROUTER_ABI,
            functionName: "swapExactTokensForTokens",
            args: [tokenAmt, minOut, path as unknown as readonly `0x${string}`[], address, deadline],
          });
          setHash(sHash);
        } else {
          const estUSDC = estimate?.raw ?? 0n;
          const minOut = (estUSDC * slipNumerator) / 10_000n;
          const sHash = await writeContractAsync({
            address: token.curveAddress,
            abi: CURVE_ABI,
            functionName: "sell",
            args: [tokenAmt, minOut],
          });
          setHash(sHash);
        }
      }
    } catch (e) {
      setError(parseTxError(e));
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || !isConnected;

  return (
    <div className="card p-4 relative">
      {/* Graduated badge — surface where the swap is being routed. */}
      {useUni && (
        <div className="mb-3 -mt-1 flex items-center gap-2 px-3 py-2 rounded-md border border-warning/30 bg-warning/10 text-[11px] font-mono">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-warning" />
          <span className="text-warning uppercase tracking-wider font-semibold">Graduated</span>
          <span className="text-soft">routing through Uniswap V2 · LP burned</span>
        </div>
      )}
      {/* Mode switcher (alt.fun style) — tabs with bottom border, settings cog at the right */}
      <div className="flex items-center border-b border-line mb-4">
        <button
          onClick={() => setMode("buy")}
          className={`flex-1 py-2.5 text-[12px] font-mono uppercase tracking-wider font-semibold border-b-2 -mb-px transition-colors ${
            mode === "buy" ? "text-success border-success" : "text-muted border-transparent hover:text-soft"
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => setMode("sell")}
          className={`flex-1 py-2.5 text-[12px] font-mono uppercase tracking-wider font-semibold border-b-2 -mb-px transition-colors ${
            mode === "sell" ? "text-danger border-danger" : "text-muted border-transparent hover:text-soft"
          }`}
        >
          Sell
        </button>
        <button
          type="button"
          onClick={() => setShowSettings((s) => !s)}
          className={`ml-1 p-2 rounded-md border transition-colors ${
            showSettings || slippagePct !== 1
              ? "text-base-300 border-base-500/50 bg-base-500/10"
              : "text-muted border-transparent hover:text-white hover:bg-white/[0.05]"
          }`}
          aria-label="Trade settings"
          title={`Slippage: ${slippagePct}%`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M12 15a3 3 0 100-6 3 3 0 000 6z" stroke="currentColor" strokeWidth="2" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>

      {/* Settings panel (slippage) — collapsible */}
      {showSettings && (
        <div className="mb-4 rounded-xl2 border border-line2 bg-ink-200 p-3 animate-fadeUp">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted">
              Slippage tolerance
            </span>
            <span className="text-[11px] font-mono text-base-300 num">{slippagePct}%</span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {[0.5, 1, 3, 5].map((v) => (
              <button
                key={v}
                onClick={() => setSlippage(v)}
                className={`text-[11px] py-1.5 rounded-md font-mono num transition-colors ${
                  slippagePct === v && !customSlippage
                    ? "bg-base-500/15 text-base-300 border border-base-500/40"
                    : "bg-white/[0.04] text-soft border border-line2 hover:bg-white/[0.08]"
                }`}
              >
                {v}%
              </button>
            ))}
            <input
              type="number"
              min="0.1"
              max="50"
              step="0.1"
              value={customSlippage}
              onChange={(e) => {
                setCustomSlippage(e.target.value);
                const n = parseFloat(e.target.value);
                if (n && n > 0) setSlippagePct(Math.min(50, Math.max(0.1, n)));
              }}
              placeholder="Custom"
              className="text-[11px] py-1.5 px-2 rounded-md bg-white/[0.04] text-soft border border-line2 focus:border-base-500 focus:outline-none font-mono w-full"
            />
          </div>
          {slippagePct > 5 && (
            <div className="mt-2 text-[10px] text-warning">
              ⚠ High slippage. You may lose value to MEV / front-running.
            </div>
          )}
        </div>
      )}

      {/* Amount input */}
      <div className="mb-2 flex items-center justify-between">
        <label className="text-[10px] font-mono uppercase tracking-wider text-muted">
          Amount in {mode === "buy" ? "USDC" : token.symbol}
        </label>
      </div>
      <div className="relative">
        <input
          className="input input-lg pr-20 text-2xl font-display font-semibold num"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          type="number"
          min="0"
          step="0.01"
          placeholder="0.00"
        />
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-xs font-mono text-muted">
          {mode === "buy" ? "USDC" : token.symbol}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="#0052FF"><circle cx="12" cy="12" r="11" /></svg>
        </div>
      </div>
      <div className="flex items-center justify-between mt-1.5 text-[11px]">
        <span className="text-muted">
          Balance: <span className="num text-soft">{balanceLabel}</span>
        </span>
        {estimate && <span className="num text-base-300">{estimate.label}</span>}
      </div>

      {/* Quick buttons — alt.fun style: Reset/25/50/100/250/Max for BUY; %  for SELL */}
      {mode === "buy" ? (
        <div className="grid grid-cols-6 gap-1 mt-3">
          <button
            onClick={() => setAmount("")}
            className="text-[10px] py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-soft border border-line2 transition-colors font-mono"
          >
            Reset
          </button>
          {[25, 50, 100, 250].map((u) => (
            <button
              key={u}
              onClick={() => fillUsdcAmount(u)}
              className="text-[10px] py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-soft border border-line2 transition-colors font-mono num"
            >
              {u}
            </button>
          ))}
          <button
            onClick={fillMax}
            className="text-[10px] py-1.5 rounded-md bg-base-500/10 hover:bg-base-500/20 text-base-300 border border-base-500/40 transition-colors font-mono uppercase tracking-wider"
          >
            Max
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-5 gap-1 mt-3">
          <button
            onClick={() => setAmount("")}
            className="text-[10px] py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-soft border border-line2 transition-colors font-mono"
          >
            Reset
          </button>
          {[0.25, 0.5, 0.75].map((p) => (
            <button
              key={p}
              onClick={() => fillPercent(p)}
              className="text-[10px] py-1.5 rounded-md bg-white/[0.04] hover:bg-white/[0.08] text-soft border border-line2 transition-colors font-mono num"
            >
              {p * 100}%
            </button>
          ))}
          <button
            onClick={fillMax}
            className="text-[10px] py-1.5 rounded-md bg-danger/10 hover:bg-danger/20 text-danger border border-danger/40 transition-colors font-mono uppercase tracking-wider"
          >
            Max
          </button>
        </div>
      )}

      <button
        onClick={submit}
        disabled={disabled}
        className={`w-full mt-5 btn-lg font-semibold ${
          mode === "buy" ? "btn-primary" : "bg-danger text-white hover:brightness-110 btn"
        }`}
      >
        {busy ? (
          <>
            <Spinner />
            Confirming…
          </>
        ) : token.graduated ? "Graduated" : !isConnected ? "Connect wallet" : mode === "buy" ? "Buy" : "Sell"}
      </button>

      {error && (
        <div className="mt-4 text-xs text-danger bg-danger/10 border border-danger/30 rounded-xl2 p-3 break-words">
          {error}
        </div>
      )}
      {hash && !error && (
        <div className="mt-4 text-xs text-soft bg-base-500/10 border border-base-500/30 rounded-xl2 p-3 break-all">
          Transaction:{" "}
          <a className="text-base-300 hover:text-base-200 font-mono" target="_blank" rel="noreferrer" href={`https://basescan.org/tx/${hash}`}>
            {hash.slice(0, 14)}…
          </a>
        </div>
      )}

      <div className="mt-5 pt-5 border-t border-line text-[11px] text-muted space-y-1.5">
        <Row label="Swap fee" value="1.00%" />
        <Row label="Protocol / creator" value="0.50% / 0.50%" />
        <Row label="Execution fee" value="~0.0002 ETH" />
        <Row
          label="Slippage tolerance"
          value={
            <button
              onClick={() => setShowSettings(true)}
              className="text-base-300 hover:text-base-200 font-mono"
            >
              {slippagePct}% ✎
            </button>
          }
        />
        <Row label="Min buy / sell" value="any amount" />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span>{label}</span>
      <span className="text-soft num">{value}</span>
    </div>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function parseTxError(e: unknown): string {
  const msg = (e as Error)?.message ?? String(e);
  if (msg.includes("User rejected") || msg.includes("user rejected")) return "Transaction rejected.";
  if (msg.includes("insufficient funds")) return "Insufficient funds for gas.";
  // Strip viem's noisy contract error preamble
  const m = msg.match(/reason:\s*(.+?)(?:\n|$)/);
  return m ? m[1] : msg.slice(0, 200);
}
