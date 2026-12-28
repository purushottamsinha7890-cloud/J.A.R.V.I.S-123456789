import {
  Sliders,
  Palette,
  Puzzle,
  Brain,
  MonitorUp,
  Settings2,
  Lock,
} from 'lucide-react';
import type { OverlayId } from '../types';

interface DockProps {
  activeOverlay: OverlayId;
  onToggle: (id: OverlayId) => void;
  hasPin: boolean;
  onLock: () => void;
  memoryCount: number;
}

const ITEMS: Array<{ id: Exclude<OverlayId, null>; label: string; icon: typeof Settings2 }> = [
  { id: 'setup', label: 'Setup', icon: Settings2 },
  { id: 'controls', label: 'Controls', icon: Sliders },
  { id: 'look', label: 'Look', icon: Palette },
  { id: 'plugins', label: 'Plugins', icon: Puzzle },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'screen', label: 'Screen', icon: MonitorUp },
];

export function Dock({ activeOverlay, onToggle, hasPin, onLock, memoryCount }: DockProps) {
  return (
    <nav
      aria-label="HUD Dock"
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 sm:gap-3 px-3 py-1.5"
    >
      <div
        className="flex items-center gap-2 sm:gap-3 px-3 py-1.5 rounded-full border backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--c-panel) 84%, transparent)',
          borderColor: 'var(--c-border-b)',
        }}
      >
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeOverlay === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onToggle(active ? null : item.id)}
              title={item.label}
              aria-pressed={active}
              className="group relative flex flex-col items-center justify-center gap-0.5 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--c-pri)] rounded-full transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span
                className="relative flex items-center justify-center w-10 h-10 rounded-full border transition-all duration-150"
                style={{
                  borderColor: active ? 'var(--c-pri)' : 'var(--c-border-b)',
                  backgroundColor: active ? 'var(--c-pri-gho)' : 'transparent',
                  color: active ? 'var(--c-white)' : 'var(--c-text-med)',
                  boxShadow: active
                    ? '0 0 16px color-mix(in srgb, var(--c-pri) 42%, transparent)'
                    : 'none',
                }}
              >
                <Icon className="w-4 h-4" strokeWidth={1.75} />
                {item.id === 'memory' && memoryCount > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full flex items-center justify-center font-mono-num text-[9px] font-semibold"
                    style={{
                      backgroundColor: 'var(--c-pri)',
                      color: 'var(--c-bg)',
                    }}
                  >
                    {memoryCount > 99 ? '99' : memoryCount}
                  </span>
                )}
              </span>
              <span
                className="font-mono-num text-[9px] tracking-[0.08em] whitespace-nowrap"
                style={{ color: active ? 'var(--c-white)' : 'var(--c-text-dim)' }}
              >
                {item.label}
              </span>
            </button>
          );
        })}

        {hasPin && (
          <>
            <span
              className="h-7 w-px mx-0.5"
              style={{ backgroundColor: 'var(--c-border)' }}
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={onLock}
              title="Lock HUD"
              className="flex flex-col items-center justify-center gap-0.5 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--c-amb)] rounded-full transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span
                className="flex items-center justify-center w-10 h-10 rounded-full border transition-colors"
                style={{
                  borderColor: 'color-mix(in srgb, var(--c-amb) 55%, transparent)',
                  color: 'var(--c-amb)',
                }}
              >
                <Lock className="w-4 h-4" strokeWidth={1.75} />
              </span>
              <span
                className="font-mono-num text-[9px] tracking-[0.08em]"
                style={{ color: 'var(--c-amb)' }}
              >
                Lock
              </span>
            </button>
          </>
        )}
      </div>
    </nav>
  );
}
