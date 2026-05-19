// Subset ABIs the keeper bot needs. Avantis Trading uses the verified-on-mainnet signatures.

export const FACTORY_ABI = [
  {
    type: "event",
    name: "LTDeployed",
    inputs: [
      { name: "lt", type: "address", indexed: true },
      { name: "pairIndex", type: "uint256" },
      { name: "leverage", type: "uint256" },
      { name: "buyLong", type: "bool" },
    ],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "allLTsLength",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "allLTs",
    inputs: [{ type: "uint256" }],
    outputs: [{ type: "address" }],
  },
] as const;

export const LT_ABI = [
  {
    type: "event",
    name: "Minted",
    inputs: [
      { name: "minter", type: "address", indexed: true },
      { name: "usdcIn", type: "uint256" },
      { name: "ltOut", type: "uint256" },
      { name: "newSupply", type: "uint256" },
    ],
  },
  {
    type: "event",
    name: "Redeemed",
    inputs: [
      { name: "redeemer", type: "address", indexed: true },
      { name: "ltIn", type: "uint256" },
      { name: "usdcOut", type: "uint256" },
      { name: "newSupply", type: "uint256" },
    ],
  },
  { type: "function", stateMutability: "view", name: "keeper", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", stateMutability: "view", name: "pairIndex", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "leverage", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "buyLong", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", stateMutability: "view", name: "collateralDeposited", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "nextTradeIndex", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "nav", inputs: [], outputs: [{ type: "uint256" }] },
  {
    type: "function",
    stateMutability: "view",
    name: "encodeOpenTrade",
    inputs: [{ name: "collateralUSDC", type: "uint256" }],
    outputs: [{ type: "bytes" }],
  },
  { type: "function", stateMutability: "nonpayable", name: "notePositionOpened", inputs: [], outputs: [] },
  { type: "function", stateMutability: "nonpayable", name: "noteMarginAdded", inputs: [{ type: "uint256" }], outputs: [] },
  { type: "function", stateMutability: "nonpayable", name: "noteCollateralWithdrawn", inputs: [{ type: "uint256" }], outputs: [] },
] as const;

export const AVANTIS_TRADING_ABI = [
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "setDelegate",
    inputs: [{ name: "delegate", type: "address" }],
    outputs: [],
  },
  {
    type: "function",
    stateMutability: "view",
    name: "delegations",
    inputs: [{ type: "address" }],
    outputs: [{ type: "address" }],
  },
  {
    type: "function",
    stateMutability: "payable",
    name: "delegatedAction",
    inputs: [
      { name: "trader", type: "address" },
      { name: "call_data", type: "bytes" },
    ],
    outputs: [{ type: "bytes" }],
  },
  {
    type: "function",
    stateMutability: "payable",
    name: "closeTradeMarket",
    inputs: [
      { name: "_pairIndex", type: "uint256" },
      { name: "_index", type: "uint256" },
      { name: "_amount", type: "uint256" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    stateMutability: "payable",
    name: "openTrade",
    inputs: [
      {
        name: "_trade",
        type: "tuple",
        components: [
          { name: "trader", type: "address" },
          { name: "pairIndex", type: "uint256" },
          { name: "index", type: "uint256" },
          { name: "initialPosToken", type: "uint256" },
          { name: "positionSizeUSDC", type: "uint256" },
          { name: "openPrice", type: "uint256" },
          { name: "buy", type: "bool" },
          { name: "leverage", type: "uint256" },
          { name: "tp", type: "uint256" },
          { name: "sl", type: "uint256" },
          { name: "timestamp", type: "uint256" },
        ],
      },
      { name: "_type", type: "uint8" },
      { name: "_slippageP", type: "uint256" },
    ],
    outputs: [],
  },
] as const;

export const ERC20_ABI = [
  { type: "function", stateMutability: "view", name: "balanceOf", inputs: [{ type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "view", name: "allowance", inputs: [{ type: "address" }, { type: "address" }], outputs: [{ type: "uint256" }] },
  { type: "function", stateMutability: "nonpayable", name: "approve", inputs: [{ type: "address" }, { type: "uint256" }], outputs: [{ type: "bool" }] },
] as const;

export const FACTORY_V2_ABI = [
  {
    type: "function",
    stateMutability: "nonpayable",
    name: "migrateToUniV2",
    inputs: [{ name: "curveAddr", type: "address" }],
    outputs: [],
  },
] as const;

export const CURVE_ABI = [
  { type: "function", stateMutability: "view", name: "graduated", inputs: [], outputs: [{ type: "bool" }] },
] as const;
