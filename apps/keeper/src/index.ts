import { formatUnits, getAddress, parseAbiItem } from "viem";
import { AVANTIS, config } from "./config.js";
import { account, publicClient, walletClient } from "./chain.js";
import { log } from "./logger.js";
import { AVANTIS_TRADING_ABI, CURVE_ABI, ERC20_ABI, FACTORY_V2_ABI, LT_ABI } from "./abis.js";
import { ensureKeeperSchema, prisma } from "./db.js";
import {
  enqueuePendingMint,
  getFactoryCursor,
  getLT,
  listPendingMints,
  loadAllLTs,
  markMintDone,
  markMintFailed,
  setFactoryCursor,
  upsertLT,
  type LTState,
} from "./state.js";

const ZERO_ADDR = "0x0000000000000000000000000000000000000000" as `0x${string}`;
const LT_DEPLOYED = parseAbiItem(
  "event LTDeployed(address indexed lt, uint256 pairIndex, uint256 leverage, bool buyLong)",
);

/** Walk LTFactory.LTDeployed events from our durable cursor up to head. Idempotent. */
async function discoverLTs(): Promise<void> {
  const head = await publicClient.getBlockNumber();
  let from = await getFactoryCursor();
  if (from === 0n) {
    // Cold boot: start from the configured LTFactory deploy block so we catch any
    // LT created while the keeper was down. If unset, fall back to (head - 5000).
    from = config.ltFactoryStartBlock > 0n
      ? config.ltFactoryStartBlock
      : (head > 5000n ? head - 5000n : 0n);
    log.info({ from: Number(from), head: Number(head) }, "cold boot — backfilling LTDeployed");
  }
  if (from > head) return;

  // Base RPC tends to cap getLogs at ~10k blocks; chunk defensively.
  const CHUNK = 9_000n;
  let cursor = from;
  while (cursor <= head) {
    const to = cursor + CHUNK > head ? head : cursor + CHUNK;
    const logs = await publicClient.getLogs({
      address: config.ltFactoryAddress,
      event: LT_DEPLOYED,
      fromBlock: cursor,
      toBlock: to,
    });
    for (const lg of logs) {
      const args = lg.args as {
        lt: `0x${string}`; pairIndex: bigint; leverage: bigint; buyLong: boolean;
      };
      const a = getAddress(args.lt);
      const existing = await getLT(a);
      if (existing) continue;
      await upsertLT({
        address: a,
        pairIndex: Number(args.pairIndex),
        leverage: args.leverage,
        buyLong: args.buyLong,
        // Start scanning the LT's own events from the block it was deployed.
        lastProcessedBlock: lg.blockNumber! - 1n,
      });
      log.info({ lt: a, pairIndex: Number(args.pairIndex) }, "registered LT");
      await maybeSetDelegate(a);
      // Approve USDC → LT so users can `sell` immediately. Without this the
      // LT's redeem reverts at `transferFrom(keeper, LT, usdc)`.
      await ensureLTAllowance(a);
    }
    cursor = to + 1n;
  }
  await setFactoryCursor(head);
}

/** No-op: the keeper EOA is the trader itself, so we call Trading.openTrade
 * directly without any delegation wrapper. Kept as a stub for the discovery loop. */
async function maybeSetDelegate(_ltAddress: `0x${string}`): Promise<void> {
  // Earlier versions tried `setDelegate(LT)` followed by `delegatedAction(keeper, …)`,
  // but Avantis' delegatedAction requires the delegate to be calling on behalf of
  // a *separate* trader that ran setDelegate(keeper) — which can't apply when the
  // keeper IS the trader. So we just call openTrade as the keeper directly.
  return;
}

/** Scan a single LT for new Minted/Redeemed events since its persisted cursor. */
async function processLTEvents(state: LTState): Promise<void> {
  const head = await publicClient.getBlockNumber();
  const from = state.lastProcessedBlock + 1n;
  if (from > head) return;

  const CHUNK = 9_000n;
  let cursor = from;
  while (cursor <= head) {
    const to = cursor + CHUNK > head ? head : cursor + CHUNK;
    const logs = await publicClient.getLogs({
      address: state.address,
      fromBlock: cursor,
      toBlock: to,
      events: [
        parseAbiItem("event Minted(address indexed minter, uint256 usdcIn, uint256 ltOut, uint256 newSupply)"),
        parseAbiItem("event Redeemed(address indexed redeemer, uint256 ltIn, uint256 usdcOut, uint256 newSupply)"),
      ],
    });
    for (const lg of logs) {
      if (lg.eventName === "Minted") {
        const { usdcIn } = lg.args as { usdcIn: bigint };
        log.info(
          { lt: state.address, usdc: formatUnits(usdcIn, 6), tx: lg.transactionHash },
          "Minted → queueing openTrade",
        );
        await enqueuePendingMint({
          txHash: lg.transactionHash!,
          ltAddress: state.address,
          usdc: usdcIn,
          blockNumber: lg.blockNumber!,
        });
      } else if (lg.eventName === "Redeemed") {
        const { usdcOut } = lg.args as { usdcOut: bigint };
        log.info(
          { lt: state.address, usdc: formatUnits(usdcOut, 6) },
          "Redeemed — keeper already paid out via LT.redeem; perp size unchanged",
        );
      }
    }
    cursor = to + 1n;
  }
  state.lastProcessedBlock = head;
  await upsertLT(state);
}

async function ensureAvantisAllowance(): Promise<void> {
  // Avantis Trading pulls collateral via TradingStorage (verified by the
  // transferFrom revert we hit on the first openTrade) so the allowance has to
  // go to *both* contracts.
  for (const spender of [AVANTIS.Trading, AVANTIS.TradingStorage]) {
    const allowance = (await publicClient.readContract({
      address: AVANTIS.USDC,
      abi: ERC20_ABI,
      functionName: "allowance",
      args: [account.address, spender],
    })) as bigint;
    if (allowance >= 1_000_000_000n) continue;
    log.info({ spender }, "approving USDC → Avantis");
    const hash = await walletClient.writeContract({
      address: AVANTIS.USDC,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [spender, (1n << 256n) - 1n],
    });
    await publicClient.waitForTransactionReceipt({ hash });
  }
}

/** Approve USDC from the keeper to the given LT contract. Required so the LT's
 * redeem path can `transferFrom(keeper, LT, usdc)` when users sell on the curve.
 * Idempotent — skips if allowance is already set to max-ish. */
async function ensureLTAllowance(ltAddress: `0x${string}`): Promise<void> {
  const allowance = (await publicClient.readContract({
    address: AVANTIS.USDC,
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [account.address, ltAddress],
  })) as bigint;
  if (allowance >= 1_000_000_000n) return;
  log.info({ lt: ltAddress }, "approving USDC → LT");
  const hash = await walletClient.writeContract({
    address: AVANTIS.USDC,
    abi: ERC20_ABI,
    functionName: "approve",
    args: [ltAddress, (1n << 256n) - 1n],
  });
  await publicClient.waitForTransactionReceipt({ hash });
}

/** Convert pending mints into real Avantis perps by calling Trading.openTrade
 * directly as the keeper. (No delegatedAction wrapper — the keeper IS the trader.) */
async function flushPendingMints(state: LTState): Promise<void> {
  const pending = await listPendingMints(state.address);
  if (pending.length === 0) return;
  await ensureAvantisAllowance();

  for (const m of pending) {
    try {
      const trade = {
        trader: account.address,
        pairIndex: BigInt(state.pairIndex),
        index: 0n,
        initialPosToken: 0n,
        positionSizeUSDC: m.usdc,
        openPrice: 0n,
        buy: state.buyLong,
        leverage: state.leverage,
        tp: 0n,
        sl: 0n,
        timestamp: BigInt(Math.floor(Date.now() / 1000)),
      } as const;
      log.info({ usdc: formatUnits(m.usdc, 6), mintTx: m.txHash }, "openTrade direct (keeper as trader)");
      const hash = await walletClient.writeContract({
        address: AVANTIS.Trading,
        abi: AVANTIS_TRADING_ABI,
        functionName: "openTrade",
        args: [trade, 0, 30_000_000_000n], // _type=0 LEGACY market, slippage=3% (3e10)
        value: 200_000_000_000_000n, // 0.0002 ETH execution fee
      });
      const rcpt = await publicClient.waitForTransactionReceipt({ hash });
      if (rcpt.status !== "success") throw new Error(`tx reverted: ${hash}`);

      // Mark the mint done IMMEDIATELY after openTrade succeeds. The next step
      // (notePositionOpened) is best-effort metadata — even if it fails we must
      // NOT reopen the perp, or the user gets two positions for one mint.
      await markMintDone(m.txHash);
      log.info({ tx: hash, mintTx: m.txHash }, "openTrade landed");

      // Bookkeeping: tell the LT contract a new trade exists. Idempotent on the
      // contract side via the `onlyKeeper` modifier + monotonic index.
      try {
        const noteHash = await walletClient.writeContract({
          address: state.address,
          abi: LT_ABI,
          functionName: "notePositionOpened",
        });
        await publicClient.waitForTransactionReceipt({ hash: noteHash });
      } catch (e) {
        log.warn({ lt: state.address, err: (e as Error).message }, "notePositionOpened failed (non-fatal)");
      }
    } catch (e) {
      const msg = (e as Error).message;
      log.error({ err: msg, mintTx: m.txHash }, "flushPendingMints failed; will retry next tick");
      await markMintFailed(m.txHash, msg);
      // Continue with the next pending mint instead of breaking — a poison
      // message (e.g. user account closed, Avantis paused for the pair) used
      // to stall the whole queue.
      continue;
    }
  }
}

/** Scan basefun tokens, find any whose curve is graduated but whose Uni V2
 * migration hasn't been triggered yet, and call Factory.migrateToUniV2 on each.
 * Idempotent — the contract gates with `require(graduated, ...)` and the
 * `addLiquidity` step will revert silently if the pair already has liquidity
 * (we don't double-fire because we check the curve's USDC balance > 0 too). */
async function checkAndMigrateGraduated(): Promise<void> {
  if (config.factoryAddress === ZERO_ADDR) return;
  // Pull every curve we know about from the api's Token table — the indexer
  // owns this table; we only read.
  type Row = { curveAddress: string; symbol: string; graduated: boolean };
  const rows = await prisma.$queryRawUnsafe<Row[]>(
    `SELECT "curveAddress", "symbol", "graduated" FROM "Token" WHERE "graduated" = true`,
  ).catch(() => [] as Row[]);
  if (rows.length === 0) return;
  for (const row of rows) {
    const curveAddr = getAddress(row.curveAddress);
    try {
      // If the curve still holds USDC the migration hasn't been triggered yet.
      // (Post-migration the curve transfers everything to the Factory which then
      // pushes it into the Uni V2 pair.)
      const curveUsdc = (await publicClient.readContract({
        address: AVANTIS.USDC,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: [curveAddr],
      })) as bigint;
      if (curveUsdc === 0n) continue; // already migrated (or empty edge case)
      // Sanity: the on-chain `graduated()` may be ahead of our DB row. Re-read.
      const grad = (await publicClient.readContract({
        address: curveAddr,
        abi: CURVE_ABI,
        functionName: "graduated",
      })) as boolean;
      if (!grad) continue;
      log.info({ curve: curveAddr, symbol: row.symbol, usdc: formatUnits(curveUsdc, 6) }, "migrating graduated curve → Uni V2");
      const hash = await walletClient.writeContract({
        address: config.factoryAddress,
        abi: FACTORY_V2_ABI,
        functionName: "migrateToUniV2",
        args: [curveAddr],
      });
      const rcpt = await publicClient.waitForTransactionReceipt({ hash });
      if (rcpt.status === "success") {
        log.info({ curve: curveAddr, tx: hash }, "Uni V2 migration landed");
      } else {
        log.error({ curve: curveAddr, tx: hash }, "migration tx reverted");
      }
    } catch (e) {
      log.error({ curve: curveAddr, err: (e as Error).message }, "migration attempt failed");
    }
  }
}

async function main(): Promise<void> {
  log.info(
    { keeper: account.address, ltFactory: config.ltFactoryAddress, rpc: config.rpcUrl },
    "basefun keeper booting",
  );

  // Materialize our tables idempotently — we share the DB with the api service,
  // so prisma db push isn't safe (it would try to drop the api's tables).
  await ensureKeeperSchema();

  if (config.ltFactoryAddress === ZERO_ADDR) {
    log.warn("LT_FACTORY_ADDRESS is zero — idling until set");
  } else {
    await discoverLTs();
    // Boot-time reconciliation: every LT we know about (including ones discovered
    // before ensureLTAllowance existed) needs USDC approved so sells don't revert.
    for (const lt of await loadAllLTs()) {
      try { await ensureLTAllowance(lt.address); }
      catch (e) { log.warn({ lt: lt.address, err: (e as Error).message }, "boot ensureLTAllowance failed"); }
    }
  }

  while (true) {
    try {
      if (config.ltFactoryAddress !== ZERO_ADDR) {
        await discoverLTs();
        const lts = await loadAllLTs();
        for (const s of lts) {
          await processLTEvents(s);
          await flushPendingMints(s);
        }
      }
      await checkAndMigrateGraduated();
    } catch (e) {
      log.error({ err: (e as Error).message }, "tick failed");
    }
    await new Promise((r) => setTimeout(r, config.pollIntervalMs));
  }
}

main().catch((e) => {
  log.error({ err: e }, "fatal");
  process.exit(1);
});
