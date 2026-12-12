/** The pen cursor: a small, soft white glow with a bright centre (drawn additively, screen-sized). */
export function penDot(): HTMLCanvasElement {
  const S = 28;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.8)');
  grad.addColorStop(0.32, 'rgba(230,248,255,0.32)');
  grad.addColorStop(0.6, 'rgba(210,240,255,0.1)');
  grad.addColorStop(1, 'rgba(210,240,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return c;
}
