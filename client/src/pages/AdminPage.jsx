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
  const [companies, setCompanies] = useState([]);
  const [allowanceEdits, setAllowanceEdits] = useState({});

  useEffect(() => {
    loadSubmissions();
  }, [filter]);

  useEffect(() => {
    loadCompanies();
  }, []);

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

  const sha256File = async (file) => {
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    return "0x" + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  const handleVerify = async (sub) => {
    const data = reviewData[sub._id] || {};
    if (data.auditedEmissionKg === undefined || data.auditedEmissionKg === "") {
      return toast.error("Enter the audited emission value (kg CO₂e)");
    }
    if (!data.reportFile) return toast.error("Attach the signed audit report");
    if (!contracts?.auditRegistry) return toast.error("Connect the auditor wallet first");

    setActionLoading(sub._id);
    try {
      const reportHash = await sha256File(data.reportFile);
      const { data: check } = await api.post(`/submissions/${sub._id}/verification-check`, {
        auditedEmissionKg: data.auditedEmissionKg,
      });
      if (!check.withinTolerance) {
        toast.error(
          `Deviation ${(check.deviation * 100).toFixed(2)}% exceeds the ${(check.tolerance * 100).toFixed(1)}% tolerance. Reject with reason "out_of_tolerance".`
        );
        return;
      }
      if (check.creditsToIssue > 0 && !sub.userId?.walletAddress) {
        toast.error("Company has no wallet address to receive surplus credits");
        return;
      }

      toast.loading("Anchoring audit on-chain...", { id: "anchor" });
      const anchorTx = await contracts.auditRegistry.anchorAudit(
        check.anchor.companyId,
        check.anchor.period,
        reportHash,
        check.anchor.emissionKg
      );
      await anchorTx.wait();
      toast.dismiss("anchor");

      let mintTxHash;
      if (check.creditsToIssue > 0) {
        toast.loading(`Minting ${check.creditsToIssue} DIO...`, { id: "mint" });
        const mintTx = await contracts.dioxideToken.mint(
          sub.userId.walletAddress,
          ethers.parseEther(String(check.creditsToIssue)),
          `Surplus ${sub.period}: ${sub.title}`
        );
        await mintTx.wait();
        mintTxHash = mintTx.hash;
        toast.dismiss("mint");
      }

      await api.patch(`/submissions/${sub._id}/review`, {
        status: "verified",
        auditedEmissionKg: data.auditedEmissionKg,
        reportHash,
        anchorTxHash: anchorTx.hash,
        mintTxHash,
        adminNotes: data.notes || "",
      });

      toast.success(
        check.creditsToIssue > 0
          ? `Verified. ${check.creditsToIssue} DIO issued.`
          : check.deficitKg > 0
          ? `Verified. Deficit of ${(check.deficitKg / 1000).toFixed(3)} tCO₂e recorded.`
          : "Verified."
      );
      loadSubmissions();
    } catch (err) {
      toast.dismiss("anchor");
      toast.dismiss("mint");
      toast.error(err.reason || err.response?.data?.error || "Verification failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (sub) => {
    const data = reviewData[sub._id] || {};
    if (!data.rejectionReason) return toast.error("Choose a rejection reason");
    setActionLoading(sub._id);
    try {
      await api.patch(`/submissions/${sub._id}/review`, {
        status: "rejected",
        rejectionReason: data.rejectionReason,
        auditedEmissionKg: data.auditedEmissionKg,
        adminNotes: data.notes || "",
      });
      toast.success("Report rejected");
      loadSubmissions();
    } catch (err) {
      toast.error(err.response?.data?.error || "Reject failed");
    } finally {
      setActionLoading(null);
    }
  };

  const loadCompanies = async () => {
    try {
      const { data } = await api.get("/users");
      setCompanies(data);
    } catch {
      /* ignore */
    }
  };

  const saveAllowance = async (company, tonnes) => {
    try {
      await api.patch(`/users/${company._id}/allowance`, { monthlyAllowanceKg: Number(tonnes) * 1000 });
      toast.success(`Allowance updated for ${company.name}`);
      loadCompanies();
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to update allowance");
    }
  };

  const updateReviewData = (id, field, value) => {
    setReviewData((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value },
    }));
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
          Audit monthly emissions reports, anchor verified audits on-chain and set company allowances
        </p>
      </div>

      {/* Status Filters */}
      <div className="flex gap-2">
        {["pending", "verified", "rejected"].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-xl text-sm font-medium capitalize transition-all ${
              filter === status
                ? status === "pending"
                  ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400"
                  : status === "verified"
                  ? "bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400"
                  : "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400"
                : "text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-800"
            }`}
            id={`filter-${status}`}
          >
            {status === "pending" && <FaClock className="inline mr-1" />}
            {status === "verified" && <FaCheck className="inline mr-1" />}
            {status === "rejected" && <FaTimes className="inline mr-1" />}
            {status}
          </button>
        ))}
      </div>

      {/* Company allowances */}
      {companies.length > 0 && (
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Monthly Allowances (tCO₂e)</h2>
          <div className="space-y-2">
            {companies.map((c) => (
              <div key={c._id} className="flex flex-wrap items-center gap-3 text-sm">
                <span className="w-56 truncate text-gray-700 dark:text-gray-300">{c.name} ({c.sector})</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={allowanceEdits[c._id] ?? (c.monthlyAllowanceKg || 0) / 1000}
                  onChange={(e) => setAllowanceEdits({ ...allowanceEdits, [c._id]: e.target.value })}
                  className="input-field text-sm w-32"
                />
                <button className="btn-secondary text-sm" onClick={() => saveAllowance(c, allowanceEdits[c._id] ?? (c.monthlyAllowanceKg || 0) / 1000)}>
                  Save
                </button>
                {c.deficitKg > 0 && <span className="text-red-500">deficit {(c.deficitKg / 1000).toFixed(3)} t</span>}
              </div>
            ))}
          </div>
        </div>
      )}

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
                            : sub.status === "verified"
                            ? "badge-green"
                            : "badge-red"
                        }`}
                      >
                        {sub.status}
                      </span>
                    </div>
                    {sub.description && <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">{sub.description}</p>}
                    <div className="flex flex-wrap gap-4 text-sm text-gray-500 dark:text-gray-400">
                      <span>
                        👤 {sub.userId?.name || "Unknown"} ({sub.userId?.email})
                      </span>
                      <span>🏷️ {sub.sector}</span>
                      <span>📅 {sub.period}</span>
                      <span>
                        <FaCoins className="inline text-primary-500 mr-1" />
                        calculated {(sub.calculatedEmissionKg / 1000).toFixed(3)} tCO₂e
                      </span>
                      {sub.auditedEmissionKg !== undefined && (
                        <span>audited {(sub.auditedEmissionKg / 1000).toFixed(3)} tCO₂e</span>
                      )}
                      {sub.creditsIssued > 0 && <span>{sub.creditsIssued} DIO issued</span>}
                    </div>
                    {sub.breakdown?.length > 0 && (
                      <ul className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                        {sub.breakdown.map((b, i) => (
                          <li key={i}>{b.source}: {Number(b.totalKg).toLocaleString(undefined, { maximumFractionDigits: 1 })} kg CO₂e</li>
                        ))}
                      </ul>
                    )}
                    {sub.reportHash && (
                      <p className="text-xs font-mono text-gray-400 mt-2 break-all">
                        Report SHA-256: {sub.reportHash} (anchor tx {sub.anchorTxHash})
                      </p>
                    )}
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

                {/* Audit Actions (only for pending) */}
                {sub.status === "pending" && (
                  <div className="mt-6 pt-4 border-t border-gray-100 dark:border-dark-700">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Audited Emissions (kg CO₂e)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={reviewData[sub._id]?.auditedEmissionKg ?? ""}
                          onChange={(e) => updateReviewData(sub._id, "auditedEmissionKg", e.target.value)}
                          className="input-field text-sm"
                          id={`audited-${sub._id}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Signed Audit Report
                        </label>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                          onChange={(e) => updateReviewData(sub._id, "reportFile", e.target.files[0])}
                          className="text-xs"
                          id={`report-${sub._id}`}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Rejection Reason
                        </label>
                        <select
                          value={reviewData[sub._id]?.rejectionReason || ""}
                          onChange={(e) => updateReviewData(sub._id, "rejectionReason", e.target.value)}
                          className="input-field text-sm"
                          id={`reason-${sub._id}`}
                        >
                          <option value="">(only for reject)</option>
                          <option value="out_of_tolerance">Out of tolerance</option>
                          <option value="insufficient_evidence">Insufficient evidence</option>
                          <option value="data_inconsistent">Data inconsistent</option>
                          <option value="duplicate_period">Duplicate period</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                          Auditor Notes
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
                    </div>
                    <div className="flex gap-2 mt-4">
                      <button
                        onClick={() => handleVerify(sub)}
                        disabled={actionLoading === sub._id}
                        className="btn-primary text-sm flex-1"
                        id={`verify-${sub._id}`}
                      >
                        <FaCheck className="inline mr-1" />
                        {actionLoading === sub._id ? "..." : "Verify & Anchor"}
                      </button>
                      <button
                        onClick={() => handleReject(sub)}
                        disabled={actionLoading === sub._id}
                        className="btn-danger text-sm flex-1"
                        id={`reject-${sub._id}`}
                      >
                        <FaTimes className="inline mr-1" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {/* Admin Notes (for reviewed) */}
                {(sub.adminNotes || sub.rejectionReason) && sub.status !== "pending" && (
                  <div className="mt-4 p-3 rounded-lg bg-gray-50 dark:bg-dark-900 text-sm text-gray-600 dark:text-gray-400">
                    <strong>Auditor:</strong> {sub.rejectionReason && `[${sub.rejectionReason}] `}{sub.adminNotes}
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
