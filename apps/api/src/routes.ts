import type { FastifyInstance, FastifyRequest } from "fastify";
import { getAddress } from "viem";
import { prisma } from "./db.js";
import { publicClient, AVANTIS } from "./chain.js";
import { CURVE_ABI } from "./abis.js";
import { config } from "./config.js";
import { PAIRS, PAIR_BY_INDEX, fetchMarketPrices } from "./markets.js";

const MAX_IMAGE_BYTES = 512 * 1024; // 512KB
const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);

export async function registerRoutes(app: FastifyInstance) {
  // Raise body limit only for the upload route (default 1MB is fine here)
  app.addContentTypeParser(
    ["image/png", "image/jpeg", "image/webp", "image/gif"],
    { parseAs: "buffer", bodyLimit: 1024 * 1024 },
    (_req, body, done) => done(null, body),
  );

  app.get("/health", async () => ({
    ok: true,
    chain: "base",
    factory: config.factoryAddress,
    avantis: AVANTIS,
  }));

  // -------- Tokens --------
  app.get("/tokens", async (req) => {
    const q = req.query as { limit?: string; cursor?: string; graduated?: string; sort?: string; search?: string };
    const limit = Math.min(Math.max(parseInt(q.limit ?? "30"), 1), 100);
    const where: Record<string, unknown> = {};
    if (q.graduated === "true") where.graduated = true;
    if (q.graduated === "false") where.graduated = false;
    if (q.search) {
      const s = q.search.trim();
      Object.assign(where, {
        OR: [
          { name: { contains: s, mode: "insensitive" } },
          { symbol: { contains: s, mode: "insensitive" } },
        ],
      });
    }
    const orderBy = q.sort === "reserve"
      ? [{ reserveUSDC: "desc" as const }]
      : q.sort === "volume"
      ? [{ createdAt: "desc" as const }] // placeholder for 24h volume sort once aggregated
      : [{ createdAt: "desc" as const }];
    const tokens = await prisma.token.findMany({
      where,
      orderBy,
      take: limit + 1,
      ...(q.cursor ? { skip: 1, cursor: { id: q.cursor } } : {}),
    });
    const nextCursor = tokens.length > limit ? tokens[limit].id : null;
    return { tokens: tokens.slice(0, limit), nextCursor };
  });

  app.get("/tokens/:address", async (req, reply) => {
    const { address } = req.params as { address: string };
    try {
      const a = getAddress(address);
      const tok = await prisma.token.findUnique({ where: { address: a } });
      if (!tok) return reply.code(404).send({ error: "not_found" });

      let liveReserve = tok.reserveUSDC;
      let liveSpot = tok.spotPriceUSDC;
      let liveMC: string | undefined;
      try {
        const [r, s, mc] = await Promise.all([
          publicClient.readContract({ address: tok.curveAddress as `0x${string}`, abi: CURVE_ABI, functionName: "getReserveUSDC" }),
          publicClient.readContract({ address: tok.curveAddress as `0x${string}`, abi: CURVE_ABI, functionName: "spotPriceUSDC" }),
          publicClient.readContract({ address: tok.curveAddress as `0x${string}`, abi: CURVE_ABI, functionName: "marketCapUSDC" }),
        ]);
        liveReserve = r.toString();
        liveSpot = s.toString();
        liveMC = mc.toString();
      } catch {}
      return { ...tok, liveReserveUSDC: liveReserve, liveSpotPriceUSDC: liveSpot, liveMarketCapUSDC: liveMC };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  app.get("/tokens/:address/trades", async (req, reply) => {
    const { address } = req.params as { address: string };
    const { limit = "50" } = req.query as { limit?: string };
    try {
      const a = getAddress(address);
      const trades = await prisma.trade.findMany({
        where: { tokenAddress: a },
        orderBy: { blockNumber: "desc" },
        take: Math.min(parseInt(limit), 200),
      });
      return { trades };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  // Mapping interval keys -> bucket minutes. Used by /candles.
  const INTERVAL_MINUTES: Record<string, number> = {
    "1m": 1, "5m": 5, "15m": 15, "30m": 30, "1h": 60,
    "1d": 1440, "4d": 5760, "1w": 10080, "30d": 43200, "1mo": 43200,
  };
  // Total supply of a BasefunToken is the constant 1B * 1e18 (see BasefunToken.sol).
  const TOTAL_SUPPLY_TOKENS = 1_000_000_000n;

  app.get("/tokens/:address/candles", async (req, reply) => {
    const { address } = req.params as { address: string };
    const { interval = "5m", series = "price" } = req.query as {
      interval?: string;
      series?: "price" | "mcap";
    };
    const minutes = INTERVAL_MINUTES[interval] ?? 5;
    try {
      const a = getAddress(address);
      const trades = await prisma.trade.findMany({
        where: { tokenAddress: a },
        orderBy: { blockTime: "asc" },
      });
      // Derive the per-trade price (USDC 1e6 per token).
      // tokenAmount is in 1e18 (token decimals), usdcAmount in 1e6 (USDC decimals).
      //   price_1e6_per_token = (usdc_1e6 * 1e18) / tokens_1e18
      //   mcap_1e6            = price_1e6_per_token * TOTAL_SUPPLY_TOKENS
      // We compute price first so the multiply doesn't overflow precision via
      // (usdc * supply * 1e18) which loses everything in integer division.
      const SCALE = 10n ** 18n;
      const candles: Record<number, { o: bigint; h: bigint; l: bigint; c: bigint; v: bigint }> = {};
      for (const t of trades) {
        const usdc = BigInt(t.usdcAmount);
        const tokens = BigInt(t.tokenAmount);
        if (tokens === 0n) continue;
        const pricePerToken = (usdc * SCALE) / tokens; // 1e6 USDC per 1 whole token
        const value = series === "mcap"
          ? pricePerToken * TOTAL_SUPPLY_TOKENS // 1e6 USDC * 1e9 tokens = mcap in 1e6
          : pricePerToken;
        const bucket =
          Math.floor(t.blockTime.getTime() / (minutes * 60_000)) * (minutes * 60_000);
        const vol = usdc;
        const c = candles[bucket];
        if (!c) candles[bucket] = { o: value, h: value, l: value, c: value, v: vol };
        else {
          c.c = value;
          if (value > c.h) c.h = value;
          if (value < c.l) c.l = value;
          c.v += vol;
        }
      }
      const out = Object.entries(candles)
        .sort(([x], [y]) => +x - +y)
        .map(([t, c]) => ({
          time: +t / 1000,
          open: c.o.toString(),
          high: c.h.toString(),
          low: c.l.toString(),
          close: c.c.toString(),
          volume: c.v.toString(),
        }));
      return { candles: out, series, interval };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  // Holders: ranked by balance descending. Excludes the curve itself + zero-balance rows.
  app.get("/tokens/:address/holders", async (req, reply) => {
    const { address } = req.params as { address: string };
    const { limit = "100" } = req.query as { limit?: string };
    try {
      const a = getAddress(address);
      const tok = await prisma.token.findUnique({ where: { address: a } });
      if (!tok) return reply.code(404).send({ error: "not_found" });
      const all = await prisma.holder.findMany({ where: { tokenAddress: a } });
      // Prisma can't ORDER BY a string column numerically; sort in JS.
      const sorted = all
        .map((h) => ({ address: h.address, balance: BigInt(h.balance) }))
        .filter((h) => h.balance > 0n && h.address.toLowerCase() !== tok.curveAddress.toLowerCase())
        .sort((x, y) => (y.balance > x.balance ? 1 : y.balance < x.balance ? -1 : 0))
        .slice(0, Math.min(parseInt(limit), 500));
      // Total circulating = totalSupply - curveBalance. We approximate via tokensSoldFromCurve
      // which is the same denominator the home progress bar uses.
      const sold = BigInt(tok.tokensSoldFromCurve || "0");
      const out = sorted.map((h) => ({
        address: h.address,
        balance: h.balance.toString(),
        percent: sold > 0n ? Number((h.balance * 1_000_000n) / sold) / 10_000 : 0,
      }));
      return { holders: out, circulatingSupply: sold.toString() };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  // Positions: every token the wallet holds with balance > 0. Joined to the
  // Token table so the front gets symbol, image, leverage, and current spot
  // price in one round-trip. Values are point-in-time snapshots of the indexer.
  app.get("/positions/:address", async (req, reply) => {
    const { address } = req.params as { address: string };
    try {
      const a = getAddress(address);
      const holdings = await prisma.holder.findMany({
        where: { address: a },
      });
      const live = holdings
        .map((h) => ({ ...h, bal: BigInt(h.balance) }))
        .filter((h) => h.bal > 0n);
      if (live.length === 0) return { positions: [] };
      const tokenAddrs = live.map((h) => h.tokenAddress);
      const tokens = await prisma.token.findMany({
        where: { address: { in: tokenAddrs } },
        select: {
          address: true, symbol: true, name: true, imageURI: true,
          leverage: true, buyLong: true, spotPriceUSDC: true,
          graduated: true,
        },
      });
      const tokById = new Map(tokens.map((t) => [t.address.toLowerCase(), t]));
      const positions = live
        .map((h) => {
          const t = tokById.get(h.tokenAddress.toLowerCase());
          if (!t) return null;
          // valueUSDC = balance(1e18) × spotPrice(1e6) / 1e18 = USDC (1e6)
          const valueUSDC = (h.bal * BigInt(t.spotPriceUSDC)) / 10n ** 18n;
          return {
            address: t.address,
            symbol: t.symbol,
            name: t.name,
            imageURI: t.imageURI,
            leverage: t.leverage,
            buyLong: t.buyLong,
            graduated: t.graduated,
            balance: h.balance,
            spotPriceUSDC: t.spotPriceUSDC,
            valueUSDC: valueUSDC.toString(),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort((a, b) => (BigInt(b.valueUSDC) > BigInt(a.valueUSDC) ? 1 : -1));
      return { positions };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  // Earnings: total USDC the creator has accrued from swap fees (0.5% on every
  // buy + sell). Computed from indexed Trade rows; no separate "claimable" because
  // BondingCurveV2 transfers fees to creatorFeeRecipient inline on every swap.
  app.get("/tokens/:address/earnings", async (req, reply) => {
    const { address } = req.params as { address: string };
    try {
      const a = getAddress(address);
      const tok = await prisma.token.findUnique({ where: { address: a } });
      if (!tok) return reply.code(404).send({ error: "not_found" });
      const trades = await prisma.trade.findMany({
        where: { tokenAddress: a },
        select: { usdcAmount: true, side: true },
      });
      // 50 bps = 0.5% of gross USDC volume on every swap (buy or sell).
      let totalVolume = 0n;
      for (const t of trades) totalVolume += BigInt(t.usdcAmount);
      const creatorEarned = (totalVolume * 50n) / 10_000n;
      // Authoritative fee recipient comes from the curve contract (immutable at deploy).
      let creatorFeeRecipient = tok.creator;
      try {
        const fr = await publicClient.readContract({
          address: tok.curveAddress as `0x${string}`,
          abi: CURVE_ABI,
          functionName: "creatorFeeRecipient",
        });
        creatorFeeRecipient = fr as string;
      } catch {}
      return {
        creatorFeeRecipient,
        totalVolumeUSDC: totalVolume.toString(),
        creatorEarnedUSDC: creatorEarned.toString(),
        tradeCount: trades.length,
      };
    } catch {
      return reply.code(400).send({ error: "bad_address" });
    }
  });

  // Persist socials post-create (creator updates these from the UI; we don't gate it
  // with signature in V1 — UI surfaces who set them, indexer keeps creator authoritative).
  app.post("/tokens/:address/socials", async (req, reply) => {
    const { address } = req.params as { address: string };
    const body = (req.body ?? {}) as {
      socialX?: string; socialTelegram?: string; socialWebsite?: string;
      socialGithub?: string; socialGitbook?: string;
    };
    try {
      const a = getAddress(address);
      const tok = await prisma.token.update({
        where: { address: a },
        data: {
          socialX: trimOrNull(body.socialX),
          socialTelegram: trimOrNull(body.socialTelegram),
          socialWebsite: trimOrNull(body.socialWebsite),
          socialGithub: trimOrNull(body.socialGithub),
          socialGitbook: trimOrNull(body.socialGitbook),
        },
      });
      return tok;
    } catch (e) {
      return reply.code(400).send({ error: "update_failed", message: (e as Error).message });
    }
  });

  app.get("/stats", async () => {
    const [total, graduated] = await Promise.all([
      prisma.token.count(),
      prisma.token.count({ where: { graduated: true } }),
    ]);
    return { tokens: total, graduated };
  });

  // -------- Images stored in Postgres --------
  app.post("/upload", async (req: FastifyRequest, reply) => {
    const ct = (req.headers["content-type"] ?? "").toLowerCase().split(";")[0].trim();
    if (!ALLOWED_MIME.has(ct)) {
      return reply.code(415).send({ error: "unsupported_media_type", allowed: [...ALLOWED_MIME] });
    }
    const body = req.body as Buffer | undefined;
    if (!body || !Buffer.isBuffer(body)) return reply.code(400).send({ error: "no_body" });
    if (body.length > MAX_IMAGE_BYTES) {
      return reply.code(413).send({ error: "too_large", maxBytes: MAX_IMAGE_BYTES });
    }
    const uploader = (req.headers["x-uploader"] as string | undefined)?.toLowerCase();
    const img = await prisma.image.create({
      data: {
        mime: ct,
        bytes: body,
        size: body.length,
        uploader: uploader ?? null,
      },
      select: { id: true, size: true, mime: true },
    });
    // The url returned here is what gets persisted on-chain as the token's imageURI.
    const url = `/api/img/${img.id}`;
    return { id: img.id, url, size: img.size, mime: img.mime };
  });

  app.get("/img/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const img = await prisma.image.findUnique({ where: { id } });
    if (!img) return reply.code(404).send({ error: "not_found" });
    reply
      .header("content-type", img.mime)
      .header("cache-control", "public, max-age=31536000, immutable");
    return reply.send(img.bytes);
  });

  // -------- Markets (Avantis catalogue + live Pyth prices) --------
  app.get("/markets", async () => {
    const prices = await fetchMarketPrices();
    const priceByIdx = new Map(prices.map((p) => [p.index, p]));
    const data = PAIRS.map((p) => {
      const live = priceByIdx.get(p.index);
      return {
        index: p.index,
        symbol: p.symbol,
        display: p.display,
        base: p.base,
        category: p.category,
        price: live?.price ?? null,
        change24h: live?.change24h ?? null,
      };
    });
    return { markets: data };
  });

  app.get("/markets/:index", async (req, reply) => {
    const idx = parseInt((req.params as { index: string }).index, 10);
    const p = PAIR_BY_INDEX[idx];
    if (!p) return reply.code(404).send({ error: "not_found" });
    const prices = await fetchMarketPrices();
    const live = prices.find((x) => x.index === idx);
    return { ...p, price: live?.price ?? null, change24h: live?.change24h ?? null };
  });
}

function trimOrNull(s?: string | null): string | null {
  if (!s) return null;
  const t = s.trim();
  return t.length === 0 ? null : t.slice(0, 200);
}
