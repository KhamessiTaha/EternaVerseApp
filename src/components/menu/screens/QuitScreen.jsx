// src/components/menu/screens/QuitScreen.jsx - leave for now (desktop) or sign
// out (web), with a true line about what happens to the universe meanwhile.
export default function QuitScreen({ copy, onConfirm, onBack }) {
  return (
    <div>
      <div className="mm-kicker" style={{ "--c": "var(--halpha)" }}>{copy.kicker}</div>
      <h2>{copy.title}</h2>
      <p className="mm-lede">{copy.line}</p>
      <div className="mm-acts">
        <button type="button" className="mm-btn" data-nav data-default onClick={onConfirm}>{copy.confirm}</button>
        <button type="button" className="mm-link" data-nav onClick={onBack}>Stay</button>
      </div>
    </div>
  );
}
