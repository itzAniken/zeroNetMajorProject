const { expect } = require("chai");
const { ethers } = require("hardhat");

const ONE = ethers.parseEther("1");

async function deploy() {
  const [owner, seller, buyer, other] = await ethers.getSigners();
  const token = await (await ethers.getContractFactory("DioxideToken")).deploy();
  const market = await (await ethers.getContractFactory("Marketplace")).deploy(await token.getAddress(), owner.address);
  const audit = await (await ethers.getContractFactory("AuditRegistry")).deploy();
  const nft = await (await ethers.getContractFactory("CarbonCertificateNFT")).deploy();
  await token.setCertificateNFT(await nft.getAddress());
  await nft.setDioxideToken(await token.getAddress());
  return { owner, seller, buyer, other, token, market, audit, nft };
}

describe("AuditRegistry", function () {
  const company = ethers.id("company-1");
  const hash = "0x" + "ab".repeat(32);

  it("anchors a verified audit and verifies the report hash", async function () {
    const { audit, owner } = await deploy();
    await expect(audit.anchorAudit(company, 202611, hash, 275116))
      .to.emit(audit, "AuditAnchored").withArgs(company, 202611, hash, 275116, owner.address);
    expect(await audit.verifyReport(company, 202611, hash)).to.equal(true);
    expect(await audit.verifyReport(company, 202611, "0x" + "cd".repeat(32))).to.equal(false);
  });

  it("rejects a second anchor for the same company and month", async function () {
    const { audit } = await deploy();
    await audit.anchorAudit(company, 202611, hash, 1);
    await expect(audit.anchorAudit(company, 202611, hash, 1)).to.be.revertedWith("Period already anchored");
  });

  it("only lets auditors anchor and validates the period", async function () {
    const { audit, other } = await deploy();
    await expect(audit.connect(other).anchorAudit(company, 202611, hash, 1)).to.be.revertedWith("Not an auditor");
    await audit.setAuditor(other.address, true);
    await expect(audit.connect(other).anchorAudit(company, 202613, hash, 1)).to.be.revertedWith("Invalid period");
    await audit.connect(other).anchorAudit(company, 202612, hash, 1);
  });
});

describe("Marketplace", function () {
  async function listed() {
    const ctx = await deploy();
    const { token, market, seller } = ctx;
    await token.mint(seller.address, ethers.parseEther("10"), "test");
    await token.connect(seller).approve(await market.getAddress(), ethers.parseEther("10"));
    await market.connect(seller).listTokens(ethers.parseEther("10"), ethers.parseEther("0.01")); // 0.01 ETH per token
    return ctx;
  }

  it("supports partial fills and closes the listing when empty", async function () {
    const { market, token, buyer } = await listed();
    await market.connect(buyer).buyTokens(0, ethers.parseEther("4"), { value: ethers.parseEther("0.04") });
    expect(await token.balanceOf(buyer.address)).to.equal(ethers.parseEther("4"));
    let l = await market.listings(0);
    expect(l.amount).to.equal(ethers.parseEther("6"));
    expect(l.active).to.equal(true);
    await market.connect(buyer).buyTokens(0, ethers.parseEther("6"), { value: ethers.parseEther("0.06") });
    l = await market.listings(0);
    expect(l.amount).to.equal(0n);
    expect(l.active).to.equal(false);
    await expect(market.connect(buyer).buyTokens(0, 1n, { value: ONE })).to.be.revertedWith("Listing not active");
  });

  it("pays 90% to the seller and 10% royalty to the issuer account", async function () {
    const { market, owner, seller, buyer } = await listed();
    const price = ethers.parseEther("0.05");
    await expect(
      market.connect(buyer).buyTokens(0, ethers.parseEther("5"), { value: price })
    ).to.changeEtherBalances([seller, owner, buyer], [ethers.parseEther("0.045"), ethers.parseEther("0.005"), -price]);
  });

  it("refunds overpayment and rejects overfills", async function () {
    const { market, buyer } = await listed();
    await expect(market.connect(buyer).buyTokens(0, ethers.parseEther("11"), { value: ONE })).to.be.revertedWith("Invalid amount");
    await expect(
      market.connect(buyer).buyTokens(0, ethers.parseEther("1"), { value: ONE })
    ).to.changeEtherBalance(buyer, -ethers.parseEther("0.01"));
  });

  it("returns only the remaining tokens on cancel", async function () {
    const { market, token, seller, buyer } = await listed();
    await market.connect(buyer).buyTokens(0, ethers.parseEther("3"), { value: ethers.parseEther("0.03") });
    await market.connect(seller).cancelListing(0);
    expect(await token.balanceOf(seller.address)).to.equal(ethers.parseEther("7"));
  });

  it("caps the royalty and restricts who can change it", async function () {
    const { market, other } = await listed();
    await expect(market.connect(other).setRoyalty(other.address, 500)).to.be.reverted;
    await expect(market.setRoyalty(other.address, 2001)).to.be.revertedWith("Royalty too high");
  });
});
