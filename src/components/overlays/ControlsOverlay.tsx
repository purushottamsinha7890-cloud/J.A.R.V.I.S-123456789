import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Play, Volume2, Square } from 'lucide-react';
import type { AssistantSettings, RoutineItem, TtsVoice } from '../../types';
import { OverlayFrame } from './OverlayFrame';

export const UPLOADED_VOICE_CLIP_URL =
  '/assets/aistudio/Voicy_Impossible_To_Synthesize_fa607de7.mp3';

const VOICE_OPTIONS: Array<{ id: TtsVoice; label: string }> = [
  { id: 'Charon', label: 'Charon (Deep British)' },
  { id: 'Fenrir', label: 'Fenrir (Bold Baritone)' },
  { id: 'Puck', label: 'Puck (Crisp)' },
  { id: 'Kore', label: 'Kore (Composed)' },
  { id: 'Zephyr', label: 'Zephyr (Light)' },
];

interface ControlsOverlayProps {
  settings: AssistantSettings;
  onUpdateSettings: (next: AssistantSettings) => void;
  onPlayUploadedClip: () => void;
  onStopAudio: () => void;
  onTestVoice: () => void;
  isSpeaking: boolean;
  routines: RoutineItem[];
  onAddRoutine: (title: string, schedule: string, prompt: string) => void;
  onToggleRoutine: (id: string) => void;
  onDeleteRoutine: (id: string) => void;
  onRunRoutineNow: (routine: RoutineItem) => void;
  onQueueResearch: (title: string, query: string) => void;
  onClose: () => void;
}

export function ControlsOverlay({
  settings,
  onUpdateSettings,
  onPlayUploadedClip,
  onStopAudio,
  onTestVoice,
  isSpeaking,
  routines,
  onAddRoutine,
  onToggleRoutine,
  onDeleteRoutine,
  onRunRoutineNow,
  onQueueResearch,
  onClose,
}: ControlsOverlayProps) {
  const [rTitle, setRTitle] = useState('');
  const [rSchedule, setRSchedule] = useState('Daily 08:30');
  const [rPrompt, setRPrompt] = useState('');

  const [tTitle, setTTitle] = useState('');
  const [tQuery, setTQuery] = useState('');

  const handleAddRoutine = (e: FormEvent) => {
    e.preventDefault();
    if (!rTitle.trim()) return;
    onAddRoutine(rTitle.trim(), rSchedule.trim() || 'Daily', rPrompt.trim() || rTitle.trim());
    setRTitle('');
    setRPrompt('');
  };

  const handleLaunchResearch = (e: FormEvent) => {
    e.preventDefault();
    if (!tQuery.trim()) return;
    onQueueResearch(tTitle.trim() || tQuery.trim().slice(0, 40), tQuery.trim());
    setTTitle('');
    setTQuery('');
    onClose();
  };

  return (
    <OverlayFrame
      title="CONTROLS"
      subtitle="Voice synthesis, recurring routines, and background deep research tasks."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Voice Settings */}
        <div>
          <h3 className="font-mono-num text-[10px] tracking-[0.16em] mb-2.5" style={{ color: 'var(--c-pri)' }}>
            VOICE OUTPUT
          </h3>
          <div className="space-y-3 pb-4 border-b" style={{ borderColor: 'var(--c-border)' }}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--c-white)' }}>
                <input
                  type="checkbox"
                  checked={settings.autoSpeak}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, autoSpeak: e.target.checked })
                  }
                  className="accent-[var(--c-pri)]"
                />
                Speak replies aloud
              </label>
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--c-white)' }}>
                <input
                  type="checkbox"
                  checked={settings.wakeWordEnabled ?? true}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, wakeWordEnabled: e.target.checked })
                  }
                  className="accent-[var(--c-green)]"
                />
                Wake word (&ldquo;Hi Jarvis&rdquo;)
              </label>
              <div className="flex items-center gap-3 sm:ml-auto">
                <span className="font-mono-num text-[10px]" style={{ color: 'var(--c-text-dim)' }}>
                  RATE {settings.speechRate.toFixed(2)}×
                </span>
                <input
                  type="range"
                  min={0.8}
                  max={1.4}
                  step={0.05}
                  value={settings.speechRate}
                  onChange={(e) =>
                    onUpdateSettings({ ...settings, speechRate: Number(e.target.value) })
                  }
                  className="w-24 accent-[var(--c-pri)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={settings.voiceLang || 'auto'}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    voiceLang: e.target.value as AssistantSettings['voiceLang'],
                  })
                }
                aria-label="Voice language"
                className="h-8 px-2.5 text-xs border focus:outline-none font-mono-num"
                style={{
                  backgroundColor: 'var(--c-dark)',
                  borderColor: 'var(--c-border-a)',
                  color: 'var(--c-white)',
                }}
              >
                <option value="auto">Auto (Hindi + English)</option>
                <option value="hi-IN">Hindi (हिन्दी)</option>
                <option value="en-US">English</option>
              </select>
              <select
                value={settings.voiceName || 'Charon'}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, voiceName: e.target.value as TtsVoice })
                }
                aria-label="Assistant voice"
                className="flex-1 min-w-[160px] h-8 px-2.5 text-xs border focus:outline-none font-mono-num"
                style={{
                  backgroundColor: 'var(--c-dark)',
                  borderColor: 'var(--c-border-a)',
                  color: 'var(--c-white)',
                }}
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={isSpeaking ? onStopAudio : onTestVoice}
                className="h-8 px-3 border flex items-center gap-1.5 font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:bg-[var(--c-pri-gho)]"
                style={{ borderColor: 'var(--c-border-b)', color: 'var(--c-white)' }}
              >
                {isSpeaking ? <Square className="w-3 h-3" /> : <Volume2 className="w-3.5 h-3.5" />}
                {isSpeaking ? 'STOP' : 'TEST VOICE'}
              </button>
              <button
                type="button"
                onClick={onPlayUploadedClip}
                className="h-8 px-3 border flex items-center gap-1.5 font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:bg-[var(--c-pri-gho)]"
                style={{ borderColor: 'var(--c-amb)', color: 'var(--c-amb)' }}
              >
                <Play className="w-3 h-3" />
                PLAY CLIP
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <p className="text-[11px]" style={{ color: 'var(--c-text-dim)' }}>
                Reference clip attached: <span style={{ color: 'var(--c-text-med)' }}>"Unfortunately, it is impossible to synthesize."</span>
              </p>
              <audio
                controls
                src={UPLOADED_VOICE_CLIP_URL}
                className="h-7 max-w-[200px] hidden sm:block opacity-85"
                preload="metadata"
              />
            </div>
          </div>
        </div>

        {/* Launch Background Research */}
        <div>
          <h3 className="font-mono-num text-[10px] tracking-[0.16em] mb-2.5" style={{ color: 'var(--c-pri)' }}>
            QUEUE RESEARCH TASK
          </h3>
          <form onSubmit={handleLaunchResearch} className="space-y-2 pb-4 border-b" style={{ borderColor: 'var(--c-border)' }}>
            <input
              type="text"
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              placeholder="Short title (optional)"
              className="w-full px-3 py-1.5 text-xs border focus:outline-none"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border-a)',
                color: 'var(--c-white)',
              }}
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={tQuery}
                onChange={(e) => setTQuery(e.target.value)}
                placeholder="Topic to research with live Google Search grounding…"
                className="flex-1 px-3 py-2 text-xs border focus:outline-none"
                style={{
                  backgroundColor: 'var(--c-dark)',
                  borderColor: 'var(--c-border-a)',
                  color: 'var(--c-white)',
                }}
              />
              <button
                type="submit"
                disabled={!tQuery.trim()}
                className="px-4 py-2 font-display text-xs font-semibold tracking-[0.14em] cursor-pointer disabled:opacity-45 shrink-0"
                style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
              >
                LAUNCH TASK
              </button>
            </div>
          </form>
        </div>

        {/* Routines */}
        <div>
          <h3 className="font-mono-num text-[10px] tracking-[0.16em] mb-2.5" style={{ color: 'var(--c-pri)' }}>
            ROUTINES
          </h3>
          <form onSubmit={handleAddRoutine} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2 mb-3">
            <input
              type="text"
              value={rTitle}
              onChange={(e) => setRTitle(e.target.value)}
              placeholder="Routine title (e.g. Morning Briefing)"
              className="px-3 py-1.5 text-xs border focus:outline-none"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border-a)',
                color: 'var(--c-white)',
              }}
            />
            <input
              type="text"
              value={rSchedule}
              onChange={(e) => setRSchedule(e.target.value)}
              placeholder="Schedule"
              className="px-3 py-1.5 text-xs border focus:outline-none font-mono-num"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border-a)',
                color: 'var(--c-text)',
              }}
            />
            <button
              type="submit"
              disabled={!rTitle.trim()}
              className="px-3 py-1.5 flex items-center justify-center gap-1 font-display text-xs font-semibold tracking-[0.12em] cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              ADD
            </button>
            <input
              type="text"
              value={rPrompt}
              onChange={(e) => setRPrompt(e.target.value)}
              placeholder="Prompt to run (optional, e.g. Give me today's weather and top tech headlines)"
              className="sm:col-span-3 px-3 py-1.5 text-xs border focus:outline-none"
              style={{
                backgroundColor: 'var(--c-dark)',
                borderColor: 'var(--c-border)',
                color: 'var(--c-text)',
              }}
            />
          </form>

          {routines.length === 0 ? (
            <p className="text-xs py-3" style={{ color: 'var(--c-text-dim)' }}>
              No routines configured yet.
            </p>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--c-border)' }}>
              {routines.map((r) => (
                <li
                  key={r.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                  style={{ borderColor: 'var(--c-border)' }}
                >
                  <label className="flex items-start gap-2.5 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={() => onToggleRoutine(r.id)}
                      className="mt-0.5 accent-[var(--c-pri)]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate" style={{ color: r.enabled ? 'var(--c-white)' : 'var(--c-text-dim)' }}>
                        {r.title}
                      </p>
                      <p className="font-mono-num text-[10px]" style={{ color: 'var(--c-text-dim)' }}>
                        {r.schedule}
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRunRoutineNow(r);
                        onClose();
                      }}
                      title="Run routine now"
                      className="h-7 px-2 border flex items-center gap-1 font-mono-num text-[10px] cursor-pointer hover:bg-[var(--c-pri-gho)]"
                      style={{ borderColor: 'var(--c-border-b)', color: 'var(--c-text)' }}
                    >
                      <Play className="w-3 h-3" />
                      RUN
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoutine(r.id)}
                      title="Delete routine"
                      className="p-1.5 cursor-pointer"
                      style={{ color: 'var(--c-text-dim)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </OverlayFrame>
  );
}
