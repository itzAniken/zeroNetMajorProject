FROM node:20-alpine

WORKDIR /app

# Install hardhat and contract dependencies
COPY package*.json ./
RUN npm install

# Copy contracts and configuration
COPY . .

EXPOSE 8545

# Run Hardhat local node listening on all interfaces
CMD ["npx", "hardhat", "node", "--hostname", "0.0.0.0"]
