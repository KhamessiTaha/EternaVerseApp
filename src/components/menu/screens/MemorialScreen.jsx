// src/components/menu/screens/MemorialScreen.jsx - an ended universe, one last
// look. Beginning again erases it for good, behind a hold.
import { endTitle, memorialLines } from "../menuModel.js";
import HoldButton from "../HoldButton.jsx";

export default function MemorialScreen({ summary, onErase, onBack, onHoldProgress }) {
  const lines = memorialLines(summary);
  return (
    <div>
      <div className="mm-kicker" style={{ "--c": "var(--halpha)" }}>{endTitle(summary.ended?.endCondition)}</div>
      <h2>{summary.name}</h2>
      <p className="mm-lede">Look while you can.</p>
      <div className="mm-record">
        {lines.map((l) => <p key={l}>{l}</p>)}
      </div>
      <div className="mm-confirm" style={{ "--c": "var(--sodium)" }}>
        <p>Beginning again erases <b>{summary.name}</b> forever. The Warden will remember it.</p>
        <div className="mm-acts" style={{ marginTop: 0 }}>
          <HoldButton label="Hold to begin a new universe" color="var(--sodium)" data-nav data-default onDone={onErase} onProgress={(p) => onHoldProgress("erase", p)} />
          <button type="button" className="mm-link" data-nav onClick={onBack}>Not yet</button>
        </div>
      </div>
    </div>
  );
}
