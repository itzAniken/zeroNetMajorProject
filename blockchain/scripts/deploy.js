const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await hre.ethers.provider.getBalance(deployer.address)).toString());

  // 1. Deploy DioxideToken
  const DioxideToken = await hre.ethers.getContractFactory("DioxideToken");
  const dioxideToken = await DioxideToken.deploy();
  await dioxideToken.waitForDeployment();
  const dioxideAddress = await dioxideToken.getAddress();
  console.log("DioxideToken deployed to:", dioxideAddress);

  // 2. Deploy Marketplace
  const Marketplace = await hre.ethers.getContractFactory("Marketplace");
  // Royalty (10%) goes to the registry's issuing account; defaults to the deployer.
  const royaltyRecipient = process.env.ROYALTY_RECIPIENT_ADDRESS || deployer.address;
  const marketplace = await Marketplace.deploy(dioxideAddress, royaltyRecipient);
  await marketplace.waitForDeployment();
  const marketplaceAddress = await marketplace.getAddress();
  console.log("Marketplace deployed to:", marketplaceAddress);

  // 3. Deploy CarbonCertificateNFT
  const CarbonCertificateNFT = await hre.ethers.getContractFactory("CarbonCertificateNFT");
  const certificateNFT = await CarbonCertificateNFT.deploy();
  await certificateNFT.waitForDeployment();
  const certificateAddress = await certificateNFT.getAddress();
  console.log("CarbonCertificateNFT deployed to:", certificateAddress);

  // 4. Deploy AuditRegistry (on-chain audit anchoring)
  const AuditRegistry = await hre.ethers.getContractFactory("AuditRegistry");
  const auditRegistry = await AuditRegistry.deploy();
  await auditRegistry.waitForDeployment();
  const auditRegistryAddress = await auditRegistry.getAddress();
  console.log("AuditRegistry deployed to:", auditRegistryAddress);

  // 5. Link contracts together
  // Set CarbonCertificateNFT address in DioxideToken
  await dioxideToken.setCertificateNFT(certificateAddress);
  console.log("DioxideToken linked to CarbonCertificateNFT");

  // Set DioxideToken address in CarbonCertificateNFT
  await certificateNFT.setDioxideToken(dioxideAddress);
  console.log("CarbonCertificateNFT linked to DioxideToken");

  console.log("\n--- Deployment Summary ---");
  console.log("DIOXIDE_TOKEN_ADDRESS=" + dioxideAddress);
  console.log("MARKETPLACE_ADDRESS=" + marketplaceAddress);
  console.log("CARBON_CERTIFICATE_NFT_ADDRESS=" + certificateAddress);
  console.log("AUDIT_REGISTRY_ADDRESS=" + auditRegistryAddress);
  console.log("\nCopy the above addresses to your .env file.");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
