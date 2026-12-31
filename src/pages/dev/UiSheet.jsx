// Dev-only: every Spectral lines surface, one per full-viewport view, with
// fixture data - so each migration step can be screenshotted at 1920x1080 and
// 1366x768 (headless Chrome) and reviewed. Never part of a production build.
//   /dev/ui-sheet                 index of views
//   /dev/ui-sheet?view=<id>       one view
//   ...&bg=bright                 bright galaxy photos behind it (legibility)
//   ...&still=1                   CSS animations off (headless screenshots)
import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { StatLine, Meter, SpectrumMeter, Segments, StatusPill, SectionTitle, Key, Button } from '../../components/game/ui/primitives';
import { Sheet, SheetSection, SheetRow } from '../../components/game/ui/Sheet';
import { stabilityWord } from '../../components/game/ui/theme';
import { HudLayout } from '../../components/game/ui/HudLayout';
import { GameMenu } from '../../components/game/ui/GameMenu';
import { MaterialsPanel } from '../../components/game/ui/MaterialsPanel';
import { CodexPanel } from '../../components/game/ui/CodexPanel';
import { ChroniclePanel } from '../../components/game/ui/ChroniclePanel';
import { FirstContactPanel } from '../../components/game/ui/FirstContactPanel';
import { PetitionPanel } from '../../components/game/ui/PetitionPanel';
import { LegacyPanel } from '../../components/game/ui/LegacyPanel';
import { MissionsPanel } from '../../components/game/ui/MissionsPanel';
import { OutfittingPanel } from '../../components/game/ui/OutfittingPanel';
import { CivilizationLocatorPanel } from '../../components/game/ui/CivilizationLocatorPanel';
import { SettingsPanel } from '../../components/game/ui/SettingsPanel';
import { DevPanel } from '../../components/game/ui/DevPanel';
import { CuratorLogPanel } from '../../components/game/ui/CuratorLogPanel';
import { SelfPanel } from '../../components/game/ui/SelfPanel';
import { HangarPanel } from '../../components/ui/HangarPanel';
import { AchievementsPanel } from '../../components/ui/AchievementsPanel';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { FullMapPanel } from '../../components/game/ui/FullMapPanel';
import { WonderReveal, SetCompleteBanner } from '../../components/game/ui/WonderReveal';
import { EchoReveal } from '../../components/game/ui/EchoReveal';
import { DiscoveryToast } from '../../components/game/ui/DiscoveryToast';
import { UniverseEndPanel } from '../../components/game/ui/UniverseEndPanel';
import { RevelationOverlay } from '../../components/game/ui/RevelationOverlay';
import { ToastProvider, useToast } from '../../components/ui/ToastProvider';
import { markOpened } from '../../components/game/ui/openedStore';
import { narrate } from '../../components/game/narrator';
import * as fx from './uiFixtures';
import { REVELATIONS } from '../../components/game/content/revelations';
import NavHeader from '../../components/NavHeader';
import Home from '../Home';
import Login from '../Login';
import Dashboard from '../Dashboard';
import UniverseCreation from '../UniverseCreation';

// A page outside the game, under the real nav bar, scrolling like the app.
const Page = ({ children }) => (
  <div className="absolute inset-0 overflow-auto bg-space">
    <NavHeader />
    {children}
  </div>
);

// A Curator line for the HUD views, as in the mockup. Said after mount: the
// narrator doesn't replay a line to late subscribers, and NarratorOverlay (a
// child) subscribes in an effect that runs before this one. Once per load.
let curatorSpoke = false;
const useCuratorLine = () => useEffect(() => {
  if (curatorSpoke) return;
  curatorSpoke = true;
  narrate("It's warm, the thing you're carrying. Find it a world with water before it melts, and someone will remember your name.", 'awe');
}, []);

const noop = () => {};

// The log only holds lines the narrator has actually shown, one at a time, so
// queue a short session's worth on mount and let the panel fill as they play.
let logSeeded = false;
function Transmissions() {
  useEffect(() => {
    if (logSeeded) return;
    logSeeded = true;
    narrate('Another one lit. You never get used to it, and you should not.', 'awe');
    narrate('That tear will spread if you leave it. I would not leave it.', 'warning');
    narrate('Someone down there just looked up. They cannot see you yet.', 'warm');
  }, []);
  return <CuratorLogPanel isOpen onClose={noop} />;
}

// Every toast variant at once, plus the in-game discovery notice beside them.
let toastsSeeded = false;
function Toasts() {
  const toast = useToast();
  useEffect(() => {
    if (toastsSeeded) return;
    toastsSeeded = true;
    toast('Universe saved. It keeps running while you are away.', 'success', 0);
    toast('The server did not answer. Your progress is queued and will retry.', 'error', 0);
    toast('A new version is ready. It loads the next time you open the game.', 'info', 0);
  }, [toast]);
  return (<DiscoveryToast toast={{ key: 1, isNewClass: true, discovery: { name: 'NGC 4471', objectClass: 'SBb', rarity: 'rare', research: 24 } }} />);
}

const REVELATION_ID = Object.keys(REVELATIONS)[0];

// Same seeded sky as the mockups.
function Starfield() {
  const shadow = useMemo(() => {
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const out = [];
    for (let i = 0; i < 700; i++) {
      const x = Math.round(r() * 1920), y = Math.round(r() * 1080), b = r();
      const a = (0.25 + b * b * 0.75).toFixed(2);
      out.push(`${x}px ${y}px 0 ${b > 0.96 ? 1 : 0}px rgba(238,232,218,${a})`);
    }
    return out.join(',');
  }, []);
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: 'radial-gradient(ellipse 60% 45% at 72% 30%, rgba(120,90,200,.10), transparent 70%), #04050A' }}>
      <div className="absolute top-0 left-0 w-px h-px" style={{ boxShadow: shadow }} />
    </div>
  );
}

// Bright photos placed under the HUD's text clusters: the worst case for
// text that has no box behind it.
function BrightSky() {
  const img = (src, style) => <img src={src} alt="" className="absolute object-cover opacity-95" style={style} />;
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#04050A]">
      {img('/assets/source/galaxies/m101.jpg', { left: 0, top: 40, width: 520, height: 520 })}
      {img('/assets/source/galaxies/m83.jpg', { right: 0, top: 60, width: 460, height: 460 })}
      {img('/assets/source/galaxies/ngc1300.jpg', { left: '50%', bottom: 0, width: 760, height: 380, transform: 'translateX(-50%)' })}
      {img('/assets/source/galaxies/m82.jpg', { left: '50%', top: 0, width: 520, height: 200, transform: 'translateX(-50%)' })}
    </div>
  );
}

// The spectrum as a returning warden sees it just after Matter became known.
const teachFixture = (card) => ({
  lit: new Set(['map', 'peoples', 'codex', 'chronicle', 'hangar', 'objectives', 'matter']),
  pending: new Set(['crafting']), igniting: null, card, thread: null, fresh: new Set(['matter']),
  pulse: null, whole: false, reduced: false, count: 7,
  registerSlot: noop, registerBand: noop, onLineClick: noop, onThreadDone: noop, panelOpened: noop,
});

const Hud = ({ hudData, teach }) => {
  useCuratorLine();
  return (
    <div className="absolute inset-0">
      <HudLayout
        universe={fx.universe}
        hudData={hudData}
        minimapData={fx.minimapData}
        stats={fx.stats}
        daily={fx.daily}
        genesisActive={false}
        onGenesisComplete={noop}
        onMapToggle={noop}
        teach={teach}
      />
    </div>
  );
};

const VIEWS = {
  hud: () => <Hud hudData={fx.hudData} teach={teachFixture(null)} />,
  'hud-learned': () => <Hud hudData={fx.hudData} teach={teachFixture({ id: 'matter', out: false })} />,
  'hud-busy': () => <Hud hudData={fx.busyHudData} />,
  // A seasoned player's menu: most systems opened, two still new (as in the mockup).
  pause: () => {
    ['map', 'codex', 'chronicle', 'locator', 'outfitting', 'hangar', 'missions', 'transmissions', 'achievements'].forEach((id) => markOpened(id));
    return <GameMenu isOpen onClose={noop} onOpenPanel={noop} universe={fx.universe} />;
  },
  matter: () => <MaterialsPanel isOpen onClose={noop} universe={fx.universe} onBuild={async () => ({ ok: true })} />,
  codex: () => <CodexPanel isOpen onClose={noop} universe={fx.universe} getLeads={() => fx.leads} />,
  chronicle: () => <ChroniclePanel isOpen onClose={noop} universe={fx.universe} />,
  contact: () => <FirstContactPanel civId="civ_a" onClose={noop} universe={fx.universe} onAction={async () => ({ ok: true })} />,
  petition: () => <PetitionPanel petition={fx.petition} simStep={fx.universe.currentState.simStep} onRespond={async () => ({ ok: true })} onClose={noop} />,
  legacy: () => <LegacyPanel legacy={fx.legacy} onClose={noop} />,
  missions: () => <MissionsPanel isOpen onClose={noop} universe={fx.outfitted} onClaim={async () => ({ ok: true })} />,
  outfitting: () => <OutfittingPanel isOpen onClose={noop} universe={fx.outfitted} onPurchase={async () => ({ ok: true })} onSetDoctrine={async () => ({ ok: true })} />,
  locator: () => <CivilizationLocatorPanel isOpen onClose={noop} universe={fx.universe} activeCivId="civ_seed_1" onGuide={noop} onStop={noop} />,
  settings: () => <SettingsPanel isOpen onClose={noop} />,
  hangar: () => <HangarPanel isOpen onClose={noop} />,
  dev: () => <DevPanel isOpen onClose={noop} onDevAction={async () => ({ ok: true })} onClientAction={() => true} />,
  transmissions: () => <Transmissions />,
  achievements: () => <AchievementsPanel isOpen onClose={noop} />,
  self: () => <SelfPanel isOpen onClose={noop} />,
  confirm: () => (
    <ConfirmDialog
      open
      danger
      title="Leave this universe?"
      message="It keeps evolving while you are away. Your ship returns to the dashboard."
      confirmLabel="Leave"
      cancelLabel="Stay"
      onConfirm={noop}
      onCancel={noop}
    />
  ),
  map: () => <FullMapPanel isOpen onClose={noop} fullMapData={fx.fullMapData} difficulty={fx.universe.difficulty} />,
  wonder: () => <WonderReveal reveal={fx.wonderReveal} />,
  'wonder-set': () => <SetCompleteBanner celebration={{ key: 3, sets: [{ id: 'heavySky', label: 'The Heavy Sky', bonus: 450 }] }} />,
  echo: () => <EchoReveal reveal={fx.echoReveal} />,
  // A local provider: the app-root toasts sit at z-[100], under this page's z-[200].
  toasts: () => <ToastProvider><Toasts /></ToastProvider>,
  end: () => <div className="absolute inset-0"><UniverseEndPanel universe={fx.endedUniverse} onReturn={noop} /></div>,
  revelation: () => <RevelationOverlay selfId={REVELATION_ID} onDone={noop} />,
  home: () => <Page><Home /></Page>,
  login: () => <Page><Login /></Page>,
  dashboard: () => <Page><Dashboard /></Page>,
  create: () => <Page><UniverseCreation /></Page>,
  primitives: () => (
    <div className="absolute inset-0 p-12 grid grid-cols-3 gap-12 text-star overflow-auto">
      <div>
        <SectionTitle>Readings</SectionTitle>
        <StatLine label="Galaxies" value="1.2 billion" />
        <StatLine label="Peoples alive" value="3, one yours" />
        <StatLine label="Critical tears" value="2 open" valueClass="text-halpha" />
        <div className="mt-6"><Meter label="Ascension" value={42} color="sodium" /></div>
        <div className="mt-6 flex gap-3 items-center">
          <StatusPill label="Running" color="oiii" /><StatusPill label="Paused" color="sodium" /><StatusPill label="Ended" color="halpha" />
        </div>
        <div className="mt-6 text-[15px] text-star-2">Press <Key>F</Key> to release, <Key>Esc</Key> for everything else.</div>
      </div>
      <div className="space-y-7">
        {[1, 0.82, 0.5, 0.3, 0.1].map((v) => (
          <SpectrumMeter key={v} label="Stability" value={v} readout={`${Math.round(v * 100)}%, ${stabilityWord(v)}`} ends={['steady', 'torn']} ceiling={0.9} />
        ))}
      </div>
      <div className="space-y-5">
        <Segments filled={8} />
        <Segments filled={5} color="hbeta" />
        <Segments filled={2} color="halpha" pulse />
        <Segments filled={7} width={18} height={3} />
        <div className="flex gap-3"><Button variant="primary">Resume</Button><Button>Settings</Button><Button variant="quiet">Leave for the dashboard</Button></div>
        <div className="flex gap-3"><Button variant="primary" disabled>Build seed vault</Button></div>
      </div>
    </div>
  ),
  sheet: () => (
    <Sheet isOpen onClose={noop} title="Chronicle" closeKey="L" lede="What happened in this universe, in the order it happened.">
      <SheetSection title="The first billion years">
        {['The first stars lit.', 'A galaxy merger in the north.', 'Life took hold on an ocean world.'].map((t) => (
          <SheetRow key={t}><StatLine label={t} value="0.4 Gyr" /></SheetRow>
        ))}
      </SheetSection>
      <SheetSection title="Peoples" note="three alive">
        <SheetRow><StatLine label="The sea-born" value="Type 0" valueClass="text-oiii" /></SheetRow>
        <SheetRow muted><StatLine label="An extinct people" value="gone" /></SheetRow>
      </SheetSection>
    </Sheet>
  ),
};

export default function UiSheet() {
  const [params] = useSearchParams();
  const view = params.get('view');
  const bright = params.get('bg') === 'bright';
  const View = VIEWS[view];

  return (
    <div className="fixed inset-0 z-[200] bg-space text-star font-cond overflow-hidden">
      {/* Headless Chrome's virtual time doesn't advance CSS animations, so
          entrances (toast-in) get captured at their first frame. still=1
          shows every element in its settled state - framer-motion too, which
          never advances under virtual time and would stay at opacity 0. */}
      {params.get('still') && <style>{'*, *::before, *::after { animation: none !important; } [style*="opacity: 0"] { opacity: 1 !important; transform: none !important; }'}</style>}
      {bright ? <BrightSky /> : <Starfield />}
      {View ? <View /> : (
        <div className="absolute inset-0 p-12 overflow-auto">
          <h1 className="font-serif font-light text-[40px]">UI sheet</h1>
          <p className="font-serif text-[17px] text-star-2 mt-2">Every Spectral lines surface, with sample data.</p>
          <ul className="mt-6 space-y-1 text-[16px]">
            {Object.keys(VIEWS).map((id) => (
              <li key={id}><a className="underline decoration-star/30 hover:decoration-star" href={`?view=${id}`}>{id}</a></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

