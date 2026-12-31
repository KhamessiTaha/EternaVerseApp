// src/components/game/ui/HudLayout.jsx
//
// The five HUD regions, unboxed on space (Spectral lines). PhaserGame renders
// it over the canvas; /dev/ui-sheet renders it with fixtures for screenshots.
//
// Regions keep the places players learned: top-left instrument column, right
// column (radar, readings, controls), bottom-center column (Curator, comet,
// Hunt, telemetry), top-center column (situation, surge, streak). Top-center
// and bottom-center are each ONE flex column - new notices go inside them,
// never pinned separately, so nothing can land on anything else.
//
// Legibility comes from .hud-text (a static text shadow) plus one soft radial
// .hud-shade behind each cluster - never a box, never a backdrop blur.
import { PrimaryInstrument, Console, ControlsHint } from './Panels';
import { PurposePanel } from './PurposePanel';
import { ResearchCounter } from './ResearchCounter';
import { HUDPanel } from './HUDPanel';
import { SurveyStreakOverlay } from './SurveyStreakOverlay';
import SurgeAlarmOverlay from './SurgeAlarmOverlay';
import SituationBanner from './SituationBanner';
import { MinimapPanel } from './MinimapPanel';
import { SignalOverlay } from './SignalOverlay';
import { LifeCometOverlay } from './LifeCometOverlay';
import { DailySurveyCard } from './DailySurveyCard';
import { NarratorOverlay } from './NarratorOverlay';
import { GenesisDirective } from './GenesisDirective';
import { SystemsSpectrum } from './SystemsSpectrum';
import { TeachCard } from './TeachCard';
import { TeachThread } from './TeachThread';

export const HudLayout = ({
  universe, hudData, minimapData, stats, daily, genesisActive, onGenesisComplete, onMapToggle, onOpenLog, teach,
}) => (
  <div className="hud-text contents">
    {/* Currency, primary instrument, and the main-goal tracker - top left.
        Reading order: what you have -> where you are -> what you're for.
        Scrolls inside itself on short screens instead of running into the
        bottom-center column. */}
    <div className="hud-shade" style={{ left: -80, top: -60, width: 560, height: 760 }} />
    <div className="absolute top-8 left-10 z-10 flex flex-col gap-5 max-h-[calc(100vh-4rem)] overflow-y-auto overflow-x-hidden pr-2">
      <ResearchCounter universe={universe} />
      <PrimaryInstrument universe={universe} travel={hudData?.travel} />
      <PurposePanel universe={universe} inducting={genesisActive} />
      {/* A new warden's induction (firstSession.js) takes the last slot;
          the Daily Survey waits until it's over - one list at a time. */}
      <GenesisDirective universe={universe} onComplete={onGenesisComplete} />
      {/* Today's survey: last in reading order - a nudge, not a headline. */}
      {!genesisActive && <DailySurveyCard daily={daily} />}
    </div>

    {/* Right column: radar, readings, controls hint - stacked in normal flow
        so a taller readings list or a resized radar (settings) can never
        overlap the hint below it. Scrolls internally if the viewport is short. */}
    <div className="hud-shade" style={{ right: -100, top: -60, width: 460, height: 680 }} />
    <div className="absolute top-8 right-10 bottom-8 z-10 flex flex-col items-end gap-5 pointer-events-none">
      <div className="pointer-events-auto shrink-0">
        <MinimapPanel minimapData={minimapData} onMapToggle={onMapToggle} />
      </div>
      <div className="pointer-events-auto min-h-0 overflow-y-auto">
        <Console universe={universe} stats={stats} />
      </div>
      <div className="pointer-events-auto shrink-0 mt-auto">
        <ControlsHint teach={teach} />
      </div>
    </div>

    {/* Bottom center: the Curator, the life comet, the Hunt's readout and the
        telemetry, top to bottom, in one column - in flow, nothing here can sit
        on anything else. */}
    <div className="hud-shade" style={{ left: '50%', bottom: -120, width: 900, height: 560, transform: 'translateX(-50%)' }} />
    <div className="absolute bottom-7 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-3 w-max max-w-[min(680px,calc(100vw_-_780px))]">
      <NarratorOverlay universe={universe} hudData={hudData} onOpenLog={onOpenLog} />
      <LifeCometOverlay comet={hudData?.lifeComet} />
      <SignalOverlay signal={hudData?.signal} lead={hudData?.lead} echo={hudData?.echo} />
      <HUDPanel hudData={hudData} />
    </div>

    {/* Top center: one column, in flow, so these stack instead of landing on
        the same spot. Rank order: a SITUATION outranks the surge it's made of,
        and both outrank the scanning streak. */}
    <div className="hud-shade" style={{ left: '50%', top: -90, width: 760, height: 400, transform: 'translateX(-50%)' }} />
    <div className="pointer-events-none absolute top-7 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-3">
      {/* What you know (teaching the hidden systems), and the card for a
          system that just became known. Optional: /dev/ui-sheet may omit it. */}
      {teach && <SystemsSpectrum teach={teach} />}
      {teach && <TeachCard teach={teach} />}
      <SituationBanner situation={hudData?.situation} />
      <SurgeAlarmOverlay surge={hudData?.surge} />
      <SurveyStreakOverlay survey={hudData?.survey} />
    </div>
    {teach?.thread && <TeachThread thread={teach.thread} onDone={teach.onThreadDone} />}
  </div>
);
