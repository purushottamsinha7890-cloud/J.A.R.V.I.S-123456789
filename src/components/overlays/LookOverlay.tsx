import { ACCENTS, DEFAULT_LOOK } from '../../theme';
import type { LookConfig } from '../../types';
import { OverlayFrame } from './OverlayFrame';

interface LookOverlayProps {
  look: LookConfig;
  onChange: (next: LookConfig) => void;
  onClose: () => void;
}

function SegRow<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Array<{ value: T; label: string }>;
  value: T;
  onPick: (v: T) => void;
}) {
  return (
    <div className="grid grid-cols-[112px_1fr] items-center gap-3">
      <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
        {label}
      </span>
      <div className="flex gap-1.5">
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onPick(opt.value)}
              className="flex-1 h-7 px-2 font-mono-num text-[10px] tracking-[0.1em] border cursor-pointer transition-colors whitespace-nowrap"
              style={{
                borderColor: active ? 'var(--c-pri)' : 'var(--c-border-a)',
                backgroundColor: active ? 'var(--c-pri-gho)' : 'transparent',
                color: active ? 'var(--c-white)' : 'var(--c-text-dim)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function LookOverlay({ look, onChange, onClose }: LookOverlayProps) {
  const update = <K extends keyof LookConfig>(key: K, value: LookConfig[K]) => {
    onChange({ ...look, [key]: value });
  };

  const toggleModule = (key: keyof LookConfig['modules']) => {
    onChange({
      ...look,
      modules: { ...look.modules, [key]: !look.modules[key] },
    });
  };

  return (
    <OverlayFrame
      title="APPEARANCE"
      subtitle="Changes apply live and save automatically in your browser."
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={() => onChange(DEFAULT_LOOK)}
          className="font-mono-num text-[10px] tracking-[0.12em] cursor-pointer hover:underline"
          style={{ color: 'var(--c-text-dim)' }}
        >
          RESET TO DEFAULT
        </button>
      }
    >
      <div className="space-y-4">
        <SegRow
          label="CENTRE"
          value={look.centre}
          options={[
            { value: 'deck', label: 'ARC CORE' },
            { value: 'core', label: 'REACTOR' },
            { value: 'face', label: 'FACE' },
          ]}
          onPick={(v) => update('centre', v)}
        />

        {/* Color Swatches */}
        <div className="grid grid-cols-[112px_1fr] items-center gap-3">
          <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
            COLOUR
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {ACCENTS.map((s) => {
              const selected = look.accent.toLowerCase() === s.hex.toLowerCase();
              return (
                <button
                  key={s.hex}
                  type="button"
                  onClick={() => update('accent', s.hex)}
                  title={s.name}
                  aria-label={s.name}
                  className="w-6 h-6 rounded-full cursor-pointer transition-transform hover:scale-110"
                  style={{
                    backgroundColor: s.hex,
                    outline: selected ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.2)',
                    outlineOffset: selected ? '2px' : '0px',
                  }}
                />
              );
            })}
            <label
              className="ml-auto h-7 px-2.5 flex items-center gap-1.5 border font-mono-num text-[10px] tracking-[0.1em] cursor-pointer"
              style={{ borderColor: 'var(--c-border-a)', color: 'var(--c-text-dim)' }}
            >
              CUSTOM
              <input
                type="color"
                value={look.accent}
                onChange={(e) => update('accent', e.target.value)}
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer"
              />
            </label>
          </div>
        </div>

        <SegRow
          label="PANELS"
          value={look.panels}
          options={[
            { value: 'hud', label: 'HUD' },
            { value: 'classic', label: 'CLASSIC' },
          ]}
          onPick={(v) => update('panels', v)}
        />

        <SegRow
          label="BACKGROUND"
          value={look.backdrop}
          options={[
            { value: 'grid', label: 'GRID' },
            { value: 'hex', label: 'HEX' },
            { value: 'stars', label: 'STARS' },
            { value: 'plain', label: 'PLAIN' },
          ]}
          onPick={(v) => update('backdrop', v)}
        />

        <SegRow
          label="MOTION"
          value={look.motion}
          options={[
            { value: 'full', label: 'FULL' },
            { value: 'calm', label: 'CALM' },
            { value: 'off', label: 'STILL' },
          ]}
          onPick={(v) => update('motion', v)}
        />

        {/* Sliders */}
        <div className="grid grid-cols-[112px_1fr_38px] items-center gap-3">
          <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
            GLOW
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={look.glow}
            onChange={(e) => update('glow', Number(e.target.value))}
            className="w-full accent-[var(--c-pri)] cursor-pointer"
          />
          <span className="font-mono-num text-[10px] text-right" style={{ color: 'var(--c-text-dim)' }}>
            {look.glow}%
          </span>
        </div>

        <div className="grid grid-cols-[112px_1fr_38px] items-center gap-3">
          <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
            PANEL GLASS
          </span>
          <input
            type="range"
            min={10}
            max={100}
            value={look.glass}
            onChange={(e) => update('glass', Number(e.target.value))}
            className="w-full accent-[var(--c-pri)] cursor-pointer"
          />
          <span className="font-mono-num text-[10px] text-right" style={{ color: 'var(--c-text-dim)' }}>
            {look.glass}%
          </span>
        </div>

        {/* Effects Toggles */}
        <div className="grid grid-cols-[112px_1fr] items-center gap-3">
          <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
            EFFECTS
          </span>
          <div className="flex gap-1.5">
            {(
              [
                ['parallax', 'PARALLAX'],
                ['scanlines', 'SCANLINES'],
                ['boot', 'START-UP'],
              ] as const
            ).map(([k, lbl]) => {
              const on = Boolean(look[k]);
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => update(k, !on)}
                  className="flex-1 h-7 px-2 font-mono-num text-[10px] tracking-[0.08em] border cursor-pointer"
                  style={{
                    borderColor: on ? 'var(--c-pri)' : 'var(--c-border-a)',
                    backgroundColor: on ? 'var(--c-pri-gho)' : 'transparent',
                    color: on ? 'var(--c-white)' : 'var(--c-text-dim)',
                  }}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visible Modules */}
        <div className="grid grid-cols-[112px_1fr] items-center gap-3">
          <span className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-med)' }}>
            PANELS SHOWN
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                ['systems', 'SYSTEMS'],
                ['environment', 'CLIMATE'],
                ['network', 'NETWORK'],
                ['tasks', 'TASKS'],
              ] as const
            ).map(([k, lbl]) => {
              const on = look.modules[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleModule(k)}
                  className="h-7 px-2 font-mono-num text-[10px] tracking-[0.08em] border cursor-pointer"
                  style={{
                    borderColor: on ? 'var(--c-pri)' : 'var(--c-border-a)',
                    backgroundColor: on ? 'var(--c-pri-gho)' : 'transparent',
                    color: on ? 'var(--c-white)' : 'var(--c-text-dim)',
                  }}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </OverlayFrame>
  );
}
