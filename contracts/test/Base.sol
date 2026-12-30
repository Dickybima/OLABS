// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "@uniswap/v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {OlabsLaunchpad} from "../src/OlabsLaunchpad.sol";
import {OlabsRouter} from "../src/OlabsRouter.sol";
import {OlabsToken} from "../src/OlabsToken.sol";
import {PoolActions} from "../src/PoolActions.sol";

abstract contract Base is Test {
    IPoolManager constant MANAGER = IPoolManager(0x360E68faCcca8cA495c1B759Fd9EEe466db9FB32);
    address constant OKB = address(0);
    address constant USDT = 0x779Ded0c9e1022225f8E0630b35a9b54bE713736;
    address constant NVDA = 0xc845b2894dBddd03858fd2D643B4eF725fE0849d;
    address constant WNVDA = 0xa8ddb5Cd96b5222AFe198316E9A57CAA642850D5;
    uint256 constant FEE = 0.01 ether;

    OlabsLaunchpad pad = OlabsLaunchpad(payable(address(uint160(0x4444 << 140) | 0x2840)));
    OlabsRouter router;
    address owner = makeAddr("owner");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    uint256 nonce;

    function _setUp(uint256 pairs) internal {
        address[] memory list = new address[](pairs);
        address[] memory under = new address[](pairs);
        if (pairs > 1) (list[1], list[2], under[2]) = (USDT, WNVDA, NVDA);
        deployCodeTo("OlabsLaunchpad.sol", abi.encode(MANAGER, owner, treasury, FEE, list, under), address(pad));
        router = new OlabsRouter(MANAGER, pad);
        address[2] memory users = [alice, bob];
        for (uint256 i; i < 2; i++) {
            vm.deal(users[i], 1_000_000 ether);
            if (pairs == 1) continue;
            deal(USDT, users[i], 10_000_000e6);
            vm.prank(WNVDA);
            IERC20(NVDA).transfer(users[i], 1e17);
            vm.startPrank(users[i]);
            IERC20(USDT).approve(address(pad), type(uint256).max);
            IERC20(USDT).approve(address(router), type(uint256).max);
            IERC20(NVDA).approve(address(pad), type(uint256).max);
            IERC20(NVDA).approve(address(router), type(uint256).max);
            vm.stopPrank();
        }
    }

    // ---------------------------------------------------------------- helpers

    function _params(address pair) internal returns (OlabsLaunchpad.LaunchParams memory p) {
        // About $7.5K for a billion coins: OKB at ~$100, USD₮0 with 6 decimals, NVDAx at ~$140.
        int24 tick = pair == OKB ? int24(-164_000) : pair == USDT ? int24(-394_400) : int24(-167_400);
        p = OlabsLaunchpad.LaunchParams({
            name: "Test", symbol: "TEST", metadata: bytes('{"description":"hi"}'), pair: pair, startTick: tick,
            extraFee: 0, feeRecipient: alice, buybackVest: false, openingBuy: 0, minCoinsOut: 0,
            salt: bytes32(nonce++), deadline: block.timestamp
        });
    }

    function _launch(OlabsLaunchpad.LaunchParams memory p) internal returns (address coin, uint256 bought) {
        vm.prank(alice, alice);
        return pad.launch{value: FEE + (p.pair == OKB ? p.openingBuy : 0)}(p);
    }

    function _coin(address pair) internal returns (address coin) {
        (coin,) = _launch(_params(pair));
    }

    function _buy(address who, address coin, uint256 amount) internal returns (uint256) {
        bool native = pad.getLaunch(coin).pair == OKB;
        vm.prank(who, who);
        return router.buy{value: native ? amount : 0}(coin, amount, 1, block.timestamp);
    }

    function _sell(address who, address coin, uint256 amount) internal returns (uint256 out) {
        vm.startPrank(who, who);
        IERC20(coin).approve(address(router), amount);
        out = router.sell(coin, amount, 1, block.timestamp);
        vm.stopPrank();
    }

    function _one(address a) internal pure returns (address[] memory l) {
        l = new address[](1);
        l[0] = a;
    }

    function _claim(address who, address coin, address token, bool unwrap) internal {
        vm.prank(who);
        pad.claim(_one(coin), _one(token), unwrap);
    }

    function _bal(address token, address who) internal view returns (uint256) {
        return token == OKB ? who.balance : IERC20(token).balanceOf(who);
    }

    function _routerEmpty(address coin) internal view {
        assertEq(address(router).balance, 0);
        assertEq(_bal(coin, address(router)), 0);
        if (USDT.code.length == 0) return;
        assertEq(_bal(USDT, address(router)), 0);
        assertEq(_bal(WNVDA, address(router)), 0);
        assertLe(_bal(NVDA, address(router)), 2);
    }

    /// Everything the launchpad owes must be sitting in it.
    function _solvent(address coin, address pair) internal view {
        assertGe(_bal(pair, address(pad)), pad.owed(alice, pair) + pad.owed(treasury, pair) + pad.buybackPot(coin));
        assertGe(_bal(coin, address(pad)), pad.owed(alice, coin) + pad.owed(treasury, coin) + pad.coinPot(coin));
    }
}
