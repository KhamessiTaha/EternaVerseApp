// src/components/game/ui/GameMenu.jsx
//
// The ESC page: every system, grouped by what it's for, each with one plain
// line saying what it does (ui/pauseCopy.js). Each panel keeps its own hotkey;
// choosing an entry closes the menu and opens the target. A small "new" marks
// a system this player has never opened (ui/openedStore.js) - except during
// the Genesis Directive, when the induction is already pointing the way.
import { useNavigate } from 'react-router-dom';
import { Key, Button } from './primitives';
import { APP_VERSION, desktopInfo } from '../../../version';
import { MENU_GROUPS, universeSentence } from './pauseCopy';
import { hasOpened } from './openedStore';

const stop = (e) => e.stopPropagation();

const Entry = ({ entry, isNew, onChoose }) => (
  <button
    type="button"
    onClick={onChoose}
    className="group block w-full text-left -ml-4 pl-3.5 pr-1 pt-[11px] pb-3 border-l-2 border-transparent hover:border-star focus-visible:border-star hover:bg-gradient-to-r hover:from-star/[0.07] hover:to-transparent focus-visible:outline-none transition-colors"
  >
    <span className="flex items-center justify-between gap-2.5">
      <span className="font-cond font-medium text-[18px] text-star">
        {entry.label}
        {isNew && <span className="ml-2 text-[13px] text-sodium">new</span>}
      </span>
      <Key>{entry.hotkey}</Key>
    </span>
    <span className="block font-serif text-[15px] leading-snug text-star-2 mt-[3px]">{entry.description}</span>
  </button>
);

export const GameMenu = ({ isOpen, onClose, onOpenPanel, universe, universeName, genesisActive = false }) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const civs = universe?.civilizations || [];
  const alive = civs.filter((c) => !c.extinct);
  const sentence = universe?.currentState
    ? universeSentence({
      ageYears: universe.currentState.age,
      alive: alive.length,
      chosenAlive: alive.some((c) => c.id === universe.chosenCivId),
    })
    : null;
  const choose = (id) => { onClose(); onOpenPanel(id); };
  const desktop = desktopInfo()?.appVersion;

  return (
    <div
      className="fixed inset-0 z-50 bg-[rgba(3,4,8,0.8)] backdrop-blur-[6px] overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Paused"
    >
      <div className="min-h-full grid grid-cols-[minmax(300px,420px)_1fr] gap-[clamp(32px,4vw,70px)] px-[clamp(40px,5vw,80px)] pt-[clamp(40px,7vh,72px)] pb-14">
        <div className="flex flex-col" onClick={stop}>
          <div className="font-cond text-[16px] text-star-2">Paused</div>
          <h2 className="font-serif font-light text-[clamp(58px,5vw,76px)] leading-[0.95] text-star mt-2.5 break-words">
            {universe?.name || universeName || 'Unknown universe'}
          </h2>
          {sentence && <p className="font-serif text-[21px] leading-normal text-star-2 mt-5 max-w-[360px]">{sentence}</p>}

          <div className="mt-auto pt-10 flex flex-col items-start gap-2.5">
            <Button variant="primary" onClick={onClose}>Resume</Button>
            <Button onClick={() => choose('settings')}>Settings</Button>
            <Button variant="quiet" onClick={() => choose('replay-tutorial')}>Replay the tutorial</Button>
            <Button variant="quiet" onClick={() => navigate('/dashboard')}>Leave for the dashboard</Button>
          </div>
          <div className="font-cond text-[13px] text-star-3 tabular-nums mt-5">
            EternaVerse {APP_VERSION}{desktop ? `, desktop ${desktop}` : ''}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-[clamp(24px,3vw,46px)] pt-10 content-start" onClick={stop}>
          {MENU_GROUPS.map((group) => (
            <section key={group.title}>
              <h3 className="font-serif text-[24px] text-star mb-4">{group.title}</h3>
              {group.entries.map((entry) => (
                <Entry
                  key={entry.id}
                  entry={entry}
                  isNew={!genesisActive && !hasOpened(entry.id)}
                  onChoose={() => choose(entry.id)}
                />
              ))}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};
