// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {
    IAvantisTrading,
    IAvantisTradingStorage,
    IAvantisPairInfos,
    IAvantisPriceAggregator,
    AvantisTrade
} from "../../src/interfaces/IAvantisTrading.sol";

/// @notice Mock that emulates the slice of Avantis we care about, in-memory.
/// - openTrade pulls USDC from the caller (msg.sender).
/// - closeTradeMarket returns collateral +/- pnl to the caller.
/// - PnL is read from `pnlOverride[trader][pairIndex][index]` so tests can move it.
contract MockAvantis is IAvantisTrading, IAvantisTradingStorage, IAvantisPairInfos, IAvantisPriceAggregator {
    IERC20 public immutable usdc;
    mapping(address => mapping(uint256 => AvantisTrade[])) public trades;
    mapping(uint256 => uint256) public pairPriceOverride;
    mapping(address => mapping(uint256 => mapping(uint256 => int256))) public pnlOverride;

    constructor(address usdc_) {
        usdc = IERC20(usdc_);
    }

    function setPrice(uint256 pairIndex, uint256 price) external { pairPriceOverride[pairIndex] = price; }
    function setPnL(address trader, uint256 pairIndex, uint256 index, int256 pnl) external {
        pnlOverride[trader][pairIndex][index] = pnl;
    }
    function getPairPrice(uint256 pairIndex) external view returns (uint256) {
        uint256 p = pairPriceOverride[pairIndex];
        return p == 0 ? 50_000e10 : p;
    }

    function openTrade(
        AvantisTrade calldata _trade,
        uint8 /* _orderType */,
        uint256 /* _slippageP */
    ) external payable returns (uint256 orderId) {
        orderId = 0;
        usdc.transferFrom(msg.sender, address(this), _trade.positionSizeUSDC);
        AvantisTrade[] storage book = trades[msg.sender][_trade.pairIndex];
        if (book.length == 0) {
            book.push(AvantisTrade({
                trader: msg.sender,
                pairIndex: _trade.pairIndex,
                index: 0,
                initialPosToken: _trade.initialPosToken,
                positionSizeUSDC: _trade.positionSizeUSDC,
                openPrice: _trade.openPrice,
                buy: _trade.buy,
                leverage: _trade.leverage,
                tp: _trade.tp,
                sl: _trade.sl,
                timestamp: block.timestamp
            }));
        } else {
            // Aggregate subsequent trades into the existing one. Matches BondingCurve's
            // assumption that there's only ever a single trade at index 0 per pair.
            book[0].positionSizeUSDC += _trade.positionSizeUSDC;
            book[0].initialPosToken  += _trade.initialPosToken;
        }
    }

    function closeTradeMarket(
        uint256 _pairIndex,
        uint256 _index,
        uint256 _collateralToClose
    ) external payable returns (uint256) {
        AvantisTrade storage t = trades[msg.sender][_pairIndex][_index];
        uint256 close = _collateralToClose == 0 ? t.positionSizeUSDC : _collateralToClose;
        require(close <= t.positionSizeUSDC, "too much");
        int256 pnl = pnlOverride[msg.sender][_pairIndex][_index];
        int256 returnAmt = int256(close) + (pnl * int256(close) / int256(t.positionSizeUSDC));
        if (returnAmt < 0) returnAmt = 0;
        t.positionSizeUSDC -= close;
        usdc.transfer(msg.sender, uint256(returnAmt));
        return 0;
    }

    function openTrades(address trader, uint256 pairIndex, uint256 index)
        external view returns (AvantisTrade memory) {
        return trades[trader][pairIndex][index];
    }

    function openTradesCount(address trader, uint256 pairIndex) external view returns (uint256) {
        return trades[trader][pairIndex].length;
    }

    function getTradePnL(address trader, uint256 pairIndex, uint256 index) external view returns (int256) {
        return pnlOverride[trader][pairIndex][index];
    }
}
