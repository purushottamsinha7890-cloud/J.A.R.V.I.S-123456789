import express from 'express';
import dotenv from 'dotenv';
import os from 'os';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-3.5-flash-lite';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini 3.8 TTS (required for speech_metadata / speech_config)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_VOICES = new Set(['Charon', 'Fenrir', 'Puck', 'Kore', 'Zephyr']);

const app = express();
app.use(express.json({ limit: '15mb' }));

// WMO weather code map for Open-Meteo real weather data
const WMO_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Light showers',
  81: 'Moderate showers',
  82: 'Heavy showers',
  95: 'Thunderstorm',
};

interface WeatherResult {
  city: string;
  country: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  condition: string;
  isDay: boolean;
  dailyHighC: number | null;
  dailyLowC: number | null;
}

async function fetchWeatherForCity(cityQuery: string): Promise<WeatherResult> {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityQuery)}&count=1&language=en&format=json`;
  const geoRes = await fetch(geoUrl);
  if (!geoRes.ok) {
    throw new Error(`Geocoding service returned ${geoRes.status}`);
  }
  const geoData = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  const place = geoData.results?.[0];
  if (!place) {
    throw new Error(`City not found: ${cityQuery}`);
  }

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
    `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
  const wRes = await fetch(weatherUrl);
  if (!wRes.ok) {
    throw new Error(`Weather service returned ${wRes.status}`);
  }
  const wData = (await wRes.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      is_day: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    daily?: {
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
    };
  };

  return {
    city: place.name,
    country: place.country || '',
    temperatureC: Math.round(wData.current.temperature_2m),
    feelsLikeC: Math.round(wData.current.apparent_temperature),
    humidity: Math.round(wData.current.relative_humidity_2m),
    windKmh: Math.round(wData.current.wind_speed_10m),
    condition: WMO_CODES[wData.current.weather_code] || 'Variable conditions',
    isDay: wData.current.is_day === 1,
    dailyHighC:
      typeof wData.daily?.temperature_2m_max?.[0] === 'number'
        ? Math.round(wData.daily.temperature_2m_max[0])
        : null,
    dailyLowC:
      typeof wData.daily?.temperature_2m_min?.[0] === 'number'
        ? Math.round(wData.daily.temperature_2m_min[0])
        : null,
  };
}

function extractCitations(steps: unknown[] | undefined): Array<{ url: string; title?: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title?: string }> = [];
  if (!Array.isArray(steps)) return sources;
  for (const step of steps) {
    const s = step as {
      type?: string;
      content?: Array<{
        type?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    };
    if (s?.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if (ann?.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }
  return sources;
}

function buildSystemInstruction(params: {
  assistantName: string;
  userName: string;
  memories: Array<{ fact: string; category?: string }>;
  routines: Array<{ title: string; schedule: string; enabled: boolean }>;
  defaultCity: string;
  hasImage: boolean;
}): string {
  const memoryBlock =
    params.memories.length > 0
      ? params.memories.map((m) => `- ${m.fact}`).join('\n')
      : '(none stored yet)';

  const routineBlock =
    params.routines.length > 0
      ? params.routines
          .map((r) => `- ${r.title} (${r.schedule}, ${r.enabled ? 'active' : 'paused'})`)
          .join('\n')
      : '(none configured)';

  return [
    `You are ${params.assistantName}, a calm, sharp, experienced personal AI assistant running inside the Mark LVIII web HUD.`,
    params.userName ? `The user's name is ${params.userName}.` : '',
    `Default weather location: ${params.defaultCity || 'San Francisco'}.`,
    '',
    '[VOICE]',
    'You are the most experienced person in the room and have been doing this for years. Nothing surprises you. Not an overly eager chatbot — a trusted operator reporting to someone you respect.',
    '- Put your main answer or assessment in the first sentence. The reason follows only if it changes something.',
    '- Be concrete. One specific fact, number, or setting outranks any adjective.',
    '- Keep replies very concise and fast (1-3 crisp sentences for direct commands/questions, structured Markdown only when explicitly asked for code or detailed plans).',
    '- LANGUAGE MATCHING: If the user writes or speaks in Hindi (Devanagari like "नमस्ते", "मौसम कैसा है") OR Hinglish (Roman Hindi like "aaj mausam kaisa hai", "kya haal hai", "hindi mein bolo", "mera naam"), ALWAYS reply in natural, clear Hindi using Devanagari script so Hindi speech synthesis sounds native. If the user speaks English, reply in English.',
    '- Never pretend you can control native OS windows, close desktop apps, or modify files on the user computer directly from a browser sandbox. State that boundary plainly if asked, and offer the closest web capability instead.',
    '',
    '[WHAT YOU CAN DO]',
    '- Answer questions with live Google Search grounding when current facts are needed.',
    '- Check real live weather via get_weather.',
    '- Save genuine facts the user states about their life/preferences via save_memory (never save greetings or questions).',
    '- Queue a background research task via queue_research_task when the user asks for an in-depth multi-source report.',
    '- Schedule a routine/reminder entry via add_routine.',
    '- Update HUD appearance live via set_appearance (centre: deck | core | face, accent hex, backdrop: grid | hex | stars | plain, panels: hud | classic, motion: full | calm | off).',
    '- Analyze attached images, webcam frames, or screen captures.',
    params.hasImage ? '\n[MEDIA NOTE]\nThe user attached an image frame for this turn. Inspect it directly and concisely.' : '',
    '',
    '[STORED MEMORY]',
    memoryBlock,
    '',
    '[ACTIVE ROUTINES]',
    routineBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

const HUD_TOOLS = [
  {
    type: 'function' as const,
    name: 'save_memory',
    description:
      'Store a concrete fact the user explicitly stated about themselves, their preferences, work, or setup. Do NOT call for greetings, questions, or transient commands.',
    parameters: {
      type: 'object',
      properties: {
        fact: {
          type: 'string',
          description: 'Concise factual statement to remember about the user.',
        },
        category: {
          type: 'string',
          enum: ['profile', 'preference', 'project', 'location'],
          description: 'Category for the memory item.',
        },
      },
      required: ['fact'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_weather',
    description: 'Fetch real current weather conditions and daily high/low for a city.',
    parameters: {
      type: 'object',
      properties: {
        city: {
          type: 'string',
          description: 'City name, e.g. London, Tokyo, San Francisco.',
        },
      },
      required: ['city'],
    },
  },
  {
    type: 'function' as const,
    name: 'queue_research_task',
    description:
      'Queue a background deep research task inside the Mark LVIII Tasks panel for topics requiring multi-source synthesis.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Short title for the research task.',
        },
        query: {
          type: 'string',
          description: 'Detailed research prompt to run.',
        },
      },
      required: ['title', 'query'],
    },
  },
  {
    type: 'function' as const,
    name: 'add_routine',
    description: 'Add a routine or reminder to the Mark LVIII Controls schedule.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Short label for the routine or reminder.',
        },
        schedule: {
          type: 'string',
          description: 'Human-readable schedule such as "Daily 08:30" or "In 30 minutes".',
        },
        prompt: {
          type: 'string',
          description: 'Optional instruction to execute when triggered.',
        },
      },
      required: ['title', 'schedule'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_appearance',
    description:
      'Change the Mark LVIII HUD appearance live when the user asks to switch centrepiece, color theme, background pattern, panel style, or motion mode.',
    parameters: {
      type: 'object',
      properties: {
        centre: {
          type: 'string',
          enum: ['deck', 'core', 'face'],
          description: 'deck = Arc Core, core = 3D Reactor, face = Holographic Face',
        },
        accent: {
          type: 'string',
          description: 'Hex accent color, e.g. #00d4ff, #00ffa3, #ffc233, #ff3b5c, #a879ff, #8fe3ff, #d8e6ee',
        },
        backdrop: {
          type: 'string',
          enum: ['grid', 'hex', 'stars', 'plain'],
        },
        panels: {
          type: 'string',
          enum: ['hud', 'classic'],
        },
        motion: {
          type: 'string',
          enum: ['full', 'calm', 'off'],
        },
      },
    },
  },
];

function formatApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; message?: string };
  const msg = e?.message || String(err || 'Unexpected server error');
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) {
    return {
      status: 403,
      message: 'API key rejected or missing. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return {
      status: 429,
      message: 'Rate limit or quota reached for the Gemini API. Try again shortly.',
    };
  }
  return {
    status: typeof e?.status === 'number' && e.status >= 400 ? e.status : 500,
    message: msg,
  };
}

let prevCpuInfo = os.cpus();

function computeCpuUsagePercent(): number {
  const cur = os.cpus();
  let idleDiff = 0;
  let totalDiff = 0;
  for (let i = 0; i < cur.length; i++) {
    const prev = prevCpuInfo[i]?.times;
    const now = cur[i].times;
    if (!prev) continue;
    const pTotal = prev.user + prev.nice + prev.sys + prev.idle + prev.irq;
    const nTotal = now.user + now.nice + now.sys + now.idle + now.irq;
    idleDiff += now.idle - prev.idle;
    totalDiff += nTotal - pTotal;
  }
  prevCpuInfo = cur;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    model: MODEL_NAME,
    configured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: Date.now(),
  });
});

app.get('/api/system-info', (_req, res) => {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const memPct = totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0;
  const cpuPct = computeCpuUsagePercent();
  const loadAvg = os.loadavg()[0] || 0;
  const cpuCores = os.cpus().length || 1;
  const heapUsedMb = Math.round(process.memoryUsage().heapUsed / (1024 * 1024));
  const heapTotalMb = Math.round(process.memoryUsage().heapTotal / (1024 * 1024));
  const loadPct = Math.min(100, Math.round((loadAvg / cpuCores) * 100));

  res.json({
    platform: `${os.type()} ${os.arch()}`,
    nodeVersion: process.version,
    cpuCores,
    cpuPercent: cpuPct,
    memoryPercent: memPct,
    memoryUsedGb: Number((usedMem / 1024 ** 3).toFixed(1)),
    memoryTotalGb: Number((totalMem / 1024 ** 3).toFixed(1)),
    loadPercent: loadPct,
    loadAvg1m: Number(loadAvg.toFixed(2)),
    heapUsedMb,
    heapTotalMb,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.post('/api/weather', async (req, res) => {
  try {
    const city = String(req.body?.city || 'San Francisco').trim();
    if (!city) {
      res.status(400).json({ error: 'City is required.' });
      return;
    }
    const weather = await fetchWeatherForCity(city);
    res.json(weather);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to fetch weather.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/chat', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const {
      message = '',
      history = [],
      memories = [],
      routines = [],
      assistantName = 'JARVIS',
      userName = '',
      defaultCity = 'San Francisco',
      imageBase64,
      imageMimeType,
    } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      memories?: Array<{ fact: string; category?: string }>;
      routines?: Array<{ title: string; schedule: string; enabled: boolean }>;
      assistantName?: string;
      userName?: string;
      defaultCity?: string;
      imageBase64?: string;
      imageMimeType?: string;
    };

    const userText = String(message || '').trim();
    if (!userText && !imageBase64) {
      res.status(400).json({ error: 'Message or image is required.' });
      return;
    }

    const systemInstruction = buildSystemInstruction({
      assistantName,
      userName,
      memories,
      routines,
      defaultCity,
      hasImage: Boolean(imageBase64),
    });

    const recentHistory = history.slice(-10);
    const contextLines: Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> =
      recentHistory.map((h) => ({
        type: h.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: h.text }],
      }));

    const currentContent: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (imageBase64 && imageMimeType) {
      currentContent.push({
        type: 'image',
        mime_type: imageMimeType,
        data: imageBase64,
      });
    }
    currentContent.push({
      type: 'text',
      text: userText || 'Analyze what is visible in this frame.',
    });

    const initialInput = [
      ...contextLines,
      { type: 'user_input' as const, content: currentContent },
    ];

    const turn1 = await ai.interactions.create({
      model: MODEL_NAME,
      input: initialInput,
      system_instruction: systemInstruction,
      tools: HUD_TOOLS,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const toolActions: Array<{
      type: string;
      summary: string;
      payload?: unknown;
    }> = [];

    const functionCalls = (turn1.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    let finalInteraction = turn1;

    if (functionCalls.length > 0) {
      const resultSteps = await Promise.all(
        functionCalls.map(async (call) => {
          const args = (call.arguments || {}) as Record<string, unknown>;
          let output: Record<string, unknown> = { status: 'ok' };

          if (call.name === 'save_memory') {
            const fact = String(args.fact || '').trim();
            const category = String(args.category || 'profile');
            if (fact) {
              toolActions.push({
                type: 'save_memory',
                summary: `Saved memory: "${fact}"`,
                payload: { fact, category },
              });
              output = { status: 'saved', fact, category };
            } else {
              output = { status: 'ignored', reason: 'empty fact' };
            }
          } else if (call.name === 'get_weather') {
            const city = String(args.city || defaultCity || 'San Francisco');
            try {
              const w = await fetchWeatherForCity(city);
              toolActions.push({
                type: 'weather',
                summary: `Weather fetched for ${w.city}: ${w.temperatureC}°C, ${w.condition}`,
                payload: w,
              });
              output = { status: 'ok', weather: w };
            } catch (err) {
              output = {
                status: 'error',
                error: err instanceof Error ? err.message : 'Weather lookup failed',
              };
            }
          } else if (call.name === 'queue_research_task') {
            const title = String(args.title || 'Research Brief').trim();
            const query = String(args.query || userText).trim();
            toolActions.push({
              type: 'queue_research_task',
              summary: `Queued research task: "${title}"`,
              payload: { title, query },
            });
            output = { status: 'queued', title, query };
          } else if (call.name === 'add_routine') {
            const title = String(args.title || 'Reminder').trim();
            const schedule = String(args.schedule || 'Daily').trim();
            const prompt = String(args.prompt || '').trim();
            toolActions.push({
              type: 'add_routine',
              summary: `Added routine: "${title}" (${schedule})`,
              payload: { title, schedule, prompt },
            });
            output = { status: 'created', title, schedule };
          } else if (call.name === 'set_appearance') {
            toolActions.push({
              type: 'set_appearance',
              summary: 'Updated HUD appearance',
              payload: args,
            });
            output = { status: 'applied', changes: args };
          } else {
            output = { status: 'error', error: `Unknown tool: ${call.name}` };
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        })
      );

      finalInteraction = await ai.interactions.create({
        model: MODEL_NAME,
        input: [...initialInput, ...(turn1.steps ?? []), ...resultSteps],
        system_instruction: systemInstruction,
        tools: HUD_TOOLS,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
    }

    const sources = [
      ...extractCitations(turn1.steps),
      ...extractCitations(finalInteraction.steps),
    ].filter(
      (src, idx, arr) => arr.findIndex((s) => s.url === src.url) === idx
    );

    res.json({
      reply: finalInteraction.output_text || 'Action completed.',
      sources,
      toolActions,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/vision', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const { imageBase64, imageMimeType, prompt, sourceLabel } = req.body as {
      imageBase64?: string;
      imageMimeType?: string;
      prompt?: string;
      sourceLabel?: string;
    };

    if (!imageBase64 || !imageMimeType) {
      res.status(400).json({ error: 'Image data is required.' });
      return;
    }

    const label = sourceLabel === 'camera' ? 'webcam frame (user environment)' : 'screen capture or uploaded image';
    const interaction = await ai.interactions.create({
      model: MODEL_NAME,
      system_instruction:
        'You are the vision module inside Mark LVIII. Be crisp, observant, and concrete. Put the key observation first, then actionable specifics in plain sentences or short bullets.',
      input: [
        {
          type: 'image',
          mime_type: imageMimeType,
          data: imageBase64,
        },
        {
          type: 'text',
          text: `[Source: ${label}] ${prompt?.trim() || 'Describe what you see and flag anything useful or actionable.'}`,
        },
      ],
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    res.json({
      analysis: interaction.output_text || 'No details extracted from the frame.',
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/research', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const { query, title } = req.body as { query?: string; title?: string };
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) {
      res.status(400).json({ error: 'Research query is required.' });
      return;
    }

    const researchInput = `Research topic: ${title ? `${title} — ` : ''}${cleanQuery}`;
    const researchSystem =
      'You are the background research engine for Mark LVIII. Produce a crisp, well-structured Markdown briefing with key facts, takeaways, and concrete specifics. Keep headings clean and omit filler intros.';

    let interaction;
    try {
      interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: researchSystem,
        input: researchInput,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    } catch (searchErr) {
      const msg = searchErr instanceof Error ? searchErr.message : String(searchErr);
      if (!/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
        throw searchErr;
      }
      // Retry without google_search if the key lacks search-grounding quota
      interaction = await ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: researchSystem,
        input: researchInput,
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    }

    const sources = extractCitations(interaction.steps);
    res.json({
      report: interaction.output_text || 'Research returned no content.',
      sources,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/tts', async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const rawText = String(req.body?.text || '').trim();
    const requestedVoice = String(req.body?.voice || 'Charon');
    const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : 'Charon';

    if (!rawText) {
      res.status(400).json({ error: 'Text is required for speech synthesis.' });
      return;
    }

    const cleanText = rawText
      .replace(/```[\s\S]*?```/g, 'Code block omitted.')
      .replace(/[#*`]/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .trim()
      .slice(0, 700);

    const hasDevanagari = /[\u0900-\u097F]/.test(cleanText);
    const requestedLang = String(req.body?.lang || '');
    const isHindi = hasDevanagari || requestedLang === 'hi-IN';
    const ttsLanguage = isHindi ? 'hi-IN' : 'en-GB';

    const style =
      req.body?.style ||
      (isHindi
        ? 'Calm, deep, poised Hindi male AI assistant speaking clear natural fluent Hindi with resonant studio baritone clarity and measured pace'
        : 'Calm, deep, poised British male AI butler with crisp received pronunciation, subtle dry wit, measured cadence, and resonant studio baritone clarity');

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: String(style),
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: ttsLanguage,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'Speech synthesis returned no audio.' });
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
    });
  } catch (err) {
    const formatted = formatApiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

async function start() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    // Vite 8 injects /@vite/client with a WebSocket connection even when hmr/ws are false.
    // Serving this lightweight shim preserves CSS injection and module imports with zero WS errors.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheets = new Map();
export function updateStyle(id, content) {
  let el = sheets.get(id);
  if (!el) {
    el = document.createElement('style');
    el.setAttribute('type', 'text/css');
    el.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(el);
    sheets.set(id, el);
  }
  el.textContent = content;
}
export function removeStyle(id) {
  const el = sheets.get(id);
  if (el) {
    el.remove();
    sheets.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mark LVIII server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
