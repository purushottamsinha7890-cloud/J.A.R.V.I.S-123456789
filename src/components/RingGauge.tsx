interface RingGaugeProps {
  label: string;
  value: number; // 0..100
  detail?: string;
}

export function RingGauge({ label, value, detail }: RingGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const size = 58;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - clamped / 100);
  const isHigh = clamped >= 85;
  const strokeColor = isHigh ? 'var(--c-amb)' : 'var(--c-pri)';

  return (
    <div className="flex flex-col items-center gap-1 min-w-0">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--c-bar-bg)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            strokeLinecap="butt"
            className="transition-all duration-500 ease-out"
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center font-mono-num text-[11px] font-semibold"
          style={{ color: isHigh ? 'var(--c-amb)' : 'var(--c-white)' }}
        >
          {clamped}%
        </span>
      </div>
      <span
        className="font-mono-num text-[10px] tracking-[0.1em]"
        style={{ color: 'var(--c-text-med)' }}
      >
        {label}
      </span>
      {detail && (
        <span
          className="font-mono-num text-[9px] truncate max-w-full"
          style={{ color: 'var(--c-text-dim)' }}
        >
          {detail}
        </span>
      )}
    </div>
  );
}
