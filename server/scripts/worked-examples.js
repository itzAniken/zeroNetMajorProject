/**
 * Prints the worked examples used in the paper (Table III) from the
 * calculation engine, so every number can be reproduced:
 *   node scripts/worked-examples.js
 */
const { calculateEmissions, GWP } = require("../services/emissions");

const examples = [
  { name: "Energy example", sector: "energy", input: "5,000,000 scf natural gas", data: { naturalGas: { value: 5e6, unit: "scf" }, distillateFuelOil: 0 } },
  { name: "Technology example", sector: "technology", input: "50,000 kWh at 0.20 kg CO2e/kWh", data: { electricity: { value: 50000, unit: "kWh", gridFactorKgPerKwh: 0.2 }, businessTravel: [] } },
  { name: "Agriculture example", sector: "agriculture", input: "10,000 kg N + 1,500 gal diesel", data: { diesel: 1500, nitrogenFertilizer: 10000 } },
];

console.log(`GWP (IPCC AR5): CH4=${GWP.CH4}, N2O=${GWP.N2O}\n`);
for (const ex of examples) {
  const r = calculateEmissions(ex.sector, ex.data);
  console.log(`${ex.name} (${ex.input}): ${r.totalKg.toFixed(1)} kg CO2e = ${r.totalTonnes.toFixed(2)} tCO2e`);
  for (const b of r.breakdown) console.log(`   ${b.source}: ${b.totalKg.toFixed(1)} kg (CO2 ${b.co2Kg.toFixed(1)}, CH4 ${b.ch4Co2eKg.toFixed(1)}, N2O ${b.n2oCo2eKg.toFixed(1)})`);
}
