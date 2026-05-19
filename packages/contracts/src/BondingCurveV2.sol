// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {BasefunToken} from "./BasefunToken.sol";
import {LeveragedToken} from "./LeveragedToken.sol";

/// @title BondingCurveV2
/// @notice One BondingCurve per memecoin. Reserve asset is a shared LeveragedToken (LT)
///         that wraps the underlying Avantis perp. Buys mint LT, sells redeem LT — both
///         settled in USDC for the trader's UX.
///
/// Lifecycle:
///   - Created by Factory with a reference to the LT for this (asset, leverage, dir).
///   - buy(usdcAmount) → 1% fee split (0.5% protocol, 0.5% creator). Net USDC mints LT
///     into this curve's balance. Bonding curve mints tokens to buyer.
///   - sell(tokenAmount) → burns tokens. Curve redeems LT proportional to the USDC owed,
///     pays the seller in USDC (minus 1% fee).
///   - Graduation: when LT-denominated reserve hits $10_000 USD-equivalent, curve closes
///     out, sends $300 to protocol, $9_700 + LP supply to Uni V2.
contract BondingCurveV2 is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // === Immutable config ===
    IERC20 public immutable usdc;
    LeveragedToken public immutable lt;
    address public immutable factory;
    address public immutable creator;
    address public immutable protocolFeeRecipient;
    address public immutable creatorFeeRecipient;
    uint256 public immutable pairIndex;
    uint256 public immutable leverage;
    bool public immutable buyLong;

    // === Curve config ===
    // Total supply (1B) split so a $9,700 LP seed prices the token at $0.00004
    // exactly when graduation lands the Uni V2 pair (giving MC = $40,000):
    //   $9,700 / 242,500,000 tokens = $0.00004/token × 1B supply = $40,000 MC
    uint256 public constant TOTAL_SUPPLY    = 1_000_000_000 ether;
    uint256 public constant CURVE_SUPPLY    = 757_500_000 ether;
    uint256 public constant LP_SUPPLY       = 242_500_000 ether;
    // Curve target: accumulate $10,000 reserve. On graduation $9,700 seeds the
    // Uni V2 pair (LP burned) and $300 goes to treasury.
    uint256 public constant GRADUATION_USDC          = 10_000e6;
    uint256 public constant GRADUATION_LP_USDC       = 9_700e6;
    uint256 public constant GRADUATION_TREASURY_USDC = 300e6;
    // Buys and sells accept any non-zero value. The Factory still gates the
    // initial buy at $20 so Avantis has enough notional to open the perp on launch.
    uint256 public constant MIN_BUY_USDC    = 0;
    uint256 public constant MIN_SELL_USDC   = 0;
    uint256 public constant SWAP_FEE_BPS    = 100;  // 1.00%
    uint256 public constant PROTOCOL_FEE_BPS = 50;  // 0.50%
    uint256 public constant BPS_DENOM       = 10_000;
    // Constant-product virtual liquidity sized so the curve's sellout point
    // ALSO coincides with reserveUSDC = $10,000 (i.e. graduation triggers
    // exactly when all CURVE_SUPPLY tokens have been minted into circulating
    // holders). Required identity:
    //   VIRTUAL_USDC * CURVE_SUPPLY / VIRTUAL_TOKENS = GRADUATION_USDC
    //   → VIRTUAL_TOKENS = VIRTUAL_USDC * CURVE_SUPPLY / GRADUATION_USDC
    //   with VIRTUAL_USDC = $4,000:
    //   VIRTUAL_TOKENS = 4_000e6 * 757_500_000e18 / 10_000e6
    //                  = 303_000_000_000_000_000_000_000_000  (303M tokens, 1e18 scale)
    // Initial MC ≈ $5.3k (slight overshoot vs $4k target, intentional — keeps
    // the curve from being completely flat). Post-migration MC pegged at $40k
    // by the LP seed math, independent of curve trajectory.
    uint256 public constant VIRTUAL_TOKENS  = 303_000_000_000_000_000_000_000_000;
    uint256 public constant VIRTUAL_USDC    = 4_000_000_000;

    // === State ===
    BasefunToken public token;
    uint256 public tokensSoldFromCurve;
    bool public graduated;
    /// @notice USDC equivalent of LTs we've ever pulled from the pool minus what we've redeemed.
    /// Used as a defensive fallback when LT.nav() is briefly stale.
    uint256 public collateralDeposited;

    // === Events ===
    event Bought(address indexed buyer, uint256 usdcIn, uint256 tokensOut, uint256 reserveAfter);
    event Sold(address indexed seller, uint256 tokensIn, uint256 usdcOut, uint256 reserveAfter);
    event Graduated(uint256 finalReserveUSDC);

    // === Errors ===
    error AlreadyGraduated();
    error NotEnoughCurveSupply();
    error SlippageExceeded();
    error MinBuyNotMet();
    error MinSellNotMet();
    error OnlyFactory();
    error InvalidLeverage();
    error InvalidRecipient();

    modifier notGraduated() {
        if (graduated) revert AlreadyGraduated();
        _;
    }

    constructor(
        address usdc_,
        address lt_,
        address creator_,
        address protocolFeeRecipient_,
        address creatorFeeRecipient_,
        uint256 pairIndex_,
        uint256 leverage_,
        bool buyLong_
    ) {
        require(usdc_ != address(0) && lt_ != address(0), "zero");
        if (leverage_ != 2e10 && leverage_ != 3e10 && leverage_ != 5e10) revert InvalidLeverage();
        if (creatorFeeRecipient_ == address(0)) revert InvalidRecipient();
        usdc = IERC20(usdc_);
        lt = LeveragedToken(lt_);
        factory = msg.sender;
        creator = creator_;
        protocolFeeRecipient = protocolFeeRecipient_;
        creatorFeeRecipient = creatorFeeRecipient_;
        pairIndex = pairIndex_;
        leverage = leverage_;
        buyLong = buyLong_;
    }

    function bindToken(BasefunToken token_) external {
        if (msg.sender != factory) revert OnlyFactory();
        require(address(token) == address(0), "bound");
        token = token_;
    }

    // === Reserve / pricing ===
    /// @notice Current USDC value of the LTs the curve owns. NAV-driven via LT.
    function getReserveUSDC() public view returns (uint256) {
        uint256 ltBalance = lt.balanceOf(address(this));
        if (ltBalance == 0) return 0;
        uint256 supply = lt.totalSupply();
        if (supply == 0) return 0;
        return (ltBalance * lt.nav()) / supply;
    }

    function spotPriceUSDC() public view returns (uint256) {
        uint256 xTotal = VIRTUAL_USDC + getReserveUSDC();
        uint256 yTotal = VIRTUAL_TOKENS + CURVE_SUPPLY - tokensSoldFromCurve;
        if (yTotal == 0) return 0;
        return (xTotal * 1e18) / yTotal;
    }

    function marketCapUSDC() external view returns (uint256) {
        uint256 xTotal = VIRTUAL_USDC + getReserveUSDC();
        uint256 yTotal = VIRTUAL_TOKENS + CURVE_SUPPLY - tokensSoldFromCurve;
        if (yTotal == 0) return 0;
        return (xTotal * TOTAL_SUPPLY) / yTotal;
    }

    function tokensRemaining() external view returns (uint256) {
        return CURVE_SUPPLY - tokensSoldFromCurve;
    }

    function _quoteBuy(uint256 netUSDC) internal view returns (uint256 tokensOut) {
        uint256 xTotal = VIRTUAL_USDC + getReserveUSDC();
        uint256 yTotal = VIRTUAL_TOKENS + CURVE_SUPPLY - tokensSoldFromCurve;
        uint256 newY = (xTotal * yTotal) / (xTotal + netUSDC);
        tokensOut = yTotal - newY;
    }

    function _quoteSell(uint256 tokenAmount) internal view returns (uint256 usdcGross) {
        uint256 xTotal = VIRTUAL_USDC + getReserveUSDC();
        uint256 yTotal = VIRTUAL_TOKENS + CURVE_SUPPLY - tokensSoldFromCurve;
        uint256 newX = (xTotal * yTotal) / (yTotal + tokenAmount);
        usdcGross = xTotal - newX;
    }

    // === Trading ===
    function buy(uint256 usdcAmount, uint256 minTokensOut)
        external
        nonReentrant
        notGraduated
    {
        _buyFor(msg.sender, msg.sender, usdcAmount, minTokensOut);
    }

    function initialBuy(address buyer, uint256 usdcAmount, uint256 minTokensOut)
        external
        nonReentrant
        notGraduated
    {
        if (msg.sender != factory) revert OnlyFactory();
        _buyFor(factory, buyer, usdcAmount, minTokensOut);
    }

    function _buyFor(
        address payer,
        address recipient,
        uint256 usdcAmount,
        uint256 minTokensOut
    ) internal {
        if (usdcAmount < MIN_BUY_USDC) revert MinBuyNotMet();
        usdc.safeTransferFrom(payer, address(this), usdcAmount);

        (uint256 netUSDC, uint256 protoFee, uint256 creatorFee) = _splitFees(usdcAmount);
        if (protoFee > 0) usdc.safeTransfer(protocolFeeRecipient, protoFee);
        if (creatorFee > 0) usdc.safeTransfer(creatorFeeRecipient, creatorFee);

        uint256 tokensOut = _quoteBuy(netUSDC);
        uint256 remainingAfter = CURVE_SUPPLY - tokensSoldFromCurve;
        if (tokensOut > remainingAfter) tokensOut = remainingAfter;
        if (tokensOut < minTokensOut) revert SlippageExceeded();

        // Mint LT into THIS contract. The LT contract pulls the USDC from us → keeper.
        usdc.approve(address(lt), netUSDC);
        lt.mint(netUSDC, 0);

        tokensSoldFromCurve += tokensOut;
        collateralDeposited += netUSDC;
        IERC20(address(token)).safeTransfer(recipient, tokensOut);

        emit Bought(recipient, usdcAmount, tokensOut, getReserveUSDC());
        _maybeGraduate();
    }

    function sell(uint256 tokenAmount, uint256 minUSDCOut)
        external
        nonReentrant
        notGraduated
    {
        require(tokenAmount > 0, "zero");

        uint256 usdcGross = _quoteSell(tokenAmount);
        if (usdcGross < MIN_SELL_USDC) revert MinSellNotMet();

        IERC20(address(token)).safeTransferFrom(msg.sender, address(this), tokenAmount);
        tokensSoldFromCurve -= tokenAmount;

        // Redeem LT proportionally to the USDC we need to pay out.
        // ltBurn = ltBalance * usdcGross / reserveUSDC. LT.redeem returns usdc to the curve.
        uint256 ltBalance = lt.balanceOf(address(this));
        uint256 reserve = getReserveUSDC();
        uint256 ltBurn = reserve == 0 ? ltBalance : (ltBalance * usdcGross) / reserve;
        if (ltBurn > ltBalance) ltBurn = ltBalance;
        lt.redeem(ltBurn, 0);

        (uint256 netUSDC, uint256 protoFee, uint256 creatorFee) = _splitFees(usdcGross);
        if (netUSDC < minUSDCOut) revert SlippageExceeded();
        if (protoFee > 0) usdc.safeTransfer(protocolFeeRecipient, protoFee);
        if (creatorFee > 0) usdc.safeTransfer(creatorFeeRecipient, creatorFee);
        usdc.safeTransfer(msg.sender, netUSDC);

        if (collateralDeposited >= usdcGross) {
            collateralDeposited -= usdcGross;
        } else {
            collateralDeposited = 0;
        }

        emit Sold(msg.sender, tokenAmount, netUSDC, getReserveUSDC());
    }

    function _splitFees(uint256 gross)
        internal
        pure
        returns (uint256 net, uint256 protoFee, uint256 creatorFee)
    {
        uint256 totalFee = (gross * SWAP_FEE_BPS) / BPS_DENOM;
        protoFee = (gross * PROTOCOL_FEE_BPS) / BPS_DENOM;
        creatorFee = totalFee - protoFee;
        net = gross - totalFee;
    }

    // === Graduation ===
    function _maybeGraduate() internal {
        uint256 reserve = getReserveUSDC();
        bool reserveHit = reserve >= GRADUATION_USDC;
        bool soldOut = tokensSoldFromCurve >= CURVE_SUPPLY;
        if (!reserveHit && !soldOut) return;

        // Redeem ALL remaining LT back into USDC.
        uint256 ltBalance = lt.balanceOf(address(this));
        if (ltBalance > 0) lt.redeem(ltBalance, 0);

        graduated = true;
        emit Graduated(reserve);

        // Treasury cut up front.
        uint256 bal = usdc.balanceOf(address(this));
        uint256 treasuryCut = bal >= GRADUATION_TREASURY_USDC ? GRADUATION_TREASURY_USDC : bal;
        if (treasuryCut > 0) usdc.safeTransfer(protocolFeeRecipient, treasuryCut);
    }

    function withdrawForGraduation(address to)
        external
        returns (uint256 lpTokens, uint256 lpUSDC)
    {
        if (msg.sender != factory) revert OnlyFactory();
        require(graduated, "not graduated");
        lpTokens = token.balanceOf(address(this));
        lpUSDC = usdc.balanceOf(address(this));
        if (lpTokens > 0) IERC20(address(token)).safeTransfer(to, lpTokens);
        if (lpUSDC > 0) usdc.safeTransfer(to, lpUSDC);
    }
}
