import { useState, useContext } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthContext, WalletContext } from "../App";
import api from "../services/api";
import toast from "react-hot-toast";
import { FaLeaf, FaWallet } from "react-icons/fa";

function RegisterPage() {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "", sector: "energy" });
  const [loading, setLoading] = useState(false);
  const { login } = useContext(AuthContext);
  const { account, connectWallet } = useContext(WalletContext);
  const navigate = useNavigate();

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      return toast.error("Passwords don't match");
    }
    if (form.password.length < 6) {
      return toast.error("Password must be at least 6 characters");
    }

    setLoading(true);
    try {
      const { data } = await api.post("/auth/register", {
        name: form.name,
        email: form.email,
        password: form.password,
        walletAddress: account || "",
        sector: form.sector,
      });
      login(data.user, data.token);
      toast.success("Account created successfully!");
      navigate("/dashboard");
    } catch (err) {
      toast.error(err.response?.data?.error || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-80 h-80 bg-primary-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl" />
      </div>

      <div className="card-glass w-full max-w-md p-8 relative animate-fade-in">
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-primary-400 to-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-primary-500/25">
            <FaLeaf className="text-white text-2xl" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Create Account</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-1">Join the carbon credit revolution</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Full Name</label>
            <input type="text" value={form.name} onChange={update("name")} className="input-field" placeholder="John Doe" required id="register-name" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Email Address</label>
            <input type="email" value={form.email} onChange={update("email")} className="input-field" placeholder="you@example.com" required id="register-email" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Password</label>
            <input type="password" value={form.password} onChange={update("password")} className="input-field" placeholder="Min 6 characters" required id="register-password" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Confirm Password</label>
            <input type="password" value={form.confirmPassword} onChange={update("confirmPassword")} className="input-field" placeholder="••••••••" required id="register-confirm-password" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Primary Sector</label>
            <select value={form.sector} onChange={update("sector")} className="input-field" id="register-sector">
              <option value="energy">Energy</option>
              <option value="technology">Technology</option>
              <option value="agriculture">Agriculture</option>
            </select>
          </div>

          {/* Wallet Connection */}
          <div className="p-4 rounded-xl bg-gray-50 dark:bg-dark-900 border border-gray-200 dark:border-dark-700">
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              <FaWallet className="inline mr-1" /> Connect Wallet (Optional)
            </p>
            {account ? (
              <p className="text-sm text-primary-600 dark:text-primary-400 font-mono">
                ✓ {account.slice(0, 10)}...{account.slice(-8)}
              </p>
            ) : (
              <button type="button" onClick={connectWallet} className="text-sm text-primary-600 dark:text-primary-400 hover:underline">
                Connect MetaMask →
              </button>
            )}
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full" id="register-submit">
            {loading ? "Creating Account..." : "Create Account"}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 dark:text-gray-400 mt-6">
          Already have an account?{" "}
          <Link to="/login" className="text-primary-600 dark:text-primary-400 font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default RegisterPage;
