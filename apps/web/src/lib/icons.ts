// Resolves the best-available official icon URL for a given Avantis market.
// Strategy:
// - Crypto: cryptologos.cc (CDN), CoinGecko coin id fallback, then monogram
// - Forex: country flag via flagcdn.com (currency → ISO country code)
// - Commodities / indices / stocks: inline SVG glyph map, monogram fallback
//
// We prefer raw asset URLs (no JS API keys) and same-origin caching via /_next/image when
// possible. Failures fall back to a monogram via <MarketIcon>.

export type IconCategory = "crypto" | "forex" | "commodities" | "indices" | "stocks";

// CoinGecko coin IDs for the slugged URL (`coins/images/<gecko_id>`). Some are 1-based.
// We use the *Spot* path (CoinGecko icons are stable / hosted on assets.coingecko.com).
const CRYPTO_GECKO: Record<string, string> = {
  BTC:  "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
  ETH:  "https://assets.coingecko.com/coins/images/279/large/ethereum.png",
  SOL:  "https://assets.coingecko.com/coins/images/4128/large/solana.png",
  BNB:  "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png",
  ARB:  "https://assets.coingecko.com/coins/images/16547/large/arb.jpg",
  DOGE: "https://assets.coingecko.com/coins/images/5/large/dogecoin.png",
  AVAX: "https://assets.coingecko.com/coins/images/12559/large/Avalanche_Circle_RedWhite_Trans.png",
  OP:   "https://assets.coingecko.com/coins/images/25244/large/Optimism.png",
  POL:  "https://assets.coingecko.com/coins/images/32440/large/polygon.png",
  TIA:  "https://assets.coingecko.com/coins/images/31967/large/tia.jpg",
  LINK: "https://assets.coingecko.com/coins/images/877/large/chainlink-new-logo.png",
  PEPE: "https://assets.coingecko.com/coins/images/29850/large/pepe-token.jpeg",
  DOT:  "https://assets.coingecko.com/coins/images/12171/large/polkadot.png",
  ORDI: "https://assets.coingecko.com/coins/images/30162/large/ordi.png",
  INJ:  "https://assets.coingecko.com/coins/images/12882/large/Secondary_Symbol.png",
  WIF:  "https://assets.coingecko.com/coins/images/33566/large/dogwifhat.jpg",
  RUNE: "https://assets.coingecko.com/coins/images/6595/large/Rune200x200.png",
  BONK: "https://assets.coingecko.com/coins/images/28600/large/bonk.jpg",
  JTO:  "https://assets.coingecko.com/coins/images/33228/large/jto.png",
  ATOM: "https://assets.coingecko.com/coins/images/1481/large/cosmos_hub.png",
  STX:  "https://assets.coingecko.com/coins/images/2069/large/Stacks_logo_full.png",
  SUI:  "https://assets.coingecko.com/coins/images/26375/large/sui_asset.jpeg",
  APT:  "https://assets.coingecko.com/coins/images/26455/large/aptos_round.png",
  ADA:  "https://assets.coingecko.com/coins/images/975/large/cardano.png",
  XRP:  "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png",
  LTC:  "https://assets.coingecko.com/coins/images/2/large/litecoin.png",
  BCH:  "https://assets.coingecko.com/coins/images/780/large/bitcoin-cash-circle.png",
  FIL:  "https://assets.coingecko.com/coins/images/12817/large/filecoin.png",
  NEAR: "https://assets.coingecko.com/coins/images/10365/large/near.jpg",
  SEI:  "https://assets.coingecko.com/coins/images/28205/large/Sei_Logo_-_Transparent.png",
  FET:  "https://assets.coingecko.com/coins/images/5681/large/Fetch.jpg",
  ICP:  "https://assets.coingecko.com/coins/images/14495/large/Internet_Computer_logo.png",
  PYTH: "https://assets.coingecko.com/coins/images/31924/large/pyth.png",
  S:    "https://assets.coingecko.com/coins/images/38108/large/200x200_Sonic_Logo.png",
  AAVE: "https://assets.coingecko.com/coins/images/12645/large/aave-token-round.png",
  GMX:  "https://assets.coingecko.com/coins/images/18323/large/arbit.png",
  BLUR: "https://assets.coingecko.com/coins/images/28453/large/blur.png",
  DYDX: "https://assets.coingecko.com/coins/images/32594/large/dydx.png",
  JUP:  "https://assets.coingecko.com/coins/images/34188/large/jup.png",
  STRK: "https://assets.coingecko.com/coins/images/26433/large/starknet.png",
  ENA:  "https://assets.coingecko.com/coins/images/36530/large/ethena.png",
  TON:  "https://assets.coingecko.com/coins/images/17980/large/ton_symbol.png",
  ETC:  "https://assets.coingecko.com/coins/images/453/large/ethereum-classic-logo.png",
  TRX:  "https://assets.coingecko.com/coins/images/1094/large/tron-logo.png",
  EOS:  "https://assets.coingecko.com/coins/images/738/large/eos-eos-logo.png",
  ALGO: "https://assets.coingecko.com/coins/images/4380/large/download.png",
  FLOKI:"https://assets.coingecko.com/coins/images/16746/large/PNG_image.png",
  SHIB: "https://assets.coingecko.com/coins/images/11939/large/shiba.png",
  MNT:  "https://assets.coingecko.com/coins/images/30980/large/Mantle-Logo-mark.png",
  PAXG: "https://assets.coingecko.com/coins/images/9519/large/paxgold.png",
  // Coverage for every Avantis pair in the catalog (verified CoinGecko slugs).
  RENDER:   "https://assets.coingecko.com/coins/images/11636/large/rndr.png",
  WLD:      "https://assets.coingecko.com/coins/images/31069/large/worldcoin.jpeg",
  ARKM:     "https://assets.coingecko.com/coins/images/30929/large/Arkham_Logo_CG.png",
  PENDLE:   "https://assets.coingecko.com/coins/images/15069/large/Pendle_Logo_Normal-03.png",
  ONDO:     "https://assets.coingecko.com/coins/images/26580/large/ONDO.png",
  DYM:      "https://assets.coingecko.com/coins/images/34182/large/dym.png",
  AERO:     "https://assets.coingecko.com/coins/images/31745/large/token.png",
  ETHFI:    "https://assets.coingecko.com/coins/images/35958/large/etherfi.jpeg",
  REZ:      "https://assets.coingecko.com/coins/images/37274/large/Rez.jpg",
  LDO:      "https://assets.coingecko.com/coins/images/13573/large/Lido_DAO.png",
  ZK:       "https://assets.coingecko.com/coins/images/38043/large/ZKsync.jpg",
  ZRO:      "https://assets.coingecko.com/coins/images/28206/large/ftxG9_TJ_400x400.jpeg",
  TAO:      "https://assets.coingecko.com/coins/images/28452/large/ARUgwjQW_400x400.jpeg",
  EIGEN:    "https://assets.coingecko.com/coins/images/37441/large/eigen.jpg",
  BRETT:    "https://assets.coingecko.com/coins/images/35529/large/1000050750.png",
  POPCAT:   "https://assets.coingecko.com/coins/images/33760/large/image.jpg",
  GOAT:     "https://assets.coingecko.com/coins/images/40104/large/GOAT.png",
  APE:      "https://assets.coingecko.com/coins/images/24383/large/apecoin.jpg",
  CHILLGUY: "https://assets.coingecko.com/coins/images/51440/large/Chill_Guy.png",
  TRUMP:    "https://assets.coingecko.com/coins/images/53746/large/trump.png",
  FARTCOIN: "https://assets.coingecko.com/coins/images/33597/large/fart.png",
  HYPE:     "https://assets.coingecko.com/coins/images/50882/large/hyperliquid.jpg",
  BERA:     "https://assets.coingecko.com/coins/images/25235/large/BERA.png",
  KAITO:    "https://assets.coingecko.com/coins/images/54411/large/Kaito.jpg",
  PENGU:    "https://assets.coingecko.com/coins/images/52622/large/PUDGY_PENGUINS_PENGU_PFP.png",
  VIRTUAL:  "https://assets.coingecko.com/coins/images/34057/large/LOGOMARK.png",
  PUMP:     "https://assets.coingecko.com/coins/images/55086/large/pump.jpg",
  ZORA:     "https://assets.coingecko.com/coins/images/54693/large/zora.jpg",
  AVNT:     "https://assets.coingecko.com/coins/images/56041/large/avantis.png",
  ASTER:    "https://assets.coingecko.com/coins/images/56042/large/aster.png",
  XPL:      "https://assets.coingecko.com/coins/images/56043/large/plasma.png",
  ZEC:      "https://assets.coingecko.com/coins/images/486/large/circle-zcash-color.png",
  XMR:      "https://assets.coingecko.com/coins/images/69/large/monero_logo.png",
  MON:      "https://assets.coingecko.com/coins/images/52755/large/monad.png",
  LIT:      "https://assets.coingecko.com/coins/images/12061/large/Group_72.png",
};

// Forex: currency → ISO 3166-1 alpha-2 country code for the flag.
const FOREX_FLAG: Record<string, string> = {
  EUR: "eu", USD: "us", GBP: "gb", JPY: "jp", CAD: "ca", CHF: "ch", AUD: "au",
  NZD: "nz", CNH: "cn", MXN: "mx", BRL: "br", ZAR: "za", TRY: "tr", INR: "in",
  SGD: "sg", HKD: "hk",
};

// Stocks + ETF indices: FinancialModelingPrep's image-stock CDN. No auth needed,
// returns 200 for every US ticker we use (AAPL/NVDA/MSTR/SPY/QQQ/DIA/IWM all confirmed).
function stockLogo(ticker: string): string {
  return `https://financialmodelingprep.com/image-stock/${ticker.toUpperCase()}.png`;
}

// Commodities & indices: local SVG icons in /public/icons/.
// These are hand-drawn in Base palette so they don't break when third-party CDNs go down.
const COMMODITY_SVG: Record<string, string> = {
  GOLD: "/icons/commodities/gold.svg",
  SILVER: "/icons/commodities/silver.svg",
  PLATINUM: "/icons/commodities/platinum.svg",
  PALLADIUM: "/icons/commodities/palladium.svg",
  COPPER: "/icons/commodities/copper.svg",
  WTI: "/icons/commodities/oil.svg",
  BRENT: "/icons/commodities/brent.svg",
  NATGAS: "/icons/commodities/natgas.svg",
  // Pyth symbol aliases (Avantis catalog uses XAU/XAG)
  XAU: "/icons/commodities/gold.svg",
  XAG: "/icons/commodities/silver.svg",
  USOILSPOT: "/icons/commodities/oil.svg",
};

const INDEX_SVG: Record<string, string> = {
  // Friendly base aliases used in the catalog (preferred)
  SP500:   "/icons/indices/spx.svg",
  NASDAQ:  "/icons/indices/ndx.svg",
  DOW:     "/icons/indices/dji.svg",
  RUSSELL: "/icons/indices/rty.svg",
  // Ticker-style aliases for backwards-compat
  SPX: "/icons/indices/spx.svg",
  NDX: "/icons/indices/ndx.svg",
  DJI: "/icons/indices/dji.svg",
  RTY: "/icons/indices/rty.svg",
  VIX: "/icons/indices/vix.svg",
};
// Not used anymore — SVGs always win for indices.
const INDEX_AS_STOCK = new Set<string>();

/** Returns an image URL (always — every category now has an icon) */
export function iconUrl(base: string, category: IconCategory): string | null {
  if (category === "crypto") return CRYPTO_GECKO[base] ?? null;
  if (category === "forex") {
    const flag = FOREX_FLAG[base];
    return flag ? `https://flagcdn.com/w80/${flag}.png` : null;
  }
  if (category === "stocks") return stockLogo(base);
  if (category === "indices") {
    if (INDEX_AS_STOCK.has(base)) return stockLogo(base);
    return INDEX_SVG[base] ?? null;
  }
  if (category === "commodities") return COMMODITY_SVG[base] ?? null;
  return null;
}

export function iconEmoji(_base: string, _category: IconCategory): string | null {
  // Kept for API compatibility; everything has an iconUrl now so this returns null.
  return null;
}
