/**
 * Overlays drawn onto the recorded picture (never onto the game itself): title card, subtitles,
 * floating names, event timestamp and a REC/CCTV bug for surveillance footage. Sizes scale with
 * the output's short side, so 720p, 1080p and 4K look the same.
 */
export interface OverlayOptions {
  subtitles: boolean;
  names: boolean;
  timestamp: boolean;
  title: boolean;
}

export interface OverlayData {
  /** Seconds since recording started. */
  age: number;
  title?: string;
  subtitle?: { who: string; text: string };
  names: { x: number; y: number; text: string }[];
  /** "DAY 2 · 14:05:33" */
  stamp: string;
  /** Latest event caption, e.g. "#0042 · Argument in the Cafeteria". */
  event?: string;
  /** Surveillance footage: camera label shown CCTV style. */
  cctv?: string;
}

const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const HEAD = '"Barlow Condensed", "Arial Narrow", sans-serif';
const BODY = 'Inter, system-ui, sans-serif';

/** Break text into lines that fit a width. */
export function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines = 3): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = next;
  }
  if (line && lines.length < maxLines) lines.push(line);
  else if (line && lines.length === maxLines) lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…');
  return lines;
}

export function drawOverlays(ctx: CanvasRenderingContext2D, W: number, H: number, o: OverlayOptions, d: OverlayData): void {
  const u = Math.min(W, H) / 1080;
  const pad = Math.round(48 * u);
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  if (o.names) {
    ctx.font = `600 ${Math.round(22 * u)}px ${MONO}`;
    ctx.textAlign = 'center';
    for (const n of d.names) {
      const w = ctx.measureText(n.text).width + 14 * u;
      const h = 30 * u;
      ctx.fillStyle = 'rgba(8,9,7,0.62)';
      ctx.fillRect(n.x - w / 2, n.y - h, w, h);
      ctx.fillStyle = '#e6a93c';
      ctx.fillRect(n.x - w / 2, n.y - h, 3 * u, h);
      ctx.fillStyle = '#ece4c8';
      ctx.fillText(n.text, n.x, n.y - 9 * u);
    }
  }

  if (d.cctv) {
    ctx.font = `600 ${Math.round(30 * u)}px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.shadowBlur = 6 * u;
    ctx.fillStyle = Math.floor(d.age * 1.25) % 2 ? 'rgba(255,106,82,0.25)' : '#ff6a52';
    ctx.fillText('● REC', pad, pad + 20 * u);
    ctx.fillStyle = 'rgba(220,255,232,0.92)';
    ctx.fillText(d.cctv, pad + 150 * u, pad + 20 * u);
    ctx.shadowBlur = 0;
  }

  if (o.timestamp) {
    ctx.font = `600 ${Math.round(26 * u)}px ${MONO}`;
    ctx.textAlign = 'right';
    const y = pad + 18 * u;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    const w = ctx.measureText(d.stamp).width;
    ctx.fillRect(W - pad - w - 14 * u, y - 30 * u, w + 28 * u, 42 * u);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(d.stamp, W - pad, y);
    if (d.event) {
      ctx.font = `${Math.round(20 * u)}px ${MONO}`;
      ctx.fillStyle = 'rgba(236,228,200,0.85)';
      const ev = d.event.length > 60 ? d.event.slice(0, 59) + '…' : d.event;
      ctx.fillText(ev, W - pad, y + 34 * u);
    }
  }

  if (o.title && d.title) {
    // Full title card for the first seconds, then a quiet corner tag.
    const card = d.age < 4.5;
    if (card) {
      const a = Math.min(1, d.age / 0.6, (4.5 - d.age) / 0.8);
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = 'rgba(6,7,6,0.72)';
      const h = 190 * u;
      ctx.fillRect(0, H * 0.42 - h / 2, W, h);
      ctx.fillStyle = '#e6a93c';
      ctx.fillRect(W * 0.5 - 60 * u, H * 0.42 - h / 2 + 34 * u, 120 * u, 3 * u);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ece4c8';
      ctx.font = `700 ${Math.round(Math.min(78, (W / u) / Math.max(10, d.title.length) * 1.6) * u)}px ${HEAD}`;
      ctx.fillText(d.title.toUpperCase(), W / 2, H * 0.42 + 22 * u);
      ctx.font = `${Math.round(22 * u)}px ${MONO}`;
      ctx.fillStyle = 'rgba(236,228,200,0.7)';
      ctx.fillText('THE INSTITUTE · LEVEL B-3', W / 2, H * 0.42 + 64 * u);
      ctx.globalAlpha = 1;
    } else {
      ctx.textAlign = 'left';
      ctx.font = `700 ${Math.round(28 * u)}px ${HEAD}`;
      ctx.fillStyle = 'rgba(236,228,200,0.85)';
      const y = d.cctv ? pad + 64 * u : pad + 18 * u;
      ctx.fillText(d.title.toUpperCase(), pad, y);
    }
  }

  if (o.subtitles && d.subtitle) {
    ctx.font = `${Math.round(38 * u)}px ${BODY}`;
    ctx.textAlign = 'center';
    const max = W - pad * 2.5;
    const who = `${d.subtitle.who}: `;
    const lines = wrap(ctx, who + d.subtitle.text, max, 3);
    const lh = 50 * u;
    const base = H - pad - (lines.length - 1) * lh - (W < H ? 160 * u : 0);
    lines.forEach((line, i) => {
      const y = base + i * lh;
      const w = ctx.measureText(line).width;
      ctx.fillStyle = 'rgba(0,0,0,0.62)';
      ctx.fillRect(W / 2 - w / 2 - 14 * u, y - 38 * u, w + 28 * u, lh);
      if (i === 0 && line.startsWith(who)) {
        const ww = ctx.measureText(who).width;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffd27a';
        ctx.fillText(who, W / 2 - w / 2, y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(line.slice(who.length), W / 2 - w / 2 + ww, y);
        ctx.textAlign = 'center';
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(line, W / 2, y);
      }
    });
  }
  ctx.restore();
}
