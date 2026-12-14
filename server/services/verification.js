const { ethers } = require("ethers");

const DEFAULT_TOLERANCE = Number(process.env.VERIFICATION_TOLERANCE || 0.02);

// Per-sector tolerance tau; override with e.g. TOLERANCE_ENERGY=0.03
function toleranceFor(sector) {
  const v = process.env[`TOLERANCE_${String(sector).toUpperCase()}`];
  return v !== undefined ? Number(v) : DEFAULT_TOLERANCE;
}

// On-chain key for a company: keccak256 of its registry id
function companyIdFor(userId) {
  return ethers.id(String(userId));
}

// "2026-11" -> 202611
function periodToUint(period) {
  return Number(period.replace("-", ""));
}

function isSha256Hex(h) {
  return typeof h === "string" && /^0x[0-9a-fA-F]{64}$/.test(h);
}

module.exports = { DEFAULT_TOLERANCE, toleranceFor, companyIdFor, periodToUint, isSha256Hex };
