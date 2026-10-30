import { useState, useEffect, useContext } from "react";
import { WalletContext, AuthContext } from "../App";
import { useContracts } from "../hooks/useContracts";
import { ethers } from "ethers";
import api from "../services/api";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ArcElement,
} from "chart.js";
import { Doughnut, Bar } from "react-chartjs-2";
import { FaCoins, FaFire, FaExchangeAlt, FaLeaf, FaArrowUp, FaArrowDown } from "react-icons/fa";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ArcElement
);

function DashboardPage() {
  const { user } = useContext(AuthContext);
  const { account, signer } = useContext(WalletContext);
  const contracts = useContracts(signer);

  const [tokenBalance, setTokenBalance] = useState("0");
  const [totalSupply, setTotalSupply] = useState("0");
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [account, contracts]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      // Load token balance from blockchain
      if (contracts?.dioxideToken && account) {
        const balance = await contracts.dioxideToken.balanceOf(account);
        setTokenBalance(ethers.formatEther(balance));
        const supply = await contracts.dioxideToken.totalSupply();
        setTotalSupply(ethers.formatEther(supply));
      }

      // Load transactions from API
      const [txRes, statsRes] = await Promise.all([
        api.get("/transactions?limit=10"),
        api.get("/transactions/stats"),
      ]);
      setTransactions(txRes.data);
      setStats(statsRes.data);
    } catch (err) {
      console.error("Dashboard load error:", err);
    } finally {
      setLoading(false);
    }
  };

  const doughnutData = {
    labels: ["Minted", "Bought", "Sold", "Burned"],
    datasets: [
      {
        data: stats
          ? [stats.minted.total, stats.bought.total, stats.sold.total, stats.burned.total]
          : [0, 0, 0, 0],
        backgroundColor: [
          "rgba(16, 185, 129, 0.8)",
          "rgba(59, 130, 246, 0.8)",
          "rgba(245, 158, 11, 0.8)",
          "rgba(239, 68, 68, 0.8)",
        ],
        borderColor: [
          "rgba(16, 185, 129, 1)",
          "rgba(59, 130, 246, 1)",
          "rgba(245, 158, 11, 1)",
          "rgba(239, 68, 68, 1)",
        ],
        borderWidth: 2,
      },
    ],
  };

  const barData = {
    labels: ["Minted", "Bought", "Sold", "Burned"],
    datasets: [
      {
        label: "Transaction Count",
        data: stats
          ? [stats.minted.count, stats.bought.count, stats.sold.count, stats.burned.count]
          : [0, 0, 0, 0],
        backgroundColor: [
          "rgba(16, 185, 129, 0.6)",
          "rgba(59, 130, 246, 0.6)",
          "rgba(245, 158, 11, 0.6)",
          "rgba(239, 68, 68, 0.6)",
        ],
        borderRadius: 8,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        labels: {
          color: "#94a3b8",
          font: { family: "Inter", size: 12 },
        },
      },
    },
  };

  const typeIcon = (type) => {
    switch (type) {
      case "mint": return <FaLeaf className="text-primary-500" />;
      case "buy": return <FaArrowDown className="text-blue-500" />;
      case "sell": return <FaArrowUp className="text-yellow-500" />;
      case "burn": return <FaFire className="text-red-500" />;
      default: return <FaExchangeAlt />;
    }
  };

  const typeBadge = (type) => {
    const classes = {
      mint: "badge-green",
      buy: "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400",
      sell: "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400",
      burn: "badge-red",
    };
    return `badge ${classes[type] || ""}`;
  };

  if (loading) {
    return (
      <div className="page-container flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-primary-500/30 border-t-primary-500 rounded-full animate-spin mx-auto" />
          <p className="mt-4 text-gray-500 dark:text-gray-400">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container space-y-8 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Welcome back, <span className="gradient-text">{user?.name}</span>
        </h1>
        <p className="text-gray-500 dark:text-gray-400 mt-1">
          Here's your carbon credit overview
        </p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="card p-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Token Balance</span>
            <div className="w-10 h-10 bg-primary-100 dark:bg-primary-900/30 rounded-xl flex items-center justify-center">
              <FaCoins className="text-primary-600 dark:text-primary-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white font-mono">
            {parseFloat(tokenBalance).toLocaleString()} <span className="text-sm font-medium text-gray-400">DIO</span>
          </p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Earned</span>
            <div className="w-10 h-10 bg-emerald-100 dark:bg-emerald-900/30 rounded-xl flex items-center justify-center">
              <FaLeaf className="text-emerald-600 dark:text-emerald-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white font-mono">
            {stats?.minted.total || 0} <span className="text-sm font-medium text-gray-400">DIO</span>
          </p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Burned</span>
            <div className="w-10 h-10 bg-red-100 dark:bg-red-900/30 rounded-xl flex items-center justify-center">
              <FaFire className="text-red-600 dark:text-red-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white font-mono">
            {stats?.burned.total || 0} <span className="text-sm font-medium text-gray-400">DIO</span>
          </p>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">Total Supply</span>
            <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900/30 rounded-xl flex items-center justify-center">
              <FaExchangeAlt className="text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white font-mono">
            {parseFloat(totalSupply).toLocaleString()} <span className="text-sm font-medium text-gray-400">DIO</span>
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Token Distribution</h2>
          <div className="h-64">
            <Doughnut data={doughnutData} options={chartOptions} />
          </div>
        </div>
        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Transaction Activity</h2>
          <div className="h-64">
            <Bar data={barData} options={{ ...chartOptions, scales: { y: { ticks: { color: "#94a3b8" } }, x: { ticks: { color: "#94a3b8" } } } }} />
          </div>
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="card overflow-hidden">
        <div className="p-6 border-b border-gray-200 dark:border-dark-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Recent Transactions</h2>
        </div>
        {transactions.length === 0 ? (
          <div className="p-12 text-center text-gray-500 dark:text-gray-400">
            <FaExchangeAlt className="text-4xl mx-auto mb-3 opacity-30" />
            <p>No transactions yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-dark-700">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Type</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Amount</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Description</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-dark-700">
                {transactions.map((tx) => (
                  <tr key={tx._id} className="hover:bg-gray-50 dark:hover:bg-dark-800/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {typeIcon(tx.type)}
                        <span className={typeBadge(tx.type)}>{tx.type}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-medium text-gray-900 dark:text-white">
                      {tx.amount} DIO
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 max-w-[200px] truncate">
                      {tx.description || "—"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default DashboardPage;
