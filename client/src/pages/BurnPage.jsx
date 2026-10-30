import { useState, useEffect, useContext } from "react";
import { WalletContext } from "../App";
import { useContracts } from "../hooks/useContracts";
import { ethers } from "ethers";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaFire, FaCertificate, FaCoins, FaLeaf } from "react-icons/fa";

function BurnPage() {
  const { account, signer } = useContext(WalletContext);
  const contracts = useContracts(signer);

  const [balance, setBalance] = useState("0");
  const [burnAmount, setBurnAmount] = useState("");
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(false);
  const [burning, setBurning] = useState(false);

  useEffect(() => {
    if (contracts && account) {
      loadData();
    }
  }, [contracts, account]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Get balance
      const bal = await contracts.dioxideToken.balanceOf(account);
      setBalance(ethers.formatEther(bal));

      // Get NFT certificates
      const tokenIds = await contracts.certificateNFT.getCertificatesByOwner(account);
      const certs = await Promise.all(
        tokenIds.map(async (id) => {
          const cert = await contracts.certificateNFT.certificates(id);
          let metadata = {};
          try {
            const uri = await contracts.certificateNFT.tokenURI(id);
            if (uri.startsWith("data:application/json;base64,")) {
              const json = atob(uri.split(",")[1]);
              metadata = JSON.parse(json);
            }
          } catch (e) {
            console.error("Failed to parse NFT metadata:", e);
          }
          return {
            id: Number(id),
            burner: cert.burner,
            amountBurned: ethers.formatEther(cert.amountBurned),
            timestamp: new Date(Number(cert.timestamp) * 1000).toLocaleString(),
            metadata,
          };
        })
      );
      setCertificates(certs.reverse());
    } catch (err) {
      console.error("Failed to load burn data:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleBurn = async (e) => {
    e.preventDefault();
    if (!contracts) return toast.error("Connect wallet first");
    if (!burnAmount || parseFloat(burnAmount) <= 0) return toast.error("Enter valid amount");
    if (parseFloat(burnAmount) > parseFloat(balance)) return toast.error("Insufficient balance");

    setBurning(true);
    try {
      const amount = ethers.parseEther(burnAmount);
      const tx = await contracts.dioxideToken.burn(amount);
      toast.loading("Burning tokens & minting NFT certificate...", { id: "burn" });
      await tx.wait();
      toast.dismiss("burn");

      await api.post("/transactions", {
        type: "burn",
        amount: parseFloat(burnAmount),
        txHash: tx.hash,
        description: `Burned ${burnAmount} DIO — Carbon offset certificate minted`,
      });

      toast.success("🔥 Tokens burned! NFT certificate minted!");
      setBurnAmount("");
      loadData();
    } catch (err) {
      toast.error(err.reason || "Burn failed");
    } finally {
      setBurning(false);
    }
  };

  return (
    <div className="page-container space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          <FaFire className="inline text-orange-500 mr-2" />
          Burn & Certify
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Burn DIOXIDE tokens to permanently offset carbon and receive an NFT certificate
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Burn Section */}
        <div className="space-y-6">
          {/* Balance Card */}
          <div className="card p-6 bg-gradient-to-br from-orange-500/10 to-red-500/10 border-orange-500/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-500 dark:text-gray-400">Your Balance</p>
                <p className="text-3xl font-bold text-gray-900 dark:text-white font-mono mt-1">
                  {parseFloat(balance).toLocaleString()} <span className="text-lg text-gray-400">DIO</span>
                </p>
              </div>
              <div className="w-14 h-14 bg-orange-500/20 rounded-2xl flex items-center justify-center">
                <FaCoins className="text-orange-500 text-2xl" />
              </div>
            </div>
          </div>

          {/* Burn Form */}
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Burn Tokens</h2>
            <form onSubmit={handleBurn} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  Amount to Burn (DIO)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    value={burnAmount}
                    onChange={(e) => setBurnAmount(e.target.value)}
                    className="input-field pr-16"
                    placeholder="0.0"
                    min="0.001"
                    step="any"
                    required
                    id="burn-amount"
                  />
                  <button
                    type="button"
                    onClick={() => setBurnAmount(balance)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline"
                  >
                    MAX
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800/30">
                <p className="text-sm text-orange-700 dark:text-orange-400">
                  ⚠️ <strong>Warning:</strong> Burning is irreversible. Tokens will be permanently destroyed and an NFT certificate will be minted.
                </p>
              </div>

              <button
                type="submit"
                disabled={burning || !burnAmount}
                className="btn-danger w-full flex items-center justify-center gap-2"
                id="burn-submit"
              >
                <FaFire />
                {burning ? "Burning & Minting NFT..." : `Burn ${burnAmount || "0"} DIO`}
              </button>
            </form>
          </div>

          {/* How it works */}
          <div className="card p-6">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-3">
              <FaLeaf className="inline text-primary-500 mr-2" />
              What happens when you burn?
            </h3>
            <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
              <li>🔥 Tokens are permanently destroyed</li>
              <li>📉 Total supply decreases</li>
              <li>🏆 An ERC-721 NFT certificate is minted to your wallet</li>
              <li>🌍 You officially offset carbon emissions!</li>
            </ul>
          </div>
        </div>

        {/* NFT Certificates */}
        <div>
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            <FaCertificate className="inline text-yellow-500 mr-2" />
            Your Carbon Offset Certificates ({certificates.length})
          </h2>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-10 h-10 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
            </div>
          ) : certificates.length === 0 ? (
            <div className="card p-12 text-center">
              <FaCertificate className="text-5xl text-gray-300 dark:text-dark-600 mx-auto mb-4" />
              <p className="text-gray-500 dark:text-gray-400">No certificates yet</p>
              <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">Burn tokens to earn your first certificate!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {certificates.map((cert) => (
                <div key={cert.id} className="card p-5 hover:shadow-lg transition-shadow relative overflow-hidden">
                  {/* Decorative gradient */}
                  <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-yellow-400/10 to-transparent rounded-bl-full" />

                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg shadow-yellow-500/25">
                      <FaCertificate className="text-white text-xl" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-gray-900 dark:text-white">
                          Certificate #{cert.id}
                        </h3>
                        <span className="badge-green">Verified</span>
                      </div>
                      <div className="mt-2 space-y-1">
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          <strong>Burned:</strong>{" "}
                          <span className="font-mono text-red-500">{parseFloat(cert.amountBurned).toLocaleString()} DIO</span>
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          <strong>Date:</strong> {cert.timestamp}
                        </p>
                        <p className="text-xs text-gray-400 font-mono truncate">
                          {cert.burner}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default BurnPage;
