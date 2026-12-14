const express = require("express");
const Transaction = require("../models/Transaction");
const User = require("../models/User");
const { auth } = require("../middleware/auth");

const router = express.Router();

// GET /api/transactions - Get user's transaction history
router.get("/", auth, async (req, res) => {
  try {
    const filter = { userId: req.user._id };

    if (req.query.type) {
      filter.type = req.query.type;
    }

    const transactions = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(req.query.limit) || 50);

    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/transactions - Record a new transaction
router.post("/", auth, async (req, res) => {
  try {
    const { type, amount, txHash, fromAddress, toAddress, ethAmount, description } =
      req.body;

    const transaction = new Transaction({
      userId: req.user._id,
      type,
      amount,
      txHash,
      fromAddress,
      toAddress,
      ethAmount,
      description,
    });

    await transaction.save();

    // Retiring credits (1 DIO = 1 tCO2e) offsets any outstanding deficit
    if (type === "burn" && req.user.deficitKg > 0) {
      const remaining = Math.max(0, req.user.deficitKg - Number(amount) * 1000);
      await User.findByIdAndUpdate(req.user._id, { deficitKg: remaining });
    }

    res.status(201).json(transaction);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/transactions/stats - Get aggregated stats for current user
router.get("/stats", auth, async (req, res) => {
  try {
    const stats = await Transaction.aggregate([
      { $match: { userId: req.user._id } },
      {
        $group: {
          _id: "$type",
          totalAmount: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]);

    const result = {
      minted: { total: 0, count: 0 },
      bought: { total: 0, count: 0 },
      sold: { total: 0, count: 0 },
      burned: { total: 0, count: 0 },
    };

    stats.forEach((s) => {
      const key = s._id === "buy" ? "bought" : s._id === "sell" ? "sold" : s._id === "burn" ? "burned" : "minted";
      result[key] = { total: s.totalAmount, count: s.count };
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
