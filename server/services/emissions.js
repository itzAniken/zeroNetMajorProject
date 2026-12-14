/**
 * EPA-aligned emissions calculation engine.
 *
 *   E (kg CO2e) = sum_i  A x EF_i x GWP_i
 *
 * Emission factors: U.S. EPA GHG Emission Factors Hub (2024 edition),
 *   Table 1 (stationary combustion), Table 2 (mobile combustion CO2),
 *   Table 10 (business travel).
 * GWPs: IPCC AR5 100-year values, as used by the EPA Hub 2024 (Table 11).
 * Fertiliser N2O: IPCC default direct emission factor EF1 = 0.01 kg N2O-N / kg N.
 *
 * Every function is pure so results can be reproduced in tests and in the paper.
 */

const GWP = Object.freeze({ CO2: 1, CH4: 28, N2O: 265 }); // IPCC AR5

// Emission factors per unit of activity. CO2 in kg, CH4/N2O in g.
const FACTORS = Object.freeze({
  natural_gas_scf: { co2Kg: 0.05444, ch4G: 0.00103, n2oG: 0.0001 },
  natural_gas_mmbtu: { co2Kg: 53.06, ch4G: 1.0, n2oG: 0.1 },
  distillate_fuel_oil_gal: { co2Kg: 10.21, ch4G: 0.41, n2oG: 0.08 },
  diesel_mobile_gal: { co2Kg: 10.21, ch4G: 0, n2oG: 0 }, // Table 2 gives CO2 only
  travel_air_short_pmi: { co2Kg: 0.207, ch4G: 0.0064, n2oG: 0.0066 },
  travel_air_medium_pmi: { co2Kg: 0.129, ch4G: 0.0006, n2oG: 0.0041 },
  travel_air_long_pmi: { co2Kg: 0.163, ch4G: 0.0006, n2oG: 0.0052 },
  travel_bus_pmi: { co2Kg: 0.071, ch4G: 0.005, n2oG: 0.0021 },
  travel_rail_intercity_pmi: { co2Kg: 0.113, ch4G: 0.0092, n2oG: 0.0026 },
  travel_rail_commuter_pmi: { co2Kg: 0.133, ch4G: 0.0105, n2oG: 0.0026 },
  travel_rail_transit_pmi: { co2Kg: 0.093, ch4G: 0.0075, n2oG: 0.001 },
});

const N2O_EF1 = 0.01; // kg N2O-N per kg N applied (IPCC default)
const N2O_N_TO_N2O = 44 / 28;

// Location-based Scope 2 grid factor used when a submission does not supply one.
const DEFAULT_GRID_FACTOR_KG_PER_KWH = Number(process.env.GRID_EMISSION_FACTOR_KG_PER_KWH || 0.2);

const TRAVEL_MODES = ["air_short", "air_medium", "air_long", "bus", "rail_intercity", "rail_commuter", "rail_transit"];

/**
 * Mandatory activity-data fields per sector (Table II of the paper).
 */
const SECTORS = Object.freeze({
  energy: {
    label: "Energy",
    fields: [
      { key: "naturalGas", label: "Natural gas consumption", units: ["scf", "mmBtu"], required: true },
      { key: "distillateFuelOil", label: "Distillate fuel oil (No. 2)", units: ["gal"], required: true },
    ],
  },
  technology: {
    label: "Technology",
    fields: [
      { key: "electricity", label: "Electricity usage", units: ["kWh", "MWh"], required: true },
      { key: "businessTravel", label: "Business travel", units: ["passenger-miles"], required: true },
    ],
  },
  agriculture: {
    label: "Agriculture",
    fields: [
      { key: "diesel", label: "Diesel consumption", units: ["gal"], required: true },
      { key: "nitrogenFertilizer", label: "Nitrogen fertiliser applied", units: ["kg N"], required: true },
    ],
  },
});

function num(value, name) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${name} must be a non-negative number`);
  }
  return n;
}

function combust(activity, factorKey, source) {
  const f = FACTORS[factorKey];
  const co2 = activity * f.co2Kg * GWP.CO2;
  const ch4 = (activity * f.ch4G * GWP.CH4) / 1000;
  const n2o = (activity * f.n2oG * GWP.N2O) / 1000;
  return { source, activity, factor: factorKey, co2Kg: co2, ch4Co2eKg: ch4, n2oCo2eKg: n2o, totalKg: co2 + ch4 + n2o };
}

function naturalGas({ value, unit = "scf" } = {}) {
  const a = num(value, "naturalGas.value");
  if (unit === "scf") return combust(a, "natural_gas_scf", "Natural gas");
  if (unit === "mmBtu") return combust(a, "natural_gas_mmbtu", "Natural gas");
  throw new Error("naturalGas.unit must be scf or mmBtu");
}

function electricity({ value, unit = "kWh", gridFactorKgPerKwh } = {}) {
  let kwh = num(value, "electricity.value");
  if (unit === "MWh") kwh *= 1000;
  else if (unit !== "kWh") throw new Error("electricity.unit must be kWh or MWh");
  const ef = gridFactorKgPerKwh === undefined || gridFactorKgPerKwh === ""
    ? DEFAULT_GRID_FACTOR_KG_PER_KWH
    : num(gridFactorKgPerKwh, "electricity.gridFactorKgPerKwh");
  const total = kwh * ef;
  return { source: "Electricity (Scope 2, location-based)", activity: kwh, factor: `grid ${ef} kg CO2e/kWh`, co2Kg: total, ch4Co2eKg: 0, n2oCo2eKg: 0, totalKg: total };
}

function businessTravel(trips = []) {
  if (!Array.isArray(trips)) throw new Error("businessTravel must be a list of trips");
  return trips.map((t, i) => {
    if (!TRAVEL_MODES.includes(t.mode)) throw new Error(`businessTravel[${i}].mode must be one of ${TRAVEL_MODES.join(", ")}`);
    return combust(num(t.passengerMiles, `businessTravel[${i}].passengerMiles`), `travel_${t.mode}_pmi`, `Business travel (${t.mode})`);
  });
}

function nitrogenFertilizer(kgN) {
  const n = num(kgN, "nitrogenFertilizer");
  const n2oKg = n * N2O_EF1 * N2O_N_TO_N2O;
  const total = n2oKg * GWP.N2O;
  return { source: "Nitrogen fertiliser (direct N2O)", activity: n, factor: "IPCC EF1 0.01", co2Kg: 0, ch4Co2eKg: 0, n2oCo2eKg: total, totalKg: total };
}

/**
 * Calculate total emissions for one sector submission.
 * @param {string} sector energy | technology | agriculture
 * @param {object} data activity data for that sector
 * @returns {{ totalKg: number, totalTonnes: number, breakdown: object[] }}
 */
function calculateEmissions(sector, data = {}) {
  if (!SECTORS[sector]) throw new Error(`Unknown sector: ${sector}`);
  let breakdown = [];
  if (sector === "energy") {
    if (data.naturalGas) breakdown.push(naturalGas(data.naturalGas));
    if (data.distillateFuelOil !== undefined) breakdown.push(combust(num(data.distillateFuelOil, "distillateFuelOil"), "distillate_fuel_oil_gal", "Distillate fuel oil"));
  } else if (sector === "technology") {
    if (data.electricity) breakdown.push(electricity(data.electricity));
    if (data.businessTravel) breakdown = breakdown.concat(businessTravel(data.businessTravel));
  } else if (sector === "agriculture") {
    if (data.diesel !== undefined) breakdown.push(combust(num(data.diesel, "diesel"), "diesel_mobile_gal", "Diesel (mobile machinery)"));
    if (data.nitrogenFertilizer !== undefined) breakdown.push(nitrogenFertilizer(data.nitrogenFertilizer));
  }
  if (breakdown.length === 0) throw new Error("No activity data supplied for this sector");
  const totalKg = breakdown.reduce((s, b) => s + b.totalKg, 0);
  return { totalKg, totalTonnes: totalKg / 1000, breakdown };
}

/**
 * Tolerance check: |E_audit - E_calc| <= tau * E_audit.
 */
function checkTolerance(calculatedKg, auditedKg, tolerance) {
  const audited = num(auditedKg, "auditedEmissionKg");
  if (audited === 0) return { deviation: calculatedKg === 0 ? 0 : Infinity, withinTolerance: calculatedKg === 0 };
  const deviation = Math.abs(audited - calculatedKg) / audited;
  return { deviation, withinTolerance: deviation <= tolerance };
}

/**
 * Wallet settlement: delta = L - E (both kg CO2e). Surplus issues floor(delta / 1000)
 * credits (1 DIO = 1 tCO2e); a deficit is carried until offset.
 */
function settle(allowanceKg, verifiedKg) {
  const delta = num(allowanceKg, "allowanceKg") - verifiedKg;
  return {
    deltaKg: delta,
    creditsToIssue: delta > 0 ? Math.floor(delta / 1000) : 0,
    deficitKg: delta < 0 ? -delta : 0,
  };
}

module.exports = { GWP, FACTORS, SECTORS, TRAVEL_MODES, DEFAULT_GRID_FACTOR_KG_PER_KWH, calculateEmissions, checkTolerance, settle };
