/** The art stays on the Director's device. Only the exact review pack is accepted. */
const CACHE = 'institute-obsidian-hall-v1';
const packKey = () => new URL('obsidian-hall.akpack', location.href).href;
const DIGEST = '72aeb484d054d8a3dcc58a854e2c548ccf71e0899228bc145f90b6e338904b07';

export async function installHallPack(file: File): Promise<void> {
  if (file.size > 8000000) throw new Error('Choose the Obsidian Assembly Hall pack.');
  const bytes = await file.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== DIGEST)
    throw new Error('Choose the original Obsidian Assembly Hall pack.');
  await (await caches.open(CACHE)).put(packKey(), new Response(bytes));
}

export async function readHallPack<T>(): Promise<(T & { img: HTMLImageElement }) | null> {
  try {
    const response = await (await caches.open(CACHE)).match(packKey());
    if (!response) return null;
    const { atlas, image } = await response.json();
    const img = new Image();
    img.src = 'data:image/png;base64,' + image;
    await img.decode();
    return { ...atlas, img };
  } catch {
    return null;
  }
}
