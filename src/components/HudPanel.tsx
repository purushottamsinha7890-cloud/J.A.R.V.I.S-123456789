import type { ReactNode } from 'react';
import type { PanelStyle } from '../types';

interface HudPanelProps {
  index?: string;
  title: string;
  styleMode: PanelStyle;
  rightSlot?: ReactNode;
  className?: string;
  children: ReactNode;
  delayMs?: number;
}

export function HudPanel({
  index,
  title,
  styleMode,
  rightSlot,
  className = '',
  children,
  delayMs = 0,
}: HudPanelProps) {
  const isHud = styleMode === 'hud';

  return (
    <section
      className={`hud-panel ${
        isHud ? 'hud-panel-hud' : 'hud-panel-classic rounded-sm'
      } animate-hud-boot flex flex-col min-h-0 ${className}`}
      style={{ animationDelay: `${delayMs}ms` }}
    >
      {/* Mark LVIII corner brackets (HUD style only) */}
      {isHud && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -left-px w-2.5 h-2.5 border-t border-l"
            style={{ borderColor: 'var(--c-pri)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-px -right-px w-2.5 h-2.5 border-t border-r"
            style={{ borderColor: 'var(--c-pri)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l"
            style={{ borderColor: 'var(--c-pri)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r"
            style={{ borderColor: 'var(--c-pri)' }}
          />
        </>
      )}

      {/* Header bar */}
      <header
        className="flex items-center justify-between gap-2 px-3 py-1.5 border-b shrink-0"
        style={{
          borderColor: isHud ? 'var(--c-border-b)' : 'var(--c-border)',
          background: isHud
            ? 'linear-gradient(90deg, color-mix(in srgb, var(--c-pri) 14%, transparent), transparent)'
            : 'transparent',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {index && (
            <span
              className="font-mono-num text-[10px] tracking-wider shrink-0"
              style={{ color: 'var(--c-pri)' }}
            >
              {index}
            </span>
          )}
          <h2
            className="font-display text-[13px] font-semibold tracking-[0.14em] truncate"
            style={{ color: 'var(--c-white)' }}
          >
            {title}
          </h2>
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </header>

      <div className="flex-1 min-h-0 p-3">{children}</div>
    </section>
  );
}
