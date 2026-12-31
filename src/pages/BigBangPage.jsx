import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { getUniverse } from "../api/universeApi";
import BigBangSimulation from "../components/BigBangSimulation";
import { webglAvailable } from "../components/webgl";

const BigBangPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [universe, setUniverse] = useState(location.state?.universe || null);
  const [error, setError] = useState(null);
  // The intro is three.js. Without WebGL it would retry its context on every
  // render and never play, so go straight to the universe instead.
  const [canDraw3d] = useState(() => webglAvailable());

  useEffect(() => {
    if (universe && !canDraw3d) navigate(`/gameplay/${id}`, { replace: true, state: { fromBigBang: true } });
  }, [universe, canDraw3d, id, navigate]);

  useEffect(() => {
    // Universe creation passes the freshly-created universe via nav state so
    // we don't need a round trip - but on a hard refresh (state lost), fetch it.
    if (universe || !id) return;

    getUniverse(id)
      .then(setUniverse)
      .catch(() => setError("Could not load this universe."));
  }, [id, universe]);

  // Straight into gameplay - no dashboard detour. GameplayPage uses the
  // fromBigBang flag to fade in from the same flash color BigBangSimulation
  // fades out to, so the scene handoff reads as one continuous cut.
  const handleEnterGameplay = () => navigate(`/gameplay/${id}`, { state: { fromBigBang: true } });

  if (error) {
    return (
      <div className="h-full w-full bg-space flex items-center justify-center overflow-hidden">
        <div className="text-center">
          <p className="text-halpha font-cond text-[16px] mb-4">{error}</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="font-cond text-[16px] font-medium rounded text-star hover:border-hbeta border border-star/20 px-4 py-2 transition-colors"
          >
            Return to the dashboard
          </button>
        </div>
      </div>
    );
  }

  if (!universe || !canDraw3d) {
    return (
      <div className="h-full w-full bg-space flex items-center justify-center overflow-hidden">
        <p className="font-serif italic text-[18px] text-star-2 animate-pulse">The first light is coming…</p>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-space flex items-center justify-center overflow-hidden">
      <BigBangSimulation universe={universe} onSkip={handleEnterGameplay} onComplete={handleEnterGameplay} />
    </div>
  );
};

export default BigBangPage;
