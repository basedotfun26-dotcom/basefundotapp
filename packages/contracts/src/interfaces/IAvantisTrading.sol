// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Shared trade struct used by Avantis Trading + TradingStorage views.
struct AvantisTrade {
    address trader;
    uint256 pairIndex;
    uint256 index;
    uint256 initialPosToken; // 1e6 (USDC)
    uint256 positionSizeUSDC; // 1e6
    uint256 openPrice; // 1e10
    bool buy;
    uint256 leverage; // 1e10
    uint256 tp; // 1e10
    uint256 sl; // 1e10
    uint256 timestamp;
}

/// @notice Minimal slice of the Avantis Trading contract we call from BondingCurve.
/// Avantis Trading lives at 0x44914408af82bC9983bbb330e3578E1105e11d4e on Base mainnet.
/// Real ABI verified against https://github.com/Avantis-Labs/avantisfi-integration
///   openTrade(Trade t, uint8 _type, uint256 _slippageP) payable returns (uint256 orderId)
///   closeTradeMarket(uint256 _pairIndex, uint256 _index, uint256 _amount) payable returns (uint256)
/// Avantis is a pending-order model: openTrade returns an orderId and a keeper later
/// executes it via executeMarketOrders(orderId, priceUpdateData). We pay execution fee in ETH.
interface IAvantisTrading {
    /// @dev _type is `IExecute.OpenLimitOrderType` — 0 = market.
    function openTrade(
        AvantisTrade calldata _trade,
        uint8 _orderType,
        uint256 _slippageP
    ) external payable returns (uint256 orderId);

    function closeTradeMarket(
        uint256 _pairIndex,
        uint256 _index,
        uint256 _amount // 1e6, 0 = full close
    ) external payable returns (uint256 orderId);
}

interface IAvantisTradingStorage {
    function openTrades(address trader, uint256 pairIndex, uint256 index)
        external
        view
        returns (AvantisTrade memory);

    function openTradesCount(address trader, uint256 pairIndex)
        external
        view
        returns (uint256);
}

interface IAvantisPairInfos {
    /// @notice Returns current PnL of a trade in USDC (1e6), can be negative.
    function getTradePnL(address trader, uint256 pairIndex, uint256 index)
        external
        view
        returns (int256);
}

interface IAvantisPriceAggregator {
    /// @notice Latest pair price, 1e10.
    function getPairPrice(uint256 pairIndex) external view returns (uint256);
}
