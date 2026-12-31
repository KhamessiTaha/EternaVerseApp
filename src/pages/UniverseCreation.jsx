import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createUniverse } from "../api/universeApi";
import { Button, Field, Alert } from "../components/ui/primitives";
import { useToast } from "../components/ui/ToastProvider";
import { normalizeCode } from "../components/game/world/seedCode";

const DIFFICULTIES = [
  { value: "Beginner", description: "A stable universe that forgives mistakes.", rule: "border-l-oiii" },
  { value: "Intermediate", description: "A balance of calm stretches and trouble.", rule: "border-l-sodium" },
  { value: "Advanced", description: "A chaotic universe that punishes mistakes.", rule: "border-l-halpha" },
];

const UniverseCreation = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  // Optional: play the universe someone handed you. The code IS the seed, so
  // an identical cosmos is generated with no shared lookup anywhere.
  const [shareCode, setShareCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [universeData, setUniverseData] = useState({
    // No seed sent on purpose: the server generates a SHARE CODE and uses it
    // as the seed, so every new universe is reproducible from seven readable
    // characters. Sending a random string here would defeat that.
    name: "",
    difficulty: "Beginner",
    constants: { gravitationalConstant: 6.67430e-11 },
    initialConditions: { matterAntimatterRatio: 1.0000001 },
  });

  const handleChange = (e) => {
    setUniverseData({ ...universeData, [e.target.name]: e.target.value });
  };

  const handleCreateUniverse = async (e) => {
    e?.preventDefault();
    if (!universeData.name.trim()) {
      setError("Give your universe a name first.");
      return;
    }

    setError("");
    setIsLoading(true);

    // Validate the code before spending a round trip, so a typo is corrected
    // here rather than becoming a universe that isn't the one they wanted.
    let normalized = null;
    if (shareCode.trim()) {
      normalized = normalizeCode(shareCode);
      if (!normalized) {
        setCodeError("That doesn't look like a universe code. They read like KX7-2291.");
        setIsLoading(false);
        return;
      }
    }

    try {
      const universe = await createUniverse(
        normalized ? { ...universeData, shareCode: normalized } : universeData
      );
      toast(`${universe.name} is beginning`, 'success');
      navigate(`/big-bang/${universe._id}`, { state: { universe } });
    } catch (error) {
      setError(error.response?.data?.message || "Could not start the universe. Try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-space text-star flex items-center justify-center px-6 py-16">
      <form onSubmit={handleCreateUniverse} className="w-full max-w-lg">
        <button
          type="button"
          onClick={() => navigate("/dashboard")}
          className="font-cond text-[16px] text-star-2 hover:text-star transition-colors mb-8 focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta"
        >
          ← Your universes
        </button>

        <h1 className="font-serif text-[40px] leading-tight text-star">Start a universe</h1>
        <p className="font-cond text-[16px] text-star-2 mt-1 mb-8">Name it and pick how hard it is. The Big Bang comes next.</p>

        {error && (
          <div className="mb-6">
            <Alert variant="critical">
              <p>{error}</p>
            </Alert>
          </div>
        )}

        <div className="space-y-8">
          <Field
            label="Name"
            type="text"
            name="name"
            value={universeData.name}
            onChange={handleChange}
          />

          <fieldset>
            <legend className="font-cond text-[15px] text-star-2 mb-2">Difficulty</legend>
            <div role="radiogroup" aria-label="Difficulty" className="border-t border-hair">
              {DIFFICULTIES.map((diff) => {
                const selected = universeData.difficulty === diff.value;
                return (
                  <button
                    key={diff.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setUniverseData({ ...universeData, difficulty: diff.value })}
                    className={`w-full text-left py-3 pl-4 pr-3 border-b border-hair border-l-2 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-hbeta ${
                      selected ? diff.rule : 'border-l-transparent hover:border-l-hair-bright'
                    }`}
                  >
                    <div className={`font-serif text-[21px] ${selected ? 'text-star' : 'text-star-2'}`}>{diff.value}</div>
                    <div className="font-cond text-[15px] text-star-3">{diff.description}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* A universe you can be handed. Leave it blank for a fresh
              cosmos; type a friend's code to get the identical one. */}
          <div>
            <label htmlFor="universe-code" className="block font-cond text-[15px] text-star-2 mb-1.5">
              Universe code, if someone gave you one
            </label>
            <input
              id="universe-code"
              type="text"
              value={shareCode}
              onChange={(e) => {
                setShareCode(e.target.value.toUpperCase());
                setCodeError("");
              }}
              placeholder="KX7-2291"
              maxLength={9}
              className={`w-full px-3 py-2.5 bg-space border rounded text-star placeholder:text-star-3 font-cond text-[18px] tabular-nums ${
                codeError ? 'border-halpha' : 'border-star/20 focus:border-star/60'
              } outline-none transition-colors`}
            />
            <p className={`font-cond text-[14px] mt-1.5 ${codeError ? 'text-halpha' : 'text-star-3'}`}>
              {codeError || "The same code makes the same universe. Leave it empty for a new one."}
            </p>
          </div>

          <Button type="submit" disabled={isLoading} className="w-full py-3">
            {isLoading ? "Starting…" : "Start the universe"}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default UniverseCreation;
