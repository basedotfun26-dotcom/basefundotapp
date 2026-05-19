// Persistent keeper state, backed by Postgres via Prisma. Survives Railway redeploys
// so we never lose a pending mint or replay an event.

import { prisma } from "./db.js";

export type LTState = {
  address: `0x${string}`;
  pairIndex: number;
  leverage: bigint;        // 1e10 scale
  buyLong: boolean;
  lastProcessedBlock: bigint;
};

export type PendingMint = {
  txHash: `0x${string}`;
  ltAddress: `0x${string}`;
  usdc: bigint;
  blockNumber: bigint;
};

const SINGLETON = "singleton";

export async function loadAllLTs(): Promise<LTState[]> {
  const rows = await prisma.keeperLT.findMany();
  return rows.map((r) => ({
    address: r.address as `0x${string}`,
    pairIndex: r.pairIndex,
    leverage: BigInt(r.leverage),
    buyLong: r.buyLong,
    lastProcessedBlock: BigInt(r.lastProcessedBlock),
  }));
}

export async function upsertLT(s: LTState): Promise<void> {
  await prisma.keeperLT.upsert({
    where: { address: s.address },
    create: {
      address: s.address,
      pairIndex: s.pairIndex,
      leverage: s.leverage.toString(),
      buyLong: s.buyLong,
      lastProcessedBlock: s.lastProcessedBlock.toString(),
    },
    update: {
      lastProcessedBlock: s.lastProcessedBlock.toString(),
    },
  });
}

export async function getLT(addr: `0x${string}`): Promise<LTState | null> {
  const r = await prisma.keeperLT.findUnique({ where: { address: addr } });
  if (!r) return null;
  return {
    address: r.address as `0x${string}`,
    pairIndex: r.pairIndex,
    leverage: BigInt(r.leverage),
    buyLong: r.buyLong,
    lastProcessedBlock: BigInt(r.lastProcessedBlock),
  };
}

/** Idempotent on txHash — repeated calls for the same Minted event are a no-op. */
export async function enqueuePendingMint(m: PendingMint): Promise<void> {
  await prisma.keeperPendingMint.upsert({
    where: { txHash: m.txHash },
    create: {
      txHash: m.txHash,
      ltAddress: m.ltAddress,
      usdc: m.usdc.toString(),
      blockNumber: m.blockNumber.toString(),
      status: "pending",
    },
    update: {}, // never overwrite an existing row — that would lose status
  });
}

export async function listPendingMints(ltAddress: `0x${string}`): Promise<PendingMint[]> {
  const rows = await prisma.keeperPendingMint.findMany({
    where: { ltAddress, status: "pending" },
    orderBy: { blockNumber: "asc" },
  });
  return rows.map((r) => ({
    txHash: r.txHash as `0x${string}`,
    ltAddress: r.ltAddress as `0x${string}`,
    usdc: BigInt(r.usdc),
    blockNumber: BigInt(r.blockNumber),
  }));
}

export async function markMintDone(txHash: `0x${string}`): Promise<void> {
  await prisma.keeperPendingMint.update({
    where: { txHash },
    data: { status: "done" },
  });
}

const MAX_MINT_ATTEMPTS = 5;

export async function markMintFailed(txHash: `0x${string}`, err: string): Promise<void> {
  // Bump attempts. If we've already retried MAX_MINT_ATTEMPTS times the mint is
  // permanently broken (Avantis paused, bad pair, …) — mark `failed` so the
  // listPendingMints select stops returning it instead of looping forever and
  // burning gas on every tick.
  const existing = await prisma.keeperPendingMint.findUnique({ where: { txHash } });
  const nextAttempts = (existing?.attempts ?? 0) + 1;
  await prisma.keeperPendingMint.update({
    where: { txHash },
    data: {
      attempts: nextAttempts,
      lastError: err.slice(0, 500),
      ...(nextAttempts >= MAX_MINT_ATTEMPTS ? { status: "failed" } : {}),
    },
  });
}

export async function getFactoryCursor(): Promise<bigint> {
  const r = await prisma.keeperCursor.findUnique({ where: { id: SINGLETON } });
  return r ? BigInt(r.lastFactoryBlock) : 0n;
}

export async function setFactoryCursor(b: bigint): Promise<void> {
  await prisma.keeperCursor.upsert({
    where: { id: SINGLETON },
    create: { id: SINGLETON, lastFactoryBlock: b.toString() },
    update: { lastFactoryBlock: b.toString() },
  });
}
