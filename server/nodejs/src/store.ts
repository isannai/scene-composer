// 프리셋 · 작업 저장 (DATA_DIR)
import fs from 'node:fs';
import path from 'node:path';
import type { PresetsDoc } from './types.ts';
import { DATA_DIR, inside } from './config.ts';
import { httpError } from './errors.ts';
import { DEFAULT_PFOLDERS, DEFAULT_PRESETS } from './seed.ts';

const PRESETS = path.join(DATA_DIR, 'presets.json');
const WORKS = path.join(DATA_DIR, 'works');

export function getPresets(): PresetsDoc {
  if (!fs.existsSync(PRESETS)) return { folders: DEFAULT_PFOLDERS, presets: DEFAULT_PRESETS };
  return JSON.parse(fs.readFileSync(PRESETS, 'utf8'));
}
export function putPresets(doc: PresetsDoc) {
  if (!Array.isArray(doc?.folders) || !Array.isArray(doc?.presets)) throw httpError(400, 'BAD_PRESETS', 'Invalid presets document');
  fs.writeFileSync(PRESETS, JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

const workFile = (id: string) => {
  if (!/^[\w-]+$/.test(id)) throw httpError(400, 'BAD_WORK_ID', 'Invalid work id');
  const f = path.join(WORKS, id + '.json'); if (!inside(WORKS, f)) throw httpError(400, 'BAD_PATH', 'Invalid path'); return f;
};
/** 작업 목록 (id · 이름 · 고친 시각) */
export function listWorks() {
  return fs.readdirSync(WORKS).filter(f => f.endsWith('.json')).map(f => {
    const full = path.join(WORKS, f);
    try { const w = JSON.parse(fs.readFileSync(full, 'utf8')); return { id: w.id as string, title: w.title as string, updated: fs.statSync(full).mtimeMs }; } catch { return null; }
  }).filter(Boolean).sort((a, b) => a!.updated - b!.updated);
}
export function getWork(id: string) { const f = workFile(id); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; }
export function putWork(id: string, work: unknown) { fs.writeFileSync(workFile(id), JSON.stringify(work) + '\n', 'utf8'); }
export function deleteWork(id: string) { const f = workFile(id); if (fs.existsSync(f)) fs.unlinkSync(f); }
