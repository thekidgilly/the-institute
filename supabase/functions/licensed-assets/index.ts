// The licensed art (craftpix packs, Modern Hospital props) may ship inside the app but must not be
// published as files, and the GitHub repo is public. So the built atlas lives in the private
// bucket `licensed-assets`, and only holders of a build token can read or replace it. The token's
// SHA-256 is in private.asset_tokens (checked through public.check_asset_token).
//
// GET  ?file=atlas.png        -> the file
// PUT  ?file=atlas.png (body) -> replaces it
// Header: x-assets-token: <token>
import { createClient } from 'jsr:@supabase/supabase-js@2';

const FILES = new Set(['atlas.png', 'atlas.json', 'collection.png', 'collection.json', 'characters.png', 'characters.json']);
const TYPES: Record<string, string> = { 'atlas.png': 'image/png', 'atlas.json': 'application/json', 'collection.png': 'image/png', 'collection.json': 'application/json', 'characters.png': 'image/png', 'characters.json': 'application/json' };

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const file = url.searchParams.get('file') ?? '';
  if (!FILES.has(file)) return new Response('Unknown file', { status: 404 });
  const token = req.headers.get('x-assets-token') ?? '';
  if (token.length < 20) return new Response('Forbidden', { status: 403 });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: ok, error } = await db.rpc('check_asset_token', { sha: await sha256(token) });
  if (error || ok !== true) return new Response('Forbidden', { status: 403 });

  const bucket = db.storage.from('licensed-assets');
  if (req.method === 'GET') {
    const { data, error: e } = await bucket.download(file);
    if (e || !data) return new Response('Not found', { status: 404 });
    return new Response(data, { headers: { 'content-type': TYPES[file], 'cache-control': 'no-store' } });
  }
  if (req.method === 'PUT') {
    const body = new Uint8Array(await req.arrayBuffer());
    if (body.length === 0 || body.length > 8_000_000) return new Response('Bad size', { status: 400 });
    const { error: e } = await bucket.upload(file, body, { contentType: TYPES[file], upsert: true });
    if (e) return new Response(`Upload failed: ${e.message}`, { status: 500 });
    return new Response('ok');
  }
  return new Response('GET or PUT', { status: 405 });
});
