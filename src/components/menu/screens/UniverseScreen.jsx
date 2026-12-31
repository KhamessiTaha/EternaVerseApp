// src/components/menu/screens/UniverseScreen.jsx - "Your universe": how it is
// doing, before you dive in. Giving it up asks once, inline, behind a hold.
import { yearsPhrase } from "../../game/ui/hudCopy.js";
import { daysPhrase } from "../menuModel.js";
import HoldButton from "../HoldButton.jsx";

const BACK = (onBack) => (
  <button type="button" className="mm-link" data-nav onClick={onBack}><kbd>Esc</kbd> Back</button>
);

export function agePair(years) {
  const phrase = yearsPhrase(years || 0); // "4.8 billion years"
  const cut = phrase.indexOf(" ");
  return { n: phrase.slice(0, cut), unit: `${phrase.slice(cut + 1)} old` };
}

export default function UniverseScreen({ summary, rows, confirming, onEnter, onGiveUp, onConfirmGiveUp, onKeep, onBack, onHoldProgress }) {
  const age = agePair(summary.age);
  const begun = daysPhrase(summary.createdAt, Date.now());
  return (
    <div>
      <div className="mm-kicker" style={{ "--c": "var(--oiii)" }}>Your universe</div>
      <h2>{summary.name}</h2>
      <p className="mm-lede">{begun === "less than a day" ? "Begun today." : `Begun ${begun} ago.`}</p>
      <div className="mm-age">{age.n}<small>{age.unit}</small></div>
      <div className="mm-rows">
        {rows.map(([label, value, tone]) => (
          <div className="mm-row" key={label}><span>{label}</span><b className={tone === "halpha" ? "mm-halpha" : ""}>{value}</b></div>
        ))}
      </div>
      {confirming ? (
        <div className="mm-confirm">
          <p>End <b>{summary.name}</b> now? Its time runs out at once. You will watch its last light, then it is gone for good. The Warden will remember it.</p>
          <div className="mm-acts" style={{ marginTop: 0 }}>
            <HoldButton label="Hold to end it" color="var(--halpha)" data-nav data-default onDone={onConfirmGiveUp} onProgress={(p) => onHoldProgress("giveup", p)} />
            <button type="button" className="mm-link" data-nav onClick={onKeep}>Keep it</button>
          </div>
        </div>
      ) : (
        <div className="mm-acts">
          <button type="button" className="mm-btn" data-nav data-default onClick={onEnter}>Enter {summary.name}</button>
          <button type="button" className="mm-link mm-danger" data-nav onClick={onGiveUp}>Give it up</button>
          {BACK(onBack)}
        </div>
      )}
    </div>
  );
}
