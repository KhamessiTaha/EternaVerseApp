import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { useContext, lazy, Suspense } from "react";
import { AuthContext } from "./context/AuthContext";
import NavHeader from "./components/NavHeader";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import UniverseCreation from "./pages/UniverseCreation";
import ProtectedRoute from "./components/ProtectedRoute";
import { GuestBanner } from "./components/GuestBanner";
import { UpdateNotice } from "./components/UpdateNotice";
import { ToastProvider } from "./components/ui/ToastProvider";
import './index.css';
import './App.css';

// Code-split the engine-heavy pages: Three.js (Big Bang cinematic) and
// Phaser (gameplay) together dwarf the rest of the app - splitting them
// keeps the landing/login/dashboard first paint fast.
const BigBangPage = lazy(() => import("./pages/BigBangPage"));
const GameplayPage = lazy(() => import("./pages/GameplayPage"));
// Dev-only contact sheet for the object bakes; never part of a production build.
const BakeSheet = import.meta.env.DEV ? lazy(() => import("./pages/dev/BakeSheet")) : null;
const UiSheet = import.meta.env.DEV ? lazy(() => import("./pages/dev/UiSheet")) : null;
const IntroSheet = import.meta.env.DEV ? lazy(() => import("./pages/dev/IntroSheet")) : null;
const CuratorSheet = import.meta.env.DEV ? lazy(() => import("./pages/dev/CuratorSheet")) : null;

const EngineLoader = () => (
  <div className="flex items-center justify-center h-full min-h-[60vh]">
    <p className="font-serif italic text-[18px] text-star-2 animate-pulse">
      Preparing the universe…
    </p>
  </div>
);

function App() {
  const { user, offline } = useContext(AuthContext);
  // Desktop edition: one local profile, already signed in - the landing page
  // and the account screens have nothing to offer, so they lead to the game.
  const toGame = <Navigate to="/dashboard" replace />;

  return (
    <ToastProvider>
    <Router>
      <div className="flex flex-col min-h-screen bg-space">
        {/* Global Navbar - Fixed height, doesn't flex */}
        <NavHeader />

        {/* Demo → account conversion prompt (only visible during a guest session) */}
        <GuestBanner />

        {/* "A newer version is out": reload (web) or download (desktop) */}
        <UpdateNotice />

        {/* Main Content Area - Takes remaining space */}
        <main className="flex-1 overflow-auto">
          <Suspense fallback={<EngineLoader />}>
          <Routes>
            <Route path="/" element={offline ? toGame : <Home />} />
            <Route path="/login" element={offline ? toGame : !user ? <Login /> : <Navigate to="/dashboard" />} />
            <Route path="/register" element={offline ? toGame : !user ? <Register /> : <Navigate to="/login" />} />
            <Route
              path="/big-bang/:id"
              element={
                <ProtectedRoute>
                  <BigBangPage />
                </ProtectedRoute>
              }
            />

            {/* Protected Routes */}
            <Route
              path="/gameplay/:id"
              element={
                <ProtectedRoute>
                  <GameplayPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/universe-creation"
              element={
                <ProtectedRoute>
                  <UniverseCreation />
                </ProtectedRoute>
              }
            />
            {BakeSheet && <Route path="/dev/bake-sheet" element={<BakeSheet />} />}
            {UiSheet && <Route path="/dev/ui-sheet" element={<UiSheet />} />}
            {IntroSheet && <Route path="/dev/intro" element={<IntroSheet />} />}
            {CuratorSheet && <Route path="/dev/curator" element={<CuratorSheet />} />}
          </Routes>
          </Suspense>
        </main>
      </div>
    </Router>
    </ToastProvider>
  );
}

export default App;
