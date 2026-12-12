/**
 * Output formats for Institute Studios (pure). Quality names the short side: 720p, 1080p, 4K
 * (2160). Every aspect is composed separately: the main camera gets a viewport of that aspect,
 * and shots are in tile units, so presets reframe themselves.
 */
export type Aspect = '16:9' | '9:16' | '1:1' | '4:5';
export type Quality = 720 | 1080 | 2160;

export const ASPECTS: { id: Aspect; label: string; use: string }[] = [
  { id: '16:9', label: '16:9', use: 'Landscape · YouTube' },
  { id: '9:16', label: '9:16', use: 'Vertical · Shorts, Reels, TikTok' },
  { id: '1:1', label: '1:1', use: 'Square' },
  { id: '4:5', label: '4:5', use: 'Portrait feed' },
];

export const QUALITIES: { id: Quality; label: string }[] = [
  { id: 720, label: '720p' },
  { id: 1080, label: '1080p' },
  { id: 2160, label: '4K' },
];

export function aspectRatio(a: Aspect): number {
  const [w, h] = a.split(':').map(Number);
  return w / h;
}

/** Output size in pixels; the short side is the quality, both sides even (encoders need it). */
export function outputSize(a: Aspect, q: Quality): { w: number; h: number } {
  const r = aspectRatio(a);
  const even = (n: number) => Math.round(n / 2) * 2;
  return r >= 1 ? { w: even(q * r), h: q } : { w: q, h: even(q / r) };
}

/** Largest rectangle of an aspect that fits in a box, centred. */
export function fitRect(box: { x: number; y: number; w: number; h: number }, ratio: number): { x: number; y: number; w: number; h: number } {
  let w = box.w;
  let h = w / ratio;
  if (h > box.h) {
    h = box.h;
    w = h * ratio;
  }
  w = Math.floor(w);
  h = Math.floor(h);
  return { x: Math.round(box.x + (box.w - w) / 2), y: Math.round(box.y + (box.h - h) / 2), w, h };
}

/** Source crop that covers an output aspect (used when the source has another shape). */
export function coverCrop(src: { x: number; y: number; w: number; h: number }, ratio: number): { x: number; y: number; w: number; h: number } {
  const sr = src.w / src.h;
  if (Math.abs(sr - ratio) < 0.01) return src;
  if (sr > ratio) {
    const w = src.h * ratio;
    return { x: src.x + (src.w - w) / 2, y: src.y, w, h: src.h };
  }
  const h = src.w / ratio;
  return { x: src.x, y: src.y + (src.h - h) / 2, w: src.w, h };
}

/** Video bitrate that keeps pixel art crisp without huge files. */
export function bitrate(q: Quality): number {
  return q >= 2160 ? 28_000_000 : q >= 1080 ? 10_000_000 : 5_000_000;
}

/** Containers the browser can record, best first. MP4 appears only where MediaRecorder supports it. */
export function supportedMimeTypes(isSupported: (t: string) => boolean): { mime: string; ext: 'webm' | 'mp4'; label: string }[] {
  const out: { mime: string; ext: 'webm' | 'mp4'; label: string }[] = [];
  for (const mime of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']) {
    if (isSupported(mime)) {
      out.push({ mime, ext: 'webm', label: 'WebM' });
      break;
    }
  }
  for (const mime of ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1', 'video/mp4']) {
    if (isSupported(mime)) {
      out.push({ mime, ext: 'mp4', label: 'MP4' });
      break;
    }
  }
  return out;
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
