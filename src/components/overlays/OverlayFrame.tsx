import type { ReactNode } from 'react';

interface OverlayFrameProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}

export function OverlayFrame({
  title,
  subtitle,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-xl',
}: OverlayFrameProps) {
  return (
    <div
      className="fixed inset-x-0 top-14 bottom-20 z-40 flex items-center justify-center p-4 pointer-events-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`relative pointer-events-auto w-full ${maxWidthClass} max-h-full flex flex-col border backdrop-blur-xl animate-hud-boot`}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--c-panel) 94%, transparent)',
          borderColor: 'var(--c-border-b)',
          boxShadow: 'inset 0 1px 0 color-mix(in srgb, var(--c-pri) 55%, transparent), 0 24px 64px rgba(0,0,0,0.65)',
        }}
      >
        {/* Corner brackets */}
        <span aria-hidden="true" className="pointer-events-none absolute -top-px -left-px w-3.5 h-3.5 border-t-2 border-l-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span aria-hidden="true" className="pointer-events-none absolute -top-px -right-px w-3.5 h-3.5 border-t-2 border-r-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-px -left-px w-3.5 h-3.5 border-b-2 border-l-2" style={{ borderColor: 'var(--c-pri)' }} />
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-px -right-px w-3.5 h-3.5 border-b-2 border-r-2" style={{ borderColor: 'var(--c-pri)' }} />

        {/* Header */}
        <div
          className="flex items-start justify-between gap-4 px-5 py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--c-border)' }}
        >
          <div className="min-w-0">
            <h2
              className="font-display text-lg font-semibold tracking-[0.18em] leading-tight"
              style={{ color: 'var(--c-pri)' }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--c-text-dim)' }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 font-display text-xs font-semibold tracking-[0.16em] cursor-pointer shrink-0 transition-colors"
            style={{
              backgroundColor: 'var(--c-pri)',
              color: 'var(--c-bg)',
            }}
          >
            DONE
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto hud-scroll px-5 py-4">
          {children}
        </div>

        {/* Optional Footer */}
        {footer && (
          <div
            className="px-5 py-3 border-t shrink-0 flex items-center justify-between gap-3"
            style={{ borderColor: 'var(--c-border)' }}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
