export type CentreType = 'deck' | 'core' | 'face';
export type PanelStyle = 'hud' | 'classic';
export type BackdropType = 'grid' | 'hex' | 'stars' | 'plain';
export type MotionLevel = 'full' | 'calm' | 'off';

export type OverlayId =
  | null
  | 'setup'
  | 'controls'
  | 'look'
  | 'plugins'
  | 'memory'
  | 'screen';

export interface HudModulesVisibility {
  systems: boolean;
  environment: boolean;
  network: boolean;
  tasks: boolean;
}

export interface LookConfig {
  centre: CentreType;
  accent: string;
  panels: PanelStyle;
  backdrop: BackdropType;
  motion: MotionLevel;
  glow: number; // 0-100
  glass: number; // 0-100
  parallax: boolean;
  scanlines: boolean;
  boot: boolean;
  modules: HudModulesVisibility;
}

export type TtsVoice = 'Charon' | 'Fenrir' | 'Puck' | 'Kore' | 'Zephyr';
export type VoiceLang = 'auto' | 'hi-IN' | 'en-US';

export interface AssistantSettings {
  assistantName: string;
  userName: string;
  defaultCity: string;
  autoSpeak: boolean;
  speechRate: number;
  voiceName: TtsVoice;
  voiceLang: VoiceLang;
  wakeWordEnabled: boolean;
  lockPinHash: string | null;
  lockPinSalt: string | null;
}

export interface MemoryItem {
  id: string;
  fact: string;
  category: 'profile' | 'preference' | 'project' | 'location';
  createdAt: number;
}

export interface RoutineItem {
  id: string;
  title: string;
  schedule: string;
  prompt: string;
  enabled: boolean;
  lastRunAt: number | null;
}

export interface SourceLink {
  url: string;
  title?: string;
}

export interface ResearchTask {
  id: string;
  title: string;
  query: string;
  status: 'running' | 'completed' | 'failed';
  report?: string;
  sources?: SourceLink[];
  error?: string;
  createdAt: number;
  completedAt?: number;
}

export interface ToolActionLog {
  type: string;
  summary: string;
  payload?: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  imagePreview?: string;
  sources?: SourceLink[];
  toolActions?: ToolActionLog[];
  isError?: boolean;
}

export interface SystemInfo {
  platform: string;
  nodeVersion: string;
  cpuCores: number;
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedGb: number;
  memoryTotalGb: number;
  loadPercent: number;
  loadAvg1m: number;
  heapUsedMb: number;
  heapTotalMb: number;
  uptimeSeconds: number;
}

export interface WeatherInfo {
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

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking';
