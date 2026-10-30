import { useContext } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthContext, WalletContext } from "../App";
import { HiOutlineSun, HiOutlineMoon, HiOutlineMenu, HiOutlineX } from "react-icons/hi";
import { FaLeaf, FaWallet } from "react-icons/fa";
import { useState } from "react";

function Navbar({ darkMode, setDarkMode }) {
  const { user, logout } = useContext(AuthContext);
  const { account, connectWallet, isConnecting } = useContext(WalletContext);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { to: "/dashboard", label: "Dashboard" },
    { to: "/submit", label: "Submit" },
    { to: "/marketplace", label: "Marketplace" },
    { to: "/burn", label: "Burn & NFT" },
  ];

  if (user?.role === "admin") {
    navLinks.push({ to: "/admin", label: "Admin" });
  }

  const isActive = (path) => location.pathname === path;

  const truncateAddress = (addr) =>
    addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : "";

  return (
    <nav className="sticky top-0 z-50 card-glass border-b border-gray-200/50 dark:border-dark-700/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2 group">
            <div className="w-9 h-9 bg-gradient-to-br from-primary-400 to-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-primary-500/25 group-hover:shadow-primary-500/40 transition-all">
              <FaLeaf className="text-white text-sm" />
            </div>
            <span className="text-xl font-bold gradient-text">ZeroNet</span>
          </Link>

          {/* Desktop Nav */}
          {user && (
            <div className="hidden md:flex items-center gap-1">
              {navLinks.map((link) => (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive(link.to)
                      ? "bg-primary-600/10 text-primary-600 dark:text-primary-400"
                      : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-dark-800"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
            </div>
          )}

          {/* Right side */}
          <div className="flex items-center gap-3">
            {/* Dark mode toggle */}
            <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-dark-800 transition-colors"
              id="dark-mode-toggle"
            >
              {darkMode ? <HiOutlineSun className="text-xl" /> : <HiOutlineMoon className="text-xl" />}
            </button>

            {/* Wallet */}
            {user && (
              <button
                onClick={connectWallet}
                disabled={isConnecting}
                className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  account
                    ? "bg-primary-600/10 text-primary-600 dark:text-primary-400 border border-primary-600/20"
                    : "bg-gray-100 dark:bg-dark-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-dark-700"
                }`}
                id="wallet-connect-btn"
              >
                <FaWallet className="text-xs" />
                {isConnecting
                  ? "Connecting..."
                  : account
                  ? truncateAddress(account)
                  : "Connect Wallet"}
              </button>
            )}

            {/* User menu */}
            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:block text-right">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{user.name}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{user.role}</p>
                </div>
                <button
                  onClick={logout}
                  className="px-3 py-1.5 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                  id="logout-btn"
                >
                  Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link to="/login" className="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors">
                  Login
                </Link>
                <Link to="/register" className="btn-primary text-sm !py-2">
                  Register
                </Link>
              </div>
            )}

            {/* Mobile menu button */}
            {user && (
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="md:hidden p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-dark-800"
                id="mobile-menu-btn"
              >
                {mobileOpen ? <HiOutlineX className="text-xl" /> : <HiOutlineMenu className="text-xl" />}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Nav */}
      {mobileOpen && user && (
        <div className="md:hidden border-t border-gray-200 dark:border-dark-700 pb-4 px-4 animate-fade-in">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className={`block px-4 py-3 rounded-lg text-sm font-medium ${
                isActive(link.to)
                  ? "bg-primary-600/10 text-primary-600"
                  : "text-gray-600 dark:text-gray-400"
              }`}
            >
              {link.label}
            </Link>
          ))}
          {!account && (
            <button
              onClick={() => { connectWallet(); setMobileOpen(false); }}
              className="w-full mt-2 px-4 py-3 rounded-lg text-sm font-medium bg-gray-100 dark:bg-dark-800 text-gray-600 dark:text-gray-400"
            >
              <FaWallet className="inline mr-2" /> Connect Wallet
            </button>
          )}
        </div>
      )}
    </nav>
  );
}

export default Navbar;
