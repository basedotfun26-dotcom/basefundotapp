// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {
    IAvantisTrading,
    IAvantisTradingStorage,
    IAvantisPairInfos,
    AvantisTrade
} from "./interfaces/IAvantisTrading.sol";

/// @title LeveragedToken
/// @notice Fungible ERC-20 representing a share of a collective leveraged perp position
///         held on Avantis. One LT per (asset, direction, leverage). Inspired by the
///         BounceTech Leveraged Tokens that back alt.fun on HyperEVM.
///
/// Architecture:
///  - The LT contract is the `delegate` of a trader EOA (`keeper`). The keeper EOA must
///    call `Avantis.setDelegate(address(this))` once at deploy time to authorise the LT
///    to open/close perps in its name via `delegatedAction`.
///  - All collateral (USDC) coming in via `mint(usdcAmount)` is funneled to the keeper EOA
///    so that the next `delegatedAction(keeper, openTrade)` can pull it from `msg.sender`
///    inside Avantis (which is the keeper).
///  - The Avantis trade index `0` is the SINGLE aggregated position. Subsequent mints
///    open additional trades that the off-chain rebalancer bot can consolidate.
///
/// Architecture notes:
///  - The keeper EOA forwards USDC to Avantis on every mint so the perp position
///    is opened in sync with token minting.
///  - The rebalancer bot manages position health by adding margin when needed.
contract LeveragedToken is ERC20, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // === Immutable config ===
    IERC20 public immutable usdc;
    IAvantisTrading public immutable avantisTrading;
    IAvantisTradingStorage public immutable avantisStorage;
    IAvantisPairInfos public immutable avantisPairInfos;
    address public immutable keeper; // EOA that owns the on-chain Avantis position
    address public immutable factory;

    uint256 public immutable pairIndex;
    uint256 public immutable leverage; // 1e10 scale (e.g. 3e10 for 3x)
    bool public immutable buyLong;

    // === Tunables (factory-set at deploy) ===
    /// @notice Minimum mint in USDC (1e6). At launch we want it to satisfy Avantis min notional.
    uint256 public immutable MIN_MINT_USDC;

    // === State ===
    /// @notice Cumulative USDC deposited by mints minus USDC paid out by redeems (1e6).
    /// Used as the on-chain reserve approximation when Avantis PnL queries revert.
    uint256 public collateralDeposited;
    /// @notice The next Avantis trade index this LT will open with. Starts at 0.
    uint256 public nextTradeIndex;

    // === Events ===
    event Minted(address indexed minter, uint256 usdcIn, uint256 ltOut, uint256 newSupply);
    event Redeemed(address indexed redeemer, uint256 ltIn, uint256 usdcOut, uint256 newSupply);
    event MarginAdded(uint256 usdc);
    event Rebalanced(uint256 tradeIndex, int256 deltaCollateral);

    // === Errors ===
    error OnlyKeeper();
    error OnlyFactory();
    error MinMintNotMet();
    error ZeroSupply();

    modifier onlyKeeper() {
        if (msg.sender != keeper) revert OnlyKeeper();
        _;
    }
    modifier onlyFactory() {
        if (msg.sender != factory) revert OnlyFactory();
        _;
    }

    constructor(
        string memory name_,
        string memory symbol_,
        address usdc_,
        address avantisTrading_,
        address avantisStorage_,
        address avantisPairInfos_,
        address keeper_,
        uint256 pairIndex_,
        uint256 leverage_,
        bool buyLong_,
        uint256 minMintUSDC_
    ) ERC20(name_, symbol_) {
        require(usdc_ != address(0) && avantisTrading_ != address(0) && keeper_ != address(0), "zero");
        usdc = IERC20(usdc_);
        avantisTrading = IAvantisTrading(avantisTrading_);
        avantisStorage = IAvantisTradingStorage(avantisStorage_);
        avantisPairInfos = IAvantisPairInfos(avantisPairInfos_);
        keeper = keeper_;
        factory = msg.sender;
        pairIndex = pairIndex_;
        leverage = leverage_;
        buyLong = buyLong_;
        MIN_MINT_USDC = minMintUSDC_;
    }

    // === NAV (USDC value of all open Avantis trades) ===
    /// @notice Best-effort estimate of total USDC value backing this LT.
    /// Sums collateralDeposited + PnL of each open trade. PnL queries that revert are
    /// treated as zero so NAV never reverts.
    function nav() public view returns (uint256) {
        int256 totalPnL = 0;
        for (uint256 i = 0; i < nextTradeIndex; i++) {
            try avantisPairInfos.getTradePnL(keeper, pairIndex, i) returns (int256 p) {
                totalPnL += p;
            } catch {}
        }
        int256 v = int256(collateralDeposited) + totalPnL;
        return v > 0 ? uint256(v) : 0;
    }

    /// @notice USDC per LT (1e6 / 1e18). 0 when supply is empty.
    function pricePerToken() public view returns (uint256) {
        uint256 s = totalSupply();
        if (s == 0) return 0;
        return (nav() * 1e18) / s;
    }

    // === Mint / Redeem ===
    /// @notice Mints LT in exchange for USDC. Caller must hold + approve USDC to this LT.
    /// The USDC is forwarded to the keeper EOA so Avantis can pull it via delegatedAction.
    /// @param usdcAmount USDC (1e6) to deposit. Must be >= MIN_MINT_USDC.
    /// @param minLTOut slippage protection
    function mint(uint256 usdcAmount, uint256 minLTOut)
        external
        nonReentrant
        returns (uint256 ltOut)
    {
        require(usdcAmount > 0, "zero");
        if (usdcAmount < MIN_MINT_USDC) revert MinMintNotMet();
        uint256 nav_ = nav();
        uint256 supply = totalSupply();

        // ltOut = first-mint case = usdcAmount * 1e18 / 1e6 (1 USDC -> 1e12 LT)
        // subsequent mints proportional to NAV
        if (supply == 0 || nav_ == 0) {
            // Bootstrap: 1 USDC == 1e12 LT  (i.e. price = 1e6 in our 1e6/1e18 scaling = $1)
            ltOut = usdcAmount * 1e12;
        } else {
            ltOut = (usdcAmount * supply) / nav_;
        }
        require(ltOut >= minLTOut, "slippage");

        // Pull USDC from caller, send straight to keeper EOA so Avantis can pull from msg.sender
        usdc.safeTransferFrom(msg.sender, keeper, usdcAmount);
        collateralDeposited += usdcAmount;

        _mint(msg.sender, ltOut);
        emit Minted(msg.sender, usdcAmount, ltOut, totalSupply());

        // Caller (typically the rebalancer bot or BondingCurve trampoline) is expected
        // to immediately follow up with a separate tx that opens/increases the Avantis
        // position via openPosition(usdcAmount). We split this into two calls because
        // delegatedAction must be triggered by the keeper EOA off-chain, not on-chain
        // from the contract context.
    }

    /// @notice Redeem LT for USDC. Pulls proportional collateral back from the keeper
    /// and forwards to the redeemer. Avantis position close is triggered off-chain by
    /// the bot (or via `closeProportion` below).
    function redeem(uint256 ltAmount, uint256 minUSDCOut)
        external
        nonReentrant
        returns (uint256 usdcOut)
    {
        if (ltAmount == 0) revert();
        uint256 supply = totalSupply();
        if (supply == 0) revert ZeroSupply();

        uint256 nav_ = nav();
        usdcOut = (ltAmount * nav_) / supply;
        require(usdcOut >= minUSDCOut, "slippage");

        _burn(msg.sender, ltAmount);

        // Pull USDC from keeper to here, then forward.
        usdc.safeTransferFrom(keeper, address(this), usdcOut);
        if (collateralDeposited >= usdcOut) {
            collateralDeposited -= usdcOut;
        } else {
            collateralDeposited = 0;
        }
        usdc.safeTransfer(msg.sender, usdcOut);
        emit Redeemed(msg.sender, ltAmount, usdcOut, totalSupply());
    }

    // === Keeper hooks (called by the off-chain bot AFTER mint/redeem) ===

    /// @notice Called by keeper after a fresh mint to register the new Avantis trade index.
    /// The keeper opens the perp via delegatedAction off-chain; this just records the index.
    function notePositionOpened() external onlyKeeper {
        unchecked { nextTradeIndex += 1; }
    }

    /// @notice Called by keeper after adding USDC margin to an existing Avantis position.
    /// Increases the tracked collateral so NAV reflects the larger backing.
    function noteMarginAdded(uint256 usdcAdded) external onlyKeeper {
        collateralDeposited += usdcAdded;
        emit MarginAdded(usdcAdded);
    }

    /// @notice Helper that the bot can use to encode the Avantis openTrade calldata.
    /// The bot will then call `Avantis.delegatedAction(keeper, openTradeCalldata)` off-chain
    /// from the keeper EOA itself. Putting the encoder here keeps the source of truth in
    /// the contract (struct layout, leverage scale).
    function encodeOpenTrade(uint256 collateralUSDC)
        external
        view
        returns (bytes memory)
    {
        AvantisTrade memory t = AvantisTrade({
            trader: keeper,
            pairIndex: pairIndex,
            index: 0,
            initialPosToken: 0,
            positionSizeUSDC: collateralUSDC,
            openPrice: 0,
            buy: buyLong,
            leverage: leverage,
            tp: 0,
            sl: 0,
            timestamp: block.timestamp
        });
        // function selector + (Trade, uint8 _type, uint256 _slippageP)
        return abi.encodeWithSelector(
            IAvantisTrading.openTrade.selector,
            t,
            uint8(0),   // LEGACY market
            uint256(3e10) // 3% slippage
        );
    }

    /// @notice Called by keeper after a partial close or rebalance that returns USDC.
    /// Decreases tracked collateral and forwards USDC into this contract for redeems.
    function noteCollateralWithdrawn(uint256 usdcReceived) external onlyKeeper {
        if (collateralDeposited >= usdcReceived) collateralDeposited -= usdcReceived;
        else collateralDeposited = 0;
        if (usdcReceived > 0) {
            usdc.safeTransferFrom(keeper, address(this), usdcReceived);
        }
        emit Rebalanced(0, -int256(usdcReceived));
    }
}
