# 🚀 ZeroNet — Vercel & Render Deployment Guide

This guide covers deploying the **ZeroNet Frontend on Vercel** and the **Backend on Render (via Docker)**.

---

## 🏗️ Architecture

```mermaid
graph LR
    User[Users / MetaMask] -->|Web Traffic| Vercel[Frontend on Vercel<br/>zero-net.vercel.app]
    Vercel -->|API Requests| Render[Backend on Render<br/>Docker Web Service]
    Render -->|Database| Atlas[(MongoDB Atlas Free M0)]
    User -.->|Web3 Tx| Sepolia((Sepolia Testnet))
    Render -.->|Admin Minting| Sepolia
```

---

## Step 1: Commit and Push Code to GitHub

Your repository has been configured with:
- `client/vercel.json` for React Router SPA rewrites.
- `render.yaml` for 1-click Docker deployment on Render.
- `server/Dockerfile` updated to bind to `0.0.0.0`.
- `client/src/services/api.js` updated to dynamically route to your Render backend via `VITE_API_URL`.

Run in your terminal:
```bash
git add .
git commit -m "Configure Vercel frontend and Render Docker backend"
git push -u origin main
```
*(If pushing to an existing repo with different history, you can use `git push -u origin main --force`)*

---

## Step 2: Deploy Backend on Render (via Docker)

### Option A: 1-Click Blueprint (Recommended)
1. Go to [render.com](https://render.com) and log in.
2. Click **New +** → **Blueprint**.
3. Select your repository (`itzAniken/zeroNet`).
4. Render automatically reads `render.yaml` and prepares the `zeronet-server` Docker service.
5. Enter your `MONGO_URI` (from MongoDB Atlas) and Sepolia variables when prompted.
6. Click **Apply**.

### Option B: Manual Web Service
1. Click **New +** → **Web Service** → Select your repository.
2. Configure settings:
   - **Name**: `zeronet-server`
   - **Language / Runtime**: **Docker**
   - **Dockerfile Path**: `./server/Dockerfile`
   - **Docker Build Context**: `./server`
   - **Instance Type**: **Free**
3. In **Environment Variables**, add:
   - `MONGO_URI`: Your MongoDB Atlas connection string
   - `JWT_SECRET`: Any secure random secret
   - `DEPLOYER_PRIVATE_KEY`: Your wallet private key
   - `SEPOLIA_RPC_URL`: `https://sepolia.infura.io/v3/YOUR_INFURA_KEY`
   - `DIOXIDE_TOKEN_ADDRESS`, `MARKETPLACE_ADDRESS`, `CARBON_CERTIFICATE_NFT_ADDRESS`
4. Click **Create Web Service**.
5. Once built, copy your Render URL (e.g. `https://zeronet-server.onrender.com`).

---

## Step 3: Link Vercel Frontend to Render Backend

1. Your Vercel project **`zero-net`** has already been configured to build from the `client/` directory with Vite.
2. Add your Render backend URL to Vercel:
   - Go to [vercel.com](https://vercel.com) → Open project **zero-net** → **Settings** → **Environment Variables**.
   - Add:
     - **Key**: `VITE_API_URL`
     - **Value**: `https://zeronet-server.onrender.com` *(your Render URL without trailing slash)*
     - **Environments**: Production, Preview, Development
3. Trigger a redeploy:
   - Go to **Deployments** tab → Click **...** on the latest deployment → **Redeploy**.
   - Or simply push any commit to your `main` branch.

---

## Verification Checklist

- [ ] Backend health endpoint works: `https://zeronet-server.onrender.com/api/health` returns `{"status":"ok"}`.
- [ ] Vercel frontend loads: `https://zero-net-theta.vercel.app` (or your assigned Vercel URL).
- [ ] Page refreshes on subroutes (e.g. `/marketplace`, `/dashboard`) do not 404 (handled by `client/vercel.json`).
- [ ] Registration and login flow successfully communicate from Vercel to Render.
