import { useState, useContext } from "react";
import { AuthContext } from "../context/AuthContext";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Button, Field, Alert } from "../components/ui/primitives";
import { startGuestDemo } from "../api/authApi";

const API_BASE = import.meta.env.VITE_API_URL;

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { email, password });
      login(res.data, res.data.token);
      navigate("/dashboard");
    } catch (err) {
      setError(err.response?.data?.message || "Could not log in. Check your email and password, then try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // One-click demo: a guest session + a fresh Beginner universe, straight into
  // the Big Bang. No signup - the "Save your universe" prompt handles that later.
  const handleDemo = async () => {
    setError("");
    setIsLoading(true);
    try {
      const universe = await startGuestDemo(login);
      navigate(`/big-bang/${universe._id}`, { state: { universe } });
    } catch (err) {
      setError(err.response?.data?.message || "Could not start the demo. Try again in a moment.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-space text-star flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <h1 className="font-serif text-[40px] leading-tight text-star">Welcome back</h1>
        <p className="font-cond text-[16px] text-star-2 mt-1 mb-8">Log in to return to your universes.</p>

        {error && (
          <div className="mb-6">
            <Alert variant="critical">
              <p>{error}</p>
            </Alert>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? "Logging in…" : "Log in"}
          </Button>
        </form>

        <div className="mt-10 pt-6 border-t border-hair">
          <p className="font-cond text-[15px] text-star-2 mb-3">New here? Play the demo without an account, and save your universe whenever you like.</p>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={handleDemo} disabled={isLoading} className="flex-1">
              Play the demo
            </Button>
            <Button variant="ghost" onClick={() => navigate("/register")}>
              Make an account
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
