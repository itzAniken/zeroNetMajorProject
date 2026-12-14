const express = require("express");
const multer = require("multer");
const path = require("path");
const Submission = require("../models/Submission");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const { auth, adminOnly } = require("../middleware/auth");
const { SECTORS, TRAVEL_MODES, DEFAULT_GRID_FACTOR_KG_PER_KWH, calculateEmissions, checkTolerance, settle } = require("../services/emissions");
const { toleranceFor, companyIdFor, periodToUint, isSha256Hex } = require("../services/verification");

const router = express.Router();

// Multer config for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.resolve(__dirname, "../uploads"));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    if (extname) {
      return cb(null, true);
    }
    cb(new Error("Only images and documents allowed"));
  },
});

const REJECTION_REASONS = ["out_of_tolerance", "insufficient_evidence", "data_inconsistent", "duplicate_period", "other"];

function parseActivityData(raw) {
  if (raw === undefined) return {};
  return typeof raw === "string" ? JSON.parse(raw) : raw;
}

// GET /api/submissions/sectors - sector fields and calculation settings
router.get("/sectors", auth, (req, res) => {
  const sectors = Object.fromEntries(
    Object.entries(SECTORS).map(([k, v]) => [k, { ...v, tolerance: toleranceFor(k) }])
  );
  res.json({ sectors, travelModes: TRAVEL_MODES, defaultGridFactorKgPerKwh: DEFAULT_GRID_FACTOR_KG_PER_KWH });
});

// POST /api/submissions/calculate - preview a calculation without saving
router.post("/calculate", auth, (req, res) => {
  try {
    const sector = req.body.sector || req.user.sector;
    res.json(calculateEmissions(sector, parseActivityData(req.body.activityData)));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// POST /api/submissions - Create a monthly emissions report
router.post("/", auth, upload.array("proofs", 5), async (req, res) => {
  try {
    const { title, description, period, supersedes } = req.body;
    const sector = req.body.sector || req.user.sector;

    if (req.user.deficitKg > 0) {
      return res.status(403).json({
        error: `Outstanding deficit of ${(req.user.deficitKg / 1000).toFixed(3)} tCO2e must be offset before a new report`,
      });
    }

    let activityData;
    let result;
    try {
      activityData = parseActivityData(req.body.activityData);
      result = calculateEmissions(sector, activityData);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || "")) {
      return res.status(400).json({ error: "period must be YYYY-MM" });
    }

    // One active (pending or verified) report per company per month
    const active = await Submission.findOne({ userId: req.user._id, period, status: { $in: ["pending", "verified"] } });
    if (active) {
      return res.status(409).json({ error: `A ${active.status} report already exists for ${period}` });
    }

    if (supersedes) {
      const prev = await Submission.findOne({ _id: supersedes, userId: req.user._id, period, status: "rejected" });
      if (!prev) {
        return res.status(400).json({ error: "supersedes must reference your rejected report for the same period" });
      }
    }

    const proofFiles = req.files
      ? req.files.map((f) => ({ filename: f.filename, originalName: f.originalname, path: f.path }))
      : [];

    const submission = new Submission({
      userId: req.user._id,
      title,
      description,
      sector,
      period,
      activityData,
      calculatedEmissionKg: result.totalKg,
      breakdown: result.breakdown,
      proofFiles,
      supersedes: supersedes || undefined,
    });

    await submission.save();
    res.status(201).json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/submissions - Get user's submissions (or all for admin)
router.get("/", auth, async (req, res) => {
  try {
    const filter = req.user.role === "admin" ? {} : { userId: req.user._id };

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const submissions = await Submission.find(filter)
      .populate("userId", "name email walletAddress sector monthlyAllowanceKg deficitKg")
      .sort({ createdAt: -1 });

    res.json(submissions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/submissions/:id
router.get("/:id", auth, async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id).populate("userId", "name email walletAddress");

    if (!submission) {
      return res.status(404).json({ error: "Submission not found" });
    }

    // Only owner or admin can view
    if (req.user.role !== "admin" && submission.userId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: "Access denied" });
    }

    res.json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/submissions/:id/verification-check - Auditor pre-check.
 * Returns the tolerance result, the wallet settlement and the arguments for
 * AuditRegistry.anchorAudit() so the auditor can anchor before finalising.
 */
router.post("/:id/verification-check", auth, adminOnly, async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id);
    if (!submission) return res.status(404).json({ error: "Submission not found" });
    const owner = await User.findById(submission.userId);

    const tolerance = toleranceFor(submission.sector);
    const check = checkTolerance(submission.calculatedEmissionKg, req.body.auditedEmissionKg, tolerance);
    const settlement = settle(owner.monthlyAllowanceKg, Number(req.body.auditedEmissionKg));

    res.json({
      calculatedEmissionKg: submission.calculatedEmissionKg,
      auditedEmissionKg: Number(req.body.auditedEmissionKg),
      tolerance,
      ...check,
      allowanceKg: owner.monthlyAllowanceKg,
      ...settlement,
      anchor: {
        companyId: companyIdFor(owner._id),
        period: periodToUint(submission.period),
        emissionKg: Math.round(Number(req.body.auditedEmissionKg)),
      },
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// PATCH /api/submissions/:id/review - Auditor verifies or rejects
router.patch("/:id/review", auth, adminOnly, async (req, res) => {
  try {
    const { status, adminNotes, auditedEmissionKg, reportHash, anchorTxHash, mintTxHash, rejectionReason } = req.body;

    if (!["verified", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ error: "Submission not found" });
    }
    if (submission.status !== "pending") {
      return res.status(400).json({ error: "Submission already reviewed" });
    }

    submission.adminNotes = adminNotes || "";
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();

    if (status === "rejected") {
      if (!REJECTION_REASONS.includes(rejectionReason)) {
        return res.status(400).json({ error: `rejectionReason must be one of ${REJECTION_REASONS.join(", ")}` });
      }
      submission.status = "rejected";
      submission.rejectionReason = rejectionReason;
      if (auditedEmissionKg !== undefined && auditedEmissionKg !== "") submission.auditedEmissionKg = Number(auditedEmissionKg);
      await submission.save();
      return res.json(submission);
    }

    // Verified: audited value must be within tolerance and the audit must be anchored
    const tolerance = toleranceFor(submission.sector);
    const check = checkTolerance(submission.calculatedEmissionKg, auditedEmissionKg, tolerance);
    if (!check.withinTolerance) {
      return res.status(422).json({
        error: `Audited value differs from calculated value by ${(check.deviation * 100).toFixed(2)}% (tolerance ${(tolerance * 100).toFixed(1)}%). Reject with reason out_of_tolerance.`,
        ...check,
      });
    }
    if (!isSha256Hex(reportHash)) {
      return res.status(400).json({ error: "reportHash must be a 0x-prefixed SHA-256 hex digest" });
    }
    if (!anchorTxHash) {
      return res.status(400).json({ error: "anchorTxHash is required (call AuditRegistry.anchorAudit first)" });
    }

    const owner = await User.findById(submission.userId);
    const settlement = settle(owner.monthlyAllowanceKg, Number(auditedEmissionKg));
    if (settlement.creditsToIssue > 0 && !mintTxHash) {
      return res.status(400).json({ error: `mintTxHash is required: ${settlement.creditsToIssue} DIO must be minted` });
    }

    submission.status = "verified";
    submission.auditedEmissionKg = Number(auditedEmissionKg);
    submission.deviation = check.deviation;
    submission.tolerance = tolerance;
    submission.reportHash = reportHash;
    submission.anchorTxHash = anchorTxHash;
    submission.allowanceKg = owner.monthlyAllowanceKg;
    submission.creditsIssued = settlement.creditsToIssue;
    submission.deficitKg = settlement.deficitKg;
    submission.mintTxHash = mintTxHash || "";

    owner.deficitKg += settlement.deficitKg;
    owner.totalTokensEarned += settlement.creditsToIssue;
    await owner.save();

    if (settlement.creditsToIssue > 0) {
      await Transaction.create({
        userId: owner._id,
        type: "mint",
        amount: settlement.creditsToIssue,
        txHash: mintTxHash,
        description: `Surplus credits for ${submission.period}: ${submission.title}`,
      });
    }

    await submission.save();
    res.json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
