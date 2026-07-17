import { useState, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, Mail, Lock, Eye, EyeOff, Loader2, Target } from "lucide-react";
import type { LanguagePack, AuthUser } from "../types";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuth: (user: AuthUser) => void;
  msgs: LanguagePack;
}

export default function AuthModal({ isOpen, onClose, onAuth, msgs }: AuthModalProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }

    if (password.length < 4) {
      setError("Password must be at least 4 characters");
      return;
    }

    setLoading(true);

    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/signup";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || (isLogin ? "Invalid credentials" : "Registration failed"));
      }

      const data = await res.json();
      const user: AuthUser = {
        email: data.user?.email || email.trim().toLowerCase(),
        token: data.token,
      };

      localStorage.setItem("arasub_user", JSON.stringify(user));
      onAuth(user);
      onClose();
    } catch (err) {
      // Fallback to local auth if server is unavailable
      if (err instanceof TypeError && err.message === "Failed to fetch") {
        // Offline mode: simulate auth
        const stored = localStorage.getItem("arasub_users");
        const users: Record<string, string> = stored ? JSON.parse(stored) : {};

        if (isLogin) {
          const pwHash = btoa(password);
          if (users[email.trim().toLowerCase()] !== pwHash) {
            setError("Invalid email or password");
            setLoading(false);
            return;
          }
        } else {
          if (users[email.trim().toLowerCase()]) {
            setError("An account with this email already exists");
            setLoading(false);
            return;
          }
          users[email.trim().toLowerCase()] = btoa(password);
          localStorage.setItem("arasub_users", JSON.stringify(users));
        }

        const user: AuthUser = {
          email: email.trim().toLowerCase(),
          token: btoa(`${email}:${password}`),
        };

        localStorage.setItem("arasub_user", JSON.stringify(user));
        onAuth(user);
        onClose();
      } else {
        setError(err instanceof Error ? err.message : "Authentication failed");
      }
    } finally {
      setLoading(false);
    }
  };

  const toggleMode = () => {
    setIsLogin(!isLogin);
    setError(null);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="relative w-full max-w-md bg-[#1a1a2e] border border-[#2a2a4a] rounded-3xl p-8 shadow-2xl"
          >
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-white rounded-xl hover:bg-white/5 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="text-center mb-8">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-[#0078D7] to-[#005a9e] flex items-center justify-center shadow-lg">
                <Target className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-black font-display text-white">
                {isLogin ? msgs.loginTitle : msgs.registerTitle}
              </h2>
              <p className="text-sm text-gray-400 mt-1">
                {isLogin ? "Sign in to continue practicing" : "Create an account to track your progress"}
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1.5 uppercase tracking-wider">
                  {msgs.email}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#0f0f1f] border border-[#2a2a4a] text-white text-sm pl-10 pr-4 py-3.5 rounded-xl focus:outline-none focus:border-[#0078D7] focus:ring-1 focus:ring-[#0078D7]/30 font-medium transition"
                    autoComplete="email"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 mb-1.5 uppercase tracking-wider">
                  {msgs.password}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-[#0f0f1f] border border-[#2a2a4a] text-white text-sm pl-10 pr-10 py-3.5 rounded-xl focus:outline-none focus:border-[#0078D7] focus:ring-1 focus:ring-[#0078D7]/30 font-medium transition"
                    autoComplete={isLogin ? "current-password" : "new-password"}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 transition cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-red-400 text-xs font-medium bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2"
                >
                  {error}
                </motion.p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 bg-gradient-to-r from-[#0078D7] to-[#005a9e] hover:from-[#0088e8] hover:to-[#0068b8] text-white font-black text-sm rounded-xl transition active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 uppercase tracking-wider"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  isLogin ? msgs.login : msgs.register
                )}
              </button>
            </form>

            {/* Toggle mode */}
            <div className="mt-6 text-center">
              <p className="text-sm text-gray-400">
                {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
                <button
                  onClick={toggleMode}
                  className="text-[#0078D7] hover:text-[#0088e8] font-bold cursor-pointer transition"
                >
                  {isLogin ? msgs.register : msgs.login}
                </button>
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
