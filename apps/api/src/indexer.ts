import { FACTORY_ABI, CURVE_ABI, ERC20_ABI } from "./abis.js";
import { publicClient } from "./chain.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { verifyBasefunToken } from "./verify.js";
import type { Address } from "viem";
import { getAddress, parseAbiItem, parseEventLogs } from "viem";

// Standard ERC-20 Transfer event signature. We listen to it on every BasefunToken
// the indexer knows about so /tokens/:address/holders can serve the holder list.
const TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);
// Uniswap V2 swap event — emitted by every pair contract on every swap. Once a
// token graduates we record these as Trade rows so the UI shows post-grad trades.
const UNI_V2_SWAP_EVENT = parseAbiItem(
  "event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)",
);
const ZERO_ADDR = "0x0000000000000000000000000000000000000000";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
const UNI_V2_FACTORY_BASE = "0x8909Dc15e40173Ff4699343b6eB8132c65e18eC6" as const;
const UNI_V2_FACTORY_ABI = [{
  type: "function", stateMutability: "view", name: "getPair",
  inputs: [{ type: "address" }, { type: "address" }],
  outputs: [{ type: "address" }],
}] as const;
const UNI_V2_PAIR_ABI = [{
  type: "function", stateMutability: "view", name: "token0",
  inputs: [], outputs: [{ type: "address" }],
}] as const;

// Block-range size when catching up from a stale cursor. Small enough that the
// per-iteration latency from new tokens is tiny (<2s end-to-end at 1s tail poll).
const CHUNK = 200n;
// Tail polling interval — how often we ask for the latest head once caught up.
// Base produces a block every ~2s, so 1s gives us at-most-2s indexing latency.
const TAIL_POLL_MS = 1_000;

async function refreshTokenStats(tokenAddr: Address, curveAddr: Address) {
  const [reserve, spot, remaining, graduated] = await Promise.all([
    publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "getReserveUSDC" }),
    publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "spotPriceUSDC" }),
    publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "tokensRemaining" }),
    publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "graduated" }),
  ]);
  const totalSupply = 1_000_000_000n * 10n ** 18n;
  const curveSupply = 750_000_000n * 10n ** 18n;
  const sold = (curveSupply - remaining).toString();
  await prisma.token.update({
    where: { address: getAddress(tokenAddr) },
    data: {
      reserveUSDC: reserve.toString(),
      spotPriceUSDC: spot.toString(),
      tokensSoldFromCurve: sold,
      graduated: Boolean(graduated),
    },
  });
  void totalSupply;
}

async function ensureTokenRow(tokenAddr: Address, curveAddr: Address, fromEvent?: {
  creator: string; name: string; symbol: string; pairIndex: bigint; leverage: bigint; buyLong: boolean;
}) {
  const existing = await prisma.token.findUnique({ where: { address: getAddress(tokenAddr) } });
  if (existing) return existing;

  let creator = fromEvent?.creator;
  let name = fromEvent?.name;
  let symbol = fromEvent?.symbol;
  let pairIndex = fromEvent?.pairIndex;
  let leverage = fromEvent?.leverage;
  let buyLong = fromEvent?.buyLong;
  if (!creator) {
    const [c, n, s, pi, lev, bl] = await Promise.all([
      publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "creator" }),
      publicClient.readContract({ address: tokenAddr, abi: ERC20_ABI, functionName: "name" }),
      publicClient.readContract({ address: tokenAddr, abi: ERC20_ABI, functionName: "symbol" }),
      publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "pairIndex" }),
      publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "leverage" }),
      publicClient.readContract({ address: curveAddr, abi: CURVE_ABI, functionName: "buyLong" }),
    ]);
    creator = c as string; name = n as string; symbol = s as string;
    pairIndex = pi as bigint; leverage = lev as bigint; buyLong = bl as boolean;
  }
  let imageURI = "", description = "", socials = "";
  try {
    [imageURI, description, socials] = await Promise.all([
      publicClient.readContract({ address: tokenAddr, abi: ERC20_ABI, functionName: "imageURI" }) as Promise<string>,
      publicClient.readContract({ address: tokenAddr, abi: ERC20_ABI, functionName: "description" }) as Promise<string>,
      publicClient.readContract({ address: tokenAddr, abi: ERC20_ABI, functionName: "socials" }) as Promise<string>,
    ]);
  } catch {}

  return prisma.token.create({
    data: {
      address: getAddress(tokenAddr),
      curveAddress: getAddress(curveAddr),
      creator: getAddress(creator!),
      name: name!,
      symbol: symbol!,
      imageURI, description, socials,
      pairIndex: Number(pairIndex),
      leverage: Number(leverage! / 10_000_000_000n),
      buyLong: buyLong!,
    },
  });
}

/** Submit BaseScan verification for a freshly created BasefunToken and persist
 * the result on the Token row. Best-effort: failures stay on `pending` and a
 * future run can be retried by clearing `verified` back to 'pending'. */
async function verifyAndPersist(tokenAddr: Address): Promise<void> {
  try {
    const tok = await prisma.token.findUnique({ where: { address: getAddress(tokenAddr) } });
    if (!tok) return;
    if (tok.verified === "verified" || tok.verified === "already") return; // idempotent
    const res = await verifyBasefunToken({
      address: getAddress(tokenAddr),
      name: tok.name,
      symbol: tok.symbol,
      imageURI: tok.imageURI,
      description: tok.description,
      socials: tok.socials,
      curve: getAddress(tok.curveAddress) as Address,
    });
    await prisma.token.update({
      where: { address: tok.address },
      data: { verified: res.status === "verified" || res.status === "already" ? "verified" : res.status },
    });
    console.log(`[verify] ${tok.symbol} ${tokenAddr} → ${res.status} (${res.message.slice(0, 80)})`);
  } catch (e) {
    console.warn(`[verify] failed for ${tokenAddr}:`, (e as Error).message);
  }
}

async function processRange(fromBlock: bigint, toBlock: bigint) {
  // Factory: TokenCreated
  const createdLogs = await publicClient.getContractEvents({
    address: config.factoryAddress,
    abi: FACTORY_ABI,
    eventName: "TokenCreated",
    fromBlock,
    toBlock,
  });

  for (const log of createdLogs) {
    const args = log.args as {
      token: Address; curve: Address; creator: Address; name: string;
      symbol: string; pairIndex: bigint; leverage: bigint; buyLong: boolean;
    };
    await ensureTokenRow(args.token, args.curve, args);
    await refreshTokenStats(args.token, args.curve);
    // Kick off BaseScan verification asynchronously. We don't await — let it
    // run in the background, the Token row's `verified` column captures the
    // outcome. The function itself is idempotent ("already verified" → success).
    void verifyAndPersist(args.token);
  }

  // Curves: Bought/Sold across all known curves
  const tokens = await prisma.token.findMany({ select: { address: true, curveAddress: true } });
  if (tokens.length === 0) return;
  const curveAddrs = tokens.map(t => getAddress(t.curveAddress) as Address);

  const tradeLogs = await publicClient.getLogs({
    address: curveAddrs,
    events: CURVE_ABI.filter(x => x.type === "event") as any,
    fromBlock,
    toBlock,
  });

  for (const raw of tradeLogs) {
    const parsed = parseEventLogs({ abi: CURVE_ABI, logs: [raw] })[0];
    if (!parsed) continue;
    const tok = tokens.find(t => getAddress(t.curveAddress) === getAddress(parsed.address));
    if (!tok) continue;
    const block = await publicClient.getBlock({ blockNumber: parsed.blockNumber! });

    if (parsed.eventName === "Bought" || parsed.eventName === "Sold") {
      const isBuy = parsed.eventName === "Bought";
      const args = parsed.args as any;
      await prisma.trade.upsert({
        where: { txHash_logIndex: { txHash: parsed.transactionHash!, logIndex: Number(parsed.logIndex) } },
        create: {
          txHash: parsed.transactionHash!,
          logIndex: Number(parsed.logIndex),
          tokenAddress: tok.address,
          side: isBuy ? "BUY" : "SELL",
          trader: getAddress(isBuy ? args.buyer : args.seller),
          usdcAmount: (isBuy ? args.usdcIn : args.usdcOut).toString(),
          tokenAmount: (isBuy ? args.tokensOut : args.tokensIn).toString(),
          reserveAfter: args.reserveAfter.toString(),
          blockNumber: Number(parsed.blockNumber),
          blockTime: new Date(Number(block.timestamp) * 1000),
        },
        update: {},
      });
      await refreshTokenStats(tok.address as Address, tok.curveAddress as Address);
    } else if (parsed.eventName === "Graduated") {
      // Resolve the Uniswap V2 pair address now so subsequent Swap event scans
      // know where to look. The pair may not exist yet (migrateToUniV2 is a
      // separate tx that follows Graduated); we'll retry on the next tick if so.
      let pair: string | null = null;
      try {
        const p = await publicClient.readContract({
          address: UNI_V2_FACTORY_BASE,
          abi: UNI_V2_FACTORY_ABI,
          functionName: "getPair",
          args: [tok.address as Address, USDC_BASE],
        });
        if (p && p !== ZERO_ADDR) pair = getAddress(p);
      } catch {}
      await prisma.token.update({
        where: { address: tok.address },
        data: {
          graduated: true,
          graduationTxHash: parsed.transactionHash!,
          ...(pair ? { uniV2Pair: pair } : {}),
        },
      });
    }
  }

  // For any graduated token whose pair we haven't resolved yet (e.g. Graduated
  // and migrateToUniV2 landed in different chunks), try resolving it now.
  const orphans = await prisma.token.findMany({
    where: { graduated: true, uniV2Pair: null },
    select: { address: true },
  });
  for (const orph of orphans) {
    try {
      const p = await publicClient.readContract({
        address: UNI_V2_FACTORY_BASE,
        abi: UNI_V2_FACTORY_ABI,
        functionName: "getPair",
        args: [orph.address as Address, USDC_BASE],
      });
      if (p && p !== ZERO_ADDR) {
        await prisma.token.update({
          where: { address: orph.address },
          data: { uniV2Pair: getAddress(p) },
        });
      }
    } catch {}
  }

  // Uni V2 Swap events for every token that's already migrated. Recorded as
  // Trade rows so the front-end's Trades tab keeps populating post-graduation.
  const gradTokens = await prisma.token.findMany({
    where: { graduated: true, uniV2Pair: { not: null } },
    select: { address: true, uniV2Pair: true },
  });
  if (gradTokens.length > 0) {
    const pairAddrs = gradTokens
      .map((t) => t.uniV2Pair!)
      .map((a) => getAddress(a) as Address);
    const swapLogs = await publicClient.getLogs({
      address: pairAddrs,
      event: UNI_V2_SWAP_EVENT,
      fromBlock,
      toBlock,
    });
    // Cache token0 per pair so we know which side of the swap is the basefun token.
    const token0Cache = new Map<string, string>();
    for (const lg of swapLogs) {
      const pairLc = lg.address.toLowerCase();
      const tok = gradTokens.find((t) => t.uniV2Pair!.toLowerCase() === pairLc);
      if (!tok) continue;
      let t0 = token0Cache.get(pairLc);
      if (!t0) {
        try {
          t0 = (await publicClient.readContract({
            address: lg.address,
            abi: UNI_V2_PAIR_ABI,
            functionName: "token0",
          })) as string;
          token0Cache.set(pairLc, t0.toLowerCase());
        } catch { continue; }
      }
      const tokenIsToken0 = t0.toLowerCase() === tok.address.toLowerCase();
      const { amount0In, amount1In, amount0Out, amount1Out, to } = lg.args as {
        amount0In: bigint; amount1In: bigint; amount0Out: bigint; amount1Out: bigint;
        sender: Address; to: Address;
      };
      // BUY (USDC -> token):  user puts in USDC, gets token
      // SELL (token -> USDC): user puts in token, gets USDC
      const usdcIn  = tokenIsToken0 ? amount1In  : amount0In;
      const usdcOut = tokenIsToken0 ? amount1Out : amount0Out;
      const tokIn   = tokenIsToken0 ? amount0In  : amount1In;
      const tokOut  = tokenIsToken0 ? amount0Out : amount1Out;
      const isBuy = usdcIn > 0n && tokOut > 0n;
      const usdcAmount = isBuy ? usdcIn : usdcOut;
      const tokenAmount = isBuy ? tokOut : tokIn;
      if (usdcAmount === 0n && tokenAmount === 0n) continue;
      const block = await publicClient.getBlock({ blockNumber: lg.blockNumber! });
      await prisma.trade.upsert({
        where: { txHash_logIndex: { txHash: lg.transactionHash!, logIndex: Number(lg.logIndex) } },
        create: {
          txHash: lg.transactionHash!,
          logIndex: Number(lg.logIndex),
          tokenAddress: tok.address,
          side: isBuy ? "BUY" : "SELL",
          trader: getAddress(to),
          usdcAmount: usdcAmount.toString(),
          tokenAmount: tokenAmount.toString(),
          reserveAfter: "0", // not meaningful for Uni V2 trades; column kept for schema parity
          blockNumber: Number(lg.blockNumber),
          blockTime: new Date(Number(block.timestamp) * 1000),
        },
        update: {},
      });
    }
  }

  // Holder tracking: ERC-20 Transfer events on every known token. Each Transfer
  // is keyed by (txHash, logIndex) in HolderTransferCursor so a crash-restart
  // mid-range can't re-apply the same delta twice. Balance updates use atomic
  // SQL (existing || 0 + delta) so concurrent runs don't read-modify-write race.
  const tokenAddrs = tokens.map(t => getAddress(t.address) as Address);
  const transferLogs = await publicClient.getLogs({
    address: tokenAddrs,
    event: TRANSFER_EVENT,
    fromBlock,
    toBlock,
  });
  for (const lg of transferLogs) {
    const { from, to, value } = lg.args as { from: Address; to: Address; value: bigint };
    const tokenAddr = getAddress(lg.address);
    const txHash = lg.transactionHash!;
    const logIndex = Number(lg.logIndex);
    // Insert the (txHash, logIndex) marker first; if it already exists we
    // bail out — the balance has already been applied for this log.
    try {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "HolderTransferCursor" ("txHash","logIndex","tokenAddress","createdAt")
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
        txHash, logIndex, tokenAddr,
      );
    } catch {
      continue; // duplicate (txHash, logIndex) — already processed
    }
    // Now apply the balance deltas atomically. Two updates: sender (debit)
    // and recipient (credit). Mint = from zero, burn = to zero.
    const valStr = value.toString();
    if (from && from !== ZERO_ADDR) {
      const sender = getAddress(from);
      await prisma.$executeRawUnsafe(
        `INSERT INTO "Holder" ("tokenAddress","address","balance","updatedAt")
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT ("tokenAddress","address") DO UPDATE
         SET "balance" = ("Holder"."balance"::numeric - EXCLUDED."balance"::numeric)::text,
             "updatedAt" = CURRENT_TIMESTAMP`,
        tokenAddr, sender, valStr,
      );
    }
    if (to && to !== ZERO_ADDR) {
      const recipient = getAddress(to);
      await prisma.$executeRawUnsafe(
        `INSERT INTO "Holder" ("tokenAddress","address","balance","updatedAt")
         VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
         ON CONFLICT ("tokenAddress","address") DO UPDATE
         SET "balance" = ("Holder"."balance"::numeric + EXCLUDED."balance"::numeric)::text,
             "updatedAt" = CURRENT_TIMESTAMP`,
        tokenAddr, recipient, valStr,
      );
    }
  }
}

export async function runIndexer(): Promise<void> {
  if (config.factoryAddress === "0x0000000000000000000000000000000000000000") {
    console.warn("[indexer] FACTORY_ADDRESS not set, skipping indexer loop");
    return;
  }

  // Get or seed cursor
  let cursor = await prisma.indexerCursor.findUnique({ where: { id: "main" } });
  if (!cursor) {
    cursor = await prisma.indexerCursor.create({
      data: { id: "main", lastBlock: Number(config.startBlock) },
    });
  }

  // Re-read cursor from DB on every outer iteration so a hot reset (e.g. operator
  // bumping IndexerCursor.lastBlock manually) is picked up immediately. Without this
  // a long-lived in-memory cursor would silently overwrite the operator's value.
  while (true) {
    try {
      const fresh = await prisma.indexerCursor.findUnique({ where: { id: "main" } });
      if (fresh) cursor = fresh;
      const head = await publicClient.getBlockNumber();
      let from: bigint = BigInt(cursor.lastBlock) + 1n;
      if (from > head) {
        // Caught up — short tail-poll loop so a freshly minted token shows up
        // in ~1 block of head (≈ 2s on Base).
        await new Promise(r => setTimeout(r, TAIL_POLL_MS));
        continue;
      }
      while (from <= head) {
        const to: bigint = from + CHUNK - 1n > head ? head : from + CHUNK - 1n;
        // Only log gap catch-up, not every tail tick — keeps logs readable.
        if (head - from > CHUNK) console.log(`[indexer] catchup ${from} -> ${to} (head ${head})`);
        await processRange(from, to);
        cursor = await prisma.indexerCursor.update({
          where: { id: "main" },
          data: { lastBlock: Number(to) },
        });
        from = to + 1n;
      }
    } catch (err) {
      console.error("[indexer] error", err);
      await new Promise(r => setTimeout(r, 5_000));
    }
  }
}

// allow running standalone: `pnpm indexer`
if (import.meta.url === `file://${process.argv[1]}`) {
  runIndexer().catch((e) => { console.error(e); process.exit(1); });
}
