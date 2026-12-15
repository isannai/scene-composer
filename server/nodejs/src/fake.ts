// 가짜 생성기 (sd-server · P2P 연결 전). 마스크 흰 곳만 바꾸고 "목업 결과" 표시를 넣음.
// 진짜 생성기로 바꿀 때는 jobs.ts 의 render() 만 바꾸면 됨.
import fs from 'node:fs';
import { createCanvas, loadImage, GlobalFonts, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import type { GenerateRequest } from './types.ts';

for (const f of ['C:/Windows/Fonts/malgun.ttf', '/usr/share/fonts/truetype/nanum/NanumGothic.ttf', '/System/Library/Fonts/AppleSDGothicNeo.ttc'])
  if (fs.existsSync(f)) { GlobalFonts.registerFromPath(f, 'KFont'); break; }
const FONT = (px: number) => `bold ${px}px KFont, sans-serif`;

const rng = (seed: number) => { let a = Math.abs(seed) % 233280; return () => (a = (a * 9301 + 49297) % 233280) / 233280; };

export async function fakeRender(req: GenerateRequest, seed: number, load: (src: string) => Promise<Buffer | null>): Promise<Buffer> {
  const { w: W, h: H } = req.size, rnd = rng(seed);
  const c = createCanvas(W, H), g = c.getContext('2d');
  const img = async (src: string | null): Promise<Image | null> => { if (!src) return null; const b = await load(src); return b ? loadImage(b).catch(() => null) : null; };
  const input = await img(req.input), ref = await img(req.images[0] || null), mask = await img(req.mask);

  if (!input) {   // 글로 생성한 척
    const hu = rnd() * 360, sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, `hsl(${hu},45%,${25 + rnd() * 25}%)`); sky.addColorStop(1, `hsl(${(hu + 40) % 360},35%,${12 + rnd() * 15}%)`);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = `hsl(${(hu + 180) % 360},20%,${18 + rnd() * 12}%)`; g.fillRect(0, H * (.62 + rnd() * .1), W, H);
    for (let k = 0; k < 7; k++) { g.fillStyle = `hsla(${(hu + rnd() * 120) % 360},40%,${30 + rnd() * 40}%,.8)`; const w = W * (.06 + rnd() * .16), hh = H * (.15 + rnd() * .4); g.fillRect(rnd() * (W - w), H * .7 - hh, w, hh); }
    const box = mask ? maskBox(mask, W, H) : { x: W * (.3 + rnd() * .3), y: H * .25, w: W * .18, h: H * .5 };
    if (req.label && box) drawItem(g, box, ref, req.label, rnd);
    g.fillStyle = '#ffffffbb'; g.font = FONT(24); g.fillText('Text to image · ' + req.prompt.split('\n')[0].slice(0, 40), 20, 40);
  } else {
    // 바뀐 그림(전체) 만들기
    const layer = createCanvas(W, H), lg = layer.getContext('2d');
    lg.drawImage(input, 0, 0, W, H);
    lg.fillStyle = `hsla(${rnd() * 360},40%,40%,${.12 + rnd() * .1})`; lg.fillRect(0, 0, W, H);   // 색이 조금 바뀐 척
    const box = mask ? maskBox(mask, W, H) : { x: W * (.1 + rnd() * .7), y: H * .35, w: W * .16, h: H * .42 };
    if (req.label && box) drawItem(lg, box, ref, req.label, rnd);
    g.drawImage(input, 0, 0, W, H);
    if (mask) {   // 마스크 흰 곳만 바뀐 그림으로
      const mc = createCanvas(W, H), mg = mc.getContext('2d'); mg.drawImage(mask, 0, 0, W, H);
      const md = mg.getImageData(0, 0, W, H), ld = lg.getImageData(0, 0, W, H);
      for (let p = 0; p < md.data.length; p += 4) ld.data[p + 3] = md.data[p];
      lg.putImageData(ld, 0, 0);
    }
    g.drawImage(layer, 0, 0);
  }
  const t = 'Mock result: a real model would redraw this'; g.font = FONT(28); const tw = g.measureText(t).width + 28;
  g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(W - tw - 12, H - 56, tw, 44);
  g.fillStyle = '#ffd166'; g.fillText(t, W - tw + 2, H - 24);
  return c.encode('jpeg', 85);
}

/** 마스크의 흰 곳을 감싸는 상자 */
function maskBox(mask: Image, W: number, H: number) {
  const s = 4, w = Math.ceil(W / s), h = Math.ceil(H / s), c = createCanvas(w, h), g = c.getContext('2d');
  g.drawImage(mask, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4] > 127) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0 * s, y: y0 * s, w: (x1 - x0 + 1) * s, h: (y1 - y0 + 1) * s };
}

function drawItem(g: SKRSContext2D, b: { x: number; y: number; w: number; h: number }, ref: Image | null, name: string, rnd: () => number) {
  let { x, y, w: dw, h: dh } = b;
  if (ref) {
    const k = Math.min(dw / ref.width, dh / ref.height) * (.9 + rnd() * .1), w = ref.width * k, h = ref.height * k;
    x += (dw - w) / 2; y += (dh - h) / 2; dw = w; dh = h;
    g.globalAlpha = .4; g.drawImage(ref, x, y, dw, dh); g.globalAlpha = 1;
  } else { g.fillStyle = `hsla(${rnd() * 360},30%,55%,.35)`; g.fillRect(x, y, dw, dh); }
  g.setLineDash([8, 6]); g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.strokeRect(x, y, dw, dh); g.setLineDash([]);
  const lb = `${name}: AI draws here`; g.font = FONT(24); const lw = g.measureText(lb).width + 16;
  g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + dw / 2 - lw / 2, y + dh / 2 - 20, lw, 40);
  g.fillStyle = '#ffd166'; g.fillText(lb, x + dw / 2 - lw / 2 + 8, y + dh / 2 + 8);
}
