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
 * Results are written to benchmarks/results-<network>.json, and every
 * transaction (operation, hash, block, gas used, gas price, confirmation
 * time) to benchmarks/tx-log-<network>.csv so each number can be checked
 * on a block explorer.
 */
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const { ethers } = hre;

// Retry transient RPC failures (HTTP 5xx, 429, timeouts) so one bad response from
// the public endpoint does not abort a multi-hour run. Re-broadcasting the same
// signed transaction is safe: if the node already has it, its hash is returned.
async function installRpcRetry() {
  if (hre.network.provider.init) await hre.network.provider.init();
  // Patch the innermost HTTP provider, below Hardhat's local signer, so only
  // already-signed transactions (eth_sendRawTransaction) are ever re-sent.
  let provider = hre.network.provider;
  for (let i = 0; i < 20 && provider && provider.constructor.name !== "HttpProvider"; i++) {
    provider = provider.provider || provider._provider || provider._wrappedProvider;
  }
  if (!provider || provider.constructor.name !== "HttpProvider") return false; // in-process network: nothing to retry
  const request = provider.request.bind(provider);
  const transient = /Internal Server Error|Bad Gateway|Service Unavailable|Gateway Time-?out|Too Many Requests|\b(429|500|502|503|504)\b|timeout|timed out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|socket hang up|fetch failed|network error/i;
  provider.request = async (args) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await request(args);
      } catch (e) {
        const msg = String(e && (e.message || e));
        if (attempt > 0 && args.method === "eth_sendRawTransaction" && /already known|nonce too low|known transaction/i.test(msg)) {
          return ethers.keccak256(args.params[0]);
        }
        if (attempt >= 8 || !transient.test(msg)) throw e;
        const wait = Math.min(60000, 2000 * 2 ** attempt);
        console.log(`  RPC ${args.method} failed (${msg.slice(0, 60)}), retry ${attempt + 1} in ${wait / 1000}s`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  };
  return true;
}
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

const txLog = [];
let phase = "setup";

async function send(txPromise, op = "other") {
  const t0 = Date.now();
  const tx = await txPromise;
  const receipt = await tx.wait();
  const ms = Date.now() - t0;
  txLog.push({
    phase,
    op,
    hash: receipt.hash,
    block: receipt.blockNumber,
    from: receipt.from,
    gasUsed: Number(receipt.gasUsed),
    gasPriceWei: (receipt.gasPrice ?? receipt.effectiveGasPrice ?? 0n).toString(),
    confirmMs: ms,
  });
  if (txLog.length % 25 === 0) console.log(`  ... ${txLog.length} transactions confirmed (${phase})`);
  return { gas: Number(receipt.gasUsed), ms };
}

const attemptLog = [];
async function reverts(txPromise, kind) {
  try {
    const tx = await txPromise;
    const receipt = await tx.wait();
    attemptLog.push({ kind, rejected: false, hash: receipt.hash });
    return false;
  } catch (e) {
    // On live networks the node refuses the transaction at gas estimation,
    // so a rejected attempt has a revert reason but no transaction hash.
    const reason = e.reason || e.shortMessage || e.message || "reverted";
    attemptLog.push({ kind, rejected: true, reason: String(reason).slice(0, 200) });
    return true;
  }
}

async function deploy(name, args = []) {
  const c = await (await ethers.getContractFactory(name)).deploy(...args);
  const receipt = await c.deploymentTransaction().wait();
  txLog.push({ phase: "deploy", op: `deploy ${name}`, hash: receipt.hash, block: receipt.blockNumber, from: receipt.from, gasUsed: Number(receipt.gasUsed), gasPriceWei: (receipt.gasPrice ?? 0n).toString(), confirmMs: "" });
  return c;
}

async function getAccounts(needed) {
  const signers = await ethers.getSigners();
  if (signers.length >= needed) return signers.slice(0, needed);
  // Live networks usually expose one key: create and fund throwaway wallets.
  const [deployer] = signers;
  const out = [deployer];
  const keys = [];
  const keyFile = path.join(__dirname, "..", "cache", `bench-wallets-${hre.network.name}-${Date.now()}.json`);
  for (let i = 1; i < needed; i++) {
    const w = ethers.Wallet.createRandom().connect(ethers.provider);
    // Keep throwaway keys in git-ignored cache/ so test ETH can be recovered if the run dies.
    keys.push({ address: w.address, privateKey: w.privateKey });
    fs.mkdirSync(path.dirname(keyFile), { recursive: true });
    fs.writeFileSync(keyFile, JSON.stringify(keys, null, 2));
    await (await deployer.sendTransaction({ to: w.address, value: ethers.parseEther(FUND_ETH) })).wait();
    out.push(w);
  }
  return out;
}

async function main() {
  const network = hre.network.name;
  const live = network !== "hardhat" && network !== "localhost";
  if (live && !(await installRpcRetry())) throw new Error("could not install RPC retry wrapper");
  if (live) console.log("RPC retry wrapper installed");
  const accounts = await getAccounts(live ? 4 : 8);
  const [deployer, ...traders] = accounts;
  const rand = rng(SEED);
  console.log(`Network: ${network}  runs=${RUNS}  orders=${ORDERS}  seed=${SEED}`);

  const startBalance = await ethers.provider.getBalance(deployer.address);

  // Deploy a fresh set of contracts
  phase = "deploy";
  const token = await deploy("DioxideToken");
  const market = await deploy("Marketplace", [await token.getAddress(), deployer.address]);
  const nft = await deploy("CarbonCertificateNFT");
  const audit = await deploy("AuditRegistry");
  await send(token.setCertificateNFT(await nft.getAddress()), "setCertificateNFT");
  await send(nft.setDioxideToken(await token.getAddress()), "setDioxideToken");
  const marketAddr = await market.getAddress();
  const contracts = {
    DioxideToken: await token.getAddress(),
    Marketplace: marketAddr,
    CarbonCertificateNFT: await nft.getAddress(),
    AuditRegistry: await audit.getAddress(),
  };
  console.log("Contracts:", contracts);

  const ONE = ethers.parseEther("1");
  const PRICE = ethers.parseEther("0.0001"); // ETH per DIO
  const [seller, buyer] = traders;

  // ---------- 1. Gas per operation ----------
  const gas = { anchorAudit: [], mint: [], listTokens: [], "buyTokens (full fill)": [], "buyTokens (partial fill)": [], cancelListing: [], "burn (retire + certificate NFT)": [] };
  const anchorMs = [];

  phase = "gas";
  await send(token.mint(seller.address, ethers.parseEther("100000"), "bench"), "setup mint");
  await send(token.connect(seller).approve(marketAddr, ethers.MaxUint256), "setup approve");

  for (let i = 0; i < RUNS; i++) {
    const companyId = ethers.id(`bench-company-${i}`);
    const reportHash = ethers.sha256(ethers.toUtf8Bytes(`audit-report-${i}`));
    const a = await send(audit.anchorAudit(companyId, 202601 + (i % 12), reportHash, 250000 + i), "anchorAudit");
    gas.anchorAudit.push(a.gas);
    anchorMs.push(a.ms);

    gas.mint.push((await send(token.mint(buyer.address, ethers.parseEther("10"), `bench-${i}`), "mint")).gas);

    let id = await market.nextListingId();
    gas.listTokens.push((await send(market.connect(seller).listTokens(10n * ONE, PRICE), "listTokens")).gas);
    gas["buyTokens (full fill)"].push((await send(market.connect(buyer).buyTokens(id, 10n * ONE, { value: PRICE * 10n }), "buyTokens (full fill)")).gas);

    id = await market.nextListingId();
    await send(market.connect(seller).listTokens(10n * ONE, PRICE), "listTokens (for partial)");
    gas["buyTokens (partial fill)"].push((await send(market.connect(buyer).buyTokens(id, 4n * ONE, { value: PRICE * 4n }), "buyTokens (partial fill)")).gas);
    gas.cancelListing.push((await send(market.connect(seller).cancelListing(id), "cancelListing")).gas);

    gas["burn (retire + certificate NFT)"].push((await send(token.connect(buyer).burn(ONE), "burn")).gas);
  }

  // ---------- 2. Marketplace workload ----------
  phase = "workload";
  for (const t of traders) {
    await send(token.mint(t.address, ethers.parseEther("10000"), "workload"), "setup mint");
    await send(token.connect(t).approve(marketAddr, ethers.MaxUint256), "setup approve");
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
      await send(market.connect(trader).listTokens(qty, price), `order ${i + 1} sell`);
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
        const r = await send(market.connect(trader).buyTokens(l.id, take, { value: (take * l.price) / ONE }), `order ${i + 1} buy (listing ${l.id})`);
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
  phase = "attacks";
  const attempts = { exhaustedListing: 0, reanchorSamePeriod: 0, burnBeyondBalance: 0, overfillListing: 0 };
  const rejected = { ...attempts };
  const exhausted = book.filter((l) => l.remaining === 0n).slice(0, 3);
  for (const l of exhausted) {
    const t = traders.find((x) => x.address !== l.seller);
    attempts.exhaustedListing++;
    if (await reverts(market.connect(t).buyTokens(l.id, ONE, { value: l.price }), `buy from exhausted listing ${l.id}`)) rejected.exhaustedListing++;
  }
  for (let i = 0; i < 3; i++) {
    attempts.reanchorSamePeriod++;
    if (await reverts(audit.anchorAudit(ethers.id(`bench-company-${i}`), 202601 + (i % 12), ethers.sha256(ethers.toUtf8Bytes(`dup-${i}`)), 1), `re-anchor bench-company-${i}`)) rejected.reanchorSamePeriod++;
  }
  for (let i = 0; i < 3; i++) {
    const t = traders[i % traders.length];
    const bal = await token.balanceOf(t.address);
    attempts.burnBeyondBalance++;
    if (await reverts(token.connect(t).burn(bal + 1n), `burn balance+1 from ${t.address}`)) rejected.burnBeyondBalance++;
  }
  const open = book.filter((l) => l.remaining > 0n).slice(0, 3);
  for (const l of open) {
    const t = traders.find((x) => x.address !== l.seller);
    attempts.overfillListing++;
    if (await reverts(market.connect(t).buyTokens(l.id, l.remaining + 1n, { value: ((l.remaining + 1n) * l.price) / ONE + 1n }), `overfill listing ${l.id}`)) rejected.overfillListing++;
  }

  // Return leftover test ETH from throwaway wallets to the deployer
  if (live) {
    phase = "sweep";
    for (const t of traders) {
      if (!t.signingKey) continue; // only throwaway wallets created by this script
      const bal = await ethers.provider.getBalance(t.address);
      const fee = await ethers.provider.getFeeData();
      const cost = 21000n * (fee.maxFeePerGas ?? fee.gasPrice) * 2n;
      if (bal > cost) {
        try { await send(t.sendTransaction({ to: deployer.address, value: bal - cost, gasLimit: 21000n }), "return leftover ETH"); } catch (e) { console.log("sweep failed for", t.address, e.shortMessage || e.message); }
      }
    }
  }
  const endBalance = await ethers.provider.getBalance(deployer.address);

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
    rejectedAttempts: { attempts, rejected, details: attemptLog },
    contracts,
    deployer: deployer.address,
    deployerBalanceEth: { start: ethers.formatEther(startBalance), end: ethers.formatEther(endBalance) },
    explorer: network === "sepolia" ? "https://sepolia.etherscan.io" : null,
    transactionCount: txLog.length,
    txLogFile: `tx-log-${network}.csv`,
  };

  const dir = path.join(__dirname, "..", "benchmarks");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `results-${network}.json`);
  fs.writeFileSync(file, JSON.stringify(out, null, 2));
  const header = "phase,op,hash,block,from,gasUsed,gasPriceWei,confirmMs";
  const rows = txLog.map((t) => [t.phase, `"${t.op}"`, t.hash, t.block, t.from, t.gasUsed, t.gasPriceWei, t.confirmMs].join(","));
  fs.writeFileSync(path.join(dir, `tx-log-${network}.csv`), [header, ...rows].join("\n") + "\n");

  console.log("\nGas used per operation:");
  console.table(Object.fromEntries(Object.entries(gasStats).map(([k, s]) => [k, { n: s.n, mean: s.mean, sd: s.sd, min: s.min, max: s.max }])));
  console.log("Workload:", out.workload);
  console.log("Rejected attempts:", out.rejectedAttempts);
  console.log(`\nSaved ${path.relative(process.cwd(), file)}`);
}

main().catch((e) => {
  console.error(e);
  // Keep whatever was confirmed before the failure.
  try {
    const dir = path.join(__dirname, "..", "benchmarks");
    fs.mkdirSync(dir, { recursive: true });
    const rows = txLog.map((t) => [t.phase, `"${t.op}"`, t.hash, t.block, t.from, t.gasUsed, t.gasPriceWei, t.confirmMs].join(","));
    fs.writeFileSync(path.join(dir, `tx-log-${hre.network.name}-PARTIAL.csv`), ["phase,op,hash,block,from,gasUsed,gasPriceWei,confirmMs", ...rows].join("\n") + "\n");
    console.error(`Partial log: ${txLog.length} transactions saved`);
  } catch {}
  process.exitCode = 1;
});
