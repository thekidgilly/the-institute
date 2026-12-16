import type { Facility } from '@institute/shared';

/** Director's original digital operations art stays on the device, as with the Obsidian Hall. */
const CACHE = 'institute-operations-v1';
const packKey = () => new URL('digital-operations.akpack', location.href).href;
const DIGESTS = new Set([
  '701c072f9f458cc5226b699c1c5c8ca9b38a759194d452f15c3e60073b251181',
  '28cffa5da3792454407775bb362507166bf4cb02cf9afdd95c1b7d4208a80253',
]);
export const OPERATIONS_NAME = 'Digital Operations Hall';

export async function installOperationsPack(file: File): Promise<void> {
  if (file.size > 10_000_000) throw new Error('Choose the Digital Operations pack.');
  const bytes = await file.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (!DIGESTS.has(Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')))
    throw new Error('Choose the original Digital Operations pack.');
  await (await caches.open(CACHE)).put(packKey(), new Response(bytes));
}

export async function readOperationsPack<T>(): Promise<{ atlas: T & { img: HTMLImageElement }; facility: Facility } | null> {
  try {
    const response = await (await caches.open(CACHE)).match(packKey());
    if (!response) return null;
    const { format, atlas, image, facility } = await response.json();
    if (format !== 'ak-operations-pack-v1' || !atlas?.frames || !facility?.floors?.[0]?.tiles?.length)
      return null;
    const img = new Image();
    img.src = 'data:image/png;base64,' + image;
    await img.decode();
    return { atlas: { ...atlas, img }, facility };
  } catch {
    return null;
  }
}
