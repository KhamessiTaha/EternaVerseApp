// src/components/GuestBanner.jsx
//
// The demo's conversion path. While a guest session is active it shows an
// unobtrusive top banner; opening it reveals the "Save your universe" claim
// form, which upgrades the guest account in place (same _id, so the universe
// they've been playing is simply kept). Mounted globally so it follows the
// guest across the main menu and into gameplay.
import { useState, useContext } from "react";
import { AuthContext } from "../context/AuthContext";
import { claimAccount } from "../api/authApi";
import { useToast } from "./ui/ToastProvider";
import { Alert, Button, Field } from "./ui/primitives";

export const GuestBanner = () => {
  const { user, login } = useContext(AuthContext);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!user?.isGuest) return null;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const data = await claimAccount(form);
      login(data, data.token); // upgrades the live session to the real account
      toast("Universe saved. Welcome aboard, warden.", "success", 6000);
      setOpen(false);
    } catch (err) {
      setError(err.response?.data?.message || "Could not save. Try a different name or email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {/* A quiet line at the top while a guest plays */}
      <button
        onClick={() => setOpen(true)}
        className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 rounded px-3.5 py-1 bg-ground font-cond text-[15px] text-star-2 hover:text-star transition-colors pointer-events-auto focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta"
      >
        <span>You are playing a demo.</span>
        <span className="text-sodium">Save your universe</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-space/85 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="guest-save-title" className="relative w-full max-w-sm bg-ground border-l-2 border-sodium px-7 py-6">
            <h2 id="guest-save-title" className="mb-2 font-serif text-[30px] leading-tight text-star">Save your universe</h2>
            <p className="mb-5 font-cond text-[15px] leading-relaxed text-star-2">
              {"You've been playing as a guest. Make an account to keep this universe: everything you've done carries over."}
            </p>

            {error && (
              <div className="mb-4">
                <Alert>{error}</Alert>
              </div>
            )}

            <form onSubmit={submit} className="space-y-3">
              <Field
                label="Username"
                autoFocus
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
              <Field
                label="Email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <Field
                label="Password, at least 6 characters"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />

              <div className="flex gap-2 pt-2">
                <Button type="submit" disabled={busy} className="flex-1">
                  {busy ? "Saving…" : "Save universe"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Later
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
