// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title Marketplace
 * @dev Allows users to list DIOXIDE tokens for sale and buy them with ETH.
 *      Uses the ERC-20 approval pattern for secure transfers.
 */
contract Marketplace is ReentrancyGuard {
    IERC20 public dioxideToken;

    struct Listing {
        uint256 id;
        address seller;
        uint256 amount;        // DIOXIDE tokens (in wei)
        uint256 pricePerToken; // Price in wei per 1 full token (1e18)
        bool active;
    }

    uint256 public nextListingId;
    mapping(uint256 => Listing) public listings;

    event TokensListed(uint256 indexed listingId, address indexed seller, uint256 amount, uint256 pricePerToken);
    event TokensSold(uint256 indexed listingId, address indexed buyer, address indexed seller, uint256 amount, uint256 totalPrice);
    event ListingCancelled(uint256 indexed listingId);

    constructor(address _dioxideToken) {
        require(_dioxideToken != address(0), "Invalid token address");
        dioxideToken = IERC20(_dioxideToken);
    }

    /**
     * @dev List DIOXIDE tokens for sale.
     * @param amount Number of tokens to sell (in wei, 18 decimals).
     * @param pricePerToken Price in wei for 1 full token (1e18 DIOXIDE).
     */
    function listTokens(uint256 amount, uint256 pricePerToken) external {
        require(amount > 0, "Amount must be > 0");
        require(pricePerToken > 0, "Price must be > 0");
        require(
            dioxideToken.allowance(msg.sender, address(this)) >= amount,
            "Approve marketplace first"
        );

        dioxideToken.transferFrom(msg.sender, address(this), amount);

        uint256 listingId = nextListingId++;
        listings[listingId] = Listing({
            id: listingId,
            seller: msg.sender,
            amount: amount,
            pricePerToken: pricePerToken,
            active: true
        });

        emit TokensListed(listingId, msg.sender, amount, pricePerToken);
    }

    /**
     * @dev Buy all tokens from a listing by sending the correct ETH amount.
     * @param listingId The ID of the listing to buy from.
     */
    function buyTokens(uint256 listingId) external payable nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(msg.sender != listing.seller, "Cannot buy own listing");

        // totalPrice = (amount * pricePerToken) / 1e18
        uint256 totalPrice = (listing.amount * listing.pricePerToken) / 1e18;
        require(msg.value >= totalPrice, "Insufficient ETH");

        listing.active = false;

        // Transfer tokens to buyer
        dioxideToken.transfer(msg.sender, listing.amount);

        // Transfer ETH to seller
        (bool sent, ) = payable(listing.seller).call{value: totalPrice}("");
        require(sent, "ETH transfer failed");

        // Refund excess ETH
        if (msg.value > totalPrice) {
            (bool refunded, ) = payable(msg.sender).call{value: msg.value - totalPrice}("");
            require(refunded, "Refund failed");
        }

        emit TokensSold(listingId, msg.sender, listing.seller, listing.amount, totalPrice);
    }

    /**
     * @dev Cancel a listing and return tokens to seller.
     * @param listingId The ID of the listing to cancel.
     */
    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(listing.seller == msg.sender, "Not the seller");

        listing.active = false;
        dioxideToken.transfer(msg.sender, listing.amount);

        emit ListingCancelled(listingId);
    }

    /**
     * @dev Get all active listings. Returns arrays of listing data.
     */
    function getActiveListings() external view returns (
        uint256[] memory ids,
        address[] memory sellers,
        uint256[] memory amounts,
        uint256[] memory prices
    ) {
        // Count active listings
        uint256 count = 0;
        for (uint256 i = 0; i < nextListingId; i++) {
            if (listings[i].active) count++;
        }

        ids = new uint256[](count);
        sellers = new address[](count);
        amounts = new uint256[](count);
        prices = new uint256[](count);

        uint256 idx = 0;
        for (uint256 i = 0; i < nextListingId; i++) {
            if (listings[i].active) {
                ids[idx] = listings[i].id;
                sellers[idx] = listings[i].seller;
                amounts[idx] = listings[i].amount;
                prices[idx] = listings[i].pricePerToken;
                idx++;
            }
        }
    }
}
