// scene-composer 서버 (Node.js). API 목록은 server/API.md
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, PORT, WEB_DIR, inside } from './config.ts';
import { HttpError, httpError } from './errors.ts';
import { addSource, cancelPick, getSources, listDirs, pickFolderNative, removeSource, setAlias } from './sources.ts';
import { artFile, patchAsset, saveImage, scan, setImageMemo } from './library.ts';
import { deleteWork, getPresets, getWork, listWorks, putPresets, putWork } from './store.ts';
import { addClient, emit, jobImageFile, startJob, stopJob } from './jobs.ts';
import { getEngineConf, putEngineConf, testNode } from './engine.ts';
import { getSaveConf, saveToFolder, setTempDir } from './save.ts';

const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon' };

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };

function json(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS }); res.end(JSON.stringify(body));
}
function sendFile(res: http.ServerResponse, f: string, cache = 'no-cache') {
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache, ...CORS });
  fs.createReadStream(f).pipe(res);
}
function body<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > 60 * 1024 * 1024) { fail(httpError(413, 'TOO_LARGE', 'Request body is too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { fail(httpError(400, 'BAD_JSON', 'Request body is not valid JSON')); } });
  });
}

type Handler = (req: http.IncomingMessage, res: http.ServerResponse, m: string[]) => unknown | Promise<unknown>;
const routes: [string, RegExp, Handler][] = [
  ['GET', /^\/api\/library$/, (_q, r) => json(r, 200, scan())],
  ['GET', /^\/api\/sources$/, (_q, r) => json(r, 200, scan().sources)],
  ['POST', /^\/api\/sources$/, async (q, r) => { const b = await body<{ path: string; alias?: string }>(q); addSource(b.path, b.alias); emit({ type: 'library-changed', assetIds: [] }); json(r, 200, scan().sources); }],
  ['PATCH', /^\/api\/sources\/([\w-]+)$/, async (q, r, m) => { const b = await body<{ alias: string }>(q); setAlias(m[1], b.alias); emit({ type: 'library-changed', assetIds: [] }); json(r, 200, scan().sources); }],
  ['POST', /^\/api\/pick-folder$/, async (q, r) => { const b = await body<{ start?: string; title?: string }>(q); json(r, 200, { path: await pickFolderNative(String(b.start || ''), b.title || undefined) }); }],
  ['POST', /^\/api\/pick-folder\/cancel$/, (_q, r) => { cancelPick(); json(r, 200, { ok: true }); }],
  ['GET', /^\/api\/dirs$/, (q, r) => json(r, 200, listDirs(new URL(q.url || '/', 'http://x').searchParams.get('path') || ''))],
  ['DELETE', /^\/api\/sources\/([\w-]+)$/, (_q, r, m) => { removeSource(m[1]); emit({ type: 'library-changed', assetIds: [] }); json(r, 200, scan().sources); }],
  ['PATCH', /^\/api\/assets\/([^/]+)$/, async (q, r, m) => { patchAsset(m[1], await body(q)); emit({ type: 'library-changed', assetIds: [m[1]] }); json(r, 200, { ok: true }); }],
  ['PATCH', /^\/api\/assets\/([^/]+)\/images\/(.+)$/, async (q, r, m) => { const b = await body<{ memo: string }>(q); setImageMemo(m[1], m[2], String(b.memo ?? '')); json(r, 200, { ok: true }); }],
  ['GET', /^\/api\/presets$/, (_q, r) => json(r, 200, getPresets())],
  ['PUT', /^\/api\/presets$/, async (q, r) => { putPresets(await body(q)); json(r, 200, { ok: true }); }],
  ['GET', /^\/api\/works$/, (_q, r) => json(r, 200, listWorks())],
  ['GET', /^\/api\/works\/([\w-]+)$/, (_q, r, m) => { const w = getWork(m[1]); return w ? json(r, 200, w) : json(r, 404, { error: 'Work not found', code: 'WORK_NOT_FOUND' }); }],
  ['PUT', /^\/api\/works\/([\w-]+)$/, async (q, r, m) => { putWork(m[1], await body(q)); json(r, 200, { ok: true }); }],
  ['DELETE', /^\/api\/works\/([\w-]+)$/, (_q, r, m) => { deleteWork(m[1]); json(r, 200, { ok: true }); }],
  ['POST', /^\/api\/generate$/, async (q, r) => json(r, 200, { jobId: startJob(await body(q)) })],
  ['DELETE', /^\/api\/jobs\/([\w-]+)$/, (_q, r, m) => stopJob(m[1]) ? json(r, 200, { ok: true }) : json(r, 404, { error: 'No running job', code: 'JOB_NOT_RUNNING' })],
  ['GET', /^\/api\/events$/, (_q, r) => addClient(r)],
  ['GET', /^\/api\/jobs\/([\w-]+)\/(\d+)$/, (_q, r, m) => { const f = jobImageFile(m[1], +m[2]); return f ? sendFile(r, f, 'max-age=31536000, immutable') : json(r, 404, { error: 'Result not found', code: 'RESULT_NOT_FOUND' }); }],
  ['POST', /^\/api\/jobs\/([\w-]+)\/(\d+)\/save$/, async (q, r, m) => {
    const f = jobImageFile(m[1], +m[2]); if (!f) return json(r, 404, { error: 'Result not found', code: 'RESULT_NOT_FOUND' });
    const b = await body<{ assetId: string; file: string; memo: string; gen: any }>(q);
    const out = saveImage(b.assetId, b.file, fs.readFileSync(f), b.memo || '', b.gen);
    emit({ type: 'library-changed', assetIds: [b.assetId] });
    json(r, 200, out);
  }],
  ['GET', /^\/api\/engine-settings$/, (_q, r) => json(r, 200, getEngineConf())],
  ['PUT', /^\/api\/engine-settings$/, async (q, r) => json(r, 200, putEngineConf(await body(q)))],
  ['POST', /^\/api\/engine-settings\/test$/, async (q, r) => { const b = await body<{ id: string }>(q); json(r, 200, await testNode(String(b.id ?? ''))); }],
  ['GET', /^\/api\/save-settings$/, (_q, r) => json(r, 200, getSaveConf())],
  ['PUT', /^\/api\/save-settings$/, async (q, r) => { const b = await body<{ tempDir?: string }>(q); if ('tempDir' in b) setTempDir(String(b.tempDir ?? '')); json(r, 200, getSaveConf()); }],
  ['POST', /^\/api\/jobs\/([\w-]+)\/(\d+)\/save-to$/, async (q, r, m) => {
    const f = jobImageFile(m[1], +m[2]); if (!f) return json(r, 404, { error: 'Result not found', code: 'RESULT_NOT_FOUND' });
    const b = await body<{ dir: string; file: string; kind: 'mid' | 'final'; memo?: string; gen?: any }>(q);
    const out = saveToFolder(fs.readFileSync(f), b);
    if (out.assetId) emit({ type: 'library-changed', assetIds: [out.assetId] });
    json(r, 200, out);
  }],
  ['GET', /^\/art\/(.+)$/, (_q, r, m) => { const f = artFile(m[1]); return f ? sendFile(r, f) : json(r, 404, { error: 'Image not found', code: 'IMAGE_NOT_FOUND' }); }],
];

const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  for (const [method, re, h] of routes) {
    const m = req.method === method ? url.match(re) : null;
    if (!m) continue;
    try { await h(req, res, m); } catch (e) {
      const he = e instanceof HttpError ? e : null;
      json(res, he?.status || (e as any).status || 400, { error: String((e as Error).message || e), code: he?.code || 'BAD_REQUEST', ...(he?.params ? { params: he.params } : {}) });
    }
    return;
  }
  // web 정적 파일 (WEB_DIR 이 있으면): 없는 경로는 index.html (한 페이지 앱)
  if (WEB_DIR && req.method === 'GET' && fs.existsSync(WEB_DIR)) {
    const f = path.resolve(WEB_DIR, '.' + url);
    if (inside(WEB_DIR, f) && fs.existsSync(f) && fs.statSync(f).isFile()) return sendFile(res, f, url.startsWith('/assets/') ? 'max-age=31536000, immutable' : 'no-cache');
    const idx = path.join(WEB_DIR, 'index.html'); if (fs.existsSync(idx)) return sendFile(res, idx);
  }
  json(res, 404, { error: 'Not found: ' + url, code: 'NOT_FOUND' });
});

server.listen(PORT, () => {
  console.log(`scene-composer server  http://localhost:${PORT}`);
  for (const s of getSources()) console.log(`  source     [${s.id}] ${s.path}${fs.existsSync(s.path) ? '' : '  (missing!)'}`);
  console.log(`  data       ${DATA_DIR}`);
  if (WEB_DIR) console.log(`  web        ${WEB_DIR}${fs.existsSync(WEB_DIR) ? '' : '  (not built yet, API only)'}`);
});
