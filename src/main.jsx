// Spectral lines type, bundled so the offline desktop app looks the same.
import "@fontsource/spectral/300.css";
import "@fontsource/spectral/300-italic.css";
import "@fontsource/spectral/400.css";
import "@fontsource/spectral/400-italic.css";
import "@fontsource/spectral/500.css";
import "@fontsource/barlow-semi-condensed/400.css";
import "@fontsource/barlow-semi-condensed/500.css";
import "@fontsource/barlow-semi-condensed/600.css";
import { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { shouldPlayIntro } from "./intro/shouldPlay";
import { getSettings } from "./components/game/settings";
import { desktopInfo } from "./version";

// The desktop edition opens on its title sequence, every launch, while the
// game boots underneath. Decided once, here; the website never loads it.
const playIntro = shouldPlayIntro({ desktop: desktopInfo(), settings: getSettings() });
const LaunchIntro = playIntro ? lazy(() => import("./intro/LaunchIntro")) : null;

ReactDOM.createRoot(document.getElementById("root")).render(
  <>
    <AuthProvider>
      <App />
    </AuthProvider>
    {LaunchIntro && (
      <Suspense fallback={<div className="fixed inset-0 z-[1000] bg-black" />}>
        <LaunchIntro />
      </Suspense>
    )}
  </>
);
