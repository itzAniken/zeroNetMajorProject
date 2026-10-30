# 🚀 ZeroNet — Railway Deployment Guide

This guide walks through deploying the ZeroNet Carbon Credit Trading platform on [Railway](https://railway.com).

---

## 🏗️ Architecture on Railway

In Railway, the project runs as a single **Project Canvas** with 3 services:

```mermaid
graph LR
    User[Users / MetaMask] -->|Web Traffic| Client[Frontend: client]
    Client -->|API Requests| Server[Backend: server]
    Server -->|Internal Connection| Mongo[(Database: MongoDB)]
    Server -.->|Proof Storage| Volume[Railway Volume: /uploads]
    User -.->|Web3 Tx| Sepolia((Sepolia Testnet))
    Server -.->|Admin Minting| Sepolia
```

---

## Step 1: Push Project to GitHub

Railway continuously deploys from GitHub repositories.

1. Open PowerShell / Command Prompt in this folder:
   ```bash
   cd c:\Users\LENOVO\OneDrive\Desktop\zeronetMajorProject
   git init
   git add .
   git commit -m "feat: setup docker & railway configurations"
   ```
2. Create a new repository on [GitHub](https://github.com/new).
3. Push your repository:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
   git branch -M main
   git push -u origin main
   ```

---

## Step 2: Create a Project & Add MongoDB on Railway

1. Sign in to [Railway](https://railway.com).
2. Click **"New Project"** -> Select **"Provision MongoDB"**.
3. Railway will automatically create a managed MongoDB database with persistent storage.
4. Note the database connection variable: Railway automatically creates `MONGO_URL`.

---

## Step 3: Deploy Backend Service (`server`)

1. In the same project canvas, click **"+ Create"** (or **Add Service**) -> **"GitHub Repo"**.
2. Select your repository.
3. Open the newly created service's **Settings**:
   - **Service Name**: Change to `server` (or `backend`).
   - **Root Directory**: Set to `/server`.
4. Open the **Variables** tab and add:
   | Variable | Value | Description |
   |---|---|---|
   | `MONGO_URI` | `${{MongoDB.MONGO_URL}}` | Connects directly to the MongoDB service |
   | `JWT_SECRET` | *(Any long secure random string)* | Used to sign auth tokens |
   | `DEPLOYER_PRIVATE_KEY` | *(Your MetaMask private key)* | For automated token minting |
   | `SEPOLIA_RPC_URL` | `https://sepolia.infura.io/v3/YOUR_INFURA_KEY` | Sepolia provider URL |
   | `DIOXIDE_TOKEN_ADDRESS` | *(Sepolia contract address)* | Deployed ERC-20 address |
   | `MARKETPLACE_ADDRESS` | *(Sepolia contract address)* | Deployed Marketplace address |
   | `CARBON_CERTIFICATE_NFT_ADDRESS` | *(Sepolia contract address)* | Deployed Certificate NFT address |
5. Add a **Persistent Volume** (for carbon proof file uploads):
   - Go to **Volumes** tab -> Click **"Add Volume"**.
   - Set **Mount Path** to: `/app/uploads` (or `uploads`).
6. Generate Public Domain:
   - Go to **Settings** -> **Networking** -> Click **"Generate Domain"**.
   - Copy the generated domain (e.g., `https://server-production-xxxx.up.railway.app`).

---

## Step 4: Deploy Frontend Service (`client`)

1. In the same project canvas, click **"+ Create"** -> **"GitHub Repo"** -> Select your repository again.
2. Open the service **Settings**:
   - **Service Name**: Change to `client` (or `frontend`).
   - **Root Directory**: Set to `/client`.
   - **Build Command**: `npm run build`
   - **Start Command**: `npx serve -s dist -l $PORT`
3. Open the **Variables** tab and add:
   | Variable | Value |
   |---|---|
   | `VITE_API_URL` | `https://server-production-xxxx.up.railway.app` *(Backend domain from Step 3)* |
4. Generate Public Domain:
   - Go to **Settings** -> **Networking** -> Click **"Generate Domain"**.
   - Copy the URL (e.g., `https://client-production-xxxx.up.railway.app`).

---

## Step 5: Smart Contracts (Sepolia Testnet)

For production / cloud deployment on Railway, users connect via MetaMask on their own devices. Replace local addresses with Sepolia addresses:

1. In your local terminal, deploy contracts to Sepolia:
   ```bash
   cd blockchain
   npx hardhat run scripts/deploy.js --network sepolia
   ```
2. Update the contract addresses in:
   - `client/src/hooks/contractAddresses.js` (commit and push to GitHub)
   - Railway Backend **Variables** (`DIOXIDE_TOKEN_ADDRESS`, `MARKETPLACE_ADDRESS`, etc.)

---

## Verification Checklist

- [ ] MongoDB service shows **Active**.
- [ ] Backend health check responds: `https://your-backend.up.railway.app/api/health` -> `{"status":"ok"}`.
- [ ] Frontend loads: `https://your-frontend.up.railway.app`.
- [ ] Users can register, log in, connect MetaMask on Sepolia, and upload proofs.
