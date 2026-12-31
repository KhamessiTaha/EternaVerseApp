import { createContext, useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import { startSelfSync, flushSelfSync, _resetSelfSync } from "../components/game/selfSync";
import { IS_OFFLINE, localSignIn } from "../offline";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  // Desktop: nothing renders until the local profile is signed in, so no
  // screen ever flashes "please log in" at a player who has no login.
  const [ready, setReady] = useState(!IS_OFFLINE);
  const [offlineError, setOfflineError] = useState(null);
  const signingIn = useRef(null);

  // Logout function (defined first so it can be used in useEffect)
  const logout = useCallback(() => {
    // Get this session's progress onto the account before the token goes -
    // afterwards there is nothing to authenticate the push with. The cached
    // Self stays on disk under its per-user key either way.
    flushSelfSync();
    _resetSelfSync();
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    setUser(null);
  }, []);

  const login = useCallback((userData, token) => {
    localStorage.setItem("user", JSON.stringify(userData));
    localStorage.setItem("token", token);
    setUser(userData);
    startSelfSync();
  }, []);

  // Desktop: (re)sign in to the local profile. Concurrent callers share one
  // request, so a burst of refused calls can't stampede the sign-in.
  const signInLocally = useCallback(() => {
    if (!signingIn.current) {
      signingIn.current = localSignIn()
        .then((data) => {
          login(data, data.token);
          return data.token;
        })
        .finally(() => { signingIn.current = null; });
    }
    return signingIn.current;
  }, [login]);

  // Setup axios interceptor to handle token expiration. Only 401/403 mean
  // "session over" - the backend uses 400 for ordinary validation errors
  // (e.g. resolving an already-resolved anomaly), which must never log the
  // player out mid-game. Invalid tokens now come back as 401 from the API.
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const status = error.response?.status;
        if (IS_OFFLINE && (status === 401 || status === 403)) {
          // There is no logging out of the local profile: sign in again and
          // replay the request once.
          const config = error.config;
          if (!config || config._evRetried || /\/auth\/local$/.test(config.url || "")) throw error;
          const token = await signInLocally();
          config._evRetried = true;
          if (typeof config.headers?.set === "function") config.headers.set("Authorization", `Bearer ${token}`);
          else config.headers = { ...config.headers, Authorization: `Bearer ${token}` };
          return axios(config);
        }
        if (error.response && (error.response.status === 401 || error.response.status === 403)) {
          // Token is expired or invalid - automatically logout
          logout();
          // Redirect to login by dispatching a custom event
          window.dispatchEvent(new CustomEvent("tokenExpired"));
        }
        return Promise.reject(error);
      }
    );

    // Cleanup interceptor on unmount
    return () => {
      axios.interceptors.response.eject(interceptor);
    };
  }, [logout, signInLocally]);

  // Desktop: sign in to the local profile on launch.
  const startOffline = useCallback(() => {
    setOfflineError(null);
    signInLocally()
      .then(() => setReady(true))
      .catch((err) => setOfflineError(err?.message || "The local game server did not answer."));
  }, [signInLocally]);

  useEffect(() => {
    if (IS_OFFLINE) startOffline();
  }, [startOffline]);

  // Initialize user from localStorage and validate token
  useEffect(() => {
    if (IS_OFFLINE) return;
    const storedUser = localStorage.getItem("user");
    const token = localStorage.getItem("token");

    if (storedUser && token) {
      try {
        setUser(JSON.parse(storedUser));
        // The warden's identity lives on the account now. Pull it (and push
        // whatever this browser has been holding) as soon as we know who this
        // is - including the pre-account local blob, which is why this must
        // run before any gameplay can write to it.
        startSelfSync();
      } catch (error) {
        console.error("Failed to parse stored user:", error);
        logout();
      }
    }
  }, [logout]);

  return (
    <AuthContext.Provider value={{ user, login, logout, offline: IS_OFFLINE }}>
      {ready ? children : (
        <div className="flex flex-col items-center justify-center gap-4 min-h-screen bg-space">
          <p className={`font-serif italic text-[18px] ${offlineError ? "text-star" : "text-star-2 animate-pulse"}`}>
            {offlineError ? "Could not open your saves" : "Opening your saves…"}
          </p>
          {offlineError && (
            <>
              <p className="font-cond text-[15px] text-star-2 max-w-md text-center">{offlineError}</p>
              <button
                onClick={startOffline}
                className="px-4 py-2 rounded font-cond text-[16px] font-medium border border-star/20 text-star hover:border-hbeta focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta"
              >
                Try again
              </button>
            </>
          )}
        </div>
      )}
    </AuthContext.Provider>
  );
};
