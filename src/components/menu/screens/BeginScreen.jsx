// src/components/menu/screens/BeginScreen.jsx - "A new universe": a name (one
// is suggested), how hard, and optionally a friend's universe code. Replaces
// the old /universe-creation page; its copy and validation are kept.
import { useState } from "react";
import { normalizeCode } from "../../game/world/seedCode.js";
import { suggestName } from "../names.js";

const DIFFICULTIES = [
  { value: "Beginner", description: "A stable universe that forgives mistakes.", color: "var(--oiii)" },
  { value: "Intermediate", description: "A balance of calm stretches and trouble.", color: "var(--sodium)" },
  { value: "Advanced", description: "A chaotic universe that punishes mistakes.", color: "var(--halpha)" },
];

export default function BeginScreen({ onBegin, onBack, busy = false, error = "", taken = [] }) {
  const [name, setName] = useState(() => suggestName(Math.random, taken));
  const [difficulty, setDifficulty] = useState("Beginner");
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) { setProblem("Give your universe a name first."); return; }
    let shareCode;
    if (codeOpen && code.trim()) {
      shareCode = normalizeCode(code);
      if (!shareCode) { setProblem("That doesn't look like a universe code. They read like KX7-2291."); return; }
    }
    setProblem("");
    onBegin({ name: trimmed, difficulty, ...(shareCode ? { shareCode } : {}) });
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="mm-kicker" style={{ "--c": "var(--sodium)" }}>A new universe</div>
      <h2>Begin a universe</h2>
      <p className="mm-lede">Everything you make of it is yours until it ends.</p>

      <div className="mm-field">
        <label htmlFor="mm-name">Name</label>
        <input id="mm-name" className="mm-input" data-nav value={name} maxLength={60} autoComplete="off" spellCheck={false}
          onChange={(e) => setName(e.target.value)} />
      </div>

      <fieldset className="mm-field mm-choices" role="radiogroup" aria-label="Difficulty">
        <legend>Difficulty</legend>
        {DIFFICULTIES.map((d) => (
          <button key={d.value} type="button" role="radio" aria-checked={difficulty === d.value} className="mm-choice" data-nav
            style={{ "--c": d.color }} onClick={() => setDifficulty(d.value)}>
            {d.value}<small>{d.description}</small>
          </button>
        ))}
      </fieldset>

      <div className="mm-field">
        {codeOpen ? (
          <>
            <label htmlFor="mm-code">Universe code, if someone gave you one</label>
            <input id="mm-code" className="mm-input mm-code" data-nav value={code} placeholder="KX7-2291" maxLength={12} autoComplete="off"
              spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          </>
        ) : (
          <button type="button" className="mm-link" data-nav onClick={() => setCodeOpen(true)}>Play a friend&apos;s universe code</button>
        )}
      </div>

      {(problem || error) && <div className="mm-error" role="alert">{problem || error}</div>}

      <div className="mm-acts">
        <button type="submit" className="mm-btn" data-nav data-default disabled={busy}>Begin</button>
        <button type="button" className="mm-link" data-nav onClick={onBack}><kbd>Esc</kbd> Back</button>
      </div>
    </form>
  );
}
