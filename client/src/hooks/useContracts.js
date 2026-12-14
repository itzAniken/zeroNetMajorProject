import { useMemo } from "react";
import { ethers } from "ethers";
import { CONTRACT_ADDRESSES } from "./contractAddresses";
import DioxideTokenABI from "../abis/DioxideToken.json";
import MarketplaceABI from "../abis/Marketplace.json";
import CarbonCertificateNFTABI from "../abis/CarbonCertificateNFT.json";
import AuditRegistryABI from "../abis/AuditRegistry.json";

export function useContracts(signer) {
  const contracts = useMemo(() => {
    if (!signer) return null;

    try {
      const dioxideToken = new ethers.Contract(
        CONTRACT_ADDRESSES.DIOXIDE_TOKEN,
        DioxideTokenABI,
        signer
      );

      const marketplace = new ethers.Contract(
        CONTRACT_ADDRESSES.MARKETPLACE,
        MarketplaceABI,
        signer
      );

      const certificateNFT = new ethers.Contract(
        CONTRACT_ADDRESSES.CARBON_CERTIFICATE_NFT,
        CarbonCertificateNFTABI,
        signer
      );

      const auditRegistry = new ethers.Contract(
        CONTRACT_ADDRESSES.AUDIT_REGISTRY,
        AuditRegistryABI,
        signer
      );

      return { dioxideToken, marketplace, certificateNFT, auditRegistry };
    } catch (err) {
      console.error("Failed to load contracts:", err);
      return null;
    }
  }, [signer]);

  return contracts;
}
