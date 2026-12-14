const mongoose = require("mongoose");

/**
 * A monthly emissions report for one company.
 * Lifecycle: pending -> verified | rejected (records are append-only;
 * a rejected report is corrected by a new report that `supersedes` it).
 */
const submissionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    sector: { type: String, enum: ["energy", "technology", "agriculture"], required: true },
    // Reporting month, YYYY-MM
    period: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    activityData: { type: mongoose.Schema.Types.Mixed, required: true },
    calculatedEmissionKg: { type: Number, required: true, min: 0 },
    breakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
    proofFiles: [{ filename: String, originalName: String, path: String }],
    supersedes: { type: mongoose.Schema.Types.ObjectId, ref: "Submission" },

    status: { type: String, enum: ["pending", "verified", "rejected"], default: "pending" },

    // Verification (filled by the auditor)
    auditedEmissionKg: { type: Number },
    deviation: { type: Number },
    tolerance: { type: Number },
    reportHash: { type: String }, // 0x-prefixed SHA-256 of the audit report
    anchorTxHash: { type: String },
    rejectionReason: {
      type: String,
      enum: ["", "out_of_tolerance", "insufficient_evidence", "data_inconsistent", "duplicate_period", "other"],
      default: "",
    },
    allowanceKg: { type: Number },
    creditsIssued: { type: Number, default: 0 },
    deficitKg: { type: Number, default: 0 },
    mintTxHash: { type: String },
    adminNotes: { type: String, default: "" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
  },
  { timestamps: true }
);

submissionSchema.index({ userId: 1, period: 1, status: 1 });

module.exports = mongoose.model("Submission", submissionSchema);
