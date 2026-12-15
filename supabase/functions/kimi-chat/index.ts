// Relay between the Artificial Kontrol app and the Kimi API (platform.kimi.ai). The Kimi key lives only
// here, as the function secret MOONSHOT_API_KEY; the app sends a signed-in user's token and gets
// the model's reply back. Supabase checks the token before this code runs (verify_jwt).
//
// Request:  { model, system, user, maxTokens, json }
// Response: { text, inputTokens, outputTokens } or { error }

const KIMI_URL = Deno.env.get('KIMI_BASE_URL') ?? 'https://api.moonshot.ai/v1';
// Only these models can be asked for, so a stolen session cannot run up other models.
const ALLOWED = new Set((Deno.env.get('KIMI_MODELS') ?? 'kimi-k3.1-pro,kimi-k3.1-pro-highspeed,kimi-k3').split(',').map((s) => s.trim()));
// Room for a full experiment plan from the Proctor assistant (characters use far fewer).
const MAX_TOKENS = 3000;
const MAX_PROMPT = 60_000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405);
  const key = Deno.env.get('MOONSHOT_API_KEY') ?? Deno.env.get('KIMI_API_KEY');
  if (!key) return reply({ error: 'Kimi is not set up: add the MOONSHOT_API_KEY secret to this function' }, 503);

  let body: { model?: string; system?: string; user?: string; maxTokens?: number; json?: boolean };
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
    max_tokens: Math.max(16, Math.min(MAX_TOKENS, Number(body.maxTokens) || 400)),
  };
  if (body.json) payload.response_format = { type: 'json_object' };

  const res = await fetch(`${KIMI_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    // Pass the status through so the app knows whether to retry (429, 5xx).
    return reply({ error: `Kimi HTTP ${res.status}: ${detail}` }, res.status);
  }
  const data = await res.json();
  return reply({
    text: data?.choices?.[0]?.message?.content ?? '',
    inputTokens: data?.usage?.prompt_tokens ?? 0,
    outputTokens: data?.usage?.completion_tokens ?? 0,
  });
});
