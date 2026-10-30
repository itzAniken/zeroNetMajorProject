# 🌱 ZeroNet — Carbon Credit Trading Platform

A full-stack MERN + Ethereum blockchain application for earning, trading, and retiring carbon credits as blockchain tokens.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS 3 |
| Backend | Node.js + Express + MongoDB (Mongoose) |
| Blockchain | Solidity 0.8.24 + Hardhat + Ethers.js v6 |
| Auth | JWT (JSON Web Tokens) |
| Wallet | MetaMask (EIP-1193) |

## Smart Contracts

| Contract | Purpose |
|----------|---------|
| **DioxideToken** (ERC-20) | DIOXIDE token — mint on approval, burn to offset |
| **Marketplace** | List/buy/cancel token listings for ETH |
| **CarbonCertificateNFT** (ERC-721) | NFT certificate minted on token burn |

## Prerequisites

- **Node.js** v18+
- **MongoDB** running locally or via Atlas
- **MetaMask** browser extension
- **Sepolia testnet ETH** (from a faucet)

## 🐳 Docker Deployment (Recommended)

Deploy the entire stack (MongoDB, Express API, React + Nginx frontend, and Hardhat node) in one command:

```bash
# 1. Start Docker Desktop (if not already running)

# 2. Build and start all containers
docker compose up -d --build

# 3. Check running status
docker compose ps
```

- **Frontend:** http://localhost:5173 (and http://localhost)
- **Backend API:** http://localhost:5000 (`/api/health`)
- **MongoDB:** `localhost:27017`
- **Hardhat Blockchain Node:** `http://localhost:8545`

To view logs:
```bash
docker compose logs -f
```

To stop all services:
```bash
docker compose down
```

---

## Setup Instructions (Manual / Local Development)

### 1. Clone and Install

```bash
cd zeronetMajorProject

# Install all dependencies
npm run install-all
```

### 2. Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
cp .env.example .env
```

```env
MONGO_URI=mongodb://localhost:27017/zeronet
JWT_SECRET=your_secret_here
DEPLOYER_PRIVATE_KEY=your_metamask_private_key
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_KEY
```

### 3. Deploy Smart Contracts

**Option A: Local Hardhat Network (recommended for dev)**

```bash
# Terminal 1: Start local blockchain
cd blockchain
npx hardhat node

# Terminal 2: Deploy contracts
cd blockchain
npx hardhat run scripts/deploy.js --network localhost
```

**Option B: Sepolia Testnet**

```bash
cd blockchain
npx hardhat run scripts/deploy.js --network sepolia
```

After deployment, copy the printed contract addresses to:
- `.env` file (for server reference)
- `client/src/hooks/contractAddresses.js` (for frontend)

### 4. Run the Application

```bash
# From project root — runs both server and client
npm run dev
```

- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000

### 5. MetaMask Setup

1. Open MetaMask → Add Network
2. For local: RPC = `http://127.0.0.1:8545`, Chain ID = `31337`
3. Import a Hardhat test account private key
4. Connect wallet in the app

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Get current user |
| POST | `/api/submissions` | Submit carbon proof (multipart) |
| GET | `/api/submissions` | List submissions |
| PATCH | `/api/submissions/:id/review` | Admin approve/reject |
| GET | `/api/transactions` | User's transaction history |
| POST | `/api/transactions` | Record transaction |
| GET | `/api/transactions/stats` | Aggregated stats |
| GET | `/api/users/me` | Get profile |

## Project Structure

```
zeronetMajorProject/
├── blockchain/
│   ├── contracts/
│   │   ├── DioxideToken.sol
│   │   ├── Marketplace.sol
│   │   └── CarbonCertificateNFT.sol
│   ├── scripts/deploy.js
│   └── hardhat.config.js
├── server/
│   ├── models/ (User, Submission, Transaction)
│   ├── routes/ (auth, submissions, transactions, users)
│   ├── middleware/auth.js
│   └── server.js
├── client/
│   ├── src/
│   │   ├── pages/ (7 pages)
│   │   ├── components/ (Navbar, ProtectedRoute)
│   │   ├── hooks/ (useWallet, useContracts)
│   │   ├── services/api.js
│   │   └── abis/ (contract ABIs)
│   └── tailwind.config.js
└── package.json
```

## Features

- ✅ JWT Authentication (Register/Login)
- ✅ MetaMask Wallet Integration
- ✅ Carbon Proof Submission with File Upload
- ✅ Admin Review Dashboard (Approve/Reject)
- ✅ On-chain Token Minting (ERC-20)
- ✅ Marketplace (List/Buy/Cancel)
- ✅ Token Burning + NFT Certificate (ERC-721)
- ✅ Dashboard with Charts (Chart.js)
- ✅ Dark Mode UI
- ✅ Responsive Design

## License

MIT
