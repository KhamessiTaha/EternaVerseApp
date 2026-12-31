// Shared UI primitives for the pages outside the game (home, login, dashboard,
// universe creation). Same Spectral lines language as the in-game UI
// (src/components/game/ui): Barlow for controls, Spectral for words that
// carry voice, sentence case, nothing under 13px.

const BUTTON_VARIANTS = {
  primary: 'bg-star text-space border border-star hover:bg-star/90',
  secondary: 'border border-star/35 text-star hover:border-star/70',
  ghost: 'border border-transparent text-star-2 hover:text-star',
  danger: 'border border-halpha/50 text-halpha hover:bg-halpha/10',
};

export const Button = ({ variant = 'primary', className = '', children, ...props }) => (
  <button
    className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded font-cond font-medium text-[16px] transition-colors disabled:opacity-35 disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary} ${className}`}
    {...props}
  >
    {children}
  </button>
);

export const Panel = ({ children, className = '' }) => (
  <div className={`bg-ground border border-hair rounded ${className}`}>{children}</div>
);

export const Field = ({ label, icon: Icon, ...props }) => (
  <div>
    <label className="block text-[15px] text-star-2 mb-1.5">{label}</label>
    <div className="relative">
      {Icon && <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-star-3 pointer-events-none" />}
      <input
        className={`w-full ${Icon ? 'pl-10' : 'pl-3'} pr-3 py-2.5 bg-space border border-star/20 rounded focus:outline-none focus:border-star/60 transition-colors text-star placeholder:text-star-3 text-[16px]`}
        {...props}
      />
    </div>
  </div>
);

// Was a tracked all-caps label; now a quiet serif line that introduces a page.
export const Eyebrow = ({ children, className = '' }) => (
  <div className={`font-serif italic text-[16px] text-star-2 ${className}`}>{children}</div>
);

export const Alert = ({ variant = 'critical', children }) => {
  const colorClass = variant === 'critical' ? 'border-halpha text-halpha' : 'border-sodium text-sodium';
  return (
    <div className={`border-l-2 ${colorClass} bg-ground px-4 py-3 text-[15px] flex items-start gap-2.5`}>
      {children}
    </div>
  );
};

export const StatusDot = ({ color = 'good', pulse = false }) => {
  const colorClass = {
    good: 'bg-oiii', warn: 'bg-sodium', critical: 'bg-halpha', faint: 'bg-star-3',
  }[color] || 'bg-oiii';
  return <span className={`w-[6px] h-[6px] rounded-full ${colorClass} ${pulse ? 'animate-pulse' : ''}`} />;
};
