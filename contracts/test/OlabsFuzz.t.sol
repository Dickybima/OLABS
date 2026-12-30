// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {OlabsLaunchpad} from "../src/OlabsLaunchpad.sol";
import {Base} from "./Base.sol";
import "@uniswap/v4-core/src/PoolManager.sol";

/// Same Uniswap code, deployed locally, so thousands of random cases stay fast.
contract OlabsFuzzTest is Base {
    function setUp() public {
        deployCodeTo("PoolManager.sol:PoolManager", abi.encode(address(this)), address(MANAGER));
        _setUp(1);
    }

    /// Any price and any trade sizes: nobody can take out more than went in, and all fees are covered.
    function testFuzz_solvent(int24 step, uint96 a, uint96 b, uint8 part, uint24 extra, bool vest) public {
        OlabsLaunchpad.LaunchParams memory p = _params(OKB);
        p.startTick = int24(bound(step, -1500, 500)) * 200;
        p.extraFee = uint24(bound(extra, 0, 50_000));
        p.buybackVest = vest;
        (address coin,) = _launch(p);
        uint256 x = bound(a, 1e12, 400_000 ether);
        uint256 y = bound(b, 1e12, 400_000 ether);
        vm.prank(bob, bob);
        try router.buy{value: x}(coin, x, 1, block.timestamp) {} catch { return; }
        _solvent(coin, OKB);
        uint256 half = IERC20(coin).balanceOf(bob) * bound(part, 1, 255) / 255;
        vm.startPrank(bob, bob);
        IERC20(coin).approve(address(router), type(uint256).max);
        try router.sell(coin, half, 1, block.timestamp) {} catch {}
        try router.buy{value: y}(coin, y, 1, block.timestamp) {} catch {}
        uint256 rest = IERC20(coin).balanceOf(bob);
        try router.sell(coin, rest, 1, block.timestamp) {} catch {}
        vm.stopPrank();
        assertLe(bob.balance, 1_000_000 ether);
        pad.collect(coin);
        _solvent(coin, OKB);
        _routerEmpty(coin);
        _claim(alice, coin, OKB, false);
        _claim(treasury, coin, OKB, false);
        assertLe(address(pad).balance, pad.buybackPot(coin) + 1);
    }
}
