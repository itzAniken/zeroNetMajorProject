const mongoose = require("mongoose");

const submissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    proofFiles: [
      {
        filename: String,
        originalName: String,
        path: String,
      },
    ],
    carbonType: {
      type: String,
      enum: ["tree_plantation", "solar_project", "wind_project", "other"],
      default: "other",
    },
    estimatedCarbonUnits: {
      type: Number,
      required: true,
      min: 1,
    },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    tokenAmount: {
      type: Number,
      default: 0,
    },
    adminNotes: {
      type: String,
      default: "",
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    reviewedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Submission", submissionSchema);
