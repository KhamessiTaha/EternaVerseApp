// src/components/game/ui/SettingsPanel.jsx
//
// In-game options overlay ([ESC]): device/player preferences persisted in
// localStorage via the settings store. Changes apply live - the Phaser
// systems read the store per-frame (or subscribe, for key rebinding).
import { useState } from 'react';
import { getSettings, updateSettings, resetSettings } from '../settings.js';
import { playSfx } from '../audio.js';
import { creditGroups } from '../graphics/remix/sourceLibrary.js';
import { desktopInfo } from '../../../version';
import { Sheet, SheetSection } from './Sheet';
import { Button } from './primitives';

// Every star, galaxy and planet look is remixed from these images; the
// licences (CC BY 4.0) require the credit to be shown in the game. Every
// group keeps its own line: author, licence, and what was taken from them.
const IMAGE_CREDITS = creditGroups();

const Credits = () => (
  <SheetSection title="About and credits" note="Planets and galaxies are remixed from real imagery by">
    <ul className="space-y-2.5">
      {IMAGE_CREDITS.map((g) => (
        <li key={`${g.author}|${g.licence}`} className="text-[14px] leading-relaxed">
          <span className="text-star">{g.author}</span>
          <span className="text-star-3 ml-2">{g.licence === 'Public domain' ? 'public domain' : g.licence}</span>
          <div className="font-serif text-star-2">{g.subjects.join(', ')}</div>
        </li>
      ))}
    </ul>
  </SheetSection>
);

// A segmented choice in text: the chosen word carries the underline, the way
// tabs and filters do everywhere else in the sheets.
const Choice = ({ options, value, onSelect }) => (
  <div className="flex gap-4" role="radiogroup">
    {options.map((opt) => {
      const on = value === opt.value;
      return (
        <button
          key={String(opt.value)}
          role="radio"
          aria-checked={on}
          onClick={() => onSelect(opt.value)}
          className={`font-cond text-[15px] pb-0.5 border-b-2 transition-colors ${
            on ? 'border-star text-star' : 'border-transparent text-star-3 hover:text-star-2'
          }`}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);

const ON_OFF = [
  { value: true, label: 'On' },
  { value: false, label: 'Off' },
];

const Slider = ({ value, min = 0, max = 1, step = 0.05, onChange, onRelease }) => (
  <div className="flex items-center gap-3">
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onRelease}
      className="w-36 accent-hbeta"
    />
    <span className="text-[15px] text-star tabular-nums w-11 text-right">{Math.round(value * 100)}%</span>
  </div>
);

const Row = ({ label, hint, children }) => (
  <div className="flex items-center justify-between gap-6 py-3 border-t border-star/[0.07] first:border-t-0">
    <div className="min-w-0">
      <div className="text-[16px] text-star">{label}</div>
      {hint && <div className="font-serif text-[14px] text-star-3 mt-0.5 leading-snug">{hint}</div>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

export const SettingsPanel = ({ isOpen, onClose }) => {
  const [settings, setSettings] = useState(getSettings());

  if (!isOpen) return null;

  const change = (patch) => setSettings({ ...updateSettings(patch) });
  const click = () => playSfx('uiClick');

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title="Settings"
      closeKey="Esc"
      lede="Saved on this device. Changes apply at once."
      footer={
        <div className="flex justify-end">
          <Button variant="quiet" onClick={() => setSettings({ ...resetSettings() })}>
            Reset to defaults
          </Button>
        </div>
      }
    >
      <SheetSection title="Controls">
        <Row label="Movement keys" hint="The rotation, thrust and strafe cluster">
          <Choice
            value={settings.keyboardLayout}
            onSelect={(v) => change({ keyboardLayout: v })}
            options={[
              { value: 'qwerty', label: 'QWERTY (WASD)' },
              { value: 'azerty', label: 'AZERTY (ZQSD)' },
            ]}
          />
        </Row>
        <Row label="Flight model" hint="Direct goes where you point, the easiest. Assisted and Newtonian aim the nose then thrust, with more inertia.">
          <Choice
            value={settings.flightModel}
            onSelect={(v) => change({ flightModel: v })}
            options={[
              { value: 'direct', label: 'Direct' },
              { value: 'assisted', label: 'Assisted' },
              { value: 'newtonian', label: 'Newtonian' },
            ]}
          />
        </Row>
        <Row label="Turn sensitivity" hint="How sharply the ship answers rotation">
          <Slider
            value={settings.turnSensitivity}
            min={0.2}
            max={2}
            onChange={(v) => change({ turnSensitivity: v })}
          />
        </Row>
      </SheetSection>

      <SheetSection title="Picture">
        <Row label="Graphics quality" hint="Lower this if the frame rate drops">
          <Choice
            value={settings.graphicsQuality}
            onSelect={(v) => change({ graphicsQuality: v })}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
            ]}
          />
        </Row>
        <Row label="Cinematic effects" hint="Bloom and vignette (WebGL)">
          <Choice value={settings.postFx} onSelect={(v) => change({ postFx: v })} options={ON_OFF} />
        </Row>
        <Row label="Engine trail" hint="Exhaust particle density">
          <Choice
            value={settings.trailQuality}
            onSelect={(v) => change({ trailQuality: v })}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'low', label: 'Low' },
              { value: 'high', label: 'High' },
            ]}
          />
        </Row>
        <Row label="Camera shake" hint="Boost rumble and impact feedback">
          <Choice value={settings.cameraShake} onSelect={(v) => change({ cameraShake: v })} options={ON_OFF} />
        </Row>
        {desktopInfo()?.offline && (
          <Row label="Play the intro at launch" hint="The title sequence when the game opens">
            <Choice value={settings.launchIntro} onSelect={(v) => change({ launchIntro: v })} options={ON_OFF} />
          </Row>
        )}
        <Row label="Radar size" hint="The minimap, top right of the screen">
          <Choice
            value={settings.minimapSize}
            onSelect={(v) => change({ minimapSize: v })}
            options={[
              { value: 'small', label: 'Small' },
              { value: 'medium', label: 'Medium' },
              { value: 'large', label: 'Large' },
            ]}
          />
        </Row>
        <Row label="Performance readout" hint="Frame rate and frame time while playing">
          <Choice
            value={settings.performanceTelemetry}
            onSelect={(v) => change({ performanceTelemetry: v })}
            options={ON_OFF}
          />
        </Row>
      </SheetSection>

      <SheetSection title="Sound">
        <Row label="Master volume" hint="Scales all game audio">
          <Slider value={settings.masterVolume} onChange={(v) => change({ masterVolume: v })} onRelease={click} />
        </Row>
        <Row label="Effects" hint="Scans, minigames, interface, engine hum">
          <Slider value={settings.sfxVolume} onChange={(v) => change({ sfxVolume: v })} onRelease={click} />
        </Row>
        <Row label="Music" hint="The score follows the era, the hunt and the danger">
          <Slider value={settings.musicVolume} onChange={(v) => change({ musicVolume: v })} onRelease={click} />
        </Row>
        <Row label="Ambience" hint="The deep-space drone">
          <Slider value={settings.ambientVolume} onChange={(v) => change({ ambientVolume: v })} onRelease={click} />
        </Row>
      </SheetSection>

      <SheetSection title="The Curator">
        <Row label="Voice" hint="Spoken: George reads every line. Blips: the old chirp. Silent: text only.">
          <Choice
            value={settings.curatorVoice}
            onSelect={(v) => change({ curatorVoice: v })}
            options={[
              { value: 'spoken', label: 'Spoken' },
              { value: 'blips', label: 'Blips' },
              { value: 'silent', label: 'Silent' },
            ]}
          />
        </Row>
        <Row label="Voice volume" hint="How loud the Curator speaks">
          <Slider value={settings.curatorVoiceVolume} onChange={(v) => change({ curatorVoiceVolume: v })} onRelease={() => playSfx('curatorChirp', { up: true })} />
        </Row>
        <Row label="Text speed" hint="How fast its words appear. With the voice on, the words follow the voice.">
          <Choice
            value={settings.curatorTextSpeed}
            onSelect={(v) => change({ curatorTextSpeed: v })}
            options={[
              { value: 'slow', label: 'Slow' },
              { value: 'normal', label: 'Normal' },
              { value: 'fast', label: 'Fast' },
              { value: 'instant', label: 'Instant' },
            ]}
          />
        </Row>
        <Row label="Chatter" hint="Quiet: no musings or questions. Essential: only warnings, teaching, and what you ask.">
          <Choice
            value={settings.curatorChatter}
            onSelect={(v) => change({ curatorChatter: v })}
            options={[
              { value: 'talkative', label: 'Talkative' },
              { value: 'quiet', label: 'Quiet' },
              { value: 'essential', label: 'Essential' },
            ]}
          />
        </Row>
      </SheetSection>

      <Credits />
    </Sheet>
  );
};
