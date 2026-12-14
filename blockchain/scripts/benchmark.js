/**
 * Reproducible benchmark for the ZeroNet contracts.
 *
 *   npx hardhat run scripts/benchmark.js                    # local Hardhat network
 *   npx hardhat run scripts/benchmark.js --network sepolia  # Sepolia (needs funded DEPLOYER_PRIVATE_KEY)
 *
 * 1. Gas: each operation is run N times (BENCH_RUNS, default 20) and the
 *    gasUsed of every receipt is recorded.
 * 2. Marketplace workload: BENCH_ORDERS (default 200) orders with Poisson
 *    arrivals (seeded PRNG). Sell orders become listings; buy orders take the
 *    cheapest eligible listings (lowest price, then oldest) up to their limit
 *    price, using partial fills where needed.
 * 3. Double-spend / double-anchor attempts, which must all revert.
 *
 * Results are written to benchmarks/results-<network>.json.
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const { ethers } = hre;
const RUNS = Number(process.env.BENCH_RUNS || 20);
const ORDERS = Number(process.env.BENCH_ORDERS || 200);
const SEED = Number(process.env.BENCH_SEED || 42);
const ARRIVAL_RATE = Number(process.env.BENCH_ARRIVAL_RATE || 1 / 12); // orders per second
const FUND_ETH = process.env.BENCH_FUND_ETH || "0.05";

// Deterministic PRNG (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stats(values) {
  const v = values.map(Number).sort((a, b) => a - b);
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, v.length - 1));
  const median = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return { n: v.length, mean: Math.round(mean), sd: Math.round(sd), min: v[0], median, max: v[v.length - 1] };
}

async function send(txPromise) {
  const t0 = Date.now();
  const tx = await txPromise;
  const receipt = await tx.wait();
  return { gas: Number(receipt.gasUsed), ms: Date.now() - t0 };
}

async function reverts(txPromise) {
  try {
    const tx = await txPromise;
    await tx.wait();
    return false;
  } catch {
    return true;
  }
}

async function getAccounts(needed) {
  const signers = await ethers.getSigners();
  if (signers.length >= needed) return signers.slice(0, needed);
  // Live networks usually expose one key: create and fund throwaway wallets.
  const [deployer] = signers;
  const out = [deployer];
  for (let i = 1; i < needed; i++) {
    const w = ethers.Wallet.createRandom().connect(ethers.provider);
    await (await deployer.sendTransaction({ to: w.address, value: ethers.parseEther(FUND_ETH) })).wait();
    out.push(w);
  }
  return out;
}

async function main() {
  const network = hre.network.name;
  const live = network !== "hardhat" && network !== "localhost";
  const accounts = await getAccounts(live ? 4 : 8);
  const [deployer, ...traders] = accounts;
  const rand = rng(SEED);
  console.log(`Network: ${network}  runs=${RUNS}  orders=${ORDERS}  seed=${SEED}`);

  // Deploy a fresh set of contracts
  const token = await (await ethers.getContractFactory("DioxideToken")).deploy();
  await token.waitForDeployment();
  const market = await (await ethers.getContractFactory("Marketplace")).deploy(await token.getAddress(), deployer.address);
  await market.waitForDeployment();
  const nft = await (await ethers.getContractFactory("CarbonCertificateNFT")).deploy();
  await nft.waitForDeployment();
  const audit = await (await ethers.getContractFactory("AuditRegistry")).deploy();
  await audit.waitForDeployment();
  await (await token.setCertificateNFT(await nft.getAddress())).wait();
  await (await nft.setDioxideToken(await token.getAddress())).wait();
  const marketAddr = await market.getAddress();

  const ONE = ethers.parseEther("1");
  const PRICE = ethers.parseEther("0.0001"); // ETH per DIO
  const [seller, buyer] = traders;

  // ---------- 1. Gas per operation ----------
  const gas = { anchorAudit: [], mint: [], listTokens: [], "buyTokens (full fill)": [], "buyTokens (partial fill)": [], cancelListing: [], "burn (retire + certificate NFT)": [] };
  const anchorMs = [];

  await (await token.mint(seller.address, ethers.parseEther("100000"), "bench")).wait();
  await (await token.connect(seller).approve(marketAddr, ethers.MaxUint256)).wait();

  for (let i = 0; i < RUNS; i++) {
    const companyId = ethers.id(`bench-company-${i}`);
    const reportHash = ethers.sha256(ethers.toUtf8Bytes(`audit-report-${i}`));
    const a = await send(audit.anchorAudit(companyId, 202601 + (i % 12), reportHash, 250000 + i));
    gas.anchorAudit.push(a.gas);
    anchorMs.push(a.ms);

    gas.mint.push((await send(token.mint(buyer.address, ethers.parseEther("10"), `bench-${i}`))).gas);

    let id = await market.nextListingId();
    gas.listTokens.push((await send(market.connect(seller).listTokens(10n * ONE, PRICE))).gas);
    gas["buyTokens (full fill)"].push((await send(market.connect(buyer).buyTokens(id, 10n * ONE, { value: PRICE * 10n }))).gas);

    id = await market.nextListingId();
    await send(market.connect(seller).listTokens(10n * ONE, PRICE));
    gas["buyTokens (partial fill)"].push((await send(market.connect(buyer).buyTokens(id, 4n * ONE, { value: PRICE * 4n }))).gas);
    gas.cancelListing.push((await send(market.connect(seller).cancelListing(id))).gas);

    gas["burn (retire + certificate NFT)"].push((await send(token.connect(buyer).burn(ONE))).gas);
  }

  // ---------- 2. Marketplace workload ----------
  for (const t of traders) {
    await (await token.mint(t.address, ethers.parseEther("10000"), "workload")).wait();
    await (await token.connect(t).approve(marketAddr, ethers.MaxUint256)).wait();
  }
  const book = []; // local mirror: { id, seller, remaining, price }
  const result = { orders: ORDERS, sells: 0, buys: 0, buysFull: 0, buysPartial: 0, buysUnfilled: 0, fills: 0, fillMs: [], simulatedSeconds: 0 };
  let clock = 0;
  for (let i = 0; i < ORDERS; i++) {
    clock += -Math.log(1 - rand()) / ARRIVAL_RATE;
    const trader = traders[Math.floor(rand() * traders.length)];
    const qty = BigInt(1 + Math.floor(rand() * 20)) * ONE;
    // price ~ 0.0001 ETH +/- 20%
    const price = (PRICE * BigInt(Math.round((0.8 + 0.4 * rand()) * 1000))) / 1000n;
    if (rand() < 0.5) {
      const id = await market.nextListingId();
      await send(market.connect(trader).listTokens(qty, price));
      book.push({ id, seller: trader.address, remaining: qty, price });
      result.sells++;
    } else {
      result.buys++;
      let need = qty;
      const eligible = book
        .filter((l) => l.remaining > 0n && l.price <= price && l.seller !== trader.address)
        .sort((a, b) => (a.price === b.price ? Number(a.id - b.id) : a.price < b.price ? -1 : 1));
      for (const l of eligible) {
        if (need === 0n) break;
        const take = need < l.remaining ? need : l.remaining;
        const r = await send(market.connect(trader).buyTokens(l.id, take, { value: (take * l.price) / ONE }));
        result.fillMs.push(r.ms);
        result.fills++;
        l.remaining -= take;
        need -= take;
      }
      if (need === 0n) result.buysFull++;
      else if (need < qty) result.buysPartial++;
      else result.buysUnfilled++;
    }
  }
  result.simulatedSeconds = Math.round(clock);

  // ---------- 3. Double-spend / double-anchor attempts ----------
  const attempts = { exhaustedListing: 0, reanchorSamePeriod: 0, burnBeyondBalance: 0, overfillListing: 0 };
  const rejected = { ...attempts };
  const exhausted = book.filter((l) => l.remaining === 0n).slice(0, 3);
  for (const l of exhausted) {
    const t = traders.find((x) => x.address !== l.seller);
    attempts.exhaustedListing++;
    if (await reverts(market.connect(t).buyTokens(l.id, ONE, { value: l.price }))) rejected.exhaustedListing++;
  }
  for (let i = 0; i < 3; i++) {
    attempts.reanchorSamePeriod++;
    if (await reverts(audit.anchorAudit(ethers.id(`bench-company-${i}`), 202601 + (i % 12), ethers.sha256(ethers.toUtf8Bytes(`dup-${i}`)), 1))) rejected.reanchorSamePeriod++;
  }
  for (let i = 0; i < 3; i++) {
    const t = traders[i % traders.length];
    const bal = await token.balanceOf(t.address);
    attempts.burnBeyondBalance++;
    if (await reverts(token.connect(t).burn(bal + 1n))) rejected.burnBeyondBalance++;
  }
  const open = book.filter((l) => l.remaining > 0n).slice(0, 3);
  for (const l of open) {
    const t = traders.find((x) => x.address !== l.seller);
    attempts.overfillListing++;
    if (await reverts(market.connect(t).buyTokens(l.id, l.remaining + 1n, { value: ((l.remaining + 1n) * l.price) / ONE + 1n }))) rejected.overfillListing++;
  }

  // ---------- Report ----------
  const gasStats = Object.fromEntries(Object.entries(gas).map(([k, v]) => [k, stats(v)]));
  const out = {
    network,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    solc: hre.config.solidity.compilers?.[0]?.version || hre.config.solidity.version,
    evmVersion: hre.config.solidity.compilers?.[0]?.settings?.evmVersion,
    runs: RUNS,
    seed: SEED,
    date: new Date().toISOString(),
    gas: gasStats,
    workload: {
      orders: result.orders,
      sells: result.sells,
      buys: result.buys,
      buysFullyFilled: result.buysFull,
      buysPartiallyFilled: result.buysPartial,
      buysUnfilled: result.buysUnfilled,
      fillTransactions: result.fills,
      simulatedArrivalWindowSeconds: result.simulatedSeconds,
      // Wall-clock confirmation latency is only meaningful on a live network
      fillConfirmationMs: live ? stats(result.fillMs) : null,
    },
    anchorConfirmationMs: live ? stats(anchorMs) : null,
    rejectedAttempts: { attempts, rejected },
  };

  const dir = path.join(__dirname, "..", "benchmarks");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `results-${network}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2));

  console.log("\nGas used per operation:");
  console.table(Object.fromEntries(Object.entries(gasStats).map(([k, s]) => [k, { n: s.n, mean: s.mean, sd: s.sd, min: s.min, max: s.max }])));
  console.log("Workload:", out.workload);
  console.log("Rejected attempts:", out.rejectedAttempts);
  console.log(`\nSaved ${path.relative(process.cwd(), file)}`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
