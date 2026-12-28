import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  Loader2,
  AlertCircle,
  X,
  Square,
} from 'lucide-react';
import type {
  AssistantSettings,
  ChatMessage,
  LookConfig,
  MemoryItem,
  OverlayId,
  ResearchTask,
  RoutineItem,
  SystemInfo,
  ToolActionLog,
  VoiceState,
  WeatherInfo,
} from './types';
import { DEFAULT_LOOK, DEFAULT_SETTINGS, applyPaletteToRoot } from './theme';
import { HudBackdrop } from './components/HudBackdrop';
import { Centerpiece } from './components/Centerpiece';
import { HudPanel } from './components/HudPanel';
import { RingGauge } from './components/RingGauge';
import { Dock } from './components/Dock';
import { LockScreen } from './components/LockScreen';
import { RichText } from './components/RichText';
import { LookOverlay } from './components/overlays/LookOverlay';
import { MemoryOverlay } from './components/overlays/MemoryOverlay';
import { PluginsOverlay } from './components/overlays/PluginsOverlay';
import { ScreenOverlay } from './components/overlays/ScreenOverlay';
import { ControlsOverlay, UPLOADED_VOICE_CLIP_URL } from './components/overlays/ControlsOverlay';
import { SetupOverlay } from './components/overlays/SetupOverlay';
import { OverlayFrame } from './components/overlays/OverlayFrame';

const STORAGE_KEYS = {
  look: 'mark58_look',
  settings: 'mark58_settings',
  memories: 'mark58_memories',
  routines: 'mark58_routines',
  tasks: 'mark58_tasks',
  messages: 'mark58_messages',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

function loadArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function safeCloseAudioContext(ctx: AudioContext | null | undefined): void {
  if (!ctx || ctx.state === 'closed') return;
  try {
    void ctx.close().catch(() => {});
  } catch {
    // ignore already-closed AudioContext errors
  }
}

function playWakeChime(): void {
  try {
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtxCtor();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    window.setTimeout(() => safeCloseAudioContext(ctx), 300);
  } catch {
    // ignore audio chime errors
  }
}

function extractWakePhrase(
  rawText: string,
  assistantName: string
): { matched: boolean; command: string; isHindi: boolean } {
  const text = rawText.trim();
  const isHindi = /[\u0900-\u097F]/.test(text);
  const nameEsc = assistantName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const enRegex = new RegExp(
    `^(?:hi|hey|hello|ok|okay|yo|namaste)?\\s*(?:${nameEsc}|jarvis|zarvis|jarves)[,\\.\\!\\?\\s]*`,
    'i'
  );
  const hiRegex = /^(?:हाय|हे|हेलो|हैलो|नमस्ते|ओके|अरे)?\s*(?:जार्विस|जर्विस|जारविस|जावीस)[,।\\.\\!\\?\\s]*/;

  if (hiRegex.test(text)) {
    const matchedPart = text.match(hiRegex)?.[0] || '';
    // Ensure a bare non-wake Hindi word didn't match
    if (/जार्विस|जर्विस|जारविस|जावीस/.test(matchedPart)) {
      return {
        matched: true,
        command: text.slice(matchedPart.length).trim(),
        isHindi: true,
      };
    }
  }

  const enMatch = text.match(enRegex);
  if (enMatch && new RegExp(`(?:${nameEsc}|jarvis|zarvis|jarves)`, 'i').test(enMatch[0])) {
    return {
      matched: true,
      command: text.slice(enMatch[0].length).trim(),
      isHindi,
    };
  }

  return { matched: false, command: text, isHindi };
}

type SpeechRecResult = {
  isFinal?: boolean;
  0: { transcript: string };
};

type SpeechRecInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { resultIndex?: number; results: ArrayLike<SpeechRecResult> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export default function App() {
  const [look, setLook] = useState<LookConfig>(() => {
    const saved = loadJson<LookConfig>(STORAGE_KEYS.look, DEFAULT_LOOK);
    return {
      ...DEFAULT_LOOK,
      ...saved,
      modules: { ...DEFAULT_LOOK.modules, ...(saved.modules || {}) },
    };
  });
  const [settings, setSettings] = useState<AssistantSettings>(() =>
    loadJson<AssistantSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadArray<MemoryItem>(STORAGE_KEYS.memories, [])
  );
  const [routines, setRoutines] = useState<RoutineItem[]>(() =>
    loadArray<RoutineItem>(STORAGE_KEYS.routines, [
      {
        id: 'default-brief',
        title: 'Morning Briefing',
        schedule: 'Daily 08:30',
        prompt: 'Give me a concise morning briefing with the weather in my default city and top technology headlines.',
        enabled: true,
        lastRunAt: null,
      },
    ])
  );
  const [tasks, setTasks] = useState<ResearchTask[]>(() =>
    loadArray<ResearchTask>(STORAGE_KEYS.tasks, [])
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadArray<ChatMessage>(STORAGE_KEYS.messages, [
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Mark LVIII is online. Ask for live web research, weather, memory storage, screen analysis, or change my look anytime.',
        timestamp: Date.now(),
      },
    ])
  );

  const [activeOverlay, setActiveOverlay] = useState<OverlayId>(null);
  const [selectedTask, setSelectedTask] = useState<ResearchTask | null>(null);
  const [isLocked, setIsLocked] = useState(false);

  const [input, setInput] = useState('');
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [pulseTrigger, setPulseTrigger] = useState(0);
  const [sending, setSending] = useState(false);

  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState('');
  const [clock, setClock] = useState(() => new Date());

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const recRef = useRef<SpeechRecInstance | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);
  const micEnabledRef = useRef(false);
  const isLockedRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const restartTimerRef = useRef<number>(0);
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});
  const startRecRef = useRef<() => void>(() => {});
  const speakTextRef = useRef<
    (text: string, options?: { force?: boolean; msgId?: string }) => Promise<void>
  >(async () => {});
  const wakeUntilRef = useRef<number>(0);
  const settingsRef = useRef(settings);
  const [micActive, setMicActive] = useState(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const outAudioCtxRef = useRef<AudioContext | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const outAudioRafRef = useRef<number>(0);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  // Sync palette CSS variables live
  useEffect(() => {
    applyPaletteToRoot(look);
    try {
      localStorage.setItem(STORAGE_KEYS.look, JSON.stringify(look));
    } catch {
      // ignore storage quota errors
    }
  }, [look]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.memories, JSON.stringify(memories));
    } catch {
      // ignore
    }
  }, [memories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.routines, JSON.stringify(routines));
    } catch {
      // ignore
    }
  }, [routines]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks.slice(0, 30)));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.messages,
        JSON.stringify(
          messages.slice(-40).map((m) => ({ ...m, imagePreview: undefined }))
        )
      );
    } catch {
      // ignore
    }
  }, [messages]);

  // Auto-scroll chat feed
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  // Live clock
  useEffect(() => {
    const id = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Poll real Node runtime telemetry from /api/system-info
  const fetchSystemInfo = useCallback(async () => {
    try {
      const res = await fetch('/api/system-info');
      if (res.ok) {
        const data = (await res.json()) as SystemInfo;
        setSystemInfo(data);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  const pingHealth = useCallback(async () => {
    const t0 = performance.now();
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as { configured: boolean };
        setApiConfigured(Boolean(data.configured));
        setLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
      }
    } catch {
      setLatencyMs(null);
    }
  }, []);

  const fetchWeather = useCallback(async (city: string) => {
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const res = await fetch('/api/weather', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Weather lookup failed');
      }
      setWeather(data as WeatherInfo);
    } catch (err) {
      setWeatherError(err instanceof Error ? err.message : 'Weather unavailable');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSystemInfo();
    void pingHealth();
    void fetchWeather(settings.defaultCity);

    const sysInterval = window.setInterval(fetchSystemInfo, 4000);
    const healthInterval = window.setInterval(pingHealth, 15000);
    return () => {
      window.clearInterval(sysInterval);
      window.clearInterval(healthInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stop speaking (Gemini TTS audio, uploaded clip, or fallback speechSynthesis)
  const stopSpeaking = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (outAudioRafRef.current) {
      cancelAnimationFrame(outAudioRafRef.current);
      outAudioRafRef.current = 0;
    }
    if (activeAudioRef.current) {
      const a = activeAudioRef.current;
      activeAudioRef.current = null;
      a.pause();
      a.src = '';
    }
    if (outAudioCtxRef.current) {
      const c = outAudioCtxRef.current;
      outAudioCtxRef.current = null;
      safeCloseAudioContext(c);
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    setAudioLevel(0);
    setSpeakingMsgId(null);

    if (micEnabledRef.current && !isLockedRef.current) {
      setVoiceState('listening');
      if (!recRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          if (micEnabledRef.current && !isLockedRef.current && !isSpeakingRef.current) {
            startRecRef.current();
          }
        }, 250);
      }
    } else {
      setVoiceState((prev) => (prev === 'speaking' ? 'idle' : prev));
    }
  }, []);

  const playAudioUrlWithAnalyser = useCallback(
    async (url: string, playbackRate: number, msgId?: string) => {
      stopSpeaking();
      const audio = new Audio(url);
      audio.playbackRate = playbackRate;
      audio.crossOrigin = 'anonymous';
      activeAudioRef.current = audio;
      isSpeakingRef.current = true;
      // Pause speech recognition while TTS plays so the mic doesn't hear its own echo
      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
        recRef.current = null;
      }
      setSpeakingMsgId(msgId ?? '__clip__');
      setVoiceState('speaking');
      setPulseTrigger((n) => n + 1);

      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtxCtor();
        outAudioCtxRef.current = ctx;
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        const bins = new Uint8Array(analyser.frequencyBinCount);

        const cleanupOut = () => {
          if (outAudioCtxRef.current === ctx) {
            outAudioCtxRef.current = null;
          }
          safeCloseAudioContext(ctx);
        };

        const tick = () => {
          if (activeAudioRef.current !== audio || audio.paused || audio.ended) return;
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          for (let i = 0; i < bins.length; i++) sum += bins[i];
          setAudioLevel(Math.min(1, sum / bins.length / 135));
          outAudioRafRef.current = requestAnimationFrame(tick);
        };
        audio.addEventListener('play', () => {
          if (ctx.state === 'suspended') {
            void ctx.resume().catch(() => {});
          }
          outAudioRafRef.current = requestAnimationFrame(tick);
        });
        audio.addEventListener('ended', () => {
          if (activeAudioRef.current === audio) {
            stopSpeaking();
          }
          cleanupOut();
        });
        audio.addEventListener('error', () => {
          if (activeAudioRef.current === audio) {
            stopSpeaking();
          }
          cleanupOut();
        });
      } catch {
        audio.onended = () => {
          if (activeAudioRef.current === audio) stopSpeaking();
        };
        audio.onerror = () => {
          if (activeAudioRef.current === audio) stopSpeaking();
        };
      }

      await audio.play();
    },
    [stopSpeaking]
  );

  const playUploadedClip = useCallback(() => {
    if (isLocked) return;
    void playAudioUrlWithAnalyser(UPLOADED_VOICE_CLIP_URL, 1.0, '__clip__').catch(() => {
      stopSpeaking();
    });
  }, [isLocked, playAudioUrlWithAnalyser, stopSpeaking]);

  const speakText = useCallback(
    async (text: string, options?: { force?: boolean; msgId?: string }) => {
      const force = Boolean(options?.force);
      if ((!settings.autoSpeak && !force) || isLocked) return;
      const plain = text
        .replace(/```[\s\S]*?```/g, 'Code snippet provided.')
        .replace(/[#*`]/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .trim();
      if (!plain) return;

      stopSpeaking();
      const ctrl = new AbortController();
      ttsAbortRef.current = ctrl;
      setSpeakingMsgId(options?.msgId ?? '__tts__');

      const isHindiText =
        /[\u0900-\u097F]/.test(plain) || settings.voiceLang === 'hi-IN';
      const ttsLang = isHindiText ? 'hi-IN' : 'en-GB';

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: plain.slice(0, 700),
            voice: settings.voiceName || 'Charon',
            lang: ttsLang,
          }),
          signal: ctrl.signal,
        });
        if (!res.ok) {
          throw new Error(`TTS HTTP ${res.status}`);
        }
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (ctrl.signal.aborted || !data.audioBase64) return;
        const mime = data.mimeType || 'audio/wav';
        const dataUrl = `data:${mime};base64,${data.audioBase64}`;
        await playAudioUrlWithAnalyser(dataUrl, settings.speechRate, options?.msgId);
      } catch {
        if (ctrl.signal.aborted) return;
        // Graceful fallback to browser speechSynthesis
        if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(plain.slice(0, 600));
          utter.lang = ttsLang;
          utter.rate = settings.speechRate;
          utter.pitch = 0.85;
          utter.onstart = () => {
            isSpeakingRef.current = true;
            setVoiceState('speaking');
          };
          utter.onend = () => {
            stopSpeaking();
          };
          utter.onerror = () => {
            stopSpeaking();
          };
          window.speechSynthesis.speak(utter);
        } else {
          stopSpeaking();
        }
      }
    },
    [
      settings.autoSpeak,
      settings.voiceName,
      settings.voiceLang,
      settings.speechRate,
      isLocked,
      stopSpeaking,
      playAudioUrlWithAnalyser,
    ]
  );

  useEffect(() => {
    speakTextRef.current = speakText;
  }, [speakText]);

  const launchResearchTask = useCallback(async (title: string, query: string) => {
    const id = `task-${Date.now()}`;
    const newTask: ResearchTask = {
      id,
      title,
      query,
      status: 'running',
      createdAt: Date.now(),
    };
    setTasks((prev) => [newTask, ...prev]);
    setPulseTrigger((n) => n + 1);

    try {
      const res = await fetch('/api/research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, query }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Research task failed.');
      }
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'completed',
                report: data.report,
                sources: data.sources || [],
                completedAt: Date.now(),
              }
            : t
        )
      );
      setPulseTrigger((n) => n + 1);
    } catch (err) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                status: 'failed',
                error: err instanceof Error ? err.message : 'Research failed',
                completedAt: Date.now(),
              }
            : t
        )
      );
    }
  }, []);

  const applyToolActions = useCallback(
    (actions: ToolActionLog[]) => {
      for (const action of actions) {
        if (action.type === 'save_memory' && action.payload) {
          const p = action.payload as { fact: string; category?: MemoryItem['category'] };
          if (p.fact) {
            setMemories((prev) => {
              if (prev.some((m) => m.fact.toLowerCase() === p.fact.toLowerCase())) return prev;
              return [
                {
                  id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  fact: p.fact,
                  category: p.category || 'profile',
                  createdAt: Date.now(),
                },
                ...prev,
              ];
            });
          }
        } else if (action.type === 'weather' && action.payload) {
          setWeather(action.payload as WeatherInfo);
        } else if (action.type === 'queue_research_task' && action.payload) {
          const p = action.payload as { title: string; query: string };
          void launchResearchTask(p.title, p.query);
        } else if (action.type === 'add_routine' && action.payload) {
          const p = action.payload as { title: string; schedule: string; prompt?: string };
          setRoutines((prev) => [
            {
              id: `rt-${Date.now()}`,
              title: p.title,
              schedule: p.schedule,
              prompt: p.prompt || p.title,
              enabled: true,
              lastRunAt: null,
            },
            ...prev,
          ]);
        } else if (action.type === 'set_appearance' && action.payload) {
          const p = action.payload as Partial<LookConfig>;
          setLook((prev) => ({
            ...prev,
            ...(p.centre ? { centre: p.centre } : {}),
            ...(p.accent ? { accent: p.accent } : {}),
            ...(p.backdrop ? { backdrop: p.backdrop } : {}),
            ...(p.panels ? { panels: p.panels } : {}),
            ...(p.motion ? { motion: p.motion } : {}),
          }));
        }
      }
    },
    [launchResearchTask]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean || sending || isLocked) return;

      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: clean,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setSending(true);
      setVoiceState('thinking');
      setPulseTrigger((n) => n + 1);

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: messages.slice(-10).map((m) => ({ role: m.role, text: m.text })),
            memories,
            routines,
            assistantName: settings.assistantName,
            userName: settings.userName,
            defaultCity: settings.defaultCity,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Request failed.');
        }

        const toolActions = (data.toolActions || []) as ToolActionLog[];
        if (toolActions.length > 0) {
          applyToolActions(toolActions);
        }

        const assistantMsg: ChatMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'Done.',
          timestamp: Date.now(),
          sources: data.sources || [],
          toolActions,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        setPulseTrigger((n) => n + 1);
        setVoiceState('idle');
        void speakText(assistantMsg.text, { msgId: assistantMsg.id });
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: err instanceof Error ? err.message : 'Unable to reach Gemini API.',
            timestamp: Date.now(),
            isError: true,
          },
        ]);
        setVoiceState('idle');
      } finally {
        setSending(false);
      }
    },
    [sending, isLocked, messages, memories, routines, settings, applyToolActions, speakText]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  // Turn off microphone analyser + continuous speech recognition ONLY when user stops or locks
  const stopListening = useCallback(() => {
    micEnabledRef.current = false;
    setMicActive(false);
    window.clearTimeout(restartTimerRef.current);
    restartTimerRef.current = 0;

    if (recRef.current) {
      const r = recRef.current;
      recRef.current = null;
      try {
        r.onend = null;
        r.onerror = null;
        r.stop();
      } catch {
        // ignore
      }
    }
    if (micRafRef.current) {
      cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (micAudioCtxRef.current) {
      const c = micAudioCtxRef.current;
      micAudioCtxRef.current = null;
      safeCloseAudioContext(c);
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setAudioLevel(0);
    setVoiceState((prev) => (prev === 'listening' ? 'idle' : prev));
  }, []);

  const startRecognitionSession = useCallback(() => {
    if (!micEnabledRef.current || isLockedRef.current || isSpeakingRef.current) return;

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecInstance }).webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      stopListening();
      return;
    }

    if (recRef.current) {
      try {
        recRef.current.onend = null;
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }

    const curSettings = settingsRef.current;
    const rec = new SpeechRecCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang =
      curSettings.voiceLang === 'hi-IN'
        ? 'hi-IN'
        : curSettings.voiceLang === 'en-US'
          ? 'en-US'
          : 'en-IN'; // Recognizes English + Hindi/Hinglish seamlessly

    rec.onresult = (ev) => {
      let interim = '';
      let finalized = '';
      const startIdx = typeof ev.resultIndex === 'number' ? ev.resultIndex : 0;
      for (let i = startIdx; i < ev.results.length; i++) {
        const res = ev.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finalized += txt + ' ';
        } else {
          interim += txt;
        }
      }
      const cleanFinal = finalized.trim();
      if (interim.trim()) {
        setInput(interim.trim());
      }
      if (cleanFinal && !isSpeakingRef.current && !isLockedRef.current) {
        setInput('');
        const sNow = settingsRef.current;
        const wake = extractWakePhrase(cleanFinal, sNow.assistantName);
        if (wake.matched) {
          playWakeChime();
          setPulseTrigger((n) => n + 1);
          wakeUntilRef.current = Date.now() + 25000; // stay awake for follow-ups
          if (!wake.command) {
            const greet =
              wake.isHindi || sNow.voiceLang === 'hi-IN'
                ? 'जी, मैं सुन रहा हूँ। बोलिए।'
                : "Yes, I'm listening.";
            const id = `wake-${Date.now()}`;
            setMessages((prev) => [
              ...prev,
              { id, role: 'assistant', text: greet, timestamp: Date.now() },
            ]);
            void speakTextRef.current(greet, { force: true, msgId: id });
            return;
          }
          void sendMessageRef.current(wake.command);
          return;
        }

        // Direct command when wake mode is off OR inside the active 25s awake window
        if (!sNow.wakeWordEnabled || Date.now() < wakeUntilRef.current) {
          wakeUntilRef.current = Date.now() + 25000;
          void sendMessageRef.current(cleanFinal);
        }
      }
    };

    rec.onerror = (ev) => {
      const code = ev?.error || '';
      // Only stop permanently on real permission / hardware errors.
      // Ignore transient errors like 'no-speech', 'aborted', or 'network' so voice stays ON.
      if (
        code === 'not-allowed' ||
        code === 'service-not-allowed' ||
        code === 'audio-capture'
      ) {
        stopListening();
        setMessages((prev) => [
          ...prev,
          {
            id: `e-mic-${Date.now()}`,
            role: 'assistant',
            text: 'Microphone access was blocked. Allow microphone permission in your browser to use voice mode.',
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      }
    };

    rec.onend = () => {
      if (recRef.current === rec) {
        recRef.current = null;
      }
      // Automatically keep listening unless the user explicitly turned voice off
      if (micEnabledRef.current && !isLockedRef.current && !isSpeakingRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          startRecRef.current();
        }, 220);
      }
    };

    recRef.current = rec;
    setVoiceState((prev) => (prev === 'thinking' || prev === 'speaking' ? prev : 'listening'));
    try {
      rec.start();
    } catch {
      recRef.current = null;
      if (micEnabledRef.current && !isLockedRef.current && !isSpeakingRef.current) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          startRecRef.current();
        }, 350);
      }
    }
  }, [stopListening]);

  useEffect(() => {
    startRecRef.current = startRecognitionSession;
  }, [startRecognitionSession]);

  // Clean up mic stream on unmount
  useEffect(() => {
    return () => {
      micEnabledRef.current = false;
      window.clearTimeout(restartTimerRef.current);
      if (recRef.current) {
        try {
          recRef.current.onend = null;
          recRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
      if (micAudioCtxRef.current) {
        const c = micAudioCtxRef.current;
        micAudioCtxRef.current = null;
        safeCloseAudioContext(c);
      }
      if (outAudioCtxRef.current) {
        const c = outAudioCtxRef.current;
        outAudioCtxRef.current = null;
        safeCloseAudioContext(c);
      }
      if (micStreamRef.current) micStreamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const toggleListening = useCallback(async () => {
    if (isLocked) return;
    if (micEnabledRef.current) {
      stopListening();
      return;
    }

    stopSpeaking();

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecInstance }).webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Speech recognition is not supported in this browser. Type your command below instead.',
          timestamp: Date.now(),
          isError: true,
        },
      ]);
      return;
    }

    micEnabledRef.current = true;
    setMicActive(true);
    setVoiceState('listening');

    // Live audio analyser for the Arc Core waveform
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!micEnabledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      micStreamRef.current = stream;
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioCtxCtor();
      micAudioCtxRef.current = audioCtx;
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const pump = () => {
        if (!micEnabledRef.current || !micStreamRef.current) return;
        if (!isSpeakingRef.current) {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          setAudioLevel(Math.min(1, sum / data.length / 180));
        }
        micRafRef.current = requestAnimationFrame(pump);
      };
      micRafRef.current = requestAnimationFrame(pump);
    } catch {
      // Allow speech recognition even if analyser stream fails
    }

    startRecognitionSession();
  }, [isLocked, stopListening, stopSpeaking, startRecognitionSession]);

  const handleAnalyzeImage = useCallback(
    async (params: {
      base64: string;
      mimeType: string;
      previewUrl: string;
      prompt: string;
      sourceLabel: 'camera' | 'screen' | 'upload';
    }) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `u-img-${Date.now()}`,
          role: 'user',
          text: `[${params.sourceLabel.toUpperCase()}] ${params.prompt}`,
          imagePreview: params.previewUrl,
          timestamp: Date.now(),
        },
      ]);
      setVoiceState('thinking');
      setPulseTrigger((n) => n + 1);
      try {
        const res = await fetch('/api/vision', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: params.base64,
            imageMimeType: params.mimeType,
            prompt: params.prompt,
            sourceLabel: params.sourceLabel,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Vision analysis failed.');
        const reply = data.analysis || 'No details extracted.';
        const msgId = `a-img-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: msgId,
            role: 'assistant',
            text: reply,
            timestamp: Date.now(),
          },
        ]);
        void speakText(reply, { msgId });
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-img-${Date.now()}`,
            role: 'assistant',
            text: err instanceof Error ? err.message : 'Vision failed.',
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      } finally {
        setVoiceState('idle');
      }
    },
    [speakText]
  );

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleLock = () => {
    stopListening();
    stopSpeaking();
    setActiveOverlay(null);
    setSelectedTask(null);
    setIsLocked(true);
  };

  const timeStr = clock.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const dateStr = clock.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const leftVisible =
    look.modules.systems || look.modules.environment || look.modules.network;

  return (
    <div className="relative h-screen w-screen overflow-hidden select-none">
      {/* Living Mark LVIII Canvas Ground */}
      <HudBackdrop look={look} voiceState={voiceState} pulseTrigger={pulseTrigger} />

      {/* Optional Scanlines Overlay */}
      {look.scanlines && (
        <div
          aria-hidden="true"
          className="fixed inset-0 hud-scanlines pointer-events-none z-50 opacity-35"
        />
      )}

      {/* Top HUD Bar */}
      <header
        className="fixed top-0 inset-x-0 h-12 z-20 px-4 sm:px-6 flex items-center justify-between gap-4 border-b backdrop-blur-md"
        style={{
          borderColor: 'var(--c-border)',
          backgroundColor: 'color-mix(in srgb, var(--c-bg) 78%, transparent)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="font-display text-lg font-bold tracking-[0.2em] whitespace-nowrap shrink-0"
            style={{ color: 'var(--c-white)' }}
          >
            {settings.assistantName.toUpperCase()}
          </span>
          <span
            className="font-mono-num text-[10px] tracking-[0.14em] whitespace-nowrap hidden sm:inline"
            style={{ color: 'var(--c-pri)' }}
          >
            MARK LVIII
          </span>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <span
            className="font-mono-num text-[11px] whitespace-nowrap hidden md:inline"
            style={{ color: 'var(--c-text-dim)' }}
          >
            {dateStr}
          </span>
          <span
            className="font-mono-num text-sm font-medium tracking-[0.08em] whitespace-nowrap"
            style={{ color: 'var(--c-white)' }}
          >
            {timeStr}
          </span>
          <button
            type="button"
            onClick={() => {
              if (settings.autoSpeak) stopSpeaking();
              setSettings((s) => ({ ...s, autoSpeak: !s.autoSpeak }));
            }}
            title={settings.autoSpeak ? 'Mute spoken replies' : 'Speak replies aloud'}
            className="p-1.5 cursor-pointer transition-colors"
            style={{ color: settings.autoSpeak ? 'var(--c-amb)' : 'var(--c-text-dim)' }}
          >
            {settings.autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main 3-Zone HUD Grid */}
      <main
        className={`relative z-10 h-full pt-14 pb-20 px-3 sm:px-5 grid gap-3 sm:gap-4 ${
          leftVisible
            ? 'grid-cols-1 lg:grid-cols-[264px_1fr_340px]'
            : 'grid-cols-1 lg:grid-cols-[1fr_360px]'
        }`}
      >
        {/* LEFT RAIL */}
        {leftVisible && (
          <aside className="hidden lg:flex flex-col gap-3 min-h-0 overflow-hidden">
            {look.modules.systems && (
              <HudPanel
                index="01"
                title="SYSTEMS"
                styleMode={look.panels}
                delayMs={40}
                rightSlot={
                  <span className="font-mono-num text-[9px]" style={{ color: 'var(--c-text-dim)' }}>
                    {systemInfo ? `${systemInfo.cpuCores} CORES` : '—'}
                  </span>
                }
              >
                <div className="grid grid-cols-2 gap-y-3 gap-x-2">
                  <RingGauge
                    label="CPU"
                    value={systemInfo?.cpuPercent ?? 0}
                    detail={systemInfo ? `load ${systemInfo.loadAvg1m}` : undefined}
                  />
                  <RingGauge
                    label="MEMORY"
                    value={systemInfo?.memoryPercent ?? 0}
                    detail={
                      systemInfo
                        ? `${systemInfo.memoryUsedGb}/${systemInfo.memoryTotalGb}G`
                        : undefined
                    }
                  />
                  <RingGauge
                    label="LOAD"
                    value={systemInfo?.loadPercent ?? 0}
                    detail={systemInfo?.platform.split(' ')[0]}
                  />
                  <RingGauge
                    label="HEAP"
                    value={
                      systemInfo && systemInfo.heapTotalMb > 0
                        ? Math.round((systemInfo.heapUsedMb / systemInfo.heapTotalMb) * 100)
                        : 0
                    }
                    detail={systemInfo ? `${systemInfo.heapUsedMb} MB` : undefined}
                  />
                </div>
              </HudPanel>
            )}

            {look.modules.environment && (
              <HudPanel
                index="02"
                title="CLIMATE"
                styleMode={look.panels}
                delayMs={100}
                rightSlot={
                  <button
                    type="button"
                    onClick={() => void fetchWeather(settings.defaultCity)}
                    title="Refresh weather"
                    className="p-1 cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--c-text-dim)' }}
                  >
                    <RefreshCw className={`w-3 h-3 ${weatherLoading ? 'animate-spin' : ''}`} />
                  </button>
                }
              >
                {weatherError ? (
                  <p className="text-xs" style={{ color: 'var(--c-red)' }}>
                    {weatherError}
                  </p>
                ) : weather ? (
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <p className="font-display text-3xl font-semibold leading-none font-mono-num" style={{ color: 'var(--c-white)' }}>
                          {weather.temperatureC}°C
                        </p>
                        <p className="text-xs mt-1" style={{ color: 'var(--c-text-med)' }}>
                          {weather.condition}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-medium" style={{ color: 'var(--c-white)' }}>
                          {weather.city}
                        </p>
                        <p className="font-mono-num text-[10px]" style={{ color: 'var(--c-text-dim)' }}>
                          {weather.dailyLowC ?? '—'}° / {weather.dailyHighC ?? '—'}°
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t font-mono-num text-[10px]" style={{ borderColor: 'var(--c-border)', color: 'var(--c-text-dim)' }}>
                      <span>HUM {weather.humidity}%</span>
                      <span>WIND {weather.windKmh} km/h</span>
                      <span>FEELS {weather.feelsLikeC}°</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--c-text-dim)' }}>
                    Loading forecast…
                  </p>
                )}
              </HudPanel>
            )}

            {look.modules.network && (
              <HudPanel index="03" title="NETWORK" styleMode={look.panels} delayMs={160}>
                <div className="space-y-1.5 font-mono-num text-[11px]">
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--c-text-dim)' }}>MODEL</span>
                    <span style={{ color: 'var(--c-white)' }}>gemini-3.5-flash-lite</span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--c-text-dim)' }}>API KEY</span>
                    <span style={{ color: apiConfigured ? 'var(--c-green)' : 'var(--c-amb)' }}>
                      {apiConfigured === null ? 'CHECKING' : apiConfigured ? 'READY' : 'MISSING'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--c-text-dim)' }}>ROUND TRIP</span>
                    <span style={{ color: 'var(--c-text)' }}>
                      {latencyMs !== null ? `${latencyMs} ms` : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--c-text-dim)' }}>UPTIME</span>
                    <span style={{ color: 'var(--c-text)' }}>
                      {systemInfo ? formatUptime(systemInfo.uptimeSeconds) : '—'}
                    </span>
                  </div>
                </div>
              </HudPanel>
            )}
          </aside>
        )}

        {/* CENTER CORE */}
        <section className="relative min-h-0 flex items-center justify-center order-first lg:order-none h-[270px] sm:h-[320px] lg:h-full">
          <Centerpiece
            look={look}
            voiceState={voiceState}
            audioLevel={audioLevel}
            assistantName={settings.assistantName}
            systemInfo={systemInfo}
          />
        </section>

        {/* RIGHT RAIL */}
        <aside className="flex flex-col gap-3 min-h-0 flex-1 lg:flex-none overflow-hidden">
          <HudPanel
            index="04"
            title={settings.assistantName.toUpperCase()}
            styleMode={look.panels}
            delayMs={80}
            className="flex-1 min-h-0"
            rightSlot={
              <span
                className="font-mono-num text-[9px] tracking-[0.12em]"
                style={{
                  color:
                    voiceState === 'listening'
                      ? 'var(--c-green)'
                      : voiceState === 'speaking'
                        ? 'var(--c-amb)'
                        : voiceState === 'thinking'
                          ? 'var(--c-pri)'
                          : 'var(--c-text-dim)',
                }}
              >
                {voiceState.toUpperCase()}
              </span>
            }
          >
            <div className="flex flex-col h-full min-h-0 gap-2.5">
              {/* Transcript */}
              <div className="flex-1 min-h-0 overflow-y-auto hud-scroll pr-1 space-y-3 select-text">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1 ${
                      m.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className="max-w-[94%] px-3 py-2 border"
                      style={{
                        borderColor: m.isError
                          ? 'var(--c-red)'
                          : m.role === 'user'
                            ? 'var(--c-border-b)'
                            : 'var(--c-border)',
                        backgroundColor:
                          m.role === 'user'
                            ? 'var(--c-pri-gho)'
                            : 'color-mix(in srgb, var(--c-dark) 82%, transparent)',
                        color: m.isError ? 'var(--c-red)' : 'var(--c-text)',
                      }}
                    >
                      {m.imagePreview && (
                        <img
                          src={m.imagePreview}
                          alt="Attached frame"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-32 object-contain mb-2 border"
                          style={{ borderColor: 'var(--c-border)' }}
                        />
                      )}
                      {m.role === 'assistant' ? (
                        <RichText text={m.text} />
                      ) : (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--c-white)' }}>
                          {m.text}
                        </p>
                      )}

                      {m.toolActions && m.toolActions.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t space-y-0.5" style={{ borderColor: 'var(--c-border)' }}>
                          {m.toolActions.map((act, i) => (
                            <p
                              key={i}
                              className="font-mono-num text-[10px]"
                              style={{ color: 'var(--c-green)' }}
                            >
                              {act.summary}
                            </p>
                          ))}
                        </div>
                      )}

                      {m.sources && m.sources.length > 0 && (
                        <div className="mt-2 pt-1.5 border-t flex flex-wrap gap-x-3 gap-y-1" style={{ borderColor: 'var(--c-border)' }}>
                          {m.sources.slice(0, 4).map((src, i) => (
                            <a
                              key={i}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-num text-[9px] underline underline-offset-2 truncate max-w-[160px]"
                              style={{ color: 'var(--c-pri)' }}
                            >
                              {src.title || new URL(src.url).hostname}
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ))}
                        </div>
                      )}
                      {m.role === 'assistant' && !m.isError && (
                        <div className="mt-1.5 flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              speakingMsgId === m.id
                                ? stopSpeaking()
                                : void speakText(m.text, { force: true, msgId: m.id })
                            }
                            title={speakingMsgId === m.id ? 'Stop speaking' : 'Speak reply'}
                            className="inline-flex items-center gap-1 font-mono-num text-[9px] tracking-[0.08em] cursor-pointer hover:opacity-100 opacity-75"
                            style={{
                              color: speakingMsgId === m.id ? 'var(--c-amb)' : 'var(--c-text-dim)',
                            }}
                          >
                            {speakingMsgId === m.id ? (
                              <>
                                <Square className="w-2.5 h-2.5" />
                                STOP
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-2.5 h-2.5" />
                                SPEAK
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}

                {sending && (
                  <div className="flex items-center gap-2 px-1 py-1 font-mono-num text-[10px]" style={{ color: 'var(--c-pri)' }}>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Processing…
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleFormSubmit}
                className="flex items-center gap-1.5 pt-2 border-t shrink-0"
                style={{ borderColor: 'var(--c-border)' }}
              >
                <button
                  type="button"
                  onClick={() => void toggleListening()}
                  title={micActive ? 'Voice mode ON — click to turn off' : 'Turn on continuous voice mode'}
                  aria-pressed={micActive}
                  className="w-9 h-9 flex items-center justify-center border cursor-pointer shrink-0 transition-colors"
                  style={{
                    borderColor: micActive ? 'var(--c-green)' : 'var(--c-border-b)',
                    backgroundColor: micActive
                      ? 'color-mix(in srgb, var(--c-green) 20%, transparent)'
                      : 'transparent',
                    color: micActive ? 'var(--c-green)' : 'var(--c-text-med)',
                    boxShadow: micActive
                      ? '0 0 12px color-mix(in srgb, var(--c-green) 35%, transparent)'
                      : 'none',
                  }}
                >
                  {micActive ? (
                    <Mic className="w-4 h-4" />
                  ) : (
                    <MicOff className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const order: Array<AssistantSettings['voiceLang']> = [
                      'auto',
                      'hi-IN',
                      'en-US',
                    ];
                    const idx = order.indexOf(settings.voiceLang || 'auto');
                    const nextLang = order[(idx + 1) % order.length];
                    setSettings((s) => ({ ...s, voiceLang: nextLang }));
                    if (micEnabledRef.current && recRef.current) {
                      try {
                        recRef.current.stop();
                      } catch {
                        // onend restarts cleanly with the new language
                      }
                    }
                  }}
                  title="Switch voice language (Auto / Hindi / English)"
                  className="h-9 px-2 border font-mono-num text-[9px] tracking-[0.08em] cursor-pointer shrink-0 transition-colors hover:bg-[var(--c-pri-gho)]"
                  style={{
                    borderColor:
                      settings.voiceLang === 'hi-IN'
                        ? 'var(--c-amb)'
                        : 'var(--c-border-b)',
                    color:
                      settings.voiceLang === 'hi-IN'
                        ? 'var(--c-amb)'
                        : 'var(--c-text-med)',
                  }}
                >
                  {settings.voiceLang === 'hi-IN'
                    ? 'HI'
                    : settings.voiceLang === 'en-US'
                      ? 'EN'
                      : 'AUTO'}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={
                    micActive
                      ? settings.wakeWordEnabled
                        ? `Say "Hi ${settings.assistantName}" or type…`
                        : 'Listening… or type here'
                      : `Ask ${settings.assistantName}…`
                  }
                  disabled={isLocked}
                  className="flex-1 min-w-0 h-9 px-3 text-xs border focus:outline-none select-text"
                  style={{
                    backgroundColor: 'var(--c-dark)',
                    borderColor: 'var(--c-border-a)',
                    color: 'var(--c-white)',
                  }}
                />
                <button
                  type="submit"
                  disabled={!input.trim() || sending || isLocked}
                  title="Send"
                  className="w-9 h-9 flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
                  style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </HudPanel>

          {look.modules.tasks && (
            <HudPanel
              index="05"
              title="TASKS"
              styleMode={look.panels}
              delayMs={180}
              className="hidden sm:flex max-h-[185px] shrink-0"
              rightSlot={
                <span className="font-mono-num text-[9px]" style={{ color: 'var(--c-text-dim)' }}>
                  {tasks.length}
                </span>
              }
            >
              {tasks.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--c-text-dim)' }}>
                  Ask to research any topic or launch a task in Controls.
                </p>
              ) : (
                <ul className="h-full overflow-y-auto hud-scroll divide-y pr-1" style={{ borderColor: 'var(--c-border)' }}>
                  {tasks.slice(0, 8).map((t) => (
                    <li key={t.id} style={{ borderColor: 'var(--c-border)' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedTask(t)}
                        className="w-full py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:opacity-85"
                      >
                        <span className="text-xs truncate" style={{ color: 'var(--c-white)' }}>
                          {t.title}
                        </span>
                        <span className="shrink-0">
                          {t.status === 'running' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" style={{ color: 'var(--c-pri)' }} />
                          ) : t.status === 'completed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--c-green)' }} />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" style={{ color: 'var(--c-red)' }} />
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </HudPanel>
          )}
        </aside>
      </main>

      {/* Bottom Round Dock */}
      <Dock
        activeOverlay={activeOverlay}
        onToggle={(id) => {
          setSelectedTask(null);
          setActiveOverlay(id);
        }}
        hasPin={Boolean(settings.lockPinHash)}
        onLock={handleLock}
        memoryCount={memories.length}
      />

      {/* Single Active Pop-Up Overlay */}
      {activeOverlay === 'look' && (
        <LookOverlay look={look} onChange={setLook} onClose={() => setActiveOverlay(null)} />
      )}
      {activeOverlay === 'memory' && (
        <MemoryOverlay
          memories={memories}
          onAdd={(fact, category) =>
            setMemories((prev) => [
              { id: `mem-${Date.now()}`, fact, category, createdAt: Date.now() },
              ...prev,
            ])
          }
          onDelete={(id) => setMemories((prev) => prev.filter((m) => m.id !== id))}
          onClearAll={() => setMemories([])}
          onClose={() => setActiveOverlay(null)}
        />
      )}
      {activeOverlay === 'plugins' && (
        <PluginsOverlay
          onRunPrompt={(prompt) => void sendMessage(prompt)}
          onClose={() => setActiveOverlay(null)}
        />
      )}
      {activeOverlay === 'screen' && (
        <ScreenOverlay
          onAnalyzeImage={handleAnalyzeImage}
          onClose={() => setActiveOverlay(null)}
        />
      )}
      {activeOverlay === 'controls' && (
        <ControlsOverlay
          settings={settings}
          onUpdateSettings={setSettings}
          onPlayUploadedClip={playUploadedClip}
          onStopAudio={stopSpeaking}
          onTestVoice={() =>
            void speakText('Unfortunately, it is impossible to synthesize.', {
              force: true,
              msgId: '__test__',
            })
          }
          isSpeaking={voiceState === 'speaking' || Boolean(speakingMsgId)}
          routines={routines}
          onAddRoutine={(title, schedule, prompt) =>
            setRoutines((prev) => [
              {
                id: `rt-${Date.now()}`,
                title,
                schedule,
                prompt,
                enabled: true,
                lastRunAt: null,
              },
              ...prev,
            ])
          }
          onToggleRoutine={(id) =>
            setRoutines((prev) =>
              prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
            )
          }
          onDeleteRoutine={(id) => setRoutines((prev) => prev.filter((r) => r.id !== id))}
          onRunRoutineNow={(r) => {
            setRoutines((prev) =>
              prev.map((it) => (it.id === r.id ? { ...it, lastRunAt: Date.now() } : it))
            );
            void sendMessage(r.prompt || r.title);
          }}
          onQueueResearch={(title, query) => void launchResearchTask(title, query)}
          onClose={() => setActiveOverlay(null)}
        />
      )}
      {activeOverlay === 'setup' && (
        <SetupOverlay
          settings={settings}
          onSaveSettings={setSettings}
          onRefreshWeather={(city) => void fetchWeather(city)}
          onClearChat={() =>
            setMessages([
              {
                id: `reset-${Date.now()}`,
                role: 'assistant',
                text: 'Conversation cleared. Ready for your next command.',
                timestamp: Date.now(),
              },
            ])
          }
          onClose={() => setActiveOverlay(null)}
        />
      )}

      {/* Selected Research Report Viewer */}
      {selectedTask && !activeOverlay && (
        <OverlayFrame
          title={selectedTask.title.toUpperCase()}
          subtitle={`Status: ${selectedTask.status} · ${new Date(selectedTask.createdAt).toLocaleString()}`}
          onClose={() => setSelectedTask(null)}
          maxWidthClass="max-w-2xl"
          footer={
            <button
              type="button"
              onClick={() => {
                setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
                setSelectedTask(null);
              }}
              className="inline-flex items-center gap-1 font-mono-num text-[10px] tracking-[0.1em] cursor-pointer hover:underline"
              style={{ color: 'var(--c-red)' }}
            >
              <X className="w-3 h-3" />
              DELETE TASK
            </button>
          }
        >
          <div className="select-text space-y-4">
            {selectedTask.status === 'running' && (
              <div className="flex items-center gap-2 text-xs py-6" style={{ color: 'var(--c-pri)' }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                Gathering grounded sources and compiling report…
              </div>
            )}
            {selectedTask.status === 'failed' && (
              <p className="text-xs" style={{ color: 'var(--c-red)' }}>
                {selectedTask.error || 'Research task failed.'}
              </p>
            )}
            {selectedTask.report && <RichText text={selectedTask.report} />}
            {selectedTask.sources && selectedTask.sources.length > 0 && (
              <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--c-border)' }}>
                <p className="font-mono-num text-[10px] tracking-[0.14em]" style={{ color: 'var(--c-text-dim)' }}>
                  SOURCES
                </p>
                {selectedTask.sources.map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-xs underline underline-offset-2"
                    style={{ color: 'var(--c-pri)' }}
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{src.title || src.url}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </OverlayFrame>
      )}

      {/* Lock Screen */}
      {isLocked && (
        <LockScreen
          assistantName={settings.assistantName}
          pinSalt={settings.lockPinSalt}
          pinHash={settings.lockPinHash}
          onUnlock={() => setIsLocked(false)}
        />
      )}
    </div>
  );
}
