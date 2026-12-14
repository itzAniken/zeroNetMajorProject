const test = require("node:test");
const assert = require("node:assert");
const { calculateEmissions, checkTolerance, settle } = require("../services/emissions");

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("energy: 5,000,000 scf natural gas", () => {
  const r = calculateEmissions("energy", { naturalGas: { value: 5e6, unit: "scf" }, distillateFuelOil: 0 });
  // CO2 272,200 kg + CH4 5,150 g x 28 + N2O 500 g x 265
  close(r.totalKg, 272200 + 144.2 + 132.5);
});

test("technology: 50,000 kWh at 0.20 kg/kWh", () => {
  const r = calculateEmissions("technology", { electricity: { value: 50000, unit: "kWh", gridFactorKgPerKwh: 0.2 }, businessTravel: [] });
  close(r.totalKg, 10000);
});

test("technology: MWh conversion and travel", () => {
  const r = calculateEmissions("technology", {
    electricity: { value: 1, unit: "MWh", gridFactorKgPerKwh: 0.5 },
    businessTravel: [{ mode: "air_medium", passengerMiles: 1000 }],
  });
  close(r.totalKg, 500 + 129 + (0.6 * 28 + 4.1 * 265) / 1000);
});

test("agriculture: 10,000 kg N and 1,500 gal diesel", () => {
  const r = calculateEmissions("agriculture", { diesel: 1500, nitrogenFertilizer: 10000 });
  close(r.totalKg, 1500 * 10.21 + 10000 * 0.01 * (44 / 28) * 265);
});

test("rejects bad input", () => {
  assert.throws(() => calculateEmissions("mining", {}));
  assert.throws(() => calculateEmissions("energy", {}));
  assert.throws(() => calculateEmissions("agriculture", { diesel: -1 }));
  assert.throws(() => calculateEmissions("technology", { businessTravel: [{ mode: "rocket", passengerMiles: 1 }] }));
});

test("tolerance check at 2%", () => {
  assert.strictEqual(checkTolerance(98, 100, 0.02).withinTolerance, true);
  assert.strictEqual(checkTolerance(97.9, 100, 0.02).withinTolerance, false);
});

test("wallet settlement", () => {
  assert.deepStrictEqual(settle(300000, 272476.7).creditsToIssue, 27);
  assert.strictEqual(settle(100, 1100).deficitKg, 1000);
  assert.strictEqual(settle(100, 1100).creditsToIssue, 0);
});
