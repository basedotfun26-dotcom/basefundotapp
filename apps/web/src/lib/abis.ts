// Frontend ABIs aligned with LT-based contracts (LTFactory + FactoryV2 + BondingCurveV2).
// The Pyth-update args / payable modifiers from the V1 design are gone — the off-chain
// keeper handles all Avantis interactions, so user-facing tx are pure USDC moves.

export const LT_FACTORY_ABI = [
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "getOrCreateLT",
    inputs: [
      { name: "pairIndex", type: "uint256" },
      { name: "leverage", type: "uint256" },
      { name: "buyLong", type: "bool" },
      { name: "name_", type: "string" },
      { name: "symbol_", type: "string" },
    ],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "ltKey",
    inputs: [
      { name: "pairIndex", type: "uint256" },
      { name: "leverage", type: "uint256" },
      { name: "buyLong", type: "bool" },
    ],
    outputs: [{ type: "bytes32" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "ltByKey",
    inputs: [{ type: "bytes32" }],
    outputs: [{ type: "address" }],
  },
] as const;

export const FACTORY_ABI = [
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
      { name: "initialBuyUSDC", type: "uint256" },
    ],
    outputs: [
      { name: "tokenAddr", type: "address" },
      { name: "curveAddr", type: "address" },
    ],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "DEPLOY_FEE_USDC",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "ltFactory",
    inputs: [],
    outputs: [{ type: "address" }],
  },
] as const;

export const CURVE_ABI = [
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
  { type: "function", stateMutability: "view", name: "getReserveUSDC", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "spotPriceUSDC", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "tokensRemaining", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "graduated", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", stateMutability: "view", name: "creator", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", stateMutability: "view", name: "creatorFeeRecipient", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", stateMutability: "view", name: "marketCapUSDC", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

// Subset of the Uniswap V2 router we use for post-graduation swaps. Both swap
// functions support fee-on-transfer tokens via the SupportingFeeOnTransfer
// variant, but our BasefunToken has no transfer hooks so the plain calls work.
export const UNI_V2_ROUTER_ABI = [
  {
    type: "function",
    stateMutability: "view",
    name: "getAmountsOut",
    inputs: [
      { name: "amountIn", type: "uint256" },
      { name: "path", type: "address[]" },
    ],
    outputs: [{ name: "amounts", type: "uint256[]" }],
  },
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "swapExactTokensForTokens",
    inputs: [
      { name: "amountIn", type: "uint256" },
      { name: "amountOutMin", type: "uint256" },
      { name: "path", type: "address[]" },
      { name: "to", type: "address" },
      { name: "deadline", type: "uint256" },
    ],
    outputs: [{ name: "amounts", type: "uint256[]" }],
  },
] as const;

export const ERC20_ABI = [
  { type: "function", stateMutability: "view", name: "decimals", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", stateMutability: "view", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "allowance", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "nonpayable", name: "approve", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;
