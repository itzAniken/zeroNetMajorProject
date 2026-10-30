const express = require("express");
const multer = require("multer");
const path = require("path");
const Submission = require("../models/Submission");
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const { auth, adminOnly } = require("../middleware/auth");

const router = express.Router();

// Multer config for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads/");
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
    const extname = allowedTypes.test(
      path.extname(file.originalname).toLowerCase()
    );
    if (extname) {
      return cb(null, true);
    }
    cb(new Error("Only images and documents allowed"));
  },
});

// POST /api/submissions - Create new submission
router.post("/", auth, upload.array("proofs", 5), async (req, res) => {
  try {
    const { title, description, carbonType, estimatedCarbonUnits } = req.body;

    const proofFiles = req.files
      ? req.files.map((f) => ({
          filename: f.filename,
          originalName: f.originalname,
          path: f.path,
        }))
      : [];

    const submission = new Submission({
      userId: req.user._id,
      title,
      description,
      carbonType,
      estimatedCarbonUnits: Number(estimatedCarbonUnits),
      proofFiles,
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
    const filter =
      req.user.role === "admin" ? {} : { userId: req.user._id };
    
    if (req.query.status) {
      filter.status = req.query.status;
    }

    const submissions = await Submission.find(filter)
      .populate("userId", "name email walletAddress")
      .sort({ createdAt: -1 });

    res.json(submissions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/submissions/:id
router.get("/:id", auth, async (req, res) => {
  try {
    const submission = await Submission.findById(req.params.id).populate(
      "userId",
      "name email walletAddress"
    );

    if (!submission) {
      return res.status(404).json({ error: "Submission not found" });
    }

    // Only owner or admin can view
    if (
      req.user.role !== "admin" &&
      submission.userId._id.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ error: "Access denied" });
    }

    res.json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/submissions/:id/review - Admin approve/reject
router.patch("/:id/review", auth, adminOnly, async (req, res) => {
  try {
    const { status, adminNotes, tokenAmount } = req.body;

    if (!["approved", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }

    const submission = await Submission.findById(req.params.id);
    if (!submission) {
      return res.status(404).json({ error: "Submission not found" });
    }

    if (submission.status !== "pending") {
      return res.status(400).json({ error: "Submission already reviewed" });
    }

    submission.status = status;
    submission.adminNotes = adminNotes || "";
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();

    if (status === "approved") {
      submission.tokenAmount = tokenAmount || submission.estimatedCarbonUnits;

      // Update user's total tokens earned
      await User.findByIdAndUpdate(submission.userId, {
        $inc: { totalTokensEarned: submission.tokenAmount },
      });

      // Record transaction
      await Transaction.create({
        userId: submission.userId,
        type: "mint",
        amount: submission.tokenAmount,
        description: `Minted for: ${submission.title}`,
      });
    }

    await submission.save();
    res.json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
