// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
import "@openzeppelin/contracts/utils/Base64.sol";

/**
 * @title CarbonCertificateNFT
 * @dev ERC-721 NFT minted as proof of carbon offset when DIOXIDE tokens are burned.
 *      Stores on-chain metadata: user address, amount burned, timestamp.
 */
contract CarbonCertificateNFT is ERC721, ERC721URIStorage, Ownable {
    using Strings for uint256;
    using Strings for address;

    uint256 private _nextTokenId;
    address public dioxideToken;

    struct Certificate {
        address burner;
        uint256 amountBurned; // in wei (18 decimals)
        uint256 timestamp;
    }

    mapping(uint256 => Certificate) public certificates;

    event CertificateMinted(uint256 indexed tokenId, address indexed burner, uint256 amountBurned);

    constructor() ERC721("Carbon Offset Certificate", "COC") Ownable(msg.sender) {}

    /**
     * @dev Set the DioxideToken contract address. Only callable by owner.
     */
    function setDioxideToken(address _dioxideToken) external onlyOwner {
        require(_dioxideToken != address(0), "Invalid address");
        dioxideToken = _dioxideToken;
    }

    /**
     * @dev Mint a certificate. Only callable by the DioxideToken contract.
     * @param to The recipient of the NFT.
     * @param amountBurned The amount of DIOXIDE tokens burned (in wei).
     */
    function mintCertificate(address to, uint256 amountBurned) external {
        require(msg.sender == dioxideToken, "Only DioxideToken can mint");

        uint256 tokenId = _nextTokenId++;
        certificates[tokenId] = Certificate({
            burner: to,
            amountBurned: amountBurned,
            timestamp: block.timestamp
        });

        _safeMint(to, tokenId);

        // Generate on-chain metadata
        string memory uri = _generateTokenURI(tokenId, to, amountBurned, block.timestamp);
        _setTokenURI(tokenId, uri);

        emit CertificateMinted(tokenId, to, amountBurned);
    }

    /**
     * @dev Generate on-chain JSON metadata for the NFT.
     */
    function _generateTokenURI(
        uint256 tokenId,
        address burner,
        uint256 amountBurned,
        uint256 timestamp
    ) internal pure returns (string memory) {
        // Convert amount from wei to whole tokens for display
        uint256 wholeTokens = amountBurned / 1e18;
        uint256 decimals = (amountBurned % 1e18) / 1e14; // 4 decimal places

        string memory json = string(
            abi.encodePacked(
                '{"name": "Carbon Offset Certificate #',
                tokenId.toString(),
                '", "description": "This NFT certifies that the holder has burned DIOXIDE tokens to offset carbon emissions.", "attributes": [',
                '{"trait_type": "Burner", "value": "',
                Strings.toHexString(uint160(burner), 20),
                '"},',
                '{"trait_type": "Tokens Burned", "value": "',
                wholeTokens.toString(),
                ".",
                decimals.toString(),
                '"},',
                '{"trait_type": "Timestamp", "value": "',
                timestamp.toString(),
                '"}]}'
            )
        );

        return string(
            abi.encodePacked(
                "data:application/json;base64,",
                Base64.encode(bytes(json))
            )
        );
    }

    /**
     * @dev Get certificates by owner.
     */
    function getCertificatesByOwner(address owner) external view returns (uint256[] memory) {
        uint256 balance = balanceOf(owner);
        uint256[] memory tokenIds = new uint256[](balance);
        uint256 idx = 0;

        for (uint256 i = 0; i < _nextTokenId && idx < balance; i++) {
            if (_ownerOf(i) == owner) {
                tokenIds[idx++] = i;
            }
        }
        return tokenIds;
    }

    // Required overrides
    function tokenURI(uint256 tokenId) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 interfaceId) public view override(ERC721, ERC721URIStorage) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
