// src/components/game/ui/Sheet.jsx
//
// Every in-game panel slides in from the right and leaves the game visible
// behind it, so the player never loses their place. Clicking the dimmed game
// closes it; hotkeys and ESC are still handled by PhaserGame, unchanged.
//
// Stacking: sheets z-40, the pause page z-50, reveals and banners z-[60],
// toasts z-[100]. A sheet opened after another sits on top of it.
import { Key } from './primitives';

export const Sheet = ({ isOpen, onClose, title, lede, closeKey, children, width = 'min(720px, 52vw)', footer }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-40">
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg, rgba(3,4,8,.30), rgba(3,4,8,.85) 42%)' }}
        onClick={onClose}
      />
      <aside
        className="sheet-in absolute top-0 right-0 bottom-0 flex flex-col bg-ground border-l border-star/10 text-star"
        style={{ width, minWidth: 560 }}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-baseline justify-between gap-6 px-11 pt-8 pb-4 shrink-0">
          <h2 className="font-serif font-light text-[40px] leading-none">{title}</h2>
          <button type="button" onClick={onClose} className="text-[14px] text-star-2 hover:text-star shrink-0">
            Close{closeKey && <Key>{closeKey}</Key>}
          </button>
        </header>
        {lede && (
          <p className="px-11 -mt-1 pb-4 font-serif text-[17px] leading-relaxed text-star-2 max-w-[560px] shrink-0">{lede}</p>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto px-11 pb-8">{children}</div>
        {footer && <div className="shrink-0 px-11 py-4 border-t border-star/10">{footer}</div>}
      </aside>
    </div>
  );
};

// A section inside a sheet: serif heading, optional one-line note.
export const SheetSection = ({ title, note, children, className = '' }) => (
  <section className={`mt-6 first:mt-2 ${className}`}>
    {title && (
      <h3 className="font-serif text-[24px] leading-tight text-star">
        {title}
        {note && <span className="ml-3 font-serif text-[15px] text-star-2">{note}</span>}
      </h3>
    )}
    <div className="mt-2">{children}</div>
  </section>
);

// Hairline-separated rows instead of cards.
export const SheetRow = ({ children, className = '', muted = false }) => (
  <div className={`py-3 border-t border-star/[0.07] first:border-t-0 ${muted ? 'opacity-50' : ''} ${className}`}>{children}</div>
);
