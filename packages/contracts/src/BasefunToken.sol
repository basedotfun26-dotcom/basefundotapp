// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice The token a creator launches. Total supply minted to the BondingCurve at deploy.
contract BasefunToken is ERC20 {
    address public immutable curve;
    string private _customName;
    string private _customSymbol;
    string public imageURI;
    string public description;
    string public socials;

    constructor(
        string memory name_,
        string memory symbol_,
        string memory image_,
        string memory description_,
        string memory socials_,
        uint256 supply_,
        address curve_
    ) ERC20(name_, symbol_) {
        _customName = name_;
        _customSymbol = symbol_;
        imageURI = image_;
        description = description_;
        socials = socials_;
        curve = curve_;
        _mint(curve_, supply_);
    }
}
