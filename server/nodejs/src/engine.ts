// 생성 엔진 설정 + 실제 생성 호출 (isann P2P, 비동기 작업 API)
// 로컬 isannd 를 거쳐 노드에 작업을 맡김:
//   POST {isannd}/node/{노드}/svc/{서비스}/v1/jobs   {service, path?, run}  → job_id
//   GET  {isannd}/node/{노드}/v1/jobs/{id}           맡긴 뒤 10초에 첫 확인, 이후 5초마다
//   GET  {isannd}/node/{노드}/v1/jobs/{id}/result    status 가 done 이면 그림 받기
//   DELETE {isannd}/node/{노드}/v1/jobs/{id}         다 쓴 작업 지우기 (노드는 대기·그리는 중 작업을 못 지움 → 끝난 뒤 지움)
// 토큰은 노드마다 다르므로 노드별로 저장. 화면에는 토큰 원문을 돌려주지 않음(끝 4자리만).
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DATA_DIR } from './config.ts';
import { httpError } from './errors.ts';
import type { GenerateRequest } from './types.ts';

const FILE = path.join(DATA_DIR, 'engine.json');
/** 노드가 그리는 크기. 노드마다 받는 크기가 정해져 있음 (예: 1024x1024, 1024x1536 … 1248x832 는 거절, 2026-12-17 시험).
 *  그래서 설정에서 사람이 노드별 기본 크기 · 고를 수 있는 크기 목록을 적음. 요청에 genSize 가 없으면 노드 기본 크기 */
const DEF_SIZE = '1024x1024';
export const SIZE_RE = /^\d{2,5}x\d{2,5}$/;
const parseSize = (s: string) => { const [w, h] = s.split('x').map(Number); return { w, h }; };
/** 작업 크기 W×H 를 노드 그림(GW×GH) 안에 비율 그대로 넣을 자리 (비율이 다르면 남는 곳은 띠) */
const fitBox = (W: number, H: number, GW: number, GH: number) => { const k = Math.min(GW / W, GH / H), w = Math.round(W * k), h = Math.round(H * k); return { x: Math.floor((GW - w) / 2), y: Math.floor((GH - h) / 2), w, h }; };
const need = async (load: (src: string) => Promise<Buffer | null>, src: string) => { const b = await load(src); if (!b) throw new Error('Image not found: ' + src.slice(0, 60)); return b; };
type Cv = import('@napi-rs/canvas').Canvas;
/** 그림을 작업 크기 비율로 맞춘 뒤 노드 정사각형의 box 자리에 그림 (남는 띠는 bandColor).
 *  slot 마스크를 주면 그 흰 자리를 흰색으로 칠함 (새로 넣을 빈자리를 모델에게 보여 줌) */
async function squareCanvas(b: Buffer, box: { x: number; y: number; w: number; h: number }, bandColor: string, G: { w: number; h: number }, slot?: Cv): Promise<Cv> {
  const img = await loadImage(b), cv = createCanvas(G.w, G.h), g = cv.getContext('2d');
  g.fillStyle = bandColor; g.fillRect(0, 0, G.w, G.h);
  g.drawImage(img, box.x, box.y, box.w, box.h);
  if (slot) {
    const px = g.getImageData(0, 0, G.w, G.h), m = slot.getContext('2d').getImageData(0, 0, G.w, G.h).data;
    for (let i = 0; i < m.length; i += 4) if (m[i] > 127) { px.data[i] = px.data[i + 1] = px.data[i + 2] = 255; }
    g.putImageData(px, 0, 0);
  }
  return cv;
}
const toB64 = async (cv: Cv) => (await cv.encode('png')).toString('base64');
/** 흰 마스크를 r 픽셀만큼 넓힘 (여러 방향으로 밀어 겹쳐 그림) */
function dilate(src: Cv, r: number): Cv {
  const cv = createCanvas(src.width, src.height), g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, src.width, src.height); g.globalCompositeOperation = 'lighten';
  for (let a = 0; a < 16; a++) for (const k of [0.5, 1]) g.drawImage(src, Math.cos(a * Math.PI / 8) * r * k, Math.sin(a * Math.PI / 8) * r * k);
  g.drawImage(src, 0, 0);
  return cv;
}
const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** 프롬프트의 그림 번호를 모델이 알아듣는 서수로: "image 2" → "the second image". 엔진 문서도 서수로 부르고,
 *  배경에 인물 넣기에서 "image 2" 로는 인물이 안 나오고 서수로는 나옴 (2026-12-16 시험) */
export function nodePrompt(p: string) {
  return p.replace(/\b(?:the\s+)?image\s+(\d{1,2})\b/gi, (m, n) => (ORD[+n] ? `the ${ORD[+n]} image` : m));
}
/** 노드가 한 번에 받는 그림 수 (그림 1 포함) */
export const MAX_IMAGES = 10;
/** 참고 그림이 크면 긴 변 1024 로 줄여 보냄 (PNG 유지: 인물 컷의 투명 배경을 살림) */
async function shrink(b: Buffer): Promise<Buffer> {
  const img = await loadImage(b), k = 1024 / Math.max(img.width, img.height);
  if (k >= 1) return b;
  const cv = createCanvas(Math.round(img.width * k), Math.round(img.height * k));
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv.encode('png');
}

/** size = 기본 크기, sizes = 단계에서 고를 수 있는 크기 목록 (사람이 적음. 노드가 받는 크기여야 함) */
export interface EngineNode { id: string; name: string; token: string; size?: string; sizes?: string[] }
interface Conf { mode: 'mock' | 'isann'; isannd: string; service: string; main: string; nodes: EngineNode[] }
const DEF: Conf = { mode: 'mock', isannd: 'http://127.0.0.1:8443', service: 'sd-api', main: '', nodes: [] };

const read = (): Conf => { try { return { ...DEF, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { return { ...DEF, nodes: [] }; } };
const write = (c: Conf) => fs.writeFileSync(FILE, JSON.stringify(c, null, 2) + '\n', 'utf8');
const mask = (t: string) => (t ? '••••' + t.slice(-4) : '');
const trimUrl = (s: string) => String(s ?? '').trim().replace(/\/+$/, '');

/** 화면용 (토큰은 가림) */
export function getEngineConf() {
  const c = read();
  return { mode: c.mode, isannd: c.isannd, service: c.service, main: c.main, nodes: c.nodes.map(n => ({ id: n.id, name: n.name, hasToken: !!n.token, token: mask(n.token), size: n.size || DEF_SIZE, sizes: n.sizes ?? [] })) };
}

/** 바꾸기. nodes[].token 이 undefined 면 기존 토큰 유지, '' 면 지움 */
export function putEngineConf(b: Partial<{ mode: string; isannd: string; service: string; main: string; nodes: { id: string; name?: string; token?: string; size?: string; sizes?: string[] }[] }>) {
  const c = read();
  if (b.mode === 'mock' || b.mode === 'isann') c.mode = b.mode;
  if (b.isannd !== undefined) {
    const u = trimUrl(b.isannd);
    if (!/^https?:\/\/[^/\s]+$/.test(u)) throw httpError(400, 'BAD_ISANND_URL', 'isannd address must look like http://127.0.0.1:8443', { value: b.isannd });
    c.isannd = u;
  }
  if (b.service !== undefined) c.service = String(b.service).trim() || DEF.service;
  if (Array.isArray(b.nodes)) {
    const old = new Map(c.nodes.map(n => [n.id, n])), seen = new Set<string>(), next: EngineNode[] = [];
    for (const n of b.nodes) {
      const id = String(n?.id ?? '').trim();
      if (!id) continue;
      if (!/^[A-Za-z]:0x[0-9a-fA-F]{6,}$|^0x[0-9a-fA-F]{6,}$/.test(id)) throw httpError(400, 'BAD_NODE_ID', 'Node id must look like S:0x1234…', { value: id });
      if (seen.has(id)) continue; seen.add(id);
      const sz = (v: unknown) => { const t = String(v ?? '').trim().toLowerCase().replace(/[×*]/g, 'x').replace(/\s+/g, ''); if (t && !SIZE_RE.test(t)) throw httpError(400, 'BAD_SIZE', 'Size must look like 1024x1024', { value: String(v) }); return t; };
      const size = n.size === undefined ? old.get(id)?.size : sz(n.size) || undefined;
      const sizes = n.sizes === undefined ? old.get(id)?.sizes : [...new Set((n.sizes ?? []).map(sz).filter(Boolean))];
      next.push({ id, name: String(n.name ?? '').trim(), token: n.token === undefined ? old.get(id)?.token ?? '' : String(n.token).trim(), ...(size ? { size } : {}), ...(sizes?.length ? { sizes } : {}) });
    }
    c.nodes = next;
  }
  if (b.main !== undefined) c.main = String(b.main).trim();
  if (!c.nodes.some(n => n.id === c.main)) c.main = c.nodes[0]?.id ?? '';
  write(c);
  return getEngineConf();
}

const nodeBase = (c: Conf, id: string) => `${c.isannd}/node/${id}/svc/${encodeURIComponent(c.service)}`;
const headers = (n: EngineNode | undefined): Record<string, string> => ({ 'Content-Type': 'application/json', ...(n?.token ? { 'X-ISANN-Session': n.token } : {}) });

/** 연결 확인: 노드의 run-schema 를 읽어 봄 */
export async function testNode(id: string) {
  const c = read(), n = c.nodes.find(x => x.id === id);
  if (!n) throw httpError(404, 'NODE_NOT_FOUND', 'Node not in settings: ' + id);
  const t0 = Date.now();
  try {
    const r = await fetch(nodeBase(c, id) + '/run-schema', { headers: headers(n), signal: AbortSignal.timeout(15000) });
    const txt = await r.text();
    return { ok: r.ok, status: r.status, ms: Date.now() - t0, detail: r.ok ? '' : txt.slice(0, 300) };
  } catch (e) { return { ok: false, status: 0, ms: Date.now() - t0, detail: String((e as Error).message || e) }; }
}

export const engineMode = () => read().mode;
export const engineNodeLabel = () => { const c = read(); const n = c.nodes.find(x => x.id === c.main); return n ? (n.name || n.id.slice(0, 12)) : 'isann'; };

/** 실제 생성: 대표 노드로 보냄. 결과는 작업 크기의 JPEG */
export type RemoteStatus = { remoteId: string; status: string; position?: number };
/** 보호 영역 되돌리기: 결과(W×H)의 keep 흰 곳에 그림 1을 다시 붙임. 마스크 없이 그림 전체를 새로 그린 단계용 */
export async function restoreKeep(buf: Buffer, req: GenerateRequest, load: (src: string) => Promise<Buffer | null>): Promise<Buffer> {
  if (!req.keep || !req.input) return buf;
  const out = await loadImage(buf), W = out.width, H = out.height;
  const draw = async (src: Buffer) => { const c = createCanvas(W, H), g = c.getContext('2d'); g.drawImage(await loadImage(src), 0, 0, W, H); return g.getImageData(0, 0, W, H); };
  const [inp, km] = await Promise.all([draw(await need(load, req.input)), draw(await need(load, req.keep))]);
  const cv = createCanvas(W, H), g = cv.getContext('2d'); g.drawImage(out, 0, 0);
  const res = g.getImageData(0, 0, W, H), d = res.data;
  for (let p = 0; p < d.length; p += 4) { const a = km.data[p] / 255; if (a > 0) for (let c = 0; c < 3; c++) d[p + c] = Math.round(d[p + c] * (1 - a) + inp.data[p + c] * a); }
  g.putImageData(res, 0, 0);
  return cv.encode('jpeg', 92);
}

export async function isannRender(req: GenerateRequest, seed: number, load: (src: string) => Promise<Buffer | null>, onStatus: (s: RemoteStatus) => void = () => {}, signal?: AbortSignal): Promise<Buffer> {
  const c = read(), n = c.nodes.find(x => x.id === c.main);
  if (!n) throw new Error('No main node set (Settings → Generation engine)');
  const refs = (req.images ?? []).filter(Boolean);
  if ((req.input ? 1 : 0) + refs.length > MAX_IMAGES) throw new Error(`Too many images: up to ${MAX_IMAGES} (image 1 included)`);
  const G = req.genSize ?? parseSize(n.size || DEF_SIZE);   // 노드가 그리는 크기 (단계에서 고른 크기 > 노드 기본 크기)
  const W = req.size.w, H = req.size.h, box = fitBox(W, H, G.w, G.h);
  // 그림 1 · 마스크는 노드 그림 크기 안에 비율 그대로 넣어 보냄. 늘려 보내면 결과가 찌그러지고 마스크 위치가 어긋남
  const maskCv = req.input && req.mask ? await squareCanvas(await need(load, req.mask), box, '#000000', G) : undefined;   // 검정 = 그대로 둠 (빈 띠는 안 건드림)
  const fill = !!(req.fill && maskCv);
  const first = req.input ? await toB64(await squareCanvas(await need(load, req.input), box, '#ffffff', G, fill ? maskCv : undefined)) : undefined;
  // 새로 넣을 때는 마스크를 조금 넓힘: 모델이 칠한 자리보다 살짝 크게 그려도 머리 · 팔 끝이 잘리지 않게
  const maskImg = maskCv ? await toB64(fill ? dilate(maskCv, Math.round(Math.max(G.w, G.h) * 0.08)) : maskCv) : undefined;
  const rest = await Promise.all(refs.map(async u => (await shrink(await need(load, u))).toString('base64')));
  const list = [...(first ? [first] : []), ...rest];   // 노드에 가는 순서 = 프롬프트의 그림 1, 2, 3 …
  // run 의 이름은 노드의 run-schema 이름 그대로 (노드가 엔진 이름으로 바꿔 줌)
  // steps 는 보내지 않음: 노드 프로필 값(klein 16)을 씀. 화면의 4 는 가짜 엔진 시절 값이라, 마스크 편집에서 원래 그림이 반투명하게 남음 (2026-12-16 시험)
  const run: Record<string, unknown> = { prompt: nodePrompt(req.prompt), seed, size: `${G.w}x${G.h}` };
  // cfg 는 보내지 않음: 노드 run-schema 설명이 "flux 는 1 정도, 비우면 노드 프로필 값" (화면의 AI 자유도는 strength · 붙는 문장으로만 반영)
  if (list.length) {
    run.image = list.length === 1 ? list[0] : list;
    // 마스크는 그림 1 기준. 새로 넣을 때는 strength 1: 칠한 흰색이 조금이라도 남으면 흰 카드를 붙인 것처럼 됨 (2026-12-17 시험)
    if (first && maskImg) { run.mask = maskImg; const st = fill ? 1 : req.strength; if (st != null) run.strength = st; }
  }
  if (process.env.SC_DUMP_RUN) fs.writeFileSync(path.join(DATA_DIR, 'last-run.json'), JSON.stringify({ path: list.length ? '/v1/images/edits' : '', run }));   // 진단용: 노드에 보낸 그대로
  const out = await runJob(c, n, { service: c.service, ...(list.length ? { path: '/v1/images/edits' } : {}), run }, onStatus, signal);
  const img = await loadImage(Buffer.from(out, 'base64'));
  const cv = createCanvas(W, H), g = cv.getContext('2d');
  if (first) {   // 그림 1 을 바꿀 때: 넣었던 자리만 잘라 되돌림 (그림 1·마스크와 위치가 맞음)
    const k = img.width / G.w;
    g.drawImage(img, box.x * k, box.y * k, box.w * k, box.h * k, 0, 0, W, H);
  }
  else {   // 글로 생성: 찌그러지지 않게 가운데를 잘라 채움
    const k = Math.max(W / img.width, H / img.height), sw = W / k, sh = H / k;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
  }
  return cv.encode('jpeg', 92);
}

// ---------- 비동기 작업: 맡기기 → 10초 뒤 첫 확인 → 5초마다 확인 → done 이면 결과 받기 → 지우기 ----------
const FIRST_CHECK = 10_000, NEXT_CHECK = 5_000, GIVE_UP = 30 * 60_000;
const FAILED = new Set(['failed', 'error', 'canceled', 'cancelled', 'expired']);
/** 기다리기 (멈추면 바로 깨어나 Stopped 로 끝냄) */
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  if (signal?.aborted) return no(new Error('Stopped'));
  const t = setTimeout(() => { signal?.removeEventListener('abort', stop); ok(); }, ms);
  const stop = () => { clearTimeout(t); no(new Error('Stopped')); };
  signal?.addEventListener('abort', stop, { once: true });
});

async function call(method: string, url: string, n: EngineNode, body?: unknown, timeout = 60_000, stop?: AbortSignal) {
  const signal = stop ? AbortSignal.any([AbortSignal.timeout(timeout), stop]) : AbortSignal.timeout(timeout);
  const r = await fetch(url, { method, headers: headers(n), ...(body ? { body: JSON.stringify(body) } : {}), signal });
  const txt = await r.text(); let j: any = null; try { j = JSON.parse(txt); } catch { /* not json */ }
  return { r, j, txt };
}
const errText = (r: Response, j: any, txt: string) => `Node ${r.status}: ${String(j?.error || txt).slice(0, 200)}`;

/** 다 쓴 작업을 노드에서 지움. 노드는 대기·그리는 중인 작업을 지우지 못하므로(409, 작업 취소 기능 없음),
 *  멈춰서 버린 작업은 끝날 때까지 뒤에서 기다렸다가 지움 (최대 15분, 실패해도 무시) */
function cleanup(job: string, n: EngineNode) {
  (async () => {
    for (let i = 0; i < 90; i++) {
      const d = await call('DELETE', job, n).catch(() => null);
      if (!d || d.r.status !== 409) return;
      await sleep(10_000);
    }
  })();
}

/** 노드에 작업을 맡기고 끝날 때까지 기다려 결과 그림(base64)을 돌려줌 */
async function runJob(c: Conf, n: EngineNode, body: Record<string, unknown>, onStatus: (s: RemoteStatus) => void, signal?: AbortSignal): Promise<string> {
  const root = `${c.isannd}/node/${n.id}`;
  const sub = await call('POST', nodeBase(c, n.id) + '/v1/jobs', n, body, 60_000, signal);
  if (!sub.r.ok) throw new Error(errText(sub.r, sub.j, sub.txt));
  const id = sub.j?.job_id;
  if (!id) throw new Error('Node returned no job_id');
  const job = `${root}/v1/jobs/${encodeURIComponent(id)}`;
  onStatus({ remoteId: id, status: 'queued', ...(typeof sub.j?.position === 'number' ? { position: sub.j.position } : {}) });
  try {
    const t0 = Date.now();
    await sleep(FIRST_CHECK, signal);
    for (;;) {
      if (signal?.aborted) throw new Error('Stopped');
      const st = await call('GET', job, n).catch(() => null);   // 연결이 한 번 끊겨도 다음 확인에서 다시 물음
      if (st && st.r.ok) {
        const s = String(st.j?.status || '').toLowerCase();
        onStatus({ remoteId: id, status: s || 'unknown', ...(typeof st.j?.position === 'number' ? { position: st.j.position } : {}) });
        if (s === 'done') break;
        if (FAILED.has(s)) throw new Error(`Node job ${s}: ${String(st.j?.error || st.j?.reason || '').slice(0, 200)}`);
      } else if (st && st.r.status === 404) throw new Error('Node job not found: ' + id);
      if (Date.now() - t0 > GIVE_UP) throw new Error('Node job timed out: ' + id);
      await sleep(NEXT_CHECK, signal);
    }
    const res = await call('GET', job + '/result', n, undefined, 5 * 60_000, signal);
    if (!res.r.ok) throw new Error(errText(res.r, res.j, res.txt));
    const b64 = res.j?.data?.[0]?.b64_json;
    if (!b64) throw new Error('Node returned no image');
    return b64;
  } finally {
    cleanup(job, n);
  }
}
