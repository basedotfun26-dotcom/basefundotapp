// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {BasefunToken} from "./BasefunToken.sol";
import {BondingCurveV2} from "./BondingCurveV2.sol";
import {LTFactory} from "./LTFactory.sol";

interface IUniswapV2Router02 {
    function factory() external view returns (address);
    function addLiquidity(
        address tokenA, address tokenB,
        uint amountADesired, uint amountBDesired,
        uint amountAMin, uint amountBMin,
        address to, uint deadline
    ) external returns (uint, uint, uint);
}

interface IUniswapV2Factory {
    function createPair(address tokenA, address tokenB) external returns (address pair);
    function getPair(address tokenA, address tokenB) external view returns (address pair);
}

/// @title FactoryV2
/// @notice Creates memecoins (BondingCurveV2 + BasefunToken pairs), charges $1 USDC deploy
/// fee, and migrates graduated curves to Uniswap V2 (LP burned). LT deployment lives in
/// the separate LTFactory contract to stay under the EIP-170 24576-byte runtime limit.
contract FactoryV2 is Ownable {
    using SafeERC20 for IERC20;

    uint256 public constant DEPLOY_FEE_USDC = 1e6;
    /// @notice Initial buy floor enforced at launch so the keeper has enough USDC
    /// to open the Avantis perp immediately (Avantis requires notional >= $101).
    uint256 public constant INITIAL_BUY_FLOOR_USDC = 20e6;

    address public immutable usdc;
    address public immutable uniV2Router;
    LTFactory public immutable ltFactory;
    address public protocolFeeRecipient;

    address[] public allTokens;
    mapping(address => address) public tokenToCurve;
    mapping(address => address) public curveToToken;
    /// @notice Wallets allowed to call `migrateToUniV2`. Owner is always allowed
    /// implicitly. Used to whitelist the keeper bot + any backup operator.
    mapping(address => bool) public migrators;

    event TokenCreated(
        address indexed token, address indexed curve, address indexed creator,
        string name, string symbol,
        uint256 pairIndex, uint256 leverage, bool buyLong,
        address feeRecipient, uint256 initialBuyUSDC,
        address lt
    );
    event Migrated(address indexed token, address indexed pair, uint256 tokensIn, uint256 usdcIn);
    event DeployFeeCollected(address indexed payer, uint256 amount);
    event MigratorSet(address indexed who, bool allowed);

    constructor(
        address usdc_,
        address uniV2Router_,
        address ltFactory_,
        address protocolFeeRecipient_
    ) Ownable(msg.sender) {
        require(usdc_ != address(0) && ltFactory_ != address(0), "zero");
        usdc = usdc_;
        uniV2Router = uniV2Router_;
        ltFactory = LTFactory(ltFactory_);
        protocolFeeRecipient = protocolFeeRecipient_;
    }

    function setProtocolFeeRecipient(address r) external onlyOwner {
        require(r != address(0), "zero");
        protocolFeeRecipient = r;
    }

    /// @notice Owner-managed whitelist of who can trigger migrations. Used to
    /// authorize the off-chain keeper bot. Pass `allowed=false` to revoke.
    function setMigrator(address who, bool allowed) external onlyOwner {
        require(who != address(0), "zero");
        migrators[who] = allowed;
        emit MigratorSet(who, allowed);
    }

    function allTokensLength() external view returns (uint256) { return allTokens.length; }

    /// @notice Create a token + bonding curve. The LT for this (pair, leverage, dir) must
    /// already exist (deploy it via LTFactory.getOrCreateLT in a prior tx).
    function createToken(
        string calldata name,
        string calldata symbol,
        string calldata imageURI,
        string calldata description,
        string calldata socials,
        uint256 pairIndex,
        uint256 leverage,
        bool buyLong,
        address creatorFeeRecipient,
        uint256 initialBuyUSDC
    ) external returns (address tokenAddr, address curveAddr) {
        address feeRecipient = creatorFeeRecipient == address(0) ? msg.sender : creatorFeeRecipient;

        IERC20(usdc).safeTransferFrom(msg.sender, protocolFeeRecipient, DEPLOY_FEE_USDC);
        emit DeployFeeCollected(msg.sender, DEPLOY_FEE_USDC);

        address lt = ltFactory.ltByKey(ltFactory.ltKey(pairIndex, leverage, buyLong));
        require(lt != address(0), "LT not deployed");

        BondingCurveV2 curve = new BondingCurveV2(
            usdc, lt,
            msg.sender, protocolFeeRecipient, feeRecipient,
            pairIndex, leverage, buyLong
        );
        BasefunToken token = new BasefunToken(
            name, symbol, imageURI, description, socials,
            curve.TOTAL_SUPPLY(), address(curve)
        );
        curve.bindToken(token);

        tokenAddr = address(token);
        curveAddr = address(curve);
        allTokens.push(tokenAddr);
        tokenToCurve[tokenAddr] = curveAddr;
        curveToToken[curveAddr] = tokenAddr;

        require(initialBuyUSDC >= INITIAL_BUY_FLOOR_USDC, "initial buy < $20");
        IERC20(usdc).safeTransferFrom(msg.sender, address(this), initialBuyUSDC);
        IERC20(usdc).approve(curveAddr, initialBuyUSDC);
        curve.initialBuy(msg.sender, initialBuyUSDC, 0);

        emit TokenCreated(
            tokenAddr, curveAddr, msg.sender, name, symbol,
            pairIndex, leverage, buyLong, feeRecipient, initialBuyUSDC, lt
        );
    }

    function migrateToUniV2(address curveAddr) external {
        // Restricted to owner + whitelisted migrators so an attacker can't
        // front-run by pre-creating the Uni V2 pair with hostile dust reserves
        // and bricking the addLiquidity call.
        require(msg.sender == owner() || migrators[msg.sender], "not authorized");
        BondingCurveV2 curve = BondingCurveV2(payable(curveAddr));
        require(curve.graduated(), "not graduated");
        address tokenAddr = curveToToken[curveAddr];
        require(tokenAddr != address(0), "unknown");

        (uint256 tokenAmt, uint256 usdcAmt) = curve.withdrawForGraduation(address(this));
        require(tokenAmt > 0 && usdcAmt > 0, "empty");

        // Cap the LP seed at the curve's configured graduation targets so the
        // post-migration price lands at the advertised market cap. Anything
        // above the cap (extra USDC from overshoot, extra tokens left in the
        // curve buffer) goes back to the protocol treasury.
        uint256 lpUsdcCap = curve.GRADUATION_LP_USDC();
        uint256 lpTokenCap = curve.LP_SUPPLY();
        uint256 lpUsdc = usdcAmt > lpUsdcCap ? lpUsdcCap : usdcAmt;
        uint256 lpTokens = tokenAmt > lpTokenCap ? lpTokenCap : tokenAmt;

        IUniswapV2Factory v2Factory = IUniswapV2Factory(IUniswapV2Router02(uniV2Router).factory());
        address pair = v2Factory.getPair(tokenAddr, usdc);
        if (pair == address(0)) pair = v2Factory.createPair(tokenAddr, usdc);

        IERC20(tokenAddr).approve(uniV2Router, lpTokens);
        IERC20(usdc).approve(uniV2Router, lpUsdc);
        IUniswapV2Router02(uniV2Router).addLiquidity(
            tokenAddr, usdc,
            lpTokens, lpUsdc,
            (lpTokens * 95) / 100, (lpUsdc * 95) / 100,
            address(0xdead),
            block.timestamp + 600
        );

        // Sweep any USDC dust (overshoot beyond the LP target) to treasury.
        uint256 leftoverUsdc = IERC20(usdc).balanceOf(address(this));
        if (leftoverUsdc > 0) IERC20(usdc).safeTransfer(protocolFeeRecipient, leftoverUsdc);
        // Burn any unsold curve tokens — they shouldn't end up in treasury or
        // circulating; we want the only post-graduation supply to be the LP
        // tokens (in the pair) plus whatever holders bought from the curve.
        uint256 leftoverTokens = IERC20(tokenAddr).balanceOf(address(this));
        if (leftoverTokens > 0) IERC20(tokenAddr).safeTransfer(address(0xdead), leftoverTokens);

        emit Migrated(tokenAddr, pair, lpTokens, lpUsdc);
    }
}
