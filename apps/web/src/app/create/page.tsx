"use client";
import { useMemo, useRef, useState } from "react";
import { useAccount, useWriteContract, useReadContract, usePublicClient } from "wagmi";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FACTORY_ADDRESS, LT_FACTORY_ADDRESS, LEVERAGES, MAX_IMAGE_BYTES, USDC_BASE } from "@/lib/config";
import { FACTORY_ABI, LT_FACTORY_ABI, ERC20_ABI } from "@/lib/abis";
import { api } from "@/lib/api";
import { compressImage } from "@/lib/compress";
import { MarketIcon } from "@/components/MarketIcon";
import { pinCoinFirst } from "@/lib/pinned";

type FormState = {
  name: string;
  symbol: string;
  imageURI: string;
  description: string;
  pairIndex: number;
  leverage: number;
  buyLong: boolean;
  socialX: string;
  socialTelegram: string;
  socialWebsite: string;
  socialGithub: string;
  socialGitbook: string;
  feeRecipient: string;
  initialBuyUSDC: string;
};

export default function CreatePage() {
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync, isPending } = useWriteContract();
  const [step, setStep] = useState<"" | "approve" | "approve-wait" | "lt-deploy" | "lt-wait" | "launch">("");
  const { data: marketsResp } = useQuery({ queryKey: ["markets-create"], queryFn: () => api.markets() });
  const markets = marketsResp?.markets ?? [];

  const { data: usdcAllowance } = useReadContract({
    address: USDC_BASE,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: address ? [address, FACTORY_ADDRESS] : undefined,
    query: { enabled: !!address && FACTORY_ADDRESS !== "0x0000000000000000000000000000000000000000" },
  }) as { data: bigint | undefined };

  const [form, setForm] = useState<FormState>({
    name: "",
    symbol: "",
    imageURI: "",
    description: "",
    pairIndex: 1,
    leverage: 3,
    buyLong: true,
    socialX: "",
    socialTelegram: "",
    socialWebsite: "",
    socialGithub: "",
    socialGitbook: "",
    feeRecipient: "",
    initialBuyUSDC: "35",
  });
  const [error, setError] = useState<string | null>(null);
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [imgStatus, setImgStatus] = useState<{ size: number; uploading: boolean } | null>(null);
  const [marketQuery, setMarketQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const filteredMarkets = useMemo(() => {
    const filtered = !marketQuery
      ? markets
      : markets.filter((m) => {
          const q = marketQuery.toLowerCase();
          return m.base.toLowerCase().includes(q) || m.display.toLowerCase().includes(q);
        });
    return pinCoinFirst(filtered);
  }, [markets, marketQuery]);

  const selectedMarket = markets.find((m) => m.index === form.pairIndex);

  function update<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((s) => ({ ...s, [k]: v }));
  }

  async function handleFile(file: File) {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please pick an image file (png, jpg, webp, gif).");
      return;
    }
    setImgStatus({ size: file.size, uploading: true });
    try {
      const blob = await compressImage(file, { maxEdge: 512, maxBytes: MAX_IMAGE_BYTES });
      setImgPreview(URL.createObjectURL(blob));
      const r = await api.uploadImage(blob, address);
      update("imageURI", r.url);
      setImgStatus({ size: blob.size, uploading: false });
    } catch (e) {
      setError((e as Error).message);
      setImgStatus(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isConnected || !address) { setError("Connect a wallet first."); return; }
    if (!form.name || !form.symbol) { setError("Name and symbol are required."); return; }
    if (FACTORY_ADDRESS === "0x0000000000000000000000000000000000000000") {
      setError("Factory not deployed yet. The team is preparing the on-chain deploy.");
      return;
    }

    // Resolve fee recipient. Empty string -> defaults to connected wallet (factory replaces
    // address(0) with msg.sender). Any other value must be a valid 0x address.
    let feeRecipient: `0x${string}` = "0x0000000000000000000000000000000000000000";
    const fr = form.feeRecipient.trim();
    if (fr) {
      if (!/^0x[a-fA-F0-9]{40}$/.test(fr)) {
        setError("Fee recipient must be a valid 0x… address (40 hex chars after 0x).");
        return;
      }
      feeRecipient = fr as `0x${string}`;
    }

    // Validate initial buy. Two constraints:
    //  1) Hard floor: $20 USDC (contract MIN_BUY_USDC).
    //  2) Avantis floor: notional (netUSDC × leverage) ≥ $101.
    //     netUSDC = usdcIn × 0.99 (1% swap fee). So minUsdcIn = $101 / 0.99 / leverage.
    const minByAvantis = Math.ceil(101 / 0.99 / form.leverage);
    const dynamicMin = Math.max(20, minByAvantis);
    const initialBuyNum = parseFloat(form.initialBuyUSDC || "0");
    if (!initialBuyNum || initialBuyNum < dynamicMin) {
      setError(
        `Initial buy must be at least $${dynamicMin} USDC for ${form.leverage}× leverage ` +
        `(Avantis requires position notional ≥ $101).`
      );
      return;
    }
    const initialBuyAmt = BigInt(Math.floor(initialBuyNum * 1_000_000));
    const deployFee = 1_000_000n; // $1 USDC
    const totalUSDC = deployFee + initialBuyAmt;

    if (!publicClient) { setError("RPC client not ready, refresh the page."); return; }

    try {
      // 1) Read live allowance (the cached usdcAllowance hook can be stale right after a recent approve)
      const currentAllowance = (await publicClient.readContract({
        address: USDC_BASE,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [address, FACTORY_ADDRESS],
      })) as bigint;

      // 2) Approve USDC if needed, and WAIT for the receipt before continuing
      if (currentAllowance < totalUSDC) {
        setStep("approve");
        const approveHash = await writeContractAsync({
          address: USDC_BASE,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [FACTORY_ADDRESS, totalUSDC],
        });
        setStep("approve-wait");
        const rcpt = await publicClient.waitForTransactionReceipt({ hash: approveHash });
        if (rcpt.status !== "success") throw new Error("USDC approval failed on-chain.");
      }

      // 3) Ensure the underlying LeveragedToken exists for this (pair, leverage, dir).
      //    getOrCreateLT is idempotent — repeated calls for the same config return the same LT.
      if (LT_FACTORY_ADDRESS === "0x0000000000000000000000000000000000000000") {
        throw new Error("LT factory not configured. Set NEXT_PUBLIC_LT_FACTORY_ADDRESS.");
      }
      const leverageScaled = BigInt(form.leverage) * 10n ** 10n;
      const ltKey = (await publicClient.readContract({
        address: LT_FACTORY_ADDRESS,
        abi: LT_FACTORY_ABI,
        functionName: "ltKey",
        args: [BigInt(form.pairIndex), leverageScaled, form.buyLong],
      })) as `0x${string}`;
      const existingLT = (await publicClient.readContract({
        address: LT_FACTORY_ADDRESS,
        abi: LT_FACTORY_ABI,
        functionName: "ltByKey",
        args: [ltKey],
      })) as `0x${string}`;
      if (existingLT === "0x0000000000000000000000000000000000000000") {
        setStep("lt-deploy");
        const dir = form.buyLong ? "Long" : "Short";
        const ltHash = await writeContractAsync({
          address: LT_FACTORY_ADDRESS,
          abi: LT_FACTORY_ABI,
          functionName: "getOrCreateLT",
          args: [
            BigInt(form.pairIndex),
            leverageScaled,
            form.buyLong,
            `basefun ${form.leverage}x ${dir}`,
            `BF${form.leverage}${form.buyLong ? "L" : "S"}`,
          ],
        });
        setStep("lt-wait");
        const ltRcpt = await publicClient.waitForTransactionReceipt({ hash: ltHash });
        if (ltRcpt.status !== "success") throw new Error("LT deploy failed on-chain.");
      }

      // 4) Launch: deploy fee + token + initial buy. All Avantis interaction is now async
      //    via the keeper bot, so no Pyth update / no ETH value on this tx.
      setStep("launch");
      const hash = await writeContractAsync({
        address: FACTORY_ADDRESS,
        abi: FACTORY_ABI,
        functionName: "createToken",
        args: [
          form.name,
          form.symbol,
          form.imageURI,
          form.description,
          form.socialX || form.socialWebsite || form.socialTelegram || "",
          BigInt(form.pairIndex),
          leverageScaled,
          form.buyLong,
          feeRecipient,
          initialBuyAmt,
        ],
      });
      void persistSocialsBestEffort(form, address);
      setStep("");
      router.push(`/?tx=${hash}`);
    } catch (e) {
      setStep("");
      setError((e as Error).message);
    }
  }

  const buttonLabel =
    step === "approve" ? "1/3 — Approve USDC in wallet…" :
    step === "approve-wait" ? "1/3 — Waiting for approval to confirm…" :
    step === "lt-deploy" ? "2/3 — Deploying leveraged token in wallet…" :
    step === "lt-wait" ? "2/3 — Waiting for LT deploy to confirm…" :
    step === "launch" ? "3/3 — Launching token in wallet…" :
    isPending ? "Sending transaction…" :
    "Launch token";

  return (
    <div className="grid lg:grid-cols-[1fr,380px] gap-6 max-w-6xl mx-auto animate-fadeUp">
      <div>
        <div className="mb-6">
          <Link href="/" className="label hover:text-white inline-flex items-center gap-1">← Back</Link>
          <h1 className="text-3xl font-display font-bold tracking-tight mt-2">Create a token</h1>
          <p className="text-muted text-sm mt-2 max-w-xl">
            Upload an image, pick the Avantis market that backs your token, configure leverage. Underlying and direction are locked at launch.
          </p>
        </div>

        <form onSubmit={submit} className="panel p-6 sm:p-7 space-y-6">
          {/* Identity */}
          <SectionTitle>Identity</SectionTitle>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Name" required>
              <input className="input" value={form.name} onChange={(e) => update("name", e.target.value)} maxLength={32} placeholder="My Awesome Token" />
            </Field>
            <Field label="Symbol" required hint="Up to 10 chars">
              <input className="input font-mono uppercase tracking-wider" value={form.symbol} onChange={(e) => update("symbol", e.target.value.toUpperCase())} maxLength={10} placeholder="MEME" />
            </Field>
          </div>

          {/* Image upload */}
          <Field label="Image" required hint="Auto-compressed to ≤512KB WebP">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="relative shrink-0 w-24 h-24 rounded-xl2 border border-dashed border-line2 hover:border-base-500/60 bg-ink-200 overflow-hidden flex items-center justify-center transition-colors"
              >
                {imgPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imgPreview} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-center">
                    <svg className="mx-auto mb-1" width="22" height="22" viewBox="0 0 24 24" fill="none">
                      <path d="M4 16l4-4 4 4 4-4 4 4M4 8h16M4 4h16v16H4z" stroke="#0052FF" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                    <span className="text-[10px] text-muted">Upload</span>
                  </div>
                )}
              </button>
              <div className="flex-1 text-[12px] text-muted space-y-1">
                <div>Click the square or drop an image.</div>
                <div>PNG · JPG · WEBP · GIF · max 512KB after compression.</div>
                {imgStatus && (
                  <div className="text-soft">{imgStatus.uploading ? "Uploading…" : `Stored (${(imgStatus.size / 1024).toFixed(1)} KB)`}</div>
                )}
                {form.imageURI && !imgStatus?.uploading && (
                  <div className="text-success font-mono text-[10px] truncate">✓ {form.imageURI}</div>
                )}
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              className="hidden"
            />
          </Field>

          <Field label="Description">
            <textarea className="input min-h-[80px]" value={form.description} onChange={(e) => update("description", e.target.value)} maxLength={400} placeholder="What is this token about?" />
          </Field>

          <Divider />

          {/* Socials */}
          <SectionTitle>Social links <span className="text-muted normal-case">(all optional)</span></SectionTitle>
          <SocialField icon="x"        value={form.socialX}        onChange={(v) => update("socialX", v)}        placeholder="https://x.com/your_handle" />
          <SocialField icon="telegram" value={form.socialTelegram} onChange={(v) => update("socialTelegram", v)} placeholder="https://t.me/your_group" />
          <SocialField icon="website"  value={form.socialWebsite}  onChange={(v) => update("socialWebsite", v)}  placeholder="https://yourproject.xyz" />
          <SocialField icon="gitbook"  value={form.socialGitbook}  onChange={(v) => update("socialGitbook", v)}  placeholder="https://yourproject.gitbook.io" />
          <SocialField icon="github"   value={form.socialGithub}   onChange={(v) => update("socialGithub", v)}   placeholder="https://github.com/your_org" />

          <Divider />

          {/* Market picker */}
          <SectionTitle>Avantis perp config</SectionTitle>
          <Field label="Underlying market" required hint={`${markets.length} markets`}>
            <div className="space-y-2">
              <input
                className="input"
                value={marketQuery}
                onChange={(e) => setMarketQuery(e.target.value)}
                placeholder="Search market (BTC, EUR, SP500…)"
              />
              <div className="max-h-56 overflow-y-auto bg-ink-200 border border-line2 rounded-xl2 divide-y divide-line">
                {filteredMarkets.length === 0 ? (
                  <div className="p-3 text-[12px] text-muted text-center">No matches.</div>
                ) : filteredMarkets.slice(0, 80).map((m) => (
                  <button
                    type="button"
                    key={m.index}
                    onClick={() => update("pairIndex", m.index)}
                    className={`w-full grid grid-cols-[auto,1fr,auto] items-center gap-3 px-3 py-2 text-left hover:bg-white/[0.04] ${
                      form.pairIndex === m.index ? "bg-base-500/10" : ""
                    }`}
                  >
                    <MarketIcon m={m} size={22} />
                    <div>
                      <div className="text-[13px] font-semibold">{m.display}</div>
                      <div className="text-[10px] text-muted uppercase tracking-wider font-mono">{m.category}</div>
                    </div>
                    {m.price !== null && (
                      <div className="text-[11px] font-mono num text-soft">${m.price < 1 ? m.price.toFixed(4) : m.price.toLocaleString(undefined, { maximumFractionDigits: 2 })}</div>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Leverage">
              <div className="grid grid-cols-3 gap-2">
                {LEVERAGES.map((l) => (
                  <button
                    type="button"
                    key={l.value}
                    onClick={() => update("leverage", l.value)}
                    className={`btn ${form.leverage === l.value ? "bg-base-500/15 text-base-300 border border-base-500/40" : "bg-white/[0.04] text-soft border border-line2"}`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Direction">
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => update("buyLong", true)} className={`btn ${form.buyLong ? "bg-success/15 text-success border border-success/40" : "bg-white/[0.04] text-muted border border-line2"}`}>Long</button>
                <button type="button" onClick={() => update("buyLong", false)} className={`btn ${!form.buyLong ? "bg-danger/15 text-danger border border-danger/40" : "bg-white/[0.04] text-muted border border-line2"}`}>Short</button>
              </div>
            </Field>
          </div>

          <Divider />

          {/* Initial buy — dynamic min based on leverage (Avantis requires notional ≥ $101) */}
          <SectionTitle>Initial buy</SectionTitle>
          {(() => {
            const minByAvantis = Math.ceil(101 / 0.99 / form.leverage);
            const dynamicMin = Math.max(20, minByAvantis);
            return (
              <>
                <div className="text-[12px] text-muted leading-relaxed -mt-2">
                  Minimum for{" "}
                  <b className="text-base-300">{form.leverage}× leverage</b>:{" "}
                  <b className="text-base-300">${dynamicMin} USDC</b>.{" "}
                  <span className="text-muted/80">
                    (Avantis requires position notional ≥ $101, so at {form.leverage}× you need ≥ ${dynamicMin} collateral.)
                  </span>
                </div>
                <Field label="Amount (USDC)" required hint={`Minimum $${dynamicMin} · no maximum`}>
                  <div className="relative">
                    <input
                      className="input pr-16 num"
                      type="number"
                      min={dynamicMin}
                      step="1"
                      value={form.initialBuyUSDC}
                      onChange={(e) => update("initialBuyUSDC", e.target.value)}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted font-mono">USDC</span>
                  </div>
                  <InitialBuyPreview usdcStr={form.initialBuyUSDC} leverage={form.leverage} />
                </Field>
              </>
            );
          })()}

          <Divider />

          {/* Fee recipient — locked at deploy, cannot be edited after */}
          <SectionTitle>Creator fees</SectionTitle>
          <div className="text-[12px] text-muted leading-relaxed -mt-2">
            You earn <b className="text-base-300">0.50%</b> of every swap on your token (the other 0.50% goes to the protocol treasury).
            Pick which wallet receives those fees — <b className="text-warning">this is locked at deploy and cannot be changed afterwards.</b>
          </div>
          <Field label="Fee recipient" hint="Defaults to the connected wallet">
            <div className="space-y-2">
              <input
                className="input font-mono text-[12px]"
                value={form.feeRecipient}
                onChange={(e) => update("feeRecipient", e.target.value)}
                placeholder={address ?? "0x… leave empty to use your wallet"}
                spellCheck={false}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => update("feeRecipient", "")}
                  className="btn-ghost btn-sm"
                >Use my wallet</button>
                {form.feeRecipient && form.feeRecipient.toLowerCase() === (address ?? "").toLowerCase() && (
                  <span className="chip-base">your wallet</span>
                )}
                {form.feeRecipient && form.feeRecipient.toLowerCase() !== (address ?? "").toLowerCase() && form.feeRecipient.startsWith("0x") && (
                  <span className="chip-warning">external wallet</span>
                )}
              </div>
            </div>
          </Field>

          {error && (
            <div className="rounded-xl2 border border-danger/40 bg-danger/10 text-danger text-sm p-3.5">{error}</div>
          )}

          <button type="submit" disabled={isPending || step !== ""} className="btn-primary btn-lg w-full">
            {(isPending || step !== "") ? <Spinner /> : null}
            {buttonLabel}
          </button>
        </form>
      </div>

      {/* Live summary */}
      <aside className="lg:sticky lg:top-[100px] h-fit space-y-4">
        <div className="panel p-5">
          <SectionTitle>Summary</SectionTitle>
          <div className="flex items-center gap-3 my-4">
            {imgPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imgPreview} alt="" className="w-12 h-12 rounded-xl2 object-cover border border-line2 bg-ink-300" />
            ) : (
              <div className="w-12 h-12 rounded-xl2 bg-gradient-to-br from-base-700/40 to-ink-400 border border-line2" />
            )}
            <div>
              <div className="font-semibold">{form.name || "Unnamed"}</div>
              <div className="text-muted text-xs font-mono">${form.symbol || "TICKER"}</div>
            </div>
          </div>
          <dl className="text-sm divide-y divide-line">
            <Row label="Underlying" value={selectedMarket?.display ?? `#${form.pairIndex}`} />
            <Row label="Leverage" value={`${form.leverage}x`} />
            <Row label="Direction" value={form.buyLong ? "Long" : "Short"} valueClass={form.buyLong ? "text-success" : "text-danger"} />
            <Row label="Supply" value="1,000,000,000" mono />
            <Row label="Initial MC" value="$4,000" />
            <Row label="Graduation MC" value="$40,000" />
            <Row label="Curve target" value="$10,000 reserve" />
            <Row label="LP pairing" value="$9,700 + 25% supply" />
            <Row label="Treasury cut" value="$300 at graduation" />
            <Row label="Swap fee" value="1.00% (0.50 + 0.50)" />
            <Row label="Deploy fee" value="$1 USDC" />
            <Row label="Initial buy" value={`$${form.initialBuyUSDC || "0"} USDC`} mono />
            <Row
              label="Fees go to"
              mono
              value={
                form.feeRecipient && /^0x[a-fA-F0-9]{40}$/.test(form.feeRecipient.trim())
                  ? `${form.feeRecipient.slice(0, 6)}…${form.feeRecipient.slice(-4)}`
                  : address
                    ? `${address.slice(0, 6)}…${address.slice(-4)} (you)`
                    : "your wallet"
              }
            />
          </dl>
        </div>
      </aside>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="label">{children}</div>;
}
function Divider() { return <div className="border-t border-line" />; }
function Field({ label, hint, required, children }: { label: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-sm font-medium">{label}{required && <span className="text-base-500 ml-1">*</span>}</span>
        {hint && <span className="text-[11px] text-muted">{hint}</span>}
      </div>
      {children}
    </label>
  );
}
function Row({ label, value, valueClass = "", mono = false }: { label: string; value: React.ReactNode; valueClass?: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <dt className="text-muted text-xs">{label}</dt>
      <dd className={`text-sm font-medium ${mono ? "font-mono" : ""} ${valueClass}`}>{value}</dd>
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

function SocialField({ icon, value, onChange, placeholder }: { icon: "x" | "telegram" | "website" | "github" | "gitbook"; value: string; onChange: (v: string) => void; placeholder: string }) {
  const Icon = ICONS[icon];
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 w-9 h-9 rounded-xl2 bg-ink-200 border border-line2 text-soft flex items-center justify-center">
        <Icon />
      </span>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

const ICONS = {
  x: () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2H21l-6.52 7.45L22 22h-6.787l-4.78-6.27L4.8 22H2.044l6.965-7.96L2 2h6.93l4.32 5.71L18.244 2Zm-2.38 18h1.86L8.21 4H6.27l9.594 16Z" /></svg>),
  telegram: () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.24 3.64 11.95c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" /></svg>),
  website: () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" stroke="currentColor" strokeWidth="1.6" /></svg>),
  github: () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.6v-2.3c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.2-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2 1-.3 2-.4 3-.4s2 .1 3 .4c2.3-1.5 3.3-1.2 3.3-1.2.7 1.6.2 2.8.1 3.1.8.9 1.2 1.9 1.2 3.2 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1 .8 2.1v3.1c0 .3.2.7.8.6 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z" /></svg>),
  gitbook: () => (<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4V4Z" stroke="currentColor" strokeWidth="1.6" /></svg>),
};

async function persistSocialsBestEffort(form: FormState, who: string) {
  // Try a handful of times — once the indexer picks up TokenCreated the row exists and we can POST socials.
  // Indexer matches by creator; if multiple tokens by same creator exist, we update the newest one.
  for (let attempt = 0; attempt < 6; attempt++) {
    await new Promise((r) => setTimeout(r, 4000));
    try {
      const list = await api.tokens({ limit: 10, sort: "new" });
      const mine = list.tokens.find((t) => t.creator.toLowerCase() === who.toLowerCase() && t.name === form.name);
      if (mine) {
        await api.updateSocials(mine.address, {
          socialX: form.socialX || null,
          socialTelegram: form.socialTelegram || null,
          socialWebsite: form.socialWebsite || null,
          socialGithub: form.socialGithub || null,
          socialGitbook: form.socialGitbook || null,
        });
        return;
      }
    } catch {}
  }
}

// === Initial buy live preview ===
// Replicates the BondingCurve virtual constant-product math off-chain so the user sees
// exactly how many tokens they'll get and what % of supply that represents, before signing.
function InitialBuyPreview({ usdcStr, leverage }: { usdcStr: string; leverage: number }) {
  const n = Number(usdcStr);
  const minByAvantis = Math.ceil(101 / 0.99 / leverage);
  const dynamicMin = Math.max(20, minByAvantis);
  if (!n || n < dynamicMin) {
    return (
      <div className="mt-2 text-[11px] space-y-1">
        {n > 0 && n < dynamicMin && (
          <div className="text-danger">
            ⚠ Below minimum for {leverage}× — needs ≥ ${dynamicMin} (notional must be ≥ $101).
          </div>
        )}
        <div className="text-muted">
          Total charged on launch:{" "}
          <span className="font-mono num">${(1 + (n || 0)).toFixed(2)}</span>{" "}
          <span className="opacity-60">($1 deploy fee + ${n || 0} initial buy)</span>
        </div>
      </div>
    );
  }

  // Curve constants (mirror BondingCurve.sol)
  const VU = 4_444_444_444n; // 1e6
  const VT = 361_111_111_111_111_111_111_111_111n; // 1e18
  const CURVE = 750_000_000n * 10n ** 18n;
  const TOTAL = 1_000_000_000n * 10n ** 18n;

  const grossE6 = BigInt(Math.floor(n * 1_000_000));
  const netE6 = grossE6 - (grossE6 * 100n) / 10_000n; // 1% fee
  const xTotal = VU;
  const yTotal = VT + CURVE;
  const newY = (xTotal * yTotal) / (xTotal + netE6);
  const tokens = yTotal - newY;
  const pctBps = (tokens * 10_000n) / TOTAL;
  const pct = Number(pctBps) / 100;
  const tokensM = Number(tokens / 10n ** 18n) / 1e6;
  const fillsCurve = tokens >= CURVE;
  const notional = n * 0.99 * leverage;

  return (
    <div className="mt-2 space-y-1 text-[11px]">
      <div className="text-soft">
        You receive{" "}
        <span className="font-mono num text-base-300 font-semibold">
          {tokensM.toFixed(tokensM < 1 ? 3 : 2)}M tokens
        </span>{" "}
        ≈ <span className="font-mono num">{pct.toFixed(2)}%</span> of supply
      </div>
      <div className="text-muted">
        Total charged: <span className="font-mono num text-soft">${(1 + n).toFixed(2)}</span>{" "}
        <span className="opacity-60">($1 deploy fee + ${n.toFixed(2)} initial buy)</span>
      </div>
      <div className="text-muted">
        Avantis perp notional:{" "}
        <span className="font-mono num text-soft">${notional.toFixed(2)}</span>{" "}
        <span className="opacity-60">({leverage}× of net ${(n * 0.99).toFixed(2)})</span>
      </div>
      {fillsCurve && (
        <div className="text-warning bg-warning/10 border border-warning/30 rounded px-2 py-1.5 mt-1">
          ⚠ At this size, the curve graduates in the same tx. Token migrates straight to Uniswap V2.
        </div>
      )}
    </div>
  );
}
