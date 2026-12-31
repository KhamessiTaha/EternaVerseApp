import { useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { Button, Field, Alert } from "../components/ui/primitives";

const API_BASE = import.meta.env.VITE_API_URL;

const Register = () => {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();

  // A three-step reading of the password's length, shown as a thin line.
  const passwordStrength = () => {
    const length = password.length;
    if (length === 0) return { strength: 0, label: "", color: "bg-hair-bright" };
    if (length < 6) return { strength: 33, label: "Too short", color: "bg-halpha", textColor: "text-halpha" };
    if (length < 10) return { strength: 66, label: "Fair", color: "bg-sodium", textColor: "text-sodium" };
    return { strength: 100, label: "Strong", color: "bg-oiii", textColor: "text-oiii" };
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      await axios.post(`${API_BASE}/auth/register`, { username, email, password });
      navigate("/login");
    } catch (err) {
      setError(err.response?.data?.message || "Could not make the account. Try a different name or email.");
    } finally {
      setIsLoading(false);
    }
  };

  const strength = passwordStrength();

  return (
    <div className="min-h-screen bg-space text-star flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <h1 className="font-serif text-[40px] leading-tight text-star">Make an account</h1>
        <p className="font-cond text-[16px] text-star-2 mt-1 mb-8">Your universes are kept under it, on any computer.</p>

        {error && (
          <div className="mb-6">
            <Alert variant="critical">
              <p>{error}</p>
            </Alert>
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-5">
          <Field
            label="Username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />

          <Field
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div>
            <Field
              label="Password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {password && (
              <div className="mt-2.5">
                <div className="flex justify-between font-cond text-[14px] mb-1.5">
                  <span className="text-star-3">Password strength</span>
                  <span className={strength.textColor}>{strength.label}</span>
                </div>
                <div className="h-px bg-hair-bright overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${strength.color}`}
                    style={{ width: `${strength.strength}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? "Making the account…" : "Make the account"}
          </Button>
        </form>

        <div className="mt-10 pt-6 border-t border-hair flex items-baseline justify-between gap-3">
          <p className="font-cond text-[15px] text-star-2">Already have one?</p>
          <Button variant="ghost" onClick={() => navigate("/login")}>
            Log in
          </Button>
        </div>
      </div>
    </div>
  );
};

export default Register;
