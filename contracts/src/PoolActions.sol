// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IPoolManager} from "@uniswap/v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "@uniswap/v4-core/src/types/PoolKey.sol";
import {Currency} from "@uniswap/v4-core/src/types/Currency.sol";
import {BalanceDelta} from "@uniswap/v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "@uniswap/v4-core/src/types/PoolOperation.sol";
import {TickMath} from "@uniswap/v4-core/src/libraries/TickMath.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC4626} from "@openzeppelin/contracts/interfaces/IERC4626.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @notice Token movement and swapping shared by the launchpad and the router.
abstract contract PoolActions {
    using SafeERC20 for IERC20;

    IPoolManager public immutable poolManager;

    error OnlyPoolManager();
    error PaymentFailed();

    modifier onlyPoolManager() {
        if (msg.sender != address(poolManager)) revert OnlyPoolManager();
        _;
    }

    constructor(IPoolManager manager) {
        poolManager = manager;
    }

    /// @dev Takes `amount` from the caller and returns how much of `pair` that became. Balances are
    ///      measured because stock tokens can round when they move.
    function _pull(address pair, address underlying, uint256 amount) internal returns (uint256) {
        IERC20 token = IERC20(underlying == address(0) ? pair : underlying);
        uint256 before = token.balanceOf(address(this));
        token.safeTransferFrom(msg.sender, address(this), amount);
        uint256 got = token.balanceOf(address(this)) - before;
        if (underlying == address(0)) return got;
        token.forceApprove(pair, got);
        uint256 shares = IERC20(pair).balanceOf(address(this));
        IERC4626(pair).deposit(got, address(this));
        return IERC20(pair).balanceOf(address(this)) - shares;
    }

    /// @dev Pays out `amount` of `token`, turned into `underlying` if given. Returns what was sent.
    function _pay(address token, address underlying, address to, uint256 amount) internal returns (uint256) {
        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert PaymentFailed();
        } else if (underlying != address(0)) {
            return IERC4626(token).redeem(amount, to, address(this));
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
        return amount;
    }

    /// @dev Swaps an exact `amount` of `tokenIn` held by this contract, sending the output to `to`.
    function _swap(PoolKey memory key, address tokenIn, uint256 amount, address to)
        internal
        returns (uint256 spent, uint256 received, BalanceDelta delta)
    {
        bool zeroForOne = Currency.unwrap(key.currency0) == tokenIn;
        // Uniswap uses 128-bit amounts; larger ones would be cut off.
        if (amount > uint256(uint128(type(int128).max))) revert PaymentFailed();
        delta = poolManager.swap(
            key,
            SwapParams(
                zeroForOne, -int256(amount), zeroForOne ? TickMath.MIN_SQRT_PRICE + 1 : TickMath.MAX_SQRT_PRICE - 1
            ),
            ""
        );
        (int128 paid, int128 got) =
            zeroForOne ? (delta.amount0(), delta.amount1()) : (delta.amount1(), delta.amount0());
        spent = uint256(uint128(-paid));
        received = uint256(uint128(got));
        _settle(Currency.wrap(tokenIn), spent);
        if (received != 0) poolManager.take(zeroForOne ? key.currency1 : key.currency0, to, received);
    }

    function _settle(Currency currency, uint256 amount) internal {
        if (amount == 0) return;
        if (currency.isAddressZero()) {
            poolManager.settle{value: amount}();
        } else {
            poolManager.sync(currency);
            IERC20(Currency.unwrap(currency)).safeTransfer(address(poolManager), amount);
            poolManager.settle();
        }
    }
}
