// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title DioxideToken
 * @dev ERC-20 token representing carbon credits.
 *      1 DIOXIDE = 1 predefined carbon unit.
 *      Owner (admin) can mint tokens when carbon submissions are approved.
 *      Any user can burn tokens to retire carbon credits.
 */
contract DioxideToken is ERC20, Ownable {
    // Address of the CarbonCertificateNFT contract (set after deployment)
    address public certificateNFT;

    event TokensMinted(address indexed to, uint256 amount, string reason);
    event TokensBurned(address indexed from, uint256 amount);
    event CertificateNFTSet(address indexed nftAddress);

    constructor() ERC20("DIOXIDE", "DIO") Ownable(msg.sender) {}

    /**
     * @dev Set the CarbonCertificateNFT contract address. Only callable once by owner.
     */
    function setCertificateNFT(address _certificateNFT) external onlyOwner {
        require(_certificateNFT != address(0), "Invalid address");
        certificateNFT = _certificateNFT;
        emit CertificateNFTSet(_certificateNFT);
    }

    /**
     * @dev Mint tokens to a user when admin approves a carbon submission.
     * @param to The address to mint tokens to.
     * @param amount The number of tokens to mint (in wei, 18 decimals).
     * @param reason Description of why tokens were minted.
     */
    function mint(address to, uint256 amount, string calldata reason) external onlyOwner {
        _mint(to, amount);
        emit TokensMinted(to, amount, reason);
    }

    /**
     * @dev Burn tokens from caller's balance to retire carbon credits.
     *      Optionally triggers NFT certificate minting.
     * @param amount The number of tokens to burn (in wei).
     */
    function burn(uint256 amount) external {
        _burn(msg.sender, amount);
        emit TokensBurned(msg.sender, amount);

        // If certificateNFT is set, mint a certificate
        if (certificateNFT != address(0)) {
            ICarbonCertificateNFT(certificateNFT).mintCertificate(
                msg.sender,
                amount
            );
        }
    }
}

interface ICarbonCertificateNFT {
    function mintCertificate(address to, uint256 amountBurned) external;
}
