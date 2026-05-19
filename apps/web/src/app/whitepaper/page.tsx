import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "basefun whitepaper — Launch coins backed by Avantis perps",
  description:
    "Technical and economic design of basefun: a bonding-curve token launchpad on Base where every token is paired with a real Avantis perpetual position.",
};

export default function Whitepaper() {
  return (
    <div className="max-w-3xl mx-auto animate-fadeUp pb-16">
      <Link href="/" className="text-muted hover:text-white text-sm inline-flex items-center gap-1 mb-6">
        ← Back
      </Link>

      {/* ============ COVER ============ */}
      <header className="mb-12">
        <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-base-400 mb-3">
          Whitepaper · v1
        </div>
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-display font-bold tracking-tight leading-tight">
          basefun
        </h1>
        <p className="text-soft text-base sm:text-lg mt-4 leading-relaxed">
          A bonding-curve token launchpad on Base where every token is paired with a real perpetual
          position on{" "}
          <a className="text-base-400 hover:text-base-300" href="https://avantisfi.com" target="_blank" rel="noreferrer">
            Avantis
          </a>
          . A token&apos;s price moves from two sources: trading activity on the curve, and the leveraged
          performance of an underlying asset.
        </p>
      </header>

      {/* ============ 1 ABSTRACT ============ */}
      <Page n={1} title="Abstract">
        <P>
          Memecoin launchpads aggregate retail attention but leave the asset side empty — tokens have no
          intrinsic exposure beyond the bonding curve. basefun changes that. Every token launched on the
          platform deploys a leveraged-token wrapper (LT) that mirrors a real Avantis perpetual position.
          A buyer of the basefun token is effectively buying a share of a 2×, 3×, or 5× long or short
          position on BTC, ETH, SOL, or any of 99 supported Avantis markets.
        </P>
        <P>
          The bonding curve graduates at $10,000 USDC reserve. On graduation, $9,700 + 242.5M tokens seed
          a permanent Uniswap V2 pool (LP burned at <code className="font-mono text-base-300">0xdead</code>),
          and $300 funds the protocol treasury. The resulting Uni V2 market cap lands exactly at $40,000.
        </P>
      </Page>

      {/* ============ 2 ARCHITECTURE ============ */}
      <Page n={2} title="Architecture">
        <P>basefun has three on-chain components and one off-chain operator.</P>
        <ul className="space-y-3 mt-3">
          <Bullet name="FactoryV2">
            Single entry point for token creation. Deploys a BondingCurveV2 and BasefunToken pair, charges
            the $1 USDC deploy fee, and atomically performs the creator&apos;s mandatory ≥ $20 initial buy.
            Owner-gated <code className="font-mono">migrateToUniV2</code> moves liquidity to Uniswap V2
            once a curve graduates.
          </Bullet>
          <Bullet name="LTFactory">
            Idempotent deployer for LeveragedToken contracts. One LT per <code className="font-mono">(pair, leverage, direction)</code> combination,
            shared across every basefun token that uses the same underlying configuration.
          </Bullet>
          <Bullet name="LeveragedToken">
            ERC-20 representing a fractional share of an aggregated Avantis perp. Mint sends USDC to the
            keeper EOA which immediately opens the perp via Avantis trading. Redeem pulls a proportional
            slice of USDC back. Net asset value reads PnL live from Avantis.
          </Bullet>
          <Bullet name="BondingCurveV2">
            Constant-product virtual-liquidity curve. 1B token supply: 757.5M sold on the curve, 242.5M
            reserved for the Uni V2 LP seed. Routes USDC into the LT on every buy.
          </Bullet>
          <Bullet name="Keeper bot">
            Off-chain Node.js worker. Listens to LT mint events, opens Avantis perps, ensures
            allowances are set, auto-migrates graduated curves to Uniswap V2, and indexes Swap events.
            Persistence: Postgres on Railway.
          </Bullet>
        </ul>
      </Page>

      {/* ============ 3 USER FLOW ============ */}
      <Page n={3} title="User flow">
        <Step n={1} title="Create">
          Pick name, image, underlying market (any of 99 Avantis pairs), direction (long / short), leverage
          (2× / 3× / 5×), creator fee recipient, and the mandatory ≥ $20 initial buy. Supply, curve, and
          fee recipient are <em>immutable</em> after launch.
        </Step>
        <Step n={2} title="Trade">
          Buy or sell with USDC on the bonding curve. Each swap pays a 1% total fee: 0.5% to the protocol
          treasury, 0.5% to the creator wallet. Both transfers happen inline within the same transaction —
          no claim step.
        </Step>
        <Step n={3} title="Curve moves">
          Two sources of price action: spot trading on the curve, and the live PnL of the underlying
          Avantis perpetual. A 5× long token whose underlying rallies 10% sees the LT value gain roughly
          50%, even with zero trading volume.
        </Step>
        <Step n={4} title="Graduate">
          When curve USDC reserve reaches $10,000 (or 757.5M tokens are sold out — whichever first), the
          curve marks itself graduated. The keeper bot then triggers the Uniswap V2 migration: $9,700 +
          242.5M tokens become the pair&apos;s initial liquidity, $300 goes to treasury, and the LP
          tokens are burned at <code className="font-mono">0xdead</code>.
        </Step>
        <Step n={5} title="Post-graduation">
          The bonding curve is permanently retired. All buys and sells now route through the Uniswap V2
          pair. basefun&apos;s frontend detects the graduated state and switches the TradeBox to use the
          Uni V2 Router automatically.
        </Step>
      </Page>

      {/* ============ 4 ECONOMICS ============ */}
      <Page n={4} title="Economics">
        <KV k="Total supply" v="1,000,000,000" />
        <KV k="On the bonding curve" v="757,500,000  (75.75%)" />
        <KV k="Reserved for Uni V2 LP" v="242,500,000  (24.25%)" />
        <KV k="Initial market cap" v="~$5,300" />
        <KV k="Graduation reserve" v="$10,000 USDC" />
        <KV k="LP seed at graduation" v="$9,700 + 242,500,000 tokens" />
        <KV k="Treasury cut at graduation" v="$300" />
        <KV k="Post-graduation market cap" v="$40,000" />
        <KV k="Deploy fee" v="$1 USDC per token created" />
        <KV k="Initial buy floor" v="$20 USDC (creator only)" />
        <KV k="Swap fee" v="1.00%" />
        <KV k="Swap fee split" v="0.50% protocol + 0.50% creator" />
        <KV k="Subsequent buys / sells" v="any amount, no minimum" />
        <KV k="LP token recipient" v="0x000…dead  (burn)" />

        <div className="mt-6 panel p-5">
          <div className="text-[11px] font-mono uppercase tracking-wider text-base-400 mb-2">
            Price math at the LP seed
          </div>
          <pre className="text-[12px] font-mono text-soft overflow-x-auto whitespace-pre-wrap">
{`price = $9,700 / 242,500,000  =  $0.00004 per token
mcap  = $0.00004 × 1,000,000,000  =  $40,000`}
          </pre>
        </div>
      </Page>

      {/* ============ 5 TREASURY USE ============ */}
      <Page n={5} title="How treasury fees are used">
        <P>
          All protocol treasury revenue flows back into <strong className="text-white">building basefun</strong>.
          The wallet is operated by the founding team and the funds are reserved for two explicit purposes:
        </P>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
          <UsageCard title="Development" icon="◯">
            Smart contract audits, Avantis integration upkeep, oracle and RPC infrastructure, keeper bot
            hosting, frontend iteration, security upgrades, and ongoing maintenance. Most importantly:
            funding new product surfaces (analytics, mobile-native flows, cross-chain bridges).
          </UsageCard>
          <UsageCard title="Marketing" icon="◯">
            Brand campaigns, creator partnerships, paid acquisition on X and Telegram, community
            incentives, hackathon sponsorships, and event presence. Marketing budget keeps basefun
            front-of-mind for token creators looking for asymmetric upside.
          </UsageCard>
        </div>
        <P className="mt-5">
          Three revenue streams feed the treasury:
        </P>
        <ul className="space-y-2 mt-2">
          <Bullet name="$1 deploy fee">Paid by the creator at token launch.</Bullet>
          <Bullet name="0.50% swap fee">Half of the 1% swap tax on every buy and sell on the bonding curve.</Bullet>
          <Bullet name="$300 graduation cut">One-time payout when a curve reaches the $10,000 graduation reserve.</Bullet>
        </ul>
        <P className="mt-5 text-muted text-[13px] italic">
          The remaining 0.50% of every swap goes directly to the creator&apos;s chosen fee recipient
          address, which is immutable once the token is deployed.
        </P>
      </Page>

      {/* ============ 6 ROADMAP ============ */}
      <Page n={6} title="Roadmap">
        <Step n={1} title="V1 — Live now">
          Bonding curve + Avantis LT, automatic graduation to Uniswap V2 with LP burn, live MC chart with
          OHLC across 10 timeframes, holders + earnings + positions surfaces, Uni V2 in-app swap once
          graduated.
        </Step>
        <Step n={2} title="V1.1 — Next">
          Per-token referral codes (creator can boost their cut), push notifications on graduation,
          batch mint aggregation in the keeper so micro-buys have zero drift, richer analytics
          surfaces.
        </Step>
        <Step n={3} title="V2">
          Multi-chain expansion (Solana via Drift, Hyperliquid spot tokens), governance token for
          protocol parameter updates, customizable bonding curves per creator.
        </Step>
      </Page>

      {/* ============ 7 CONTRACTS ============ */}
      <Page n={7} title="Contracts (Base mainnet)">
        <P className="text-[13px] text-muted">
          Live contract addresses. Verify on{" "}
          <a className="text-base-400 hover:text-base-300" href="https://basescan.org" target="_blank" rel="noreferrer">
            BaseScan
          </a>{" "}
          before interacting.
        </P>
        <div className="space-y-2 mt-3">
          <AddrRow label="FactoryV2" addr="0x4ac796dcff36374f3b19dfc0ae1f109e923e48a6" />
          <AddrRow label="LTFactory" addr="0xe082d0d78bf83846b0ea321fe794867e4b6c3779" />
          <AddrRow label="USDC (Base)" addr="0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" />
          <AddrRow label="Uni V2 Router" addr="0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24" />
          <AddrRow label="Avantis Trading" addr="0x44914408af82bC9983bbb330e3578E1105e11d4e" />
        </div>
      </Page>

      {/* CTA */}
      <div className="mt-16 panel p-6 sm:p-8 text-center bg-grad-hero">
        <div className="text-sm text-soft">Ready to launch your token?</div>
        <Link href="/create" className="btn-primary mt-4 inline-flex">
          Create a token →
        </Link>
      </div>
    </div>
  );
}

/* ===========================================================
 * Local components — kept inline so the whitepaper is a single
 * self-contained file. No styling escapes to globals.
 * =========================================================== */

function Page({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12 sm:mt-14">
      <div className="flex items-baseline gap-3 mb-5 pb-3 border-b border-line">
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-base-400 num">
          §{n}
        </span>
        <h2 className="text-xl sm:text-2xl font-display font-semibold tracking-tight">{title}</h2>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function P({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-soft text-[15px] leading-relaxed ${className}`}>{children}</p>;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="panel p-5 flex gap-4">
      <div className="shrink-0 w-9 h-9 rounded-xl bg-base-500/15 text-base-300 font-bold flex items-center justify-center border border-base-500/30 num">
        {n}
      </div>
      <div className="min-w-0">
        <div className="font-semibold mb-1 text-white">{title}</div>
        <div className="text-sm text-soft leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

function Bullet({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <li className="panel p-4">
      <div className="font-mono text-[11px] uppercase tracking-wider text-base-400 mb-1">{name}</div>
      <div className="text-sm text-soft leading-relaxed">{children}</div>
    </li>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-line last:border-none gap-4">
      <div className="text-sm text-muted">{k}</div>
      <div className="text-sm font-medium num text-white text-right">{v}</div>
    </div>
  );
}

function UsageCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <div className="panel p-5">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-base-400 text-lg">{icon}</span>
        <span className="font-semibold text-white">{title}</span>
      </div>
      <div className="text-sm text-soft leading-relaxed">{children}</div>
    </div>
  );
}

function AddrRow({ label, addr }: { label: string; addr: string }) {
  return (
    <a
      href={`https://basescan.org/address/${addr}`}
      target="_blank"
      rel="noreferrer"
      className="flex items-center justify-between gap-3 py-3 px-4 panel hover:border-base-500/40 transition-colors"
    >
      <span className="text-[13px] text-muted">{label}</span>
      <span className="font-mono text-[11px] sm:text-[12px] text-base-300 truncate">
        {addr}
      </span>
    </a>
  );
}
