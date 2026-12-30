// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {ModifyLiquidityParams, SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {OlabsLaunchpad} from "../src/OlabsLaunchpad.sol";
import {OlabsRouter} from "../src/OlabsRouter.sol";
import {OlabsToken} from "../src/OlabsToken.sol";
import {PoolActions} from "../src/PoolActions.sol";

import {Base} from "./Base.sol";

/// Runs against a fork of X Layer: the real Uniswap, USD₮0 and NVDAx contracts.
contract OlabsForkTest is Base, IUnlockCallback {
    function setUp() public {
        _setUp(3);
    }

    // ---------------------------------------------------------------- launch and trade

    function _roundTrip(address pair, uint256 amount) internal {
        address coin = _coin(pair);
        // The whole supply is in the pool, less rounding.
        assertGt(IERC20(coin).balanceOf(address(MANAGER)), 999_999_999e18);
        assertEq(IERC20(coin).balanceOf(address(pad)), 0);

        address paid = pair == WNVDA ? NVDA : pair;
        uint256 start = _bal(paid, bob);
        uint256 got = _buy(bob, coin, amount);
        assertEq(IERC20(coin).balanceOf(bob), got);
        assertApproxEqAbs(start - _bal(paid, bob), amount, 2);
        _routerEmpty(coin);

        uint256 before = _bal(paid, bob);
        uint256 out = _sell(bob, coin, got);
        assertApproxEqAbs(_bal(paid, bob) - before, out, 2);
        assertEq(IERC20(coin).balanceOf(bob), 0);
        // 1% each way. The sell fee is kept in coins, so the 99% sold is the best-priced part.
        assertGe(out, amount * 9800 / 10_000);
        assertLe(out, amount * 99 / 100);
        _routerEmpty(coin);
        assertEq(pad.tradeCount(coin), 2);

        // Creator gets 0.7 of each 1%, treasury 0.3.
        pad.collect(coin);
        _solvent(coin, pair);
        assertApproxEqRel(pad.owed(alice, pair) * 3, (pad.owed(treasury, pair) - (pair == OKB ? FEE : 0)) * 7, 0.001e18);
        assertApproxEqRel(pad.owed(alice, coin) * 3, pad.owed(treasury, coin) * 7, 0.001e18);
        assertGt(pad.owed(alice, pair), 0);
        uint256 a = _bal(paid, alice);
        _claim(alice, coin, pair, true);
        assertGt(_bal(paid, alice), a);
        assertEq(pad.owed(alice, pair), 0);
        a = _bal(paid, alice);
        _claim(alice, coin, pair, true);
        assertEq(_bal(paid, alice), a, "claimed twice");
    }

    function test_roundTrip_okb() public { _roundTrip(OKB, 10 ether); }
    function test_roundTrip_usdt() public { _roundTrip(USDT, 1000e6); }
    function test_roundTrip_stock() public { _roundTrip(WNVDA, 5e16); }

    function test_claimWrappedStock() public {
        address coin = _coin(WNVDA);
        _buy(bob, coin, 5e16);
        _claim(alice, coin, WNVDA, false);
        assertGt(IERC20(WNVDA).balanceOf(alice), 0);
    }

    /// Both token orders must open at the same price.
    function test_bothTokenOrders() public {
        bool below;
        bool above;
        uint256 first;
        for (uint256 i; i < 24 && !(below && above); i++) {
            address coin = _coin(USDT);
            coin < USDT ? below = true : above = true;
            uint256 got = _buy(bob, coin, 100e6);
            if (first == 0) first = got;
            assertApproxEqRel(got, first, 1e12);
            _sell(bob, coin, got);
        }
        assertTrue(below && above);
    }

    function test_openingPriceAndBuy() public {
        OlabsLaunchpad.LaunchParams memory p = _params(USDT);
        p.openingBuy = 100e6;
        (address coin, uint256 bought) = _launch(p);
        // $7.5K for the supply, so $100 buys a little under 1.33%.
        assertApproxEqRel(bought, uint256(1_000_000_000e18) / 75, 0.05e18);
        assertEq(IERC20(coin).balanceOf(alice), bought);
        OlabsLaunchpad.Trade[] memory t = pad.getTrades(coin, 0, 10);
        assertEq(t.length, 1);
        assertEq(t[0].trader, alice);
        assertTrue(t[0].isBuy);
        assertEq(t[0].pairAmount, 100e6);
        assertEq(t[0].coinAmount, bought);
        assertEq(pad.getLaunch(coin).volume, 100e6);
    }

    function test_openingBuy_okbAndStock() public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        p.openingBuy = 1 ether;
        (address coin, uint256 bought) = _launch(p);
        assertEq(IERC20(coin).balanceOf(alice), bought);
        assertEq(address(pad).balance, FEE);
        p = _params(WNVDA);
        p.openingBuy = 1e16;
        (, bought) = _launch(p);
        assertGt(bought, 0);
    }

    function test_openingBuyMinimum() public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        p.openingBuy = 1 ether;
        p.minCoinsOut = type(uint256).max;
        vm.expectRevert(OlabsLaunchpad.TooLittleOut.selector);
        vm.prank(alice);
        pad.launch{value: FEE + 1 ether}(p);
    }

    function test_noLaunchFee() public {
        vm.prank(owner);
        pad.setLaunchFee(0);
        uint256 before = alice.balance;
        vm.prank(alice);
        (address coin,) = pad.launch(_params(OKB));
        assertEq(alice.balance, before);
        assertEq(pad.owed(treasury, OKB), 0);
        // A 1% fee is still split 0.3 / 0.7.
        _buy(bob, coin, 100 ether);
        pad.collect(coin);
        assertApproxEqAbs(pad.owed(treasury, OKB), 0.3 ether, 2);
        assertApproxEqAbs(pad.owed(alice, OKB), 0.7 ether, 2);
    }

    function test_extraFeeGoesToCreator() public {
        OlabsLaunchpad.LaunchParams memory p = _params(USDT);
        p.extraFee = 50_000;
        (address coin,) = _launch(p);
        _buy(bob, coin, 1000e6);
        pad.collect(coin);
        assertApproxEqAbs(pad.owed(treasury, USDT), 3e6, 2);
        assertApproxEqAbs(pad.owed(alice, USDT), 57e6, 2);
    }

    function test_metadata() public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        (address coin,) = _launch(p);
        assertEq(pad.getMetadata(coin), p.metadata);
        p = _params(OKB);
        p.metadata = "";
        (coin,) = _launch(p);
        assertEq(pad.getMetadata(coin).length, 0);
        p = _params(OKB);
        p.metadata = new bytes(20_000);
        p.metadata[19_999] = 0x7f;
        (coin,) = _launch(p);
        assertEq(keccak256(pad.getMetadata(coin)), keccak256(p.metadata));
    }

    // ---------------------------------------------------------------- refusals

    function _refused(OlabsLaunchpad.LaunchParams memory p, uint256 value, bytes4 err) internal {
        vm.expectRevert(err);
        vm.prank(alice);
        pad.launch{value: value}(p);
    }

    function test_badLaunches() public {
        bytes4 bad = OlabsLaunchpad.BadInput.selector;
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        _refused(p, 0, OlabsLaunchpad.BadPayment.selector);
        _refused(p, FEE + 1, OlabsLaunchpad.BadPayment.selector);
        p.extraFee = 50_001; _refused(p, FEE, bad);
        p = _params(OKB); p.feeRecipient = address(0); _refused(p, FEE, bad);
        p = _params(OKB); p.startTick += 1; _refused(p, FEE, bad);
        p = _params(OKB); p.startTick = 800_200; _refused(p, FEE, bad);
        p = _params(OKB); p.name = ""; _refused(p, FEE, bad);
        p = _params(OKB); p.metadata = new bytes(20_001); _refused(p, FEE, bad);
        p = _params(OKB); p.pair = NVDA; _refused(p, FEE, OlabsLaunchpad.BadPair.selector);
        p = _params(OKB); p.deadline = block.timestamp - 1; _refused(p, FEE, OlabsLaunchpad.Expired.selector);
        vm.prank(owner);
        pad.setPaused(true);
        _refused(_params(OKB), FEE, OlabsLaunchpad.Paused.selector);
    }

    function test_pausedStillTrades() public {
        address coin = _coin(OKB);
        vm.startPrank(owner);
        pad.setPaused(true);
        pad.setPair(OKB, address(0), false);
        vm.stopPrank();
        _sell(bob, coin, _buy(bob, coin, 1 ether));
        uint256 before = alice.balance;
        _claim(alice, coin, OKB, false);
        assertGt(alice.balance, before);
    }

    function test_routerRefusals() public {
        address coin = _coin(OKB);
        vm.startPrank(bob);
        vm.expectRevert(OlabsRouter.TooLittleOut.selector);
        router.buy{value: 1 ether}(coin, 1 ether, type(uint256).max, block.timestamp);
        vm.expectRevert(OlabsRouter.BadPayment.selector);
        router.buy{value: 1 ether}(coin, 2 ether, 0, block.timestamp);
        vm.expectRevert(OlabsRouter.Expired.selector);
        router.buy{value: 1 ether}(coin, 1 ether, 0, block.timestamp - 1);
        vm.expectRevert(OlabsRouter.UnknownCoin.selector);
        router.buy{value: 1 ether}(USDT, 1 ether, 0, block.timestamp);
        uint256 got = router.buy{value: 1 ether}(coin, 1 ether, 0, block.timestamp);
        IERC20(coin).approve(address(router), got);
        vm.expectRevert(OlabsRouter.TooLittleOut.selector);
        router.sell(coin, got, 1 ether, block.timestamp);
        address other = _coin2();
        vm.expectRevert(OlabsRouter.BadPayment.selector);
        router.buy{value: 1}(other, 1e6, 0, block.timestamp);
        vm.stopPrank();
    }

    function _coin2() internal returns (address c) {
        vm.stopPrank();
        c = _coin(USDT);
        vm.startPrank(bob);
    }

    function test_onlyOwner() public {
        vm.startPrank(bob);
        bytes memory err = abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", bob);
        vm.expectRevert(err); pad.setLaunchFee(0);
        vm.expectRevert(err); pad.setTreasury(bob);
        vm.expectRevert(err); pad.setPaused(true);
        vm.expectRevert(err); pad.setPair(bob, address(0), true);
        vm.stopPrank();
        vm.startPrank(owner);
        vm.expectRevert(OlabsLaunchpad.BadInput.selector); pad.setLaunchFee(1 ether + 1);
        vm.expectRevert(OlabsLaunchpad.BadPair.selector); pad.setPair(WNVDA, USDT, true);
        vm.stopPrank();
    }

    function test_hookIsLocked() public {
        address coin = _coin(OKB);
        PoolKey memory key = pad.getKey(coin);
        key.fee = 100;
        vm.expectRevert();
        MANAGER.initialize(key, 1 << 96);
        vm.expectRevert(PoolActions.OnlyPoolManager.selector);
        pad.afterSwap(bob, key, SwapParams(true, 1, 1), BalanceDelta.wrap(1), "");
        vm.expectRevert(PoolActions.OnlyPoolManager.selector);
        pad.unlockCallback("");
        vm.expectRevert(PoolActions.OnlyPoolManager.selector);
        router.unlockCallback("");
        vm.expectRevert(OlabsLaunchpad.BadPayment.selector);
        this.sendTo(address(pad));
    }

    /// Outside liquidity would take a share of the creator's fees.
    function test_noOutsideLiquidity() public {
        PoolKey memory key = pad.getKey(_coin(OKB));
        try MANAGER.unlock(abi.encode(key, int256(1e18))) {
            fail();
        } catch (bytes memory why) {
            // Uniswap wraps the hook's error in its own; the hook's reason is inside.
            assertTrue(vm.indexOf(vm.toString(why), _hex(OlabsLaunchpad.OnlyLaunchpad.selector)) != type(uint256).max);
        }
    }

    function _hex(bytes4 selector) private pure returns (string memory) {
        return vm.replace(vm.toString(abi.encodePacked(selector)), "0x", "");
    }

    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        (PoolKey memory key, int256 amount) = abi.decode(data, (PoolKey, int256));
        // Entirely above the price, so only OKB would be needed.
        MANAGER.modifyLiquidity(key, ModifyLiquidityParams(400_000, 400_200, amount, bytes32(0)), "");
        return "";
    }

    function sendTo(address to) external {
        vm.deal(address(this), 1);
        (bool ok, bytes memory why) = to.call{value: 1}("");
        if (!ok) assembly { revert(add(why, 32), mload(why)) }
    }

    /// Same-block launches cannot take each other's address: the salt includes the sender.
    function test_saltBoundToSender() public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        vm.prank(bob);
        (address a,) = pad.launch{value: FEE}(p);
        (address b,) = _launch(p);
        assertTrue(a != b);
    }

    // ---------------------------------------------------------------- creator tools

    function test_setFeeRecipient() public {
        address coin = _coin(USDT);
        _buy(bob, coin, 1000e6);
        vm.expectRevert(OlabsLaunchpad.NotFeeRecipient.selector);
        vm.prank(bob);
        pad.setFeeRecipient(coin, bob);
        vm.prank(alice);
        pad.setFeeRecipient(coin, bob);
        // Fees from before the change stay with the old recipient.
        assertApproxEqAbs(pad.owed(alice, USDT), 7e6, 2);
        _buy(bob, coin, 1000e6);
        pad.collect(coin);
        assertApproxEqAbs(pad.owed(alice, USDT), 7e6, 2);
        assertApproxEqAbs(pad.owed(bob, USDT), 7e6, 2);
    }

    function test_buybackAndVest() public {
        for (uint256 k; k < 3; k++) {
            address pair = [OKB, USDT, WNVDA][k];
            OlabsLaunchpad.LaunchParams memory p = _params(pair);
            p.buybackVest = true;
            (address coin,) = _launch(p);
            uint256 got = _buy(bob, coin, pair == OKB ? 10 ether : pair == USDT ? 1000e6 : 5e16);
            _sell(bob, coin, got / 2);
            pad.collect(coin);
            _solvent(coin, pair);
            assertEq(pad.owed(alice, pair), 0);
            assertGt(pad.buybackPot(coin), 0);

            vm.expectRevert(OlabsLaunchpad.NotFeeRecipient.selector);
            vm.prank(bob);
            pad.buyback(coin, 0);
            vm.expectRevert(OlabsLaunchpad.TooLittleOut.selector);
            vm.prank(alice);
            pad.buyback(coin, type(uint256).max);

            vm.prank(alice, alice);
            uint256 vested = pad.buyback(coin, 1);
            assertEq(pad.buybackPot(coin), 0);
            assertEq(IERC20(coin).balanceOf(alice), 0);
            uint256[] memory ids = new uint256[](1);
            pad.release(coin, ids);
            assertEq(IERC20(coin).balanceOf(alice), 0);
            uint256 t0 = block.timestamp;
            vm.warp(t0 + 365 days / 4);
            pad.release(coin, ids);
            assertApproxEqRel(IERC20(coin).balanceOf(alice), vested / 4, 1e12);
            vm.warp(t0 + 400 days);
            pad.release(coin, ids);
            pad.release(coin, ids);
            assertEq(IERC20(coin).balanceOf(alice), vested);
            vm.warp(t0);
        }
    }

    function test_buybackNothing() public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        p.buybackVest = true;
        (address coin,) = _launch(p);
        vm.expectRevert(OlabsLaunchpad.NothingToDo.selector);
        vm.prank(alice);
        pad.buyback(coin, 0);
    }

    // ---------------------------------------------------------------- reading

    function test_lists() public {
        address a = _coin(OKB);
        address b = _coin(USDT);
        address c = _coin(OKB);
        OlabsLaunchpad.Launch[] memory l = pad.getLaunches(0, 2);
        assertEq(l.length, 2);
        assertEq(l[0].coin, c);
        assertEq(l[1].coin, b);
        l = pad.getLaunches(2, 10);
        assertEq(l.length, 1);
        assertEq(l[0].coin, a);
        assertEq(pad.getLaunches(9, 10).length, 0);
    }

    function test_holders() public {
        OlabsToken t = OlabsToken(_coin(OKB));
        assertEq(t.holders(), 0);
        uint256 got = _buy(bob, address(t), 1 ether);
        assertEq(t.holders(), 1);
        vm.startPrank(bob);
        t.transfer(alice, got / 2);
        assertEq(t.holders(), 2);
        t.transfer(alice, 0);
        t.transfer(bob, 5);
        assertEq(t.holders(), 2);
        t.transfer(alice, t.balanceOf(bob));
        assertEq(t.holders(), 1);
        vm.stopPrank();
    }
}
