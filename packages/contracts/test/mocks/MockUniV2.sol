// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract MockUniV2Factory {
    mapping(address => mapping(address => address)) public pairs;
    function getPair(address a, address b) external view returns (address) { return pairs[a][b]; }
    function createPair(address a, address b) external returns (address pair) {
        pair = address(uint160(uint256(keccak256(abi.encodePacked(a, b, block.timestamp)))));
        pairs[a][b] = pair; pairs[b][a] = pair;
    }
}

contract MockUniV2Router {
    address public factoryAddr;
    constructor(address f) { factoryAddr = f; }
    function factory() external view returns (address) { return factoryAddr; }
    function addLiquidity(
        address tokenA, address tokenB,
        uint amountADesired, uint amountBDesired,
        uint, uint,
        address to, uint
    ) external returns (uint, uint, uint) {
        IERC20(tokenA).transferFrom(msg.sender, to, amountADesired);
        IERC20(tokenB).transferFrom(msg.sender, to, amountBDesired);
        return (amountADesired, amountBDesired, amountADesired);
    }
}
