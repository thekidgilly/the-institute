/**
 * Thin adapters for each AI provider's HTTP API. Server-side only: keys are passed in from the
 * server's environment and never reach the browser. Each adapter takes one system prompt and one
 * user message and returns the text plus token counts. `fetch` is injectable for tests.
 */
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}>;

export interface ChatRequest {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  temperature: number;
  /** Ask for a JSON object (providers that support it enforce it). */
  json: boolean;
  signal?: AbortSignal;
}

export interface ChatResponse {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

/** An HTTP error with the status, so the scheduler can decide whether to retry. */
export class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

export interface ChatAdapter {
  readonly providerId: string;
  call(req: ChatRequest): Promise<ChatResponse>;
}

async function post(fetchFn: FetchLike, url: string, headers: Record<string, string>, body: unknown, signal?: AbortSignal): Promise<Record<string, unknown>> {
  let res: Awaited<ReturnType<FetchLike>>;
  try {
    res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal });
  } catch (e) {
    const aborted = (e as Error)?.name === 'AbortError';
    throw new ProviderError(aborted ? 'Request timed out' : `Network error: ${(e as Error).message}`, 0, true);
  }
  if (!res.ok) {
    let detail = '';
    try {
      detail = (await res.text()).slice(0, 300);
    } catch {
      /* ignore */
    }
    const retryable = res.status === 408 || res.status === 409 || res.status === 425 || res.status === 429 || res.status >= 500;
    throw new ProviderError(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`, res.status, retryable);
  }
  return (await res.json()) as Record<string, unknown>;
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export class AnthropicAdapter implements ChatAdapter {
  readonly providerId = 'anthropic';
  constructor(
    private key: string,
    private fetchFn: FetchLike = fetch as unknown as FetchLike,
    private baseUrl = 'https://api.anthropic.com',
  ) {}
  async call(req: ChatRequest): Promise<ChatResponse> {
    const data = await post(
      this.fetchFn,
      `${this.baseUrl}/v1/messages`,
      { 'x-api-key': this.key, 'anthropic-version': '2023-06-01' },
      { model: req.model, max_tokens: req.maxTokens, temperature: req.temperature, system: req.system, messages: [{ role: 'user', content: req.user }] },
      req.signal,
    );
    const content = Array.isArray(data.content) ? (data.content as { type?: string; text?: string }[]) : [];
    const text = content.filter((c) => c.type === 'text' || c.text).map((c) => c.text ?? '').join('');
    const usage = (data.usage ?? {}) as Record<string, unknown>;
    return { text, inputTokens: num(usage.input_tokens), outputTokens: num(usage.output_tokens) };
  }
}

/** OpenAI, and any OpenAI-compatible endpoint (local servers, gateways). */
export class OpenAIAdapter implements ChatAdapter {
  constructor(
    readonly providerId: string,
    private key: string | undefined,
    private baseUrl = 'https://api.openai.com/v1',
    private fetchFn: FetchLike = fetch as unknown as FetchLike,
    /** Official OpenAI uses max_completion_tokens; most compatible servers still expect max_tokens. */
    private official = true,
    /** Some providers fix the temperature for their newest models; leave it to them. */
    private sendTemperature = true,
  ) {}
  async call(req: ChatRequest): Promise<ChatResponse> {
    const body: Record<string, unknown> = {
      model: req.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
    };
    if (this.official) body.max_completion_tokens = req.maxTokens;
    else {
      body.max_tokens = req.maxTokens;
      if (this.sendTemperature) body.temperature = req.temperature;
    }
    if (req.json) body.response_format = { type: 'json_object' };
    const headers: Record<string, string> = this.key ? { authorization: `Bearer ${this.key}` } : {};
    const data = await post(this.fetchFn, `${this.baseUrl.replace(/\/$/, '')}/chat/completions`, headers, body, req.signal);
    const choice = (Array.isArray(data.choices) ? data.choices[0] : undefined) as { message?: { content?: string } } | undefined;
    const usage = (data.usage ?? {}) as Record<string, unknown>;
    return { text: choice?.message?.content ?? '', inputTokens: num(usage.prompt_tokens), outputTokens: num(usage.completion_tokens) };
  }
}

export class GeminiAdapter implements ChatAdapter {
  readonly providerId = 'gemini';
  constructor(
    private key: string,
    private fetchFn: FetchLike = fetch as unknown as FetchLike,
    private baseUrl = 'https://generativelanguage.googleapis.com/v1beta',
  ) {}
  async call(req: ChatRequest): Promise<ChatResponse> {
    const data = await post(
      this.fetchFn,
      `${this.baseUrl}/models/${encodeURIComponent(req.model)}:generateContent`,
      { 'x-goog-api-key': this.key },
      {
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        generationConfig: { maxOutputTokens: req.maxTokens, temperature: req.temperature, ...(req.json ? { responseMimeType: 'application/json' } : {}) },
      },
      req.signal,
    );
    const cand = (Array.isArray(data.candidates) ? data.candidates[0] : undefined) as { content?: { parts?: { text?: string }[] } } | undefined;
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    const usage = (data.usageMetadata ?? {}) as Record<string, unknown>;
    return { text, inputTokens: num(usage.promptTokenCount), outputTokens: num(usage.candidatesTokenCount) };
  }
}

/**
 * Calls a model through a relay that holds the key (the Supabase function `kimi-chat` for the
 * phone app). The relay takes { provider, model, system, user, maxTokens, json } and answers
 * { text, inputTokens, outputTokens }. `headers` is asked fresh for every call (a sign-in token).
 */
export class RelayAdapter implements ChatAdapter {
  /**
   * `extra` is sent with every request: { thinking: false } asks the Kimi relay to skip the
   * models' long thinking pass, so a character's reply comes back in seconds (with thinking, K3.1
   * Pro took over a minute: past the scheduler's timeout, so every reply fell back to local).
   */
  constructor(
    readonly providerId: string,
    private url: string,
    private headers: () => Promise<Record<string, string> | null>,
    private fetchFn: FetchLike = fetch as unknown as FetchLike,
    private extra: Record<string, unknown> = {},
  ) {}
  async call(req: ChatRequest): Promise<ChatResponse> {
    const h = await this.headers();
    if (!h) throw new ProviderError('Not signed in', 401, false);
    const data = await post(this.fetchFn, this.url, h, { ...this.extra, provider: this.providerId, model: req.model, system: req.system, user: req.user, maxTokens: req.maxTokens, json: req.json }, req.signal);
    if (typeof data.error === 'string') throw new ProviderError(data.error, 502, true);
    return { text: String(data.text ?? ''), inputTokens: num(data.inputTokens), outputTokens: num(data.outputTokens) };
  }
}
