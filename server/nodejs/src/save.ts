// 저장 위치: 임시 저장 위치(설정) · 지난번 최종 저장 위치(기억) + 결과를 지정한 폴더에 저장
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, inside } from './config.ts';
import { httpError } from './errors.ts';
import { getSources } from './sources.ts';
import { recordSaved } from './library.ts';
import type { GenInfo } from './types.ts';

const FILE = path.join(DATA_DIR, 'save.json');
const TEMP_DEFAULT = path.join(DATA_DIR, 'temp');   // 임시 저장 위치를 안 정했을 때
const IMG = /\.(jpe?g|png|webp)$/i, BAD = /[\\/:*?"<>|]/;
type Conf = { tempDir?: string; lastDir?: string };

const read = (): Conf => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
const write = (c: Conf) => fs.writeFileSync(FILE, JSON.stringify(c, null, 2) + '\n', 'utf8');
const slash = (p: string) => p.replace(/\\/g, '/');
const isDir = (p: string) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const key = (p: string) => process.platform === 'win32' ? p.toLowerCase() : p;

/** 폴더 안 그림 개수 · 용량 (바로 아래 파일만) */
function stats(dir: string) {
  if (!isDir(dir)) return { ok: false, count: 0, bytes: 0 };
  let count = 0, bytes = 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) if (d.isFile() && IMG.test(d.name)) { count++; bytes += fs.statSync(path.join(dir, d.name)).size; }
  return { ok: true, count, bytes };
}

export function getSaveConf() {
  const c = read(), temp = c.tempDir || TEMP_DEFAULT;
  if (!c.tempDir) fs.mkdirSync(TEMP_DEFAULT, { recursive: true });
  return { tempDir: slash(temp), tempDefault: !c.tempDir, lastDir: c.lastDir ? slash(c.lastDir) : '', temp: stats(temp) };
}

/** 임시 저장 위치 지정. 빈 값이면 기본 위치(DATA_DIR/temp)로 */
export function setTempDir(p: string) {
  const c = read(), v = String(p ?? '').trim();
  if (!v) delete c.tempDir;
  else {
    const full = path.resolve(v);
    if (!path.isAbsolute(v) || !isDir(full)) throw httpError(400, 'FOLDER_NOT_FOUND', 'Folder not found: ' + v, { path: v });
    c.tempDir = full;
  }
  write(c);
}

/** 결과 그림을 폴더에 저장. 같은 이름이 있으면 이름(1).jpg, 이름(2).jpg … 로 바꿔 저장.
 *  소스 폴더 안의 {묶음}/{대상} 폴더면 asset.json 에도 기록 → 리소스에 바로 보임 */
export function saveToFolder(data: Buffer, b: { dir: string; file: string; kind: 'mid' | 'final'; memo?: string; gen?: GenInfo }) {
  const v = String(b.dir ?? '').trim();
  if (!v) throw httpError(400, 'PATH_REQUIRED', 'Folder path is required');
  const dir = path.resolve(v);
  if (!path.isAbsolute(v) || !isDir(dir)) throw httpError(400, 'FOLDER_NOT_FOUND', 'Folder not found: ' + v, { path: v });
  const want = String(b.file ?? '').trim();
  if (!want || BAD.test(want) || !IMG.test(want)) throw httpError(400, 'BAD_FILE_NAME', 'Invalid file name: ' + want, { file: want });
  const ext = path.extname(want), stem = want.slice(0, -ext.length);
  let file = want;
  for (let n = 1; fs.existsSync(path.join(dir, file)); n++) file = `${stem}(${n})${ext}`;
  const target = path.join(dir, file);
  fs.writeFileSync(target, data);
  let assetId: string | null = null;
  for (const s of getSources()) {
    const root = path.resolve(s.path);
    if (!inside(key(root), key(target))) continue;
    const parts = path.relative(root, dir).split(path.sep).filter(Boolean);
    if (parts.length >= 2) assetId = recordSaved(s.id, `${parts[0]}/${parts[1]}`, [...parts.slice(2), file].join('/'), b.memo || '', b.gen);
    break;
  }
  if (b.kind === 'final') { const c = read(); c.lastDir = dir; write(c); }
  return { path: slash(target), file, renamed: file !== want, assetId };
}
