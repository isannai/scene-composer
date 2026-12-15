import type { Pt, Region } from '../types';

export interface Box { x: number; y: number; w: number; h: number }

export function bbox(r: Region): Box {
  if (r.kind !== 'poly' || !r.pts) return { x: r.x, y: r.y, w: r.w, h: r.h };
  const xs = r.pts.map(p => p.x), ys = r.pts.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function unionBox(rs: Region[]): Box | null {
  if (!rs.length) return null;
  const bs = rs.map(bbox), x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
  return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
}

/** 캔버스 경로 (W×H 픽셀) */
export function tracePath(g: CanvasRenderingContext2D | Path2D, r: Region, W: number, H: number) {
  if (r.kind === 'rect') g.rect(r.x * W, r.y * H, r.w * W, r.h * H);
  else if (r.kind === 'ellipse') { g.moveTo((r.x + r.w) * W, (r.y + r.h / 2) * H); g.ellipse((r.x + r.w / 2) * W, (r.y + r.h / 2) * H, (r.w / 2) * W, (r.h / 2) * H, 0, 0, Math.PI * 2); }
  else if (r.pts && r.pts.length) { g.moveTo(r.pts[0].x * W, r.pts[0].y * H); r.pts.slice(1).forEach(p => g.lineTo(p.x * W, p.y * H)); g.closePath(); }
}

/** 손으로 그린 선의 점 줄이기 (Ramer–Douglas–Peucker) */
export function simplify(pts: Pt[], eps = 0.004): Pt[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1e-9;
    const d = Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [a, b];
  return simplify(pts.slice(0, idx + 1), eps).slice(0, -1).concat(simplify(pts.slice(idx), eps));
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 영역 옮기기 · 크기 바꾸기 */
export function moveRegion(r: Region, dx: number, dy: number): Region {
  if (r.kind === 'poly' && r.pts) return { ...r, pts: r.pts.map(p => ({ x: clamp01(p.x + dx), y: clamp01(p.y + dy) })) };
  return { ...r, x: clamp01(r.x + dx), y: clamp01(r.y + dy) };
}
export function resizeRegion(r0: Region, h: string, p: Pt): Region {
  let { x, y, w, h: hh } = r0; const x2 = x + w, y2 = y + hh;
  let nx = x, ny = y, nx2 = x2, ny2 = y2;
  if (h.includes('w')) nx = Math.min(p.x, x2 - 0.01);
  if (h.includes('e')) nx2 = Math.max(p.x, x + 0.01);
  if (h.includes('n')) ny = Math.min(p.y, y2 - 0.01);
  if (h.includes('s')) ny2 = Math.max(p.y, y + 0.01);
  return { ...r0, x: nx, y: ny, w: nx2 - nx, h: ny2 - ny };
}

export function posKo(b: Box) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  return `화면 ${cx < .33 ? '왼쪽' : cx > .66 ? '오른쪽' : '가운데'} ${cy < .33 ? '위' : cy > .66 ? '아래' : '중간'}`;
}
