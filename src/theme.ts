import type { LookConfig, AssistantSettings } from './types';

export const ACCENTS = [
  { name: 'CYAN', hex: '#00d4ff' },
  { name: 'ICE', hex: '#8fe3ff' },
  { name: 'EMERALD', hex: '#00ffa3' },
  { name: 'GOLD', hex: '#ffc233' },
  { name: 'CRIMSON', hex: '#ff3b5c' },
  { name: 'VIOLET', hex: '#a879ff' },
  { name: 'WHITE', hex: '#d8e6ee' },
] as const;

export const DEFAULT_LOOK: LookConfig = {
  centre: 'deck',
  accent: '#00d4ff',
  panels: 'hud',
  backdrop: 'grid',
  motion: 'full',
  glow: 70,
  glass: 55,
  parallax: true,
  scanlines: false,
  boot: true,
  modules: {
    systems: true,
    environment: true,
    network: true,
    tasks: true,
  },
};

export const DEFAULT_SETTINGS: AssistantSettings = {
  assistantName: 'JARVIS',
  userName: '',
  defaultCity: 'San Francisco',
  autoSpeak: true,
  speechRate: 1.0,
  voiceName: 'Charon',
  voiceLang: 'auto',
  wakeWordEnabled: true,
  lockPinHash: null,
  lockPinSalt: null,
};

// Base Mark LVIII teal palette (from gui/theme.py)
const BASE_PALETTE: Record<string, string> = {
  bg: '#00060a',
  panel: '#010d14',
  panel2: '#010f18',
  border: '#0d3347',
  borderB: '#1a5c7a',
  borderA: '#0f4060',
  pri: '#00d4ff',
  priDim: '#007a99',
  priGho: '#001f2e',
  text: '#8ffcff',
  textDim: '#3a8a9a',
  textMed: '#5ab8cc',
  white: '#d8f8ff',
  dark: '#000d14',
  barBg: '#011520',
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

function hsvToHex(h: number, s: number, v: number): string {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  let r = 0,
    g = 0,
    b = 0;
  switch (i % 6) {
    case 0:
      r = v; g = t; b = p; break;
    case 1:
      r = q; g = v; b = p; break;
    case 2:
      r = p; g = v; b = t; break;
    case 3:
      r = p; g = q; b = v; break;
    case 4:
      r = t; g = p; b = v; break;
    case 5:
      r = v; g = p; b = q; break;
  }
  const toHex = (c: number) =>
    Math.max(0, Math.min(255, Math.round(c * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export interface DerivedPalette {
  bg: string;
  panel: string;
  panel2: string;
  border: string;
  borderB: string;
  borderA: string;
  pri: string;
  priDim: string;
  priGho: string;
  text: string;
  textDim: string;
  textMed: string;
  white: string;
  dark: string;
  barBg: string;
  amb: string;
  green: string;
  red: string;
}

/**
 * Re-derives the entire Mark LVIII palette from the chosen accent hex
 * by preserving brightness/saturation ratios and shifting hue (matching gui/theme.py).
 */
export function derivePalette(accentHex: string): DerivedPalette {
  const valid = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : DEFAULT_LOOK.accent;
  const [br, bg, bb] = hexToRgb(BASE_PALETTE.pri);
  const [baseH, baseS] = rgbToHsv(br, bg, bb);

  const [ar, ag, ab] = hexToRgb(valid);
  const [accH, accS] = rgbToHsv(ar, ag, ab);

  const hueShift = accH - baseH;
  const satScale = baseS > 0 ? Math.min(1, accS / baseS) : 1;

  const shift = (hex: string) => {
    const [r, g, b] = hexToRgb(hex);
    const [h, s, v] = rgbToHsv(r, g, b);
    const nh = (h + hueShift + 1) % 1;
    const ns = Math.max(0, Math.min(1, s * (accS < 0.2 ? satScale : 1)));
    return hsvToHex(nh, ns, v);
  };

  return {
    bg: shift(BASE_PALETTE.bg),
    panel: shift(BASE_PALETTE.panel),
    panel2: shift(BASE_PALETTE.panel2),
    border: shift(BASE_PALETTE.border),
    borderB: shift(BASE_PALETTE.borderB),
    borderA: shift(BASE_PALETTE.borderA),
    pri: valid,
    priDim: shift(BASE_PALETTE.priDim),
    priGho: shift(BASE_PALETTE.priGho),
    text: shift(BASE_PALETTE.text),
    textDim: shift(BASE_PALETTE.textDim),
    textMed: shift(BASE_PALETTE.textMed),
    white: shift(BASE_PALETTE.white),
    dark: shift(BASE_PALETTE.dark),
    barBg: shift(BASE_PALETTE.barBg),
    amb: '#ffb547',
    green: '#00ff88',
    red: '#ff3355',
  };
}

export function applyPaletteToRoot(look: LookConfig): DerivedPalette {
  const p = derivePalette(look.accent);
  const root = document.documentElement;
  root.style.setProperty('--c-bg', p.bg);
  root.style.setProperty('--c-panel', p.panel);
  root.style.setProperty('--c-panel2', p.panel2);
  root.style.setProperty('--c-border', p.border);
  root.style.setProperty('--c-border-b', p.borderB);
  root.style.setProperty('--c-border-a', p.borderA);
  root.style.setProperty('--c-pri', p.pri);
  root.style.setProperty('--c-pri-dim', p.priDim);
  root.style.setProperty('--c-pri-gho', p.priGho);
  root.style.setProperty('--c-text', p.text);
  root.style.setProperty('--c-text-dim', p.textDim);
  root.style.setProperty('--c-text-med', p.textMed);
  root.style.setProperty('--c-white', p.white);
  root.style.setProperty('--c-dark', p.dark);
  root.style.setProperty('--c-bar-bg', p.barBg);
  root.style.setProperty('--hud-glow', String(look.glow / 100));
  root.style.setProperty('--hud-glass', String(look.glass / 100));
  return p;
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}
