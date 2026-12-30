// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice Fixed-supply coin. No owner, no minting, no transfer restrictions.
contract OlabsToken is ERC20 {
    uint256 public constant SUPPLY = 1_000_000_000e18;

    /// @dev Uniswap's PoolManager and the launchpad are not counted as holders.
    address private immutable _pool;
    address private immutable _launchpad;

    uint256 public holders;

    constructor(string memory name_, string memory symbol_, address pool) ERC20(name_, symbol_) {
        _pool = pool;
        _launchpad = msg.sender;
        _mint(msg.sender, SUPPLY);
    }

    function _update(address from, address to, uint256 value) internal override {
        bool newHolder = value != 0 && from != to && _counts(to) && balanceOf(to) == 0;
        super._update(from, to, value);
        if (newHolder) holders++;
        if (value != 0 && from != to && _counts(from) && balanceOf(from) == 0) holders--;
    }

    function _counts(address account) private view returns (bool) {
        return account != address(0) && account != address(0xdead) && account != _pool && account != _launchpad;
    }
}
