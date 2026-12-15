// 소스 폴더 훑기 · asset.json 읽기/쓰기
import fs from 'node:fs';
import path from 'node:path';
import { normKind, type Asset, type AssetJson, type GenInfo, type LibraryResponse } from './types.ts';
import { httpError } from './errors.ts';
import { inside } from './config.ts';
import { getSources, sourceRoot } from './sources.ts';
import { META, SOURCES, TEXT_OBJECTS } from './seed.ts';

const IMG = /\.(jpe?g|png|webp|gif)$/i;

function walk(dir: string, rel = ''): { path: string; size: number }[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const r = rel ? `${rel}/${d.name}` : d.name, full = path.join(dir, d.name);
    if (d.isDirectory()) return walk(full, r);
    return IMG.test(d.name) ? [{ path: r, size: fs.statSync(full).size }] : [];
  });
}

/** 그림 주소: 첫 소스 폴더(main)는 /art/… (예전 작업과 호환), 나머지는 /art/@{소스 id}/… */
export const artUrl = (src: string, rel: string) => '/art/' + (src === 'main' ? '' : '@' + src + '/') + rel.split('/').map(encodeURIComponent).join('/');

function readJson(root: string, dir: string): AssetJson | null {
  const f = path.join(root, dir, 'asset.json');
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
}

/** 대상 정보를 asset.json 에 씀 (없으면 만듦) */
function writeJson(root: string, dir: string, fn: (j: AssetJson) => void) {
  const folder = path.join(root, dir);
  if (!inside(root, folder)) throw httpError(400, 'OUTSIDE_SOURCE', 'Path is outside the source folder');
  fs.mkdirSync(folder, { recursive: true });
  const j = readJson(root, dir) || {};
  fn(j);
  fs.writeFileSync(path.join(folder, 'asset.json'), JSON.stringify(j, null, 2) + '\n', 'utf8');
}

/** 훑기: 소스 폴더마다 {묶음 폴더}/{대상 폴더}/그림 → 대상 목록. 묶음 폴더 이름은 그대로 화면에 보임.
 *  종류(배경·인물·오브젝트)는 asset.json > 묶음 폴더 규칙(places·characters·props) > 오브젝트 순 */
export function scan(): LibraryResponse {
  const sources = getSources(), byId = new Map<string, Asset>(), counts: Record<string, number> = {};
  for (const src of sources) {
    const ensure = (key: string, dir: string, kind: Asset['kind']) => {
      const id = src.id === 'main' ? key : `${src.id}~${key}`;
      if (!byId.has(id)) { const m = src.id === 'main' ? META[key] : undefined; byId.set(id, { id, src: src.id, name: m?.name || key, kind, dir, tags: m?.tags || [], phrase: m?.phrase || '', cover: 0, images: [] }); }
      return byId.get(id)!;
    };
    for (const f of walk(src.path)) {
      const parts = f.path.split('/');
      if (parts.length < 3) continue;   // 묶음/대상/그림 모양이 아님 → 목록에 안 나옴
      const kind = SOURCES.find(x => x.dir === parts[0])?.kind || 'object', key = parts[1], file = parts.slice(2).join('/');
      const m = src.id === 'main' ? META[key] : undefined;
      ensure(key, `${parts[0]}/${key}`, kind).images.push({ file, url: artUrl(src.id, f.path), size: f.size, memo: m?.memos?.[file] || '', gen: m?.gens?.[file] });
    }
    if (src.id === 'main') for (const o of TEXT_OBJECTS) { const a = ensure(o.id, `props/${o.id}`, 'object'); if (!a.phrase) a.phrase = o.phrase; if (!a.tags.length) a.tags = o.tags; if (a.name === o.id) a.name = o.name; }
  }
  for (const a of byId.values()) {
    const j = readJson(sourceRoot(a.src), a.dir), m = a.src === 'main' ? META[a.id] : undefined;
    if (j) {
      if (j.name) a.name = j.name; if (normKind(j.kind)) a.kind = normKind(j.kind)!; if (j.tags) a.tags = j.tags; if (j.phrase != null) a.phrase = j.phrase;
      for (const im of a.images) { const x = j.images?.[im.file]; if (x) { if (x.memo != null) im.memo = x.memo; if (x.generated) im.gen = x.generated; } }
    }
    const coverFile = j?.cover;
    a.cover = coverFile ? Math.max(0, a.images.findIndex(i => i.file === coverFile)) : Math.min(m?.cover || 0, Math.max(0, a.images.length - 1));
    counts[a.src] = (counts[a.src] || 0) + 1;
  }
  const out = sources.map(s => ({ id: s.id, path: s.path.replace(/\\/g, '/'), alias: s.alias || path.basename(s.path), ok: fs.existsSync(s.path), count: counts[s.id] || 0 }));
  return { root: out[0]?.path || '', sources: out, assets: [...byId.values()] };
}

export function findAsset(id: string): Asset | undefined { return scan().assets.find(a => a.id === id); }

export function patchAsset(id: string, p: { name?: string; kind?: Asset['kind']; tags?: string[]; phrase?: string; cover?: string }) {
  const a = findAsset(id); if (!a) throw httpError(404, 'ASSET_NOT_FOUND', 'Asset not found: ' + id, { id });
  writeJson(sourceRoot(a.src), a.dir, j => {
    if (!j.name) j.name = a.name;                  // 처음 만들 때 지금 보이는 이름도 같이 적어 둠
    if (p.name != null) j.name = p.name; if (p.kind) { const k = normKind(p.kind); if (!k) throw httpError(400, 'BAD_KIND', 'Unknown kind: ' + p.kind, { kind: String(p.kind) }); j.kind = k; } if (p.tags) j.tags = p.tags;
    if (p.phrase != null) j.phrase = p.phrase; if (p.cover != null) j.cover = p.cover;
  });
}

export function setImageMemo(id: string, file: string, memo: string) {
  const a = findAsset(id); if (!a) throw httpError(404, 'ASSET_NOT_FOUND', 'Asset not found: ' + id, { id });
  writeJson(sourceRoot(a.src), a.dir, j => { if (!j.name) j.name = a.name; j.images = j.images || {}; j.images[file] = { ...j.images[file], memo }; });
}

const BAD = /[\\/:*?"<>|]/;
/** 생성 결과를 대상 폴더에 저장 + asset.json 에 생성 정보 기록. 같은 이름이 있으면 거절 */
export function saveImage(id: string, file: string, data: Buffer, memo: string, gen: GenInfo) {
  const a = findAsset(id); if (!a) throw httpError(404, 'ASSET_NOT_FOUND', 'Asset not found: ' + id, { id });
  if (!file || BAD.test(file) || !IMG.test(file)) throw httpError(400, 'BAD_FILE_NAME', 'Invalid file name: ' + file, { file });
  const root = sourceRoot(a.src), folder = path.join(root, a.dir), target = path.join(folder, file);
  if (!inside(root, target)) throw httpError(400, 'OUTSIDE_SOURCE', 'Path is outside the source folder');
  if (fs.existsSync(target)) throw httpError(409, 'FILE_EXISTS', 'A file with this name already exists: ' + file, { file });
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(target, data);
  writeJson(sourceRoot(a.src), a.dir, j => { if (!j.name) j.name = a.name; j.images = j.images || {}; j.images[file] = { memo, generated: gen }; });
  const rel = `${a.dir}/${file}`;
  return { path: rel, image: { file, url: artUrl(a.src, rel), size: data.length, memo, gen } };
}

/** /art/ 뒤 경로 → 실제 파일. @{소스 id}/… 이면 그 소스 폴더, 아니면 main */
export function artFile(urlPath: string): string | null {
  let src = 'main', rel = urlPath;
  if (rel.startsWith('@')) { const i = rel.indexOf('/'); if (i < 0) return null; src = rel.slice(1, i); rel = rel.slice(i + 1); }
  let root: string; try { root = sourceRoot(src); } catch { return null; }
  const f = path.resolve(root, rel);
  return inside(root, f) && fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

/** 소스 폴더 안 대상 폴더에 새로 저장된 그림을 asset.json 에 기록. 대상 id 를 돌려줌 */
export function recordSaved(src: string, dir: string, file: string, memo: string, gen?: GenInfo): string | null {
  const a = scan().assets.find(x => x.src === src && x.dir.toLowerCase() === dir.toLowerCase());
  if (!a) return null;
  writeJson(sourceRoot(src), a.dir, j => { if (!j.name) j.name = a.name; j.images = j.images || {}; j.images[file] = { memo, ...(gen ? { generated: gen } : {}) }; });
  return a.id;
}
