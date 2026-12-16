// Relay between the Artificial Kontrol app and the Kimi API (platform.kimi.ai). The Kimi key lives only
// here, as the function secret MOONSHOT_API_KEY; the app sends a signed-in user's token and gets
// the model's reply back. Supabase checks the token before this code runs (verify_jwt).
//
// Request:  { model, system, user, maxTokens, json, thinking? } (thinking: false asks for an answer
//           without deep thinking: much faster for long structured answers)
// Response: { text, inputTokens, outputTokens, finish, thought } or { error }

const KIMI_URL = Deno.env.get('KIMI_BASE_URL') ?? 'https://api.moonshot.ai/v1';
// Only these models can be asked for, so a stolen session cannot run up other models.
const ALLOWED = new Set((Deno.env.get('KIMI_MODELS') ?? 'kimi-k3.1-pro,kimi-k3.1-pro-highspeed,kimi-k3').split(',').map((s) => s.trim()));
// The longest answer anyone may ask for (a full cast from the Proctor assistant; characters ask
// for far less).
const MAX_TOKENS = 4000;
// Kimi's K3 models think before they answer, and the thinking counts against max_tokens: a small
// budget can be used up before any answer is written (an empty reply). So the budget asked for is
// the room for the answer, and this much more is allowed for the thinking. Kimi bills only the
// tokens used.
const THINKING = 2048;
const MAX_PROMPT = 60_000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/** The role claim of a Bearer JWT (its signature is checked by Supabase before this runs). */
function roleOf(auth: string | null): string {
  try {
    const part = (auth ?? '').replace(/^Bearer\s+/i, '').split('.')[1] ?? '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return String(JSON.parse(json).role ?? '');
  } catch {
    return '';
  }
}

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);
  // Signed-in users only: Supabase has checked the token's signature (verify_jwt), but the app's
  // public anon key is a valid token too, and must not be able to spend Kimi credit.
  if (roleOf(req.headers.get('authorization')) !== 'authenticated') return reply({ error: 'Sign in to use Kimi' }, 401);
  const key = Deno.env.get('MOONSHOT_API_KEY') ?? Deno.env.get('KIMI_API_KEY');
  if (!key) return reply({ error: 'Kimi is not set up: add the MOONSHOT_API_KEY secret to this function' }, 503);

  let body: { model?: string; system?: string; user?: string; maxTokens?: number; json?: boolean; thinking?: boolean };
  try {
    body = await req.json();
  } catch {
    return reply({ error: 'Bad JSON' }, 400);
  }
  const model = String(body.model ?? '');
  if (!ALLOWED.has(model)) return reply({ error: `Model not allowed: ${model}` }, 400);
  const system = String(body.system ?? '');
  const user = String(body.user ?? '');
  if (!user || system.length + user.length > MAX_PROMPT) return reply({ error: 'Prompt missing or too long' }, 400);

  const payload: Record<string, unknown> = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: Math.max(16, Math.min(MAX_TOKENS, Number(body.maxTokens) || 400)) + THINKING,
  };
  if (body.json) payload.response_format = { type: 'json_object' };
  if (body.thinking === false) payload.thinking = { type: 'disabled' };

  const send = () =>
    fetch(`${KIMI_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify(payload),
    });
  let res = await send();
  // A model that can't switch thinking off: ask again with its default.
  if (res.status === 400 && payload.thinking) {
    delete payload.thinking;
    res = await send();
  }
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    // Pass the status through so the app knows whether to retry (429, 5xx).
    return reply({ error: `Kimi HTTP ${res.status}: ${detail}` }, res.status);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content ?? '';
  // Thinking used up the whole budget: say so (retryable), rather than send an empty answer.
  if (!text && data?.choices?.[0]?.finish_reason === 'length') return reply({ error: 'Kimi ran out of room before answering' }, 502);
  return reply({
    text,
    inputTokens: data?.usage?.prompt_tokens ?? 0,
    outputTokens: data?.usage?.completion_tokens ?? 0,
    // 'stop', or 'length' when the answer was cut off at the budget.
    finish: data?.choices?.[0]?.finish_reason ?? '',
    // Whether the model thought before answering (false when thinking was switched off).
    thought: !payload.thinking,
  });
});
