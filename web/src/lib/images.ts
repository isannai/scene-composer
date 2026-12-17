import { useEffect, useState } from 'react';
import { abs } from '../api';
import { getLang, tr } from '../i18n';
import L from '../i18n/lib';

const cache = new Map<string, Promise<HTMLImageElement>>();

/** 그림을 한 번만 불러옴 (같은 주소는 같은 Promise) */
export function loadImage(url: string): Promise<HTMLImageElement> {
  let p = cache.get(url);
  if (!p) {
    p = new Promise((ok, fail) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => fail(new Error(tr(L, 'img.loadFail', { url }))); im.src = abs(url); });
    cache.set(url, p);
  }
  return p;
}

export function useImage(url: string | null | undefined): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let live = true; setImg(null);
    if (url) loadImage(url).then(i => live && setImg(i)).catch(() => {});
    return () => { live = false; };
  }, [url]);
  return img;
}

/** 빈 그림: 격자 + 크기 글씨 */
export function blankCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  g.fillStyle = '#24272f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2d313b'; g.lineWidth = 1;
  for (let x = 0; x < w; x += 52) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y < h; y += 52) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.fillStyle = '#5d6474'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(tr(L, 'img.blank', { w, h }), w / 2, h / 2);
  return c;
}
const blankCache = new Map<string, string>();
export function blankUrl(w: number, h: number) {
  const k = `${w}x${h}.${getLang()}`; if (!blankCache.has(k)) blankCache.set(k, blankCanvas(w, h).toDataURL()); return blankCache.get(k)!;
}

export const fmtBytes = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(2)} MB`;
export const extOf = (f: string) => (f.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();

/** 예제 동작 그림: 막대 사람이 탁자에 엎드림 (목업용) */
export function poseSample(): string {
  const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d')!;
  g.scale(2, 2); g.fillStyle = '#e9e4da'; g.fillRect(0, 0, 96, 96);
  g.strokeStyle = '#555'; g.lineWidth = 4; g.beginPath(); g.moveTo(8, 56); g.lineTo(90, 56); g.moveTo(80, 56); g.lineTo(80, 92); g.stroke();
  g.strokeStyle = '#2c2c2c'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath();
  g.moveTo(22, 92); g.lineTo(26, 70); g.lineTo(18, 92); g.moveTo(26, 70); g.lineTo(34, 46); g.lineTo(60, 50); g.moveTo(34, 46); g.lineTo(52, 54); g.stroke();
  g.fillStyle = '#2c2c2c'; g.beginPath(); g.arc(64, 46, 8, 0, 7); g.fill();
  return c.toDataURL();
}

/** 동작 그림을 회색 실루엣으로: 자세만 남기고 옷 · 관절 · 재질을 지움.
 *  자세한 동작 그림(옷 입은 마네킹 등)을 그대로 보내면 AI 가 그 몸과 옷까지 따라 그림 (2026-12-17 시험: 실루엣으로 바꾸니 기준 인물 모습이 유지됨).
 *  배경이 흰 그림일 때만 바꿈 (테두리의 90% 이상이 밝은 색). 배경이 있는 그림은 실루엣이 안 나오므로 그대로 돌려줌 */
export async function poseSilhouette(url: string): Promise<string> {
  const im = await loadImage(url);
  const k = Math.min(1, 1024 / Math.max(im.naturalWidth, im.naturalHeight)), W = Math.round(im.naturalWidth * k), H = Math.round(im.naturalHeight * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.drawImage(im, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H), a = d.data, light = (i: number) => Math.min(a[i], a[i + 1], a[i + 2]) > 215;
  let n = 0, lit = 0;
  for (let x = 0; x < W; x += 4) { for (const y of [0, H - 1]) { n++; if (light((y * W + x) * 4)) lit++; } }
  for (let y = 0; y < H; y += 4) { for (const x of [0, W - 1]) { n++; if (light((y * W + x) * 4)) lit++; } }
  if (lit / n < 0.9) return url;
  for (let i = 0; i < a.length; i += 4) { const v = light(i) ? 255 : 128; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  return c.toDataURL('image/png');
}
