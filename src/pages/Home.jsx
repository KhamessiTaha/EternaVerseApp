import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useContext, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import { Button } from "../components/ui/primitives";
import { Starfield } from "../components/ui/Starfield";
import { startGuestDemo } from "../api/authApi";

// What a universe holds, in the order a player meets it.
const PARTS = [
  {
    title: "Start it",
    description: "Pick a seed and a difficulty. The Big Bang plays out, and the first galaxies condense from what it leaves.",
  },
  {
    title: "Fly through it",
    description: "Take your ship across sectors, scan stars and planets, and close the rifts that tear at the universe's stability.",
  },
  {
    title: "Tend what lives in it",
    description: "Seed life, guide the peoples who rise, and answer them when they call. Some will worship you; some will not last.",
  },
  {
    title: "See it end",
    description: "Every universe dies in its own way. What you did leaves an echo the next one can find.",
  },
];

const Home = () => {
  const navigate = useNavigate();
  const { user, login } = useContext(AuthContext);
  const [demoBusy, setDemoBusy] = useState(false);

  const handleGetStarted = () => {
    if (user) navigate("/dashboard");
    else navigate("/login", { state: { from: "/dashboard" } });
  };

  // Cold-visitor path: straight into a playable universe, no signup. Falls
  // back to the login page if the guest session can't be created.
  const handleDemo = async () => {
    if (demoBusy) return;
    setDemoBusy(true);
    try {
      const universe = await startGuestDemo(login);
      navigate(`/big-bang/${universe._id}`, { state: { universe } });
    } catch {
      setDemoBusy(false);
      navigate("/login");
    }
  };

  return (
    <div className="relative min-h-screen bg-space text-star overflow-hidden">
      {/* Hero */}
      <div className="relative flex items-center min-h-[88vh]">
        <div className="absolute inset-0">
          <Starfield />
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2 }}
          className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <h1 className="font-serif font-light text-[56px] md:text-[76px] leading-none text-star mb-6">EternaVerse</h1>

          <p className="font-cond text-[20px] text-star-2 mb-10 max-w-xl leading-relaxed">
            A game about one universe, from its first light to its last: you fly through it, keep it stable and look after the life that appears in it.
          </p>

          <div className="flex flex-wrap gap-3">
            {!user && (
              <Button onClick={handleDemo} disabled={demoBusy} className="px-7 py-3">
                {demoBusy ? "Preparing…" : "Play the demo"}
              </Button>
            )}
            <Button variant={user ? "primary" : "secondary"} onClick={handleGetStarted} className="px-7 py-3">
              {user ? "Open your universes" : "Log in"}
            </Button>
          </div>
        </motion.div>
      </div>

      {/* What a universe holds */}
      <section className="relative py-24 border-t border-hair">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-serif text-[34px] text-star mb-10">What happens in a universe</h2>
          <div className="grid md:grid-cols-2 gap-x-16 max-w-5xl">
            {PARTS.map((part) => (
              <div key={part.title} className="py-6 border-t border-hair">
                <h3 className="font-serif text-[23px] text-star mb-2">{part.title}</h3>
                <p className="font-cond text-[16px] text-star-2 leading-relaxed max-w-md">{part.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Closing line */}
      <section className="relative py-24 border-t border-hair">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-baseline justify-between gap-6">
          <p className="font-serif italic text-[26px] text-star-2">Every universe is different. Start one.</p>
          <Button onClick={user ? handleGetStarted : handleDemo} disabled={demoBusy} className="px-7 py-3">
            {user ? "Open your universes" : "Play the demo"}
          </Button>
        </div>
      </section>
    </div>
  );
};

export default Home;
