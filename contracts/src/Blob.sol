// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @notice Stores bytes as the code of a new address, which is far cheaper than storage slots.
library Blob {
    error BlobFailed();

    function write(bytes memory data) internal returns (address pointer) {
        // Creation code that returns everything after itself: a STOP byte, then the data.
        bytes memory creation = abi.encodePacked(hex"600b5981380380925939f3", hex"00", data);
        assembly ("memory-safe") {
            pointer := create(0, add(creation, 32), mload(creation))
        }
        if (pointer == address(0)) revert BlobFailed();
    }

    function read(address pointer) internal view returns (bytes memory data) {
        uint256 size = pointer.code.length;
        if (size == 0) return data;
        data = new bytes(size - 1);
        assembly ("memory-safe") {
            extcodecopy(pointer, add(data, 32), 1, sub(size, 1))
        }
    }
}
