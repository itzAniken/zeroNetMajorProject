import { useState, useEffect, useContext } from "react";
import { WalletContext } from "../App";
import { useContracts } from "../hooks/useContracts";
import { ethers } from "ethers";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaStore, FaEthereum, FaCoins, FaTag, FaTimes } from "react-icons/fa";

function MarketplacePage() {
  const { account, signer } = useContext(WalletContext);
  const contracts = useContracts(signer);

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showListForm, setShowListForm] = useState(false);
  const [listForm, setListForm] = useState({ amount: "", pricePerToken: "" });
  const [actionLoading, setActionLoading] = useState(null);
  const [buyAmounts, setBuyAmounts] = useState({});

  useEffect(() => {
    loadListings();
  }, [contracts]);

  const loadListings = async () => {
    setLoading(true);
    try {
      if (contracts?.marketplace) {
        const [ids, sellers, amounts, prices] = await contracts.marketplace.getActiveListings();
        const listingData = ids.map((id, i) => ({
          id: Number(id),
          seller: sellers[i],
          amount: ethers.formatEther(amounts[i]),
          pricePerToken: ethers.formatEther(prices[i]),
          totalPrice: ethers.formatEther((amounts[i] * prices[i]) / BigInt(1e18)),
          rawAmount: amounts[i],
          rawPrice: prices[i],
        }));
        setListings(listingData);
      }
    } catch (err) {
      console.error("Failed to load listings:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleListTokens = async (e) => {
    e.preventDefault();
    if (!contracts) return toast.error("Connect wallet first");

    setActionLoading("list");
    try {
      const amount = ethers.parseEther(listForm.amount);
      const pricePerToken = ethers.parseEther(listForm.pricePerToken);

      // Approve marketplace first
      const approveTx = await contracts.dioxideToken.approve(
        await contracts.marketplace.getAddress(),
        amount
      );
      toast.loading("Approving marketplace...", { id: "approve" });
      await approveTx.wait();
      toast.dismiss("approve");

      // List tokens
      const listTx = await contracts.marketplace.listTokens(amount, pricePerToken);
      toast.loading("Listing tokens...", { id: "listing" });
      await listTx.wait();
      toast.dismiss("listing");

      // Record transaction
      await api.post("/transactions", {
        type: "sell",
        amount: parseFloat(listForm.amount),
        txHash: listTx.hash,
        description: `Listed ${listForm.amount} DIO at ${listForm.pricePerToken} ETH each`,
      });

      toast.success("Tokens listed successfully!");
      setShowListForm(false);
      setListForm({ amount: "", pricePerToken: "" });
      loadListings();
    } catch (err) {
      toast.error(err.reason || "Failed to list tokens");
    } finally {
      setActionLoading(null);
    }
  };

  const handleBuyTokens = async (listing) => {
    if (!contracts) return toast.error("Connect wallet first");

    const requested = buyAmounts[listing.id] ?? listing.amount;
    let amount;
    try {
      amount = ethers.parseEther(String(requested));
    } catch {
      return toast.error("Enter a valid amount");
    }
    if (amount <= 0n || amount > listing.rawAmount) {
      return toast.error(`Amount must be between 0 and ${listing.amount} DIO`);
    }

    setActionLoading(listing.id);
    try {
      const totalPrice = (amount * listing.rawPrice) / BigInt(1e18);
      const tx = await contracts.marketplace.buyTokens(listing.id, amount, { value: totalPrice });
      toast.loading("Buying tokens...", { id: "buy" });
      await tx.wait();
      toast.dismiss("buy");

      const ethAmount = ethers.formatEther(totalPrice);
      await api.post("/transactions", {
        type: "buy",
        amount: parseFloat(ethers.formatEther(amount)),
        txHash: tx.hash,
        ethAmount: parseFloat(ethAmount),
        description: `Bought ${ethers.formatEther(amount)} DIO for ${ethAmount} ETH (listing #${listing.id})`,
      });

      toast.success("Tokens purchased successfully!");
      setBuyAmounts((prev) => ({ ...prev, [listing.id]: undefined }));
      loadListings();
    } catch (err) {
      toast.error(err.reason || "Failed to buy tokens");
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelListing = async (listingId) => {
    if (!contracts) return toast.error("Connect wallet first");

    setActionLoading(listingId);
    try {
      const tx = await contracts.marketplace.cancelListing(listingId);
      toast.loading("Cancelling...", { id: "cancel" });
      await tx.wait();
      toast.dismiss("cancel");
      toast.success("Listing cancelled");
      loadListings();
    } catch (err) {
      toast.error(err.reason || "Failed to cancel");
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="page-container space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            <FaStore className="inline text-primary-500 mr-2" />
            Marketplace
          </h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">
            Buy and sell DIOXIDE carbon credit tokens. Partial purchases are allowed; 10% of each sale goes to the registry issuer as royalty.
          </p>
        </div>
        <button
          onClick={() => setShowListForm(!showListForm)}
          className="btn-primary"
          id="list-tokens-btn"
        >
          <FaTag className="inline mr-2" />
          {showListForm ? "Cancel" : "List My Tokens"}
        </button>
      </div>

      {/* List Form */}
      {showListForm && (
        <div className="card p-6 animate-slide-up border-primary-500/30">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">List Tokens for Sale</h2>
          <form onSubmit={handleListTokens} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Amount (DIO)
              </label>
              <input
                type="number"
                value={listForm.amount}
                onChange={(e) => setListForm({ ...listForm, amount: e.target.value })}
                className="input-field"
                placeholder="100"
                min="0.001"
                step="any"
                required
                id="list-amount"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Price per Token (ETH)
              </label>
              <input
                type="number"
                value={listForm.pricePerToken}
                onChange={(e) => setListForm({ ...listForm, pricePerToken: e.target.value })}
                className="input-field"
                placeholder="0.001"
                min="0.000001"
                step="any"
                required
                id="list-price"
              />
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={actionLoading === "list"} className="btn-primary w-full" id="confirm-list-btn">
                {actionLoading === "list" ? "Processing..." : "Confirm Listing"}
              </button>
            </div>
          </form>
          {listForm.amount && listForm.pricePerToken && (
            <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
              Total: {(parseFloat(listForm.amount) * parseFloat(listForm.pricePerToken)).toFixed(6)} ETH
            </p>
          )}
        </div>
      )}

      {/* Listings Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
        </div>
      ) : listings.length === 0 ? (
        <div className="card p-12 text-center">
          <FaStore className="text-5xl text-gray-300 dark:text-dark-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-500 dark:text-gray-400">No active listings</h3>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">Be the first to list your DIOXIDE tokens for sale!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((listing) => (
            <div key={listing.id} className="card p-6 hover:scale-[1.02] transition-transform duration-200">
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 bg-gradient-to-br from-primary-400 to-emerald-500 rounded-xl flex items-center justify-center">
                  <FaCoins className="text-white text-xl" />
                </div>
                <span className="text-xs font-mono text-gray-400">#{listing.id}</span>
              </div>

              <div className="space-y-3">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Amount</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white font-mono">
                    {parseFloat(listing.amount).toLocaleString()} <span className="text-sm text-gray-400">DIO</span>
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Price per Token</p>
                  <p className="text-lg font-semibold text-gray-900 dark:text-white">
                    <FaEthereum className="inline text-blue-500" /> {listing.pricePerToken} ETH
                  </p>
                </div>
                <div className="pt-2 border-t border-gray-100 dark:border-dark-700">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Total Cost</p>
                  <p className="text-lg font-bold text-primary-600 dark:text-primary-400">
                    <FaEthereum className="inline" /> {listing.totalPrice} ETH
                  </p>
                </div>
                <p className="text-xs text-gray-400 font-mono truncate">
                  Seller: {listing.seller}
                </p>
              </div>

              <div className="mt-4 flex gap-2">
                {account?.toLowerCase() === listing.seller.toLowerCase() ? (
                  <button
                    onClick={() => handleCancelListing(listing.id)}
                    disabled={actionLoading === listing.id}
                    className="btn-danger w-full text-sm"
                  >
                    <FaTimes className="inline mr-1" />
                    {actionLoading === listing.id ? "Cancelling..." : "Cancel"}
                  </button>
                ) : (
                  <div className="flex gap-2 w-full">
                    <input
                      type="number"
                      value={buyAmounts[listing.id] ?? listing.amount}
                      onChange={(e) => setBuyAmounts((prev) => ({ ...prev, [listing.id]: e.target.value }))}
                      className="input-field text-sm w-1/2"
                      min="0"
                      max={listing.amount}
                      step="any"
                      aria-label="Amount to buy"
                    />
                    <button
                      onClick={() => handleBuyTokens(listing)}
                      disabled={actionLoading === listing.id}
                      className="btn-primary w-1/2 text-sm"
                    >
                      {actionLoading === listing.id ? "Buying..." : "Buy"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MarketplacePage;
