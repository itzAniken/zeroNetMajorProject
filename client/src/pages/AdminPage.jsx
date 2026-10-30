import { useState, useEffect, useContext } from "react";
import { WalletContext } from "../App";
import { useContracts } from "../hooks/useContracts";
import { ethers } from "ethers";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaShieldAlt, FaCheck, FaTimes, FaEye, FaCoins, FaClock } from "react-icons/fa";

function AdminPage() {
  const { signer } = useContext(WalletContext);
  const contracts = useContracts(signer);

  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("pending");
  const [reviewData, setReviewData] = useState({});
  const [actionLoading, setActionLoading] = useState(null);
  const [selectedSubmission, setSelectedSubmission] = useState(null);

  useEffect(() => {
    loadSubmissions();
  }, [filter]);

  const loadSubmissions = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/submissions?status=${filter}`);
      setSubmissions(data);
    } catch (err) {
      toast.error("Failed to load submissions");
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (submissionId, status) => {
    const sub = submissions.find((s) => s._id === submissionId);
    const data = reviewData[submissionId] || {};

    setActionLoading(submissionId);
    try {
      // If approving and contracts available, mint tokens on-chain
      if (status === "approved" && contracts?.dioxideToken && sub.userId?.walletAddress) {
        const amount = ethers.parseEther(
          String(data.tokenAmount || sub.estimatedCarbonUnits)
        );
        const tx = await contracts.dioxideToken.mint(
          sub.userId.walletAddress,
          amount,
          sub.title
        );
        toast.loading("Minting tokens on-chain...", { id: "mint" });
        await tx.wait();
        toast.dismiss("mint");
      }

      // Update in backend
      await api.patch(`/submissions/${submissionId}/review`, {
        status,
        adminNotes: data.notes || "",
        tokenAmount: data.tokenAmount || sub.estimatedCarbonUnits,
      });

      toast.success(`Submission ${status}!`);
      loadSubmissions();
      setSelectedSubmission(null);
    } catch (err) {
      toast.error(err.reason || err.response?.data?.error || "Review failed");
    } finally {
      setActionLoading(null);
    }
  };

  const updateReviewData = (id, field, value) => {
    setReviewData((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
  };

  const statusCounts = {
    pending: submissions.length,
  };

  return (
    <div className="page-container space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          <FaShieldAlt className="inline text-primary-500 mr-2" />
          Admin Dashboard
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Review and manage carbon credit submissions
        </p>
      </div>

      {/* Status Filters */}
      <div className="flex gap-2">
        {["pending", "approved", "rejected"].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-xl text-sm font-medium capitalize transition-all ${
              filter === status
                ? status === "pending"
                  ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400"
                  : status === "approved"
                  ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400"
                  : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-800"
            }`}
            id={`filter-${status}`}
          >
            {status === "pending" && <FaClock className="inline mr-1" />}
            {status === "approved" && <FaCheck className="inline mr-1" />}
            {status === "rejected" && <FaTimes className="inline mr-1" />}
            {status}
          </button>
        ))}
      </div>

      {/* Submissions List */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin" />
        </div>
      ) : submissions.length === 0 ? (
        <div className="card p-12 text-center">
          <FaShieldAlt className="text-5xl text-gray-300 dark:text-dark-600 mx-auto mb-4" />
          <p className="text-gray-500 dark:text-gray-400">No {filter} submissions</p>
        </div>
      ) : (
        <div className="space-y-4">
          {submissions.map((sub) => (
            <div key={sub._id} className="card overflow-hidden">
              <div className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{sub.title}</h3>
                      <span
                        className={`badge ${
                          sub.status === "pending"
                            ? "badge-yellow"
                            : sub.status === "approved"
                            ? "badge-green"
                            : "badge-red"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{sub.description}</p>
                    <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                      <span>
                        👤 {sub.userId?.name || "Unknown"} ({sub.userId?.email})
                      </span>
                      <span>🏷️ {sub.carbonType?.replace("_", " ")}</span>
                      <span>
                        <FaCoins className="inline text-primary-500 mr-1" />
                        {sub.estimatedCarbonUnits} units requested
                      </span>
                      <span>📅 {new Date(sub.createdAt).toLocaleDateString()}</span>
                    </div>
                    {sub.userId?.walletAddress && (
                      <p className="text-xs font-mono text-gray-400 mt-2">
                        Wallet: {sub.userId.walletAddress}
                      </p>
                    )}
                    {sub.proofFiles?.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Proof Files:</p>
                        <div className="flex flex-wrap gap-2">
                          {sub.proofFiles.map((file, i) => {
                            const backendUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
                            const fileUrl = backendUrl ? `${backendUrl}/uploads/${file.filename}` : `/uploads/${file.filename}`;
                            return (
                              <a
                                key={i}
                                href={fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs px-2 py-1 bg-gray-100 dark:bg-dark-900 rounded text-primary-600 dark:text-primary-400 hover:underline"
                              >
                                <FaEye className="inline mr-1" />
                                {file.originalName}
                              </a>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Review Actions (only for pending) */}
                {sub.status === "pending" && (
                  <div className="mt-6 pt-4 border-t border-gray-100 dark:border-dark-700">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Token Amount to Mint
                        </label>
                        <input
                          type="number"
                          value={reviewData[sub._id]?.tokenAmount ?? sub.estimatedCarbonUnits}
                          onChange={(e) => updateReviewData(sub._id, "tokenAmount", e.target.value)}
                          className="input-field text-sm"
                          min="1"
                          id={`token-amount-${sub._id}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Admin Notes
                        </label>
                        <input
                          type="text"
                          value={reviewData[sub._id]?.notes || ""}
                          onChange={(e) => updateReviewData(sub._id, "notes", e.target.value)}
                          className="input-field text-sm"
                          placeholder="Optional notes..."
                          id={`admin-notes-${sub._id}`}
                        />
                      </div>
                      <div className="flex items-end gap-2">
                        <button
                          onClick={() => handleReview(sub._id, "approved")}
                          disabled={actionLoading === sub._id}
                          className="btn-primary text-sm flex-1"
                          id={`approve-${sub._id}`}
                        >
                          <FaCheck className="inline mr-1" />
                          {actionLoading === sub._id ? "..." : "Approve"}
                        </button>
                        <button
                          onClick={() => handleReview(sub._id, "rejected")}
                          disabled={actionLoading === sub._id}
                          className="btn-danger text-sm flex-1"
                          id={`reject-${sub._id}`}
                        >
                          <FaTimes className="inline mr-1" />
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Admin Notes (for reviewed) */}
                {sub.adminNotes && sub.status !== "pending" && (
                  <div className="mt-4 p-3 rounded-lg bg-gray-50 dark:bg-dark-900 text-sm text-gray-600 dark:text-gray-400">
                    <strong>Admin Notes:</strong> {sub.adminNotes}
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

export default AdminPage;
