export const FACTORY_ABI = [
  {
    type: "event",
    name: "TokenCreated",
    inputs: [
      { name: "token", type: "address", indexed: true },
      { name: "curve", type: "address", indexed: true },
      { name: "creator", type: "address", indexed: true },
      { name: "name", type: "string" },
      { name: "symbol", type: "string" },
      { name: "pairIndex", type: "uint256" },
      { name: "leverage", type: "uint256" },
      { name: "buyLong", type: "bool" },
      { name: "feeRecipient", type: "address" },
      { name: "initialBuyUSDC", type: "uint256" },
      { name: "lt", type: "address" },
    ],
  },
  {
    type: "event",
    name: "Migrated",
    inputs: [
      { name: "token", type: "address", indexed: true },
      { name: "pair", type: "address", indexed: true },
      { name: "tokensIn", type: "uint256" },
      { name: "usdcIn", type: "uint256" },
    ],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "allTokensLength",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "allTokens",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "tokenToCurve",
    inputs: [{ type: "address" }],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "createToken",
    inputs: [
      { name: "name", type: "string" },
      { name: "symbol", type: "string" },
      { name: "imageURI", type: "string" },
      { name: "description", type: "string" },
      { name: "socials", type: "string" },
      { name: "pairIndex", type: "uint256" },
      { name: "leverage", type: "uint256" },
      { name: "buyLong", type: "bool" },
      { name: "creatorFeeRecipient", type: "address" },
    ],
    outputs: [
      { name: "tokenAddr", type: "address" },
      { name: "curveAddr", type: "address" },
    ],
  },
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "migrateToUniV2",
    inputs: [{ type: "address" }],
    outputs: [],
  },
] as const;

export const CURVE_ABI = [
  {
    type: "event",
    name: "Bought",
    inputs: [
      { name: "buyer", type: "address", indexed: true },
      { name: "usdcIn", type: "uint256" },
      { name: "tokensOut", type: "uint256" },
      { name: "reserveAfter", type: "uint256" },
    ],
  },
  {
    type: "event",
    name: "Sold",
    inputs: [
      { name: "seller", type: "address", indexed: true },
      { name: "tokensIn", type: "uint256" },
      { name: "usdcOut", type: "uint256" },
      { name: "reserveAfter", type: "uint256" },
    ],
  },
  {
    type: "event",
    name: "Graduated",
    inputs: [{ name: "finalReserveUSDC", type: "uint256" }],
  },
  { type: "function", stateMutability: "view", name: "getReserveUSDC", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "spotPriceUSDC", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "tokensRemaining", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "graduated", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", stateMutability: "view", name: "marketCapUSDC", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "creator", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", stateMutability: "view", name: "creatorFeeRecipient", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", stateMutability: "view", name: "pairIndex", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "leverage", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "buyLong", inputs: [], outputs: [{ type: "bool" }] },
  // BondingCurveV2: nonpayable, 2 args (Pyth update path removed in the
  // keeper-driven architecture).
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "buy",
    inputs: [
      { name: "usdcAmount", type: "uint256" },
      { name: "minTokensOut", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "sell",
    inputs: [
      { name: "tokenAmount", type: "uint256" },
      { name: "minUSDCOut", type: "uint256" },
    ],
    outputs: [],
  },
] as const;

export const ERC20_ABI = [
  { type: "function", stateMutability: "view", name: "name", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", stateMutability: "view", name: "symbol", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", stateMutability: "view", name: "decimals", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", stateMutability: "view", name: "totalSupply", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "allowance", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "nonpayable", name: "approve", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
  {
    type: "function",
    stateMutability: "view",
    name: "imageURI",
    inputs: [],
    outputs: [{ type: "string" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "description",
    inputs: [],
    outputs: [{ type: "string" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "socials",
    inputs: [],
    outputs: [{ type: "string" }],
  },
] as const;
