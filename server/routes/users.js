const express = require("express");
const User = require("../models/User");
const { auth, adminOnly } = require("../middleware/auth");

const router = express.Router();

// GET /api/users/me - Get current user profile
router.get("/me", auth, async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/users/me - Update profile
router.patch("/me", auth, async (req, res) => {
  try {
    const allowedUpdates = ["name", "walletAddress"];
    const updates = {};

    allowedUpdates.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
    }).select("-password");

    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/users - Admin: list companies with allowance and deficit
router.get("/", auth, adminOnly, async (req, res) => {
  try {
    const users = await User.find({ role: "user" })
      .select("name email sector walletAddress monthlyAllowanceKg deficitKg")
      .sort({ name: 1 });
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/users/:id/allowance - Admin: set monthly allowance L (kg CO2e)
router.patch("/:id/allowance", auth, adminOnly, async (req, res) => {
  try {
    const allowance = Number(req.body.monthlyAllowanceKg);
    if (!Number.isFinite(allowance) || allowance < 0) {
      return res.status(400).json({ error: "monthlyAllowanceKg must be a non-negative number" });
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { monthlyAllowanceKg: allowance },
      { new: true }
    ).select("name email sector monthlyAllowanceKg deficitKg");
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
