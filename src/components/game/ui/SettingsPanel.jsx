// src/components/game/ui/SettingsPanel.jsx
//
// In-game options overlay ([ESC]): device/player preferences persisted in
// localStorage via the settings store. Changes apply live - the Phaser
// systems read the store per-frame (or subscribe, for key rebinding).
import { useState } from 'react';
import { getSettings, updateSettings, resetSettings } from '../settings.js';
import { playSfx } from '../audio.js';
import { creditGroups } from '../graphics/remix/sourceLibrary.js';

// Every star, galaxy and planet look is remixed from these images; the
// licences (CC BY 4.0) require the credit to be shown in the game.
const IMAGE_CREDITS = creditGroups();

const CreditsSection = () => (
  <div className="px-5 py-4 border-t border-line">
    <div className="font-mono text-[13px] text-ink">About &amp; credits</div>
    <div className="font-mono text-[10px] text-ink-faint mt-0.5 mb-3">
      Planets and galaxies are remixed from real imagery by:
    </div>
    <ul className="space-y-2">
      {IMAGE_CREDITS.map((g) => (
        <li key={`${g.author}|${g.licence}`} className="font-mono text-[10px] leading-relaxed">
          <span className="text-ink-dim">{g.author}</span>
          <span className="text-ink-faint"> · {g.licence === 'Public domain' ? 'public domain' : g.licence}</span>
          <div className="text-ink-faint">{g.subjects.join(', ')}</div>
        </li>
      ))}
    </ul>
  </div>
);

const OptionButtons = ({ options, value, onSelect }) => (
  <div className="flex gap-1.5">
    {options.map((opt) => (
      <button
        key={opt.value}
        onClick={() => onSelect(opt.value)}
        className={`font-mono text-[11px] tracking-wider px-3 py-1.5 border transition-colors ${
          value === opt.value
            ? 'border-accent text-accent'
            : 'border-line text-ink-dim hover:text-ink hover:border-line-bright'
        }`}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

const VolumeSlider = ({ value, onChange }) => (
  <div className="flex items-center gap-3">
    <input
      type="range"
      min="0"
      max="1"
      step="0.05"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={() => playSfx('uiClick')}
      className="w-36 accent-accent"
    />
    <span className="font-mono text-[12px] text-ink tabular-nums w-11 text-right">
      {Math.round(value * 100)}%
    </span>
  </div>
);

const SettingRow = ({ label, hint, children }) => (
  <div className="flex items-center justify-between gap-6 border-b border-line last:border-b-0 px-5 py-4">
    <div className="min-w-0">
      <div className="font-mono text-[13px] text-ink">{label}</div>
      {hint && <div className="font-mono text-[10px] text-ink-faint mt-0.5">{hint}</div>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

export const SettingsPanel = ({ isOpen, onClose }) => {
  const [settings, setSettings] = useState(getSettings());

  if (!isOpen) return null;

  const change = (patch) => setSettings({ ...updateSettings(patch) });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/85 backdrop-blur-sm">
      <div className="relative w-[90vw] max-w-xl max-h-[85vh] bg-void border border-line overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 shrink-0">
          <div>
            <h2 className="font-sans text-ink font-medium text-lg tracking-wide">Settings</h2>
            <p className="text-ink-faint text-[10px] font-mono tracking-wider uppercase">
              Saved on this device
            </p>
          </div>
          <button
            onClick={onClose}
            className="font-mono text-[11px] tracking-wider text-ink-dim hover:text-ink border border-line-bright hover:border-accent px-3 py-1.5 transition-colors"
          >
            CLOSE [ESC]
          </button>
        </div>

        <div className="overflow-y-auto">

        <SettingRow label="Movement Keys" hint="Rotation, thrust and strafe cluster">
          <OptionButtons
            value={settings.keyboardLayout}
            onSelect={(v) => change({ keyboardLayout: v })}
            options={[
              { value: 'qwerty', label: 'QWERTY · WASD' },
              { value: 'azerty', label: 'AZERTY · ZQSD' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Flight Model" hint="Direct: arrow keys, go where you point (easiest). Assisted/Newtonian: aim the nose then thrust, with more inertia">
          <OptionButtons
            value={settings.flightModel}
            onSelect={(v) => change({ flightModel: v })}
            options={[
              { value: 'direct', label: 'DIRECT' },
              { value: 'assisted', label: 'ASSISTED' },
              { value: 'newtonian', label: 'NEWTONIAN' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Turn Sensitivity" hint="How sharply the ship responds to rotation input">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min="0.2"
              max="2"
              step="0.05"
              value={settings.turnSensitivity}
              onChange={(e) => change({ turnSensitivity: Number(e.target.value) })}
              className="w-36 accent-accent"
            />
            <span className="font-mono text-[12px] text-ink tabular-nums w-11 text-right">
              {Math.round(settings.turnSensitivity * 100)}%
            </span>
          </div>
        </SettingRow>

        <SettingRow label="Camera Shake" hint="Boost rumble and impact feedback">
          <OptionButtons
            value={settings.cameraShake}
            onSelect={(v) => change({ cameraShake: v })}
            options={[
              { value: true, label: 'ON' },
              { value: false, label: 'OFF' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Cinematic FX" hint="Bloom + vignette post-processing (WebGL)">
          <OptionButtons
            value={settings.postFx}
            onSelect={(v) => change({ postFx: v })}
            options={[
              { value: true, label: 'ON' },
              { value: false, label: 'OFF' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Performance Telemetry" hint="Show FPS and frame latency while playing">
          <OptionButtons
            value={settings.performanceTelemetry}
            onSelect={(v) => change({ performanceTelemetry: v })}
            options={[
              { value: true, label: 'ON' },
              { value: false, label: 'OFF' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Graphics Quality" hint="Lower this if browser FPS drops">
          <OptionButtons
            value={settings.graphicsQuality}
            onSelect={(v) => change({ graphicsQuality: v })}
            options={[
              { value: 'low', label: 'LOW' },
              { value: 'medium', label: 'MEDIUM' },
              { value: 'high', label: 'HIGH' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Engine Trail" hint="Ship exhaust particle density">
          <OptionButtons
            value={settings.trailQuality}
            onSelect={(v) => change({ trailQuality: v })}
            options={[
              { value: 'off', label: 'OFF' },
              { value: 'low', label: 'LOW' },
              { value: 'high', label: 'HIGH' },
            ]}
          />
        </SettingRow>

        <SettingRow label="Master Volume" hint="Scales all game audio">
          <VolumeSlider
            value={settings.masterVolume}
            onChange={(v) => change({ masterVolume: v })}
          />
        </SettingRow>

        <SettingRow label="Effects Volume" hint="Scans, minigames, UI, engine hum">
          <VolumeSlider
            value={settings.sfxVolume}
            onChange={(v) => change({ sfxVolume: v })}
          />
        </SettingRow>

        <SettingRow label="Music Volume" hint="The score: follows the era, the hunt and the danger">
          <VolumeSlider
            value={settings.musicVolume}
            onChange={(v) => change({ musicVolume: v })}
          />
        </SettingRow>

        <SettingRow label="Ambience Volume" hint="The deep-space drone">
          <VolumeSlider
            value={settings.ambientVolume}
            onChange={(v) => change({ ambientVolume: v })}
          />
        </SettingRow>

        <SettingRow label="Radar Size" hint="Minimap diameter, top-right of the HUD">
          <OptionButtons
            value={settings.minimapSize}
            onSelect={(v) => change({ minimapSize: v })}
            options={[
              { value: 'small', label: 'SMALL' },
              { value: 'medium', label: 'MEDIUM' },
              { value: 'large', label: 'LARGE' },
            ]}
          />
        </SettingRow>

        <CreditsSection />
        </div>

        <div className="flex justify-end px-5 py-3 border-t border-line shrink-0">
          <button
            onClick={() => setSettings({ ...resetSettings() })}
            className="font-mono text-[10px] tracking-wider uppercase text-ink-faint hover:text-critical transition-colors"
          >
            Reset to defaults
          </button>
        </div>
      </div>
    </div>
  );
};
