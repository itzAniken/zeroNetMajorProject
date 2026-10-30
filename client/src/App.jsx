import { useState, useEffect, createContext } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import DashboardPage from "./pages/DashboardPage";
import SubmitCarbonPage from "./pages/SubmitCarbonPage";
import MarketplacePage from "./pages/MarketplacePage";
import BurnPage from "./pages/BurnPage";
import AdminPage from "./pages/AdminPage";
import { useWallet } from "./hooks/useWallet";

export const AuthContext = createContext(null);
export const WalletContext = createContext(null);

function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [darkMode, setDarkMode] = useState(true);
  const wallet = useWallet();

  // Load auth from localStorage
  useEffect(() => {
    const savedToken = localStorage.getItem("zeronet_token");
    const savedUser = localStorage.getItem("zeronet_user");
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }
  }, []);

  // Dark mode class toggle
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const login = (userData, jwtToken) => {
    setUser(userData);
    setToken(jwtToken);
    localStorage.setItem("zeronet_token", jwtToken);
    localStorage.setItem("zeronet_user", JSON.stringify(userData));
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem("zeronet_token");
    localStorage.removeItem("zeronet_user");
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      <WalletContext.Provider value={wallet}>
        <div className="min-h-screen flex flex-col">
          <Navbar darkMode={darkMode} setDarkMode={setDarkMode} />
          <main className="flex-1">
            <Routes>
              <Route
                path="/login"
                element={user ? <Navigate to="/dashboard" /> : <LoginPage />}
              />
              <Route
                path="/register"
                element={user ? <Navigate to="/dashboard" /> : <RegisterPage />}
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/submit"
                element={
                  <ProtectedRoute>
                    <SubmitCarbonPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/marketplace"
                element={
                  <ProtectedRoute>
                    <MarketplacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/burn"
                element={
                  <ProtectedRoute>
                    <BurnPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute adminOnly>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to={user ? "/dashboard" : "/login"} />} />
            </Routes>
          </main>
          <Toaster
            position="bottom-right"
            toastOptions={{
              className: "!bg-dark-800 !text-white !border !border-dark-700",
              duration: 4000,
            }}
          />
        </div>
      </WalletContext.Provider>
    </AuthContext.Provider>
  );
}

export default App;
