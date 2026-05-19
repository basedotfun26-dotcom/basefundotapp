"use client";
import { useState } from "react";
import { iconUrl, iconEmoji, type IconCategory } from "@/lib/icons";

const CRYPTO_COLORS: Record<string, string> = {
  BTC: "#f7931a", ETH: "#627eea", SOL: "#14f195", BNB: "#f3ba2f",
  ARB: "#28a0f0", DOGE: "#cb9800", AVAX: "#e84142", OP: "#ff0420",
  POL: "#8247e5", TIA: "#7b1fff", LINK: "#2a5ada", PEPE: "#3aa844",
  DOT: "#e6007a", WIF: "#f0b9a3", BONK: "#ff7a00", JTO: "#83eaf1",
  TON: "#0098ea", PYTH: "#5b1ae6", APT: "#06d28d", SUI: "#4ca3ff",
  GOLD: "#d4af37", SILVER: "#c0c0c0", PAXG: "#d4af37",
};

export function MarketIcon({
  m,
  size = 24,
}: {
  m: { base: string; category: IconCategory };
  size?: number;
}) {
  const url = iconUrl(m.base, m.category);
  const emoji = iconEmoji(m.base, m.category);
  const [failed, setFailed] = useState(false);

  if (url && !failed) {
    // Local SVGs (commodities, indices) get object-contain so the rendered glyph isn't cropped.
    const isLocalSvg = url.startsWith("/icons/");
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-ink-300 border border-line2"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={m.base}
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full ${isLocalSvg ? "object-contain" : "object-cover"}`}
        />
      </span>
    );
  }

  if (emoji) {
    return (
      <span
        className="inline-flex shrink-0 items-center justify-center rounded-full bg-ink-300 border border-line2"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.55), lineHeight: 1 }}
        aria-label={m.base}
      >
        {emoji}
      </span>
    );
  }

  const color = m.category === "crypto" ? (CRYPTO_COLORS[m.base] ?? "#0052FF") :
    m.category === "forex" ? "#3b82f6" :
    m.category === "commodities" ? "#eab308" :
    m.category === "indices" ? "#06b6d4" :
    "#10b981";
  // For small renders (ticker/chips ≤18px) use a single letter to stay legible.
  const initials = size <= 18 ? m.base.slice(0, 1) : m.base.length <= 3 ? m.base : m.base.slice(0, 3);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-mono font-bold text-white"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, ${color}, ${shade(color, -20)})`,
        fontSize: Math.max(8, size * 0.42),
        letterSpacing: 0,
      }}
    >
      {initials}
    </span>
  );
}

function shade(hex: string, p: number): string {
  const c = hex.replace("#", "");
  const n = parseInt(c, 16);
  let r = (n >> 16) & 0xff, g = (n >> 8) & 0xff, b = n & 0xff;
  r = Math.max(0, Math.min(255, r + Math.round((255 * p) / 100)));
  g = Math.max(0, Math.min(255, g + Math.round((255 * p) / 100)));
  b = Math.max(0, Math.min(255, b + Math.round((255 * p) / 100)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
