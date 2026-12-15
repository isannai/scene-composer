// 생성 엔진 설정 + 실제 생성 호출 (isann P2P, 비동기 작업 API)
// 로컬 isannd 를 거쳐 노드에 작업을 맡김:
//   POST {isannd}/node/{노드}/svc/{서비스}/v1/jobs   {service, path?, run}  → job_id
//   GET  {isannd}/node/{노드}/v1/jobs/{id}           맡긴 뒤 10초에 첫 확인, 이후 5초마다
//   GET  {isannd}/node/{노드}/v1/jobs/{id}/result    status 가 done 이면 그림 받기
//   DELETE {isannd}/node/{노드}/v1/jobs/{id}         다 쓴 작업 지우기
// 토큰은 노드마다 다르므로 노드별로 저장. 화면에는 토큰 원문을 돌려주지 않음(끝 4자리만).
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DATA_DIR } from './config.ts';
import { httpError } from './errors.ts';
import type { GenerateRequest } from './types.ts';

const FILE = path.join(DATA_DIR, 'engine.json');
/** 노드가 flux 모델이라 1024x1024 만 잘 그림. 노드에는 늘 이 크기로 보내고, 결과를 작업 크기로 되돌려 늘림 (그림 1·마스크와 위치가 맞도록) */
const NODE_SIZE = '1024x1024';

export interface EngineNode { id: string; name: string; token: string }
interface Conf { mode: 'mock' | 'isann'; isannd: string; service: string; main: string; nodes: EngineNode[] }
const DEF: Conf = { mode: 'mock', isannd: 'http://127.0.0.1:8443', service: 'sd-api', main: '', nodes: [] };

const read = (): Conf => { try { return { ...DEF, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch { return { ...DEF, nodes: [] }; } };
const write = (c: Conf) => fs.writeFileSync(FILE, JSON.stringify(c, null, 2) + '\n', 'utf8');
const mask = (t: string) => (t ? '••••' + t.slice(-4) : '');
const trimUrl = (s: string) => String(s ?? '').trim().replace(/\/+$/, '');

/** 화면용 (토큰은 가림) */
export function getEngineConf() {
  const c = read();
  return { mode: c.mode, isannd: c.isannd, service: c.service, main: c.main, nodes: c.nodes.map(n => ({ id: n.id, name: n.name, hasToken: !!n.token, token: mask(n.token) })) };
}

/** 바꾸기. nodes[].token 이 undefined 면 기존 토큰 유지, '' 면 지움 */
export function putEngineConf(b: Partial<{ mode: string; isannd: string; service: string; main: string; nodes: { id: string; name?: string; token?: string }[] }>) {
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
      next.push({ id, name: String(n.name ?? '').trim(), token: n.token === undefined ? old.get(id)?.token ?? '' : String(n.token).trim() });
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
export async function isannRender(req: GenerateRequest, seed: number, load: (src: string) => Promise<Buffer | null>, onStatus: (s: RemoteStatus) => void = () => {}): Promise<Buffer> {
  const c = read(), n = c.nodes.find(x => x.id === c.main);
  if (!n) throw new Error('No main node set (Settings → Generation engine)');
  const b64 = async (src: string | null) => { if (!src) return undefined; const b = await load(src); if (!b) throw new Error('Image not found: ' + src.slice(0, 60)); return b.toString('base64'); };
  const image = await b64(req.input), maskImg = await b64(req.mask);
  // run 의 이름은 노드의 run-schema 이름 그대로 (노드가 엔진 이름으로 바꿔 줌)
  const run: Record<string, unknown> = { prompt: req.prompt, steps: req.steps, seed, size: NODE_SIZE };
  if (req.guidance != null) run.cfg = req.guidance;
  if (image) { run.image = image; if (maskImg) run.mask = maskImg; if (req.strength != null) run.strength = req.strength; }
  const out = await runJob(c, n, { service: c.service, ...(image ? { path: '/v1/images/edits' } : {}), run }, onStatus);
  const img = await loadImage(Buffer.from(out, 'base64'));
  const W = req.size.w, H = req.size.h, cv = createCanvas(W, H), g = cv.getContext('2d');
  if (image) g.drawImage(img, 0, 0, W, H);   // 그림 1 을 바꿀 때: 늘려서 되돌림 (그림 1·마스크와 위치가 맞음)
  else {   // 글로 생성: 찌그러지지 않게 가운데를 잘라 채움
    const k = Math.max(W / img.width, H / img.height), sw = W / k, sh = H / k;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, W, H);
  }
  return cv.encode('jpeg', 92);
}

// ---------- 비동기 작업: 맡기기 → 10초 뒤 첫 확인 → 5초마다 확인 → done 이면 결과 받기 → 지우기 ----------
const FIRST_CHECK = 10_000, NEXT_CHECK = 5_000, GIVE_UP = 30 * 60_000;
const FAILED = new Set(['failed', 'error', 'canceled', 'cancelled', 'expired']);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function call(method: string, url: string, n: EngineNode, body?: unknown, timeout = 60_000) {
  const r = await fetch(url, { method, headers: headers(n), ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(timeout) });
  const txt = await r.text(); let j: any = null; try { j = JSON.parse(txt); } catch { /* not json */ }
  return { r, j, txt };
}
const errText = (r: Response, j: any, txt: string) => `Node ${r.status}: ${String(j?.error || txt).slice(0, 200)}`;

/** 노드에 작업을 맡기고 끝날 때까지 기다려 결과 그림(base64)을 돌려줌 */
async function runJob(c: Conf, n: EngineNode, body: Record<string, unknown>, onStatus: (s: RemoteStatus) => void): Promise<string> {
  const root = `${c.isannd}/node/${n.id}`;
  const sub = await call('POST', nodeBase(c, n.id) + '/v1/jobs', n, body);
  if (!sub.r.ok) throw new Error(errText(sub.r, sub.j, sub.txt));
  const id = sub.j?.job_id;
  if (!id) throw new Error('Node returned no job_id');
  const job = `${root}/v1/jobs/${encodeURIComponent(id)}`;
  onStatus({ remoteId: id, status: 'queued', ...(typeof sub.j?.position === 'number' ? { position: sub.j.position } : {}) });
  try {
    const t0 = Date.now();
    await sleep(FIRST_CHECK);
    for (;;) {
      const st = await call('GET', job, n).catch(() => null);   // 연결이 한 번 끊겨도 다음 확인에서 다시 물음
      if (st && st.r.ok) {
        const s = String(st.j?.status || '').toLowerCase();
        onStatus({ remoteId: id, status: s || 'unknown', ...(typeof st.j?.position === 'number' ? { position: st.j.position } : {}) });
        if (s === 'done') break;
        if (FAILED.has(s)) throw new Error(`Node job ${s}: ${String(st.j?.error || st.j?.reason || '').slice(0, 200)}`);
      } else if (st && st.r.status === 404) throw new Error('Node job not found: ' + id);
      if (Date.now() - t0 > GIVE_UP) throw new Error('Node job timed out: ' + id);
      await sleep(NEXT_CHECK);
    }
    const res = await call('GET', job + '/result', n, undefined, 5 * 60_000);
    if (!res.r.ok) throw new Error(errText(res.r, res.j, res.txt));
    const b64 = res.j?.data?.[0]?.b64_json;
    if (!b64) throw new Error('Node returned no image');
    return b64;
  } finally {
    call('DELETE', job, n).catch(() => {});   // 다 쓴 작업은 노드에서 지움 (실패해도 무시)
  }
}
