// 생성 요청 처리 + 진행 상황 알림(SSE)
import fs from 'node:fs';
import path from 'node:path';
import type { ServerResponse } from 'node:http';
import type { GenerateRequest, ServerEvent } from './types.ts';
import { DATA_DIR, inside } from './config.ts';
import { artFile } from './library.ts';
import { fakeRender } from './fake.ts';
import { engineMode, engineNodeLabel, isannRender, type RemoteStatus } from './engine.ts';
import { httpError } from './errors.ts';

const JOBS = path.join(DATA_DIR, 'jobs');
const NODES = ['node-2a', 'node-7f', 'node-c1', 'node-91', 'node-e4'];

// ---------- SSE: 서버 → 화면 알림 ----------
const clients = new Set<ServerResponse>();
export function addClient(res: ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
  res.write(': hello\n\n');
  clients.add(res); res.on('close', () => clients.delete(res));
}
export function emit(e: ServerEvent) { const s = `data: ${JSON.stringify(e)}\n\n`; for (const c of clients) c.write(s); }
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);

export const jobImageUrl = (job: string, n: number) => `/api/jobs/${job}/${n}`;
export function jobImageFile(job: string, n: number): string | null {
  if (!/^[\w-]+$/.test(job) || !Number.isInteger(n)) return null;
  const f = path.join(JOBS, job, `${n}.jpg`); return inside(JOBS, f) && fs.existsSync(f) ? f : null;
}

/** 화면이 보낸 그림 주소 → 바이트 (/art/… · /api/jobs/… · data:) */
export async function loadSrc(src: string): Promise<Buffer | null> {
  if (src.startsWith('data:')) return Buffer.from(src.slice(src.indexOf(',') + 1), 'base64');
  const u = decodeURIComponent(src.replace(/^https?:\/\/[^/]+/, '').split('?')[0]);
  if (u.startsWith('/art/')) { const f = artFile(u.slice(5)); return f ? fs.readFileSync(f) : null; }
  const m = u.match(/^\/api\/jobs\/([\w-]+)\/(\d+)$/);
  if (m) { const f = jobImageFile(m[1], +m[2]); return f ? fs.readFileSync(f) : null; }
  return null;
}

let seq = 0;
export function startJob(req: GenerateRequest): string {
  if (!req?.size?.w || !req?.size?.h || !Array.isArray(req.seeds) || !req.seeds.length) throw httpError(400, 'BAD_GENERATE_REQUEST', 'Invalid request (size and seeds are required)');
  const jobId = `j${Date.now().toString(36)}${(++seq).toString(36)}`, dir = path.join(JOBS, jobId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'request.json'), JSON.stringify({ ...req, mask: req.mask ? '(png)' : null }, null, 2));
  (async () => {
    for (let i = 0; i < req.seeds.length; i++) {
      const real = engineMode() === 'isann';
      if (!real) await new Promise(r => setTimeout(r, 250 + Math.random() * 400));   // 노드가 그리는 시간인 척
      try {
        let remote: string | undefined;
        const buf = await render(req, req.seeds[i], st => { remote = st.remoteId; emit({ type: 'remote', jobId, index: i, ...st }); });
        fs.writeFileSync(path.join(dir, `${i}.jpg`), buf);
        emit({ type: 'image', jobId, index: i, seed: req.seeds[i], node: real ? engineNodeLabel() : NODES[(req.seeds[i] + i) % NODES.length], url: jobImageUrl(jobId, i), ...(remote ? { remote } : {}) });
      } catch (e) { emit({ type: 'failed', jobId, index: i, reason: String((e as Error).message || e) }); }
      emit({ type: 'progress', jobId, done: i + 1, total: req.seeds.length });
    }
    emit({ type: 'done', jobId });
  })();
  return jobId;
}

/** 생성기: 설정의 생성 엔진이 isann 이면 대표 노드로, 아니면 가짜 */
function render(req: GenerateRequest, seed: number, onStatus: (s: RemoteStatus) => void) { return engineMode() === 'isann' ? isannRender(req, seed, loadSrc, onStatus) : fakeRender(req, seed, loadSrc); }
