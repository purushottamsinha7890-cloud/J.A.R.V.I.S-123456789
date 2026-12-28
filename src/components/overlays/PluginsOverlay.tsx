import { ArrowUpRight } from 'lucide-react';
import { OverlayFrame } from './OverlayFrame';

interface PluginsOverlayProps {
  onRunPrompt: (prompt: string) => void;
  onClose: () => void;
}

interface Capability {
  name: string;
  description: string;
  status: 'BUILT IN' | 'DESKTOP ONLY';
  testPrompt?: string;
}

const CAPABILITIES: Capability[] = [
  {
    name: 'Live Web Search',
    description: 'Grounded web queries via Google Search with verified source citations.',
    status: 'BUILT IN',
    testPrompt: 'What are the most notable AI software releases from this week?',
  },
  {
    name: 'Weather Telemetry',
    description: 'Real-time temperature, humidity, wind, and daily high/low via Open-Meteo.',
    status: 'BUILT IN',
    testPrompt: 'What is the current weather in Tokyo?',
  },
  {
    name: 'Vision & Screen Analysis',
    description: 'Inspect webcam snapshots, screen captures, or uploaded images with Gemini vision.',
    status: 'BUILT IN',
  },
  {
    name: 'Long-Term Memory',
    description: 'Automatic extraction and local storage of user preferences and context.',
    status: 'BUILT IN',
    testPrompt: 'Remember that I prefer concise, direct bullet points.',
  },
  {
    name: 'Background Research Tasks',
    description: 'Queued multi-source Markdown briefings with source links in the Tasks panel.',
    status: 'BUILT IN',
    testPrompt: 'Queue a research task on recent solid-state battery breakthroughs.',
  },
  {
    name: 'Live HUD Customization',
    description: 'Voice or text control of centerpiece, accent hue, backdrop, panels, and motion.',
    status: 'BUILT IN',
    testPrompt: 'Switch the centerpiece to the 3D reactor and use emerald accent color.',
  },
  {
    name: 'Routines & Schedules',
    description: 'Create and track daily reminders and recurring assistant prompts.',
    status: 'BUILT IN',
    testPrompt: 'Add a routine called Morning Briefing for Daily 08:30.',
  },
  {
    name: 'Native Window Control',
    description: 'Minimise, snap, and move OS windows across monitors by app name (Windows / macOS / Linux).',
    status: 'DESKTOP ONLY',
  },
  {
    name: 'Face Lock & OS Input Hold',
    description: 'YuNet / SFace local ONNX biometric lock daemon controlling desktop input.',
    status: 'DESKTOP ONLY',
  },
  {
    name: 'Offline Local Engines',
    description: 'Local Ollama LLMs, Whisper CPU STT, and Piper TTS without cloud API calls.',
    status: 'DESKTOP ONLY',
  },
];

export function PluginsOverlay({ onRunPrompt, onClose }: PluginsOverlayProps) {
  return (
    <OverlayFrame
      title="PLUGINS & CAPABILITIES"
      subtitle="Built-in web tools run live here; native OS modules require the desktop Mark LVIII runtime."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="divide-y" style={{ borderColor: 'var(--c-border)' }}>
        {CAPABILITIES.map((cap) => {
          const isBuiltIn = cap.status === 'BUILT IN';
          return (
            <div
              key={cap.name}
              className="py-3 flex items-start justify-between gap-4"
              style={{ borderColor: 'var(--c-border)' }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-sm font-medium" style={{ color: 'var(--c-white)' }}>
                    {cap.name}
                  </h3>
                  <span
                    className="font-mono-num text-[9px] tracking-[0.12em]"
                    style={{ color: isBuiltIn ? 'var(--c-green)' : 'var(--c-text-dim)' }}
                  >
                    {cap.status}
                  </span>
                </div>
                <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--c-text-med)' }}>
                  {cap.description}
                </p>
              </div>
              {isBuiltIn && cap.testPrompt && (
                <button
                  type="button"
                  onClick={() => {
                    onRunPrompt(cap.testPrompt!);
                    onClose();
                  }}
                  className="shrink-0 h-7 px-2.5 border flex items-center gap-1 font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:bg-[var(--c-pri-gho)]"
                  style={{ borderColor: 'var(--c-border-b)', color: 'var(--c-text)' }}
                >
                  TEST
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </OverlayFrame>
  );
}
