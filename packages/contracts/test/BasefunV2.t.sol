// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import {MockUSDC} from "./mocks/MockUSDC.sol";
import {MockAvantis} from "./mocks/MockAvantis.sol";
import {MockUniV2Factory, MockUniV2Router} from "./mocks/MockUniV2.sol";
import {FactoryV2} from "../src/FactoryV2.sol";
import {LTFactory} from "../src/LTFactory.sol";
import {BondingCurveV2} from "../src/BondingCurveV2.sol";
import {LeveragedToken} from "../src/LeveragedToken.sol";
import {BasefunToken} from "../src/BasefunToken.sol";

contract BasefunV2Test is Test {
    MockUSDC usdc;
    MockAvantis avantis;
    MockUniV2Factory uniFactory;
    MockUniV2Router uniRouter;
    LTFactory ltf;
    FactoryV2 factory;

    address creator = makeAddr("creator");
    address protocol = makeAddr("protocol");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address keeper = makeAddr("keeper");

    function setUp() public {
        usdc = new MockUSDC();
        avantis = new MockAvantis(address(usdc));
        uniFactory = new MockUniV2Factory();
        uniRouter = new MockUniV2Router(address(uniFactory));
        ltf = new LTFactory(
            address(usdc),
            address(avantis), // trading
            address(avantis), // storage
            address(avantis), // pairInfos
            keeper
        );
        factory = new FactoryV2(
            address(usdc),
            address(uniRouter),
            address(ltf),
            protocol
        );

        usdc.mint(alice, 1_000_000e6);
        usdc.mint(bob, 1_000_000e6);
        usdc.mint(creator, 100_000e6);
        usdc.mint(keeper, 1_000_000e6); // keeper has USDC for redeems
        vm.prank(keeper);
        usdc.approve(address(this), type(uint256).max); // not needed by LT but harmless
    }

    function _deployLT(uint256 pairIndex, uint256 lev, bool long) internal returns (LeveragedToken) {
        address lt = ltf.getOrCreateLT(pairIndex, lev, long, "ETH 3x Long", "ETH3L");
        // keeper allows the LT to pull/push USDC when users redeem.
        vm.prank(keeper);
        usdc.approve(lt, type(uint256).max);
        return LeveragedToken(lt);
    }

    function _createToken(uint256 initialBuy) internal returns (BasefunToken token, BondingCurveV2 curve) {
        _deployLT(1, 3e10, true);

        vm.startPrank(creator);
        usdc.approve(address(factory), type(uint256).max);
        (address t, address c) = factory.createToken(
            "PEPECOIN", "PEPE", "ipfs://x", "desc", "x",
            1, 3e10, true,
            address(0),
            initialBuy
        );
        vm.stopPrank();
        token = BasefunToken(t);
        curve = BondingCurveV2(payable(c));
    }

    // ---- LT direct mint/redeem ----
    function test_lt_mint_proportional_initial() public {
        LeveragedToken lt = _deployLT(1, 3e10, true);
        vm.startPrank(alice);
        usdc.approve(address(lt), 100e6);
        uint256 ltOut = lt.mint(100e6, 0);
        vm.stopPrank();
        // Bootstrap: 1 USDC → 1e12 LT, so $100 → 100e18 LT
        assertEq(ltOut, 100e18);
        assertEq(lt.balanceOf(alice), 100e18);
        assertEq(usdc.balanceOf(keeper), 1_000_000e6 + 100e6); // keeper got USDC
        assertEq(lt.collateralDeposited(), 100e6);
    }

    function test_lt_mint_zeroReverts() public {
        // MIN_MINT_USDC is 0 now (the keeper aggregates small mints) but mint(0)
        // still has to revert because 0-value transfers are meaningless and the
        // first-mint branch divides by usdcAmount implicitly via the ltOut math.
        LeveragedToken lt = _deployLT(1, 3e10, true);
        vm.startPrank(alice);
        usdc.approve(address(lt), 1);
        vm.expectRevert(bytes("zero"));
        lt.mint(0, 0);
        vm.stopPrank();
    }

    function test_lt_redeem_returnsProportionalUSDC() public {
        LeveragedToken lt = _deployLT(1, 3e10, true);
        // Alice mints
        vm.startPrank(alice);
        usdc.approve(address(lt), 100e6);
        lt.mint(100e6, 0);
        vm.stopPrank();
        // Bob mints
        vm.startPrank(bob);
        usdc.approve(address(lt), 200e6);
        lt.mint(200e6, 0);
        vm.stopPrank();
        // Alice redeems half. Expect ~$50 back.
        uint256 aliceUsdcBefore = usdc.balanceOf(alice);
        vm.prank(alice);
        uint256 usdcOut = lt.redeem(50e18, 0);
        assertEq(usdcOut, 50e6, "alice gets $50 back");
        assertEq(usdc.balanceOf(alice) - aliceUsdcBefore, 50e6);
        assertEq(lt.balanceOf(alice), 50e18);
    }

    function test_lt_nav_followsPnL() public {
        LeveragedToken lt = _deployLT(1, 3e10, true);
        vm.startPrank(alice);
        usdc.approve(address(lt), 100e6);
        lt.mint(100e6, 0);
        vm.stopPrank();

        // Simulate keeper opening the perp + pnl moving up 50%
        vm.prank(keeper);
        lt.notePositionOpened();
        avantis.setPnL(keeper, 1, 0, 50e6);

        uint256 nav = lt.nav();
        assertEq(nav, 150e6, "NAV reflects PnL");
        // 1 LT now worth $1.50
        uint256 pp = lt.pricePerToken();
        assertApproxEqRel(pp, 1.5e6, 0.001e18);
    }

    function test_lt_onlyKeeper_canCallHooks() public {
        LeveragedToken lt = _deployLT(1, 3e10, true);
        vm.expectRevert(LeveragedToken.OnlyKeeper.selector);
        vm.prank(alice);
        lt.notePositionOpened();
    }

    // ---- Factory token creation ----
    function test_createToken_setsMetadata() public {
        (BasefunToken token, BondingCurveV2 curve) = _createToken(35e6);
        assertEq(token.name(), "PEPECOIN");
        assertEq(token.symbol(), "PEPE");
        assertEq(token.totalSupply(), 1_000_000_000 ether);
        assertEq(curve.creator(), creator);
        // After initial buy, creator should have tokens
        assertGt(token.balanceOf(creator), 0);
    }

    function test_createToken_chargesDeployFee() public {
        uint256 treasuryBefore = usdc.balanceOf(protocol);
        // $20 initial buy: $1 deploy fee + $0.10 protocol swap fee (0.5% of $20).
        // Doesn't graduate (curve needs $10k).
        _createToken(20e6);
        uint256 delta = usdc.balanceOf(protocol) - treasuryBefore;
        assertEq(delta, 1e6 + 0.1e6);
    }

    function test_createToken_requiresLT_predeploy() public {
        // Skip _deployLT, expect revert
        vm.startPrank(creator);
        usdc.approve(address(factory), 100e6);
        vm.expectRevert(bytes("LT not deployed"));
        factory.createToken(
            "X","X","","","",
            99, 3e10, true,
            address(0), 35e6
        );
        vm.stopPrank();
    }

    function test_curve_buy_mintsLTAndTokens() public {
        // Pre-graduation flow: creator launches with $20, Alice buys more.
        (BasefunToken token, BondingCurveV2 curve) = _createToken(20e6);
        LeveragedToken lt = curve.lt();
        assertGt(token.balanceOf(creator), 0);
        assertFalse(curve.graduated());

        vm.startPrank(alice);
        usdc.approve(address(curve), 100e6);
        curve.buy(100e6, 0);
        vm.stopPrank();

        assertGt(token.balanceOf(alice), 0);
        assertGt(lt.balanceOf(address(curve)), 0);
        assertGt(curve.getReserveUSDC(), 0);
    }

    function test_curve_sell_redeemsLT() public {
        // Creator launches with $20, Alice buys $1000, Alice sells half.
        (BasefunToken token, BondingCurveV2 curve) = _createToken(20e6);
        vm.startPrank(alice);
        usdc.approve(address(curve), 1000e6);
        curve.buy(1000e6, 0);
        uint256 bought = token.balanceOf(alice);
        token.approve(address(curve), bought / 2);
        uint256 usdcBefore = usdc.balanceOf(alice);
        curve.sell(bought / 2, 0);
        uint256 usdcAfter = usdc.balanceOf(alice);
        vm.stopPrank();
        assertGt(usdcAfter, usdcBefore, "alice got USDC back");
    }
}
