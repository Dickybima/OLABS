// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "@uniswap/v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {OlabsLaunchpad} from "./OlabsLaunchpad.sol";
import {PoolActions} from "./PoolActions.sol";

/// @title OLABS router
/// @notice Buys and sells OLABS coins, wrapping and unwrapping stock tokens on the way. Holds
///         nothing between calls and has no owner.
contract OlabsRouter is IUnlockCallback, PoolActions, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    OlabsLaunchpad public immutable launchpad;

    error Expired();
    error BadPayment();
    error TooLittleOut();
    error UnknownCoin();

    constructor(IPoolManager manager, OlabsLaunchpad launchpad_) PoolActions(manager) {
        launchpad = launchpad_;
    }

    receive() external payable {
        if (msg.sender != address(poolManager)) revert BadPayment();
    }

    /// @param amount In the coin's pair, or in the stock token when the pair is a wrapped stock.
    function buy(address coin, uint256 amount, uint256 minOut, uint256 deadline)
        external
        payable
        nonReentrant
        returns (uint256 out)
    {
        OlabsLaunchpad.Launch memory l = _load(coin, deadline);
        if (msg.value != (l.pair == address(0) ? amount : 0)) revert BadPayment();
        if (l.pair != address(0)) amount = _pull(l.pair, l.underlying, amount);
        uint256 spent;
        (spent, out) = _run(coin, l.pair, amount, msg.sender);
        if (out < minOut || out == 0) revert TooLittleOut();
        if (spent < amount) _pay(l.pair, l.underlying, msg.sender, amount - spent);
    }

    /// @param minOut In the coin's pair, or in the stock token when the pair is a wrapped stock.
    function sell(address coin, uint256 amount, uint256 minOut, uint256 deadline)
        external
        nonReentrant
        returns (uint256 out)
    {
        OlabsLaunchpad.Launch memory l = _load(coin, deadline);
        IERC20(coin).safeTransferFrom(msg.sender, address(this), amount);
        uint256 spent;
        (spent, out) = _run(coin, coin, amount, address(this));
        if (out == 0) revert TooLittleOut();
        out = _pay(l.pair, l.underlying, msg.sender, out);
        if (out < minOut) revert TooLittleOut();
        if (spent < amount) IERC20(coin).safeTransfer(msg.sender, amount - spent);
    }

    function unlockCallback(bytes calldata data) external onlyPoolManager returns (bytes memory) {
        (address coin, address tokenIn, uint256 amount, address to) =
            abi.decode(data, (address, address, uint256, address));
        (uint256 spent, uint256 received,) = _swap(launchpad.getKey(coin), tokenIn, amount, to);
        return abi.encode(spent, received);
    }

    function _load(address coin, uint256 deadline) private view returns (OlabsLaunchpad.Launch memory l) {
        if (block.timestamp > deadline) revert Expired();
        l = launchpad.getLaunch(coin);
        if (l.coin == address(0)) revert UnknownCoin();
    }

    function _run(address coin, address tokenIn, uint256 amount, address to) private returns (uint256, uint256) {
        return abi.decode(poolManager.unlock(abi.encode(coin, tokenIn, amount, to)), (uint256, uint256));
    }
}
