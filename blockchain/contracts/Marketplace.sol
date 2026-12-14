// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title Marketplace
 * @dev Fixed-price listings of DIOXIDE tokens paid in ETH.
 *      Buyers may take a listing in full or in part (partial fills).
 *      Each sale pays a royalty (default 10%) to the registry's issuing
 *      account; the seller receives the remainder.
 *      Uses the ERC-20 approval pattern for secure transfers.
 */
contract Marketplace is ReentrancyGuard, Ownable {
    IERC20 public dioxideToken;

    uint256 public constant BPS = 10_000;
    uint256 public constant MAX_ROYALTY_BPS = 2_000; // 20% cap
    uint256 public royaltyBps = 1_000;               // 10%
    address public royaltyRecipient;                 // registry issuing account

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
    event RoyaltyPaid(uint256 indexed listingId, address indexed recipient, uint256 royalty);
    event ListingCancelled(uint256 indexed listingId);
    event RoyaltyUpdated(address recipient, uint256 royaltyBps);

    constructor(address _dioxideToken, address _royaltyRecipient) Ownable(msg.sender) {
        require(_dioxideToken != address(0), "Invalid token address");
        require(_royaltyRecipient != address(0), "Invalid royalty recipient");
        dioxideToken = IERC20(_dioxideToken);
        royaltyRecipient = _royaltyRecipient;
    }

    function setRoyalty(address recipient, uint256 bps) external onlyOwner {
        require(recipient != address(0), "Invalid royalty recipient");
        require(bps <= MAX_ROYALTY_BPS, "Royalty too high");
        royaltyRecipient = recipient;
        royaltyBps = bps;
        emit RoyaltyUpdated(recipient, bps);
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
     * @dev Buy some or all tokens from a listing (partial fills allowed).
     * @param listingId The ID of the listing to buy from.
     * @param amount Number of tokens to buy (in wei, 18 decimals).
     */
    function buyTokens(uint256 listingId, uint256 amount) external payable nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(msg.sender != listing.seller, "Cannot buy own listing");
        require(amount > 0 && amount <= listing.amount, "Invalid amount");

        // totalPrice = (amount * pricePerToken) / 1e18
        uint256 totalPrice = (amount * listing.pricePerToken) / 1e18;
        require(totalPrice > 0, "Amount too small");
        require(msg.value >= totalPrice, "Insufficient ETH");

        listing.amount -= amount;
        if (listing.amount == 0) {
            listing.active = false;
        }

        uint256 royalty = (totalPrice * royaltyBps) / BPS;
        uint256 sellerProceeds = totalPrice - royalty;
        address seller = listing.seller;

        // Transfer tokens to buyer
        require(dioxideToken.transfer(msg.sender, amount), "Token transfer failed");

        // Pay seller (p - r) and registry royalty (r)
        (bool sent, ) = payable(seller).call{value: sellerProceeds}("");
        require(sent, "ETH transfer failed");
        if (royalty > 0) {
            (bool paid, ) = payable(royaltyRecipient).call{value: royalty}("");
            require(paid, "Royalty transfer failed");
            emit RoyaltyPaid(listingId, royaltyRecipient, royalty);
        }

        // Refund excess ETH
        if (msg.value > totalPrice) {
            (bool refunded, ) = payable(msg.sender).call{value: msg.value - totalPrice}("");
            require(refunded, "Refund failed");
        }

        emit TokensSold(listingId, msg.sender, seller, amount, totalPrice);
    }

    /**
     * @dev Cancel a listing and return tokens to seller.
     * @param listingId The ID of the listing to cancel.
     */
    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage listing = listings[listingId];
        require(listing.active, "Listing not active");
        require(listing.seller == msg.sender, "Not the seller");

        uint256 remaining = listing.amount;
        listing.active = false;
        listing.amount = 0;
        require(dioxideToken.transfer(msg.sender, remaining), "Token transfer failed");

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
