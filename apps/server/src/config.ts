/** Server configuration from environment variables. API keys are read here and never sent to clients. */
import { KIMI } from '@institute/ai';
export interface ServerConfig {
  port: number;
  host: string;
  databasePath: string;
  corsOrigin: string;
  webDist?: string;
  keys: { anthropic?: string; openai?: string; gemini?: string; kimi?: string; compatible?: string };
  /** Kimi (Moonshot AI): endpoint and the models for each tier (see packages/ai tiers.ts). */
  kimi: { baseUrl: string; focus: string; ambient: string };
  compatible: { baseUrl?: string; name: string; models: string[] };
  limits: { maxConcurrent: number; requestsPerMinute: number; perCharacterPerHour: number; timeoutMs: number; maxRetries: number; spendCapUsd: number };
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : d;
};
const str = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: num(env.PORT, 8787),
    host: str(env.HOST) ?? '127.0.0.1',
    databasePath: str(env.DATABASE_PATH) ?? './data/institute.sqlite',
    corsOrigin: str(env.CORS_ORIGIN) ?? 'http://localhost:5173',
    webDist: str(env.WEB_DIST),
    keys: {
      anthropic: str(env.ANTHROPIC_API_KEY),
      openai: str(env.OPENAI_API_KEY),
      gemini: str(env.GEMINI_API_KEY),
      kimi: str(env.KIMI_API_KEY) ?? str(env.MOONSHOT_API_KEY),
      compatible: str(env.OPENAI_COMPATIBLE_API_KEY),
    },
    kimi: {
      baseUrl: str(env.KIMI_BASE_URL) ?? KIMI.baseUrl,
      focus: str(env.KIMI_FOCUS_MODEL) ?? KIMI.focus,
      ambient: str(env.KIMI_AMBIENT_MODEL) ?? KIMI.ambient,
    },
    compatible: {
      baseUrl: str(env.OPENAI_COMPATIBLE_BASE_URL),
      name: str(env.OPENAI_COMPATIBLE_NAME) ?? 'OpenAI-compatible',
      models: (env.OPENAI_COMPATIBLE_MODELS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
    },
    limits: {
      maxConcurrent: num(env.AI_MAX_CONCURRENT, 3),
      requestsPerMinute: num(env.AI_REQUESTS_PER_MINUTE, 30),
      perCharacterPerHour: num(env.AI_PER_CHARACTER_PER_HOUR, 60),
      timeoutMs: num(env.AI_REQUEST_TIMEOUT_MS, 20000),
      maxRetries: num(env.AI_MAX_RETRIES, 2),
      spendCapUsd: num(env.AI_SPEND_CAP_USD, 5),
    },
  };
}
