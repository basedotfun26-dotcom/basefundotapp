// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {LeveragedToken} from "./LeveragedToken.sol";

/// @title LTFactory
/// @notice Standalone deployer for LeveragedTokens. Split out of FactoryV2 to keep
/// FactoryV2 under the EIP-170 24576-byte runtime limit.
/// Anyone can call `getOrCreateLT` — gas is on the caller. The returned LT is shared
/// across every basefun token that uses the same (pair, leverage, dir).
contract LTFactory is Ownable {
    address public immutable usdc;
    address public immutable avantisTrading;
    address public immutable avantisStorage;
    address public immutable avantisPairInfos;
    address public keeperEOA;

    mapping(bytes32 => address) public ltByKey;
    address[] public allLTs;

    event LTDeployed(address indexed lt, uint256 pairIndex, uint256 leverage, bool buyLong);

    constructor(
        address usdc_,
        address avantisTrading_,
        address avantisStorage_,
        address avantisPairInfos_,
        address keeperEOA_
    ) Ownable(msg.sender) {
        require(usdc_ != address(0) && keeperEOA_ != address(0), "zero");
        usdc = usdc_;
        avantisTrading = avantisTrading_;
        avantisStorage = avantisStorage_;
        avantisPairInfos = avantisPairInfos_;
        keeperEOA = keeperEOA_;
    }

    function setKeeperEOA(address k) external onlyOwner {
        require(k != address(0), "zero");
        keeperEOA = k;
    }

    function allLTsLength() external view returns (uint256) { return allLTs.length; }

    function ltKey(uint256 pairIndex, uint256 leverage, bool buyLong) public pure returns (bytes32) {
        return keccak256(abi.encode(pairIndex, leverage, buyLong));
    }

    function getOrCreateLT(
        uint256 pairIndex,
        uint256 leverage,
        bool buyLong,
        string calldata name_,
        string calldata symbol_
    ) external returns (address) {
        bytes32 k = ltKey(pairIndex, leverage, buyLong);
        address existing = ltByKey[k];
        if (existing != address(0)) return existing;
        if (leverage != 2e10 && leverage != 3e10 && leverage != 5e10) revert("bad leverage");

        // No per-mint floor — buys on the curve can be any size. The keeper
        // aggregates small mints before calling Avantis.openTrade so the perp's
        // $101 notional minimum is met without blocking small buyers.
        uint256 minMint = 0;

        LeveragedToken lt = new LeveragedToken(
            name_, symbol_,
            usdc, avantisTrading, avantisStorage, avantisPairInfos,
            keeperEOA,
            pairIndex, leverage, buyLong,
            minMint
        );
        ltByKey[k] = address(lt);
        allLTs.push(address(lt));
        emit LTDeployed(address(lt), pairIndex, leverage, buyLong);
        return address(lt);
    }
}
