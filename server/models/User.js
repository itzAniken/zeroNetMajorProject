const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
    },
    walletAddress: {
      type: String,
      default: "",
    },
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    // Primary sector chosen at registration
    sector: {
      type: String,
      enum: ["energy", "technology", "agriculture"],
      default: "energy",
    },
    // Monthly emission allowance L (kg CO2e), set by the registry
    monthlyAllowanceKg: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Outstanding deficit (kg CO2e) that must be offset before new reports
    deficitKg: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTokensEarned: {
      type: Number,
      default: 0,
    },
    totalTokensBurned: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// Hash password before saving
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
