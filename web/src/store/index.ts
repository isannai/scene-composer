// 화면 상태 한 곳. 서버에 저장할 것(프리셋·작업·메모)은 바뀔 때 자동으로 보냄.
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import common from '../i18n/common';
import { tr, getLang } from '../i18n';
import S from '../i18n/store';
import { api, abs, ApiError, type ServerEvent, type SourceInfo, type SaveConf, type StepRole } from '../api';
import { normKind, type Asset, type DragPayload, type Extra, type ItemRef, type Panel, type PFolder, type Preset, type Region, type Step, type Tab, type Template, type Use, type UseGroup, type Work, type WorkFolders } from '../types';
import { exOrder, fullPrompt, genInfo, inputUrl, isPerson, makeStep, maskCanvas, keepCanvas, sendsMask, sendsKeep, poseName, propUses, uid, isT2I, USES, FREEDOM, freedomOf, safeName, insertsItem } from '../lib/work';
import { ADDONS, addonOf, atext, isVariant, type Chip } from '../templates';
import { poseSample, poseSilhouette } from '../lib/images';

export interface State {
  ready: boolean;
  error: string | null;
  root: string;
  sources: SourceInfo[];
  saveConf: SaveConf;                     // 임시 저장 위치 · 지난번 최종 저장 위치                  // 소스 폴더 목록 (설정 패널에서 추가·삭제)
  assets: Asset[];
  folders: PFolder[];
  presets: Preset[];
  works: Record<string, Work>;
  wf: WorkFolders;            // 작업 정리 폴더 (presets.json 에 같이 저장)
  tabs: Tab[];
  active: string | null;
  panel: Panel;
  sideOpen: boolean;          // 오른쪽 패널 펼침 (아이콘 줄은 늘 보임)
  status: string;
  drag: DragPayload | null;
  dirtyTabs: Record<string, boolean>;
  askName: string | null;
  saving: Record<string, 'run' | 'ok'>;
  unsaved: Record<string, true>;   // 마지막 저장 뒤에 바뀐 작업 (자동 저장 없음 — 저장 버튼 · Ctrl+S 로만)   // 작업 저장 표시 (탭 배경): run = 저장 중, ok = 방금 저장됨   // 이름을 정하라고 원본 이름 칸에 커서를 둘 작업
  jobs: Record<string, { wid: string; sid: string; remote?: Record<number, { id: string; status: string; position?: number }> }>;   // remote = 칸 번호별 노드 작업 번호 · 상태
  runs: Record<string, boolean>;          // 작업별 "전체 실행" 중
  assetSel: Record<string, string>;       // 대상 상세에서 고른 그림 (대상 id → 파일)
  editWork: string | null;                // 오른쪽 작업 목록에서 이름 입력 중인 작업
  selPF: string | null;                   // 프리셋 목록에서 고른 폴더 (새로 만들 위치)
  online: boolean;                        // 서버 알림 연결 상태 (위·아래 줄에 표시)
}

type Set = (fn: (s: State) => void) => void;
const LS = 'scene-composer.ui';

export const useStore = create<State>()(immer(() => ({
  ready: false, error: null, root: '', sources: [], saveConf: { tempDir: '', lastDir: '', temp: null }, assets: [], folders: [], presets: [], works: {}, tabs: [], active: null,
  panel: 'work' as Panel, sideOpen: true, status: '', drag: null, dirtyTabs: {}, askName: null, wf: { folders: [], in: {} }, saving: {}, unsaved: {}, jobs: {}, runs: {}, assetSel: {}, editWork: null, selPF: null, online: false,
})));

const set: Set = fn => useStore.setState(fn as any);
const get = () => useStore.getState();

// ---------- 상태 줄 ----------
let flashTimer = 0;
export function flash(msg: string) {
  set(s => { s.status = msg; });
  clearTimeout(flashTimer); flashTimer = window.setTimeout(() => set(s => { s.status = ''; }), 6000);
}
/** 오류 알림: 서버 오류 code 가 번역에 있으면 화면 언어로, 없으면 서버가 준 문장 그대로 */
export const errText = (e: unknown) => {
  if (e instanceof ApiError) { const k = ('err.' + e.code) as keyof typeof common.ko; if (k in common.ko) return tr(common, k, e.params); }
  return e instanceof Error ? e.message : String(e);
};
const fail = (e: unknown) => flash('⚠ ' + errText(e));

// ---------- 자동 저장 ----------
const timers: Record<string, number> = {};
function later(key: string, ms: number, fn: () => Promise<unknown>) {
  clearTimeout(timers[key]); timers[key] = window.setTimeout(() => fn().catch(fail), ms);
}
const savePresets = () => later('presets', 400, () => api.savePresets({ folders: get().folders, presets: get().presets, workFolders: get().wf }));
/** 작업은 자동 저장하지 않음: 바뀌면 '안 저장' 표시만. 탭을 닫으면 마지막 저장본으로 되돌림 */
function saveWork(wid: string) { if (!get().unsaved[wid]) set(s => { s.unsaved[wid] = true; }); }
const savedCopy: Record<string, Work> = {};   // 마지막으로 서버에 쓴 작업 (닫을 때 되돌릴 것)
const savedT: Record<string, number> = {};
/** 지금 바로 서버에 씀. 탭 배경이 차오르는 것으로 저장 중 → 저장됨 을 보여 줌 (최소 0.6초) */
async function writeWork(wid: string) {
  const w = get().works[wid]; if (!w || w.draft) return;   // 임시 작업은 저장 안 함
  // 생성 중 상태는 저장하지 않음
  const clean: Work = { ...w, steps: w.steps.map(s => ({ ...s, status: 'idle' as const, progress: 0 })) };
  clearTimeout(savedT[wid]); set(s => { s.saving[wid] = 'run'; });
  try { await Promise.all([api.saveWork(clean), new Promise(r => setTimeout(r, 600))]); }
  catch (e) { set(s => { delete s.saving[wid]; }); throw e; }
  savedCopy[wid] = clean;
  set(s => { s.saving[wid] = 'ok'; if (get().works[wid] === w) delete s.unsaved[wid]; });
  savedT[wid] = window.setTimeout(() => set(s => { delete s.saving[wid]; }), 900);
}
function saveUi() {
  const { tabs, active, panel, sideOpen } = get();
  localStorage.setItem(LS, JSON.stringify({ tabs, active, panel, sideOpen }));
}
useStore.subscribe((s, p) => { if (s.tabs !== p.tabs || s.active !== p.active || s.panel !== p.panel || s.sideOpen !== p.sideOpen) saveUi(); });

// ---------- 시작 ----------
export async function boot() {
  try {
    const [lib, pre, list] = await Promise.all([api.library(), api.presets(), api.works()]);
    loadSaveConf();
    const works: Record<string, Work> = {};
    for (const it of list) { try { const w = await api.work(it.id); works[w.id] = normalizeWork(w); savedCopy[w.id] = structuredClone(works[w.id]); } catch { /* 깨진 작업은 건너뜀 */ } }
    set(s => { s.root = lib.root; s.sources = lib.sources || []; s.assets = lib.assets; s.folders = pre.folders; s.presets = pre.presets; s.wf = pre.workFolders || { folders: [], in: {} }; s.works = works; });
    if (!Object.keys(works).length) { const d = demoWork(lib.assets); set(s => { s.works[d.id] = d; }); writeWork(d.id); }
    const ui = JSON.parse(localStorage.getItem(LS) || 'null');
    set(s => {
      const ok = (t: Tab) => t.type === 'work' ? !!s.works[t.workId] : t.type === 'asset' ? s.assets.some(a => a.id === t.assetId) : s.presets.some(p => p.id === t.presetId);
      s.tabs = (ui?.tabs || []).filter(ok);
      // 처음 여는 브라우저(기억한 탭 목록이 없음)일 때만 작업을 모두 탭으로 엶. 사용자가 탭을 다 닫았으면 닫힌 채로 둠
      if (!Array.isArray(ui?.tabs)) s.tabs = Object.values(s.works).map(w => ({ id: 'w-' + w.id, type: 'work' as const, workId: w.id }));
      s.active = ui?.active === HOME || s.tabs.some(t => t.id === ui?.active) ? ui.active : s.tabs[0]?.id || HOME;
      s.panel = ui?.panel || 'work';
      s.sideOpen = ui?.sideOpen !== false;
      s.ready = true;
    });
    api.events(onEvent, ok => set(s => { s.online = ok; }));
  } catch (e) {
    set(s => { s.error = e instanceof ApiError ? e.message : String(e); });
  }
}

function normalizeWork(w: Work): Work {
  w.steps.forEach(s => { s.status = 'idle'; s.progress = 0; if (s.item) s.item.kind = normKind(s.item.kind); });   // 예전 한글 종류 이름 → id
  // 예전: 단계마다 따로 붙인 프리셋 · "프리셋 같이 보내기" 체크 → 지금: 원본 작업 프리셋 + 단계별 끄기. 보내는 내용은 그대로 유지
  const extra = [...new Set(w.steps.flatMap(s => s.presets || []))].filter(id => !w.workPresets.includes(id));
  w.workPresets.push(...extra);
  w.steps.forEach(s => {
    const off = new Set(s.presetsOff || []);
    extra.forEach(id => { if (!s.presets?.includes(id)) off.add(id); });
    if (s.usePre === false) w.workPresets.forEach(id => off.add(id));
    s.presets = []; s.usePre = true; s.presetsOff = [...off];
  });
  return w;
}

/** 작업 프리셋에 넣기 (모든 단계에 붙음). 새로 들어간 개수를 돌려줌 */
export function addWorkPresets(wid: string, ids: string[]): number {
  let n = 0;
  updateWork(wid, x => { ids.forEach(id => { if (!x.workPresets.includes(id)) { x.workPresets.push(id); n++; } }); });
  return n;
}
export function removeWorkPreset(wid: string, id: string) {
  updateWork(wid, x => { x.workPresets = x.workPresets.filter(q => q !== id); x.steps.forEach(s => { if (s.presetsOff) s.presetsOff = s.presetsOff.filter(q => q !== id); }); });
}

export async function reloadLibrary() {
  try { const lib = await api.library(); set(s => { s.assets = lib.assets; s.root = lib.root; s.sources = lib.sources || []; }); } catch (e) { fail(e); }
  loadSaveConf();
}
export async function loadSaveConf() { try { const c = await api.saveConf(); set(s => { s.saveConf = c; }); } catch { /* 예전 서버 */ } }
export async function setTempDir(p: string) {
  try { const c = await api.setTempDir(p); set(s => { s.saveConf = c; }); flash(p ? tr(S, 'flash.tempSet', { path: c.tempDir }) : tr(S, 'flash.tempCleared')); } catch (e) { fail(e); }
}
/** 소스 폴더 id → 실제 경로 */
export const srcPath = (src?: string) => { const s = get(); return s.sources.find(x => x.id === src)?.path || s.root; };
export async function addSource(path: string, alias?: string): Promise<boolean> {
  try { await api.addSource(path, alias); await reloadLibrary(); flash(tr(S, 'flash.sourceAdded', { path: path.trim() })); return true; } catch (e) { fail(e); return false; }
}
export async function setSourceAlias(id: string, alias: string) {
  try { await api.setSourceAlias(id, alias); await reloadLibrary(); flash(alias.trim() ? tr(S, 'flash.aliasSaved', { alias: alias.trim() }) : tr(S, 'flash.aliasCleared')); } catch (e) { fail(e); }
}
export async function removeSource(id: string) {
  const p = srcPath(id);
  try { await api.removeSource(id); await reloadLibrary(); flash(tr(S, 'flash.sourceRemoved', { path: p })); } catch (e) { fail(e); }
}

// ---------- 서버 알림 ----------
function onEvent(e: ServerEvent) {
  if (e.type === 'library-changed') { reloadLibrary(); return; }
  const job = get().jobs[e.jobId]; if (!job) return;
  const { wid, sid } = job;
  if (e.type === 'image') updateWork(wid, w => { const s = w.steps.find(x => x.id === sid); if (s) s.results.push({ id: uid('r'), seed: e.seed, node: e.node, url: e.url, ...(e.remote ? { remote: e.remote } : {}) }); });
  if (e.type === 'remote') set(s => { const j = s.jobs[e.jobId]; if (j) (j.remote ??= {})[e.index] = { id: e.remoteId, status: e.status, ...(e.position != null ? { position: e.position } : {}) }; });
  if (e.type === 'progress') updateWork(wid, w => { const s = w.steps.find(x => x.id === sid); if (s) s.progress = e.done; }, false);
  if (e.type === 'failed') {
    const rid = get().jobs[e.jobId]?.remote?.[e.index]?.id;
    updateWork(wid, w => { const s = w.steps.find(x => x.id === sid); if (s) (s.fails ??= []).push({ n: e.index + 1, reason: e.reason, ...(rid ? { remote: rid } : {}) }); });
    flash(tr(S, 'flash.resultFailed', { n: e.index + 1, reason: e.reason }));
  }
  if (e.type === 'done') {
    set(s => { delete s.jobs[e.jobId]; });
    let i = -1;
    updateWork(wid, w => { i = w.steps.findIndex(x => x.id === sid); const s = w.steps[i]; if (s) { s.status = 'idle'; s.stale = false; } });
    const w = get().works[wid]; if (!w || i < 0) return;
    flash(tr(S, 'flash.genDone', { title: w.title, i: i + 1, n: w.steps[i].results.length, f: w.steps[i].fails?.length ?? 0 }));
    if (get().runs[wid]) {   // 전체 실행: 첫 결과를 고르고 다음 단계로
      if (w.steps[i].pick == null && w.steps[i].results.length) setPick(wid, i, 0, true);
      if (i + 1 < w.steps.length) generate(wid, i + 1); else { set(s => { delete s.runs[wid]; }); flash(tr(S, 'flash.runAllDone', { title: w.title })); }
    }
  }
}

// ---------- 작업 ----------
export function updateWork(wid: string, fn: (w: Work) => void, persist = true) {
  set(s => { const w = s.works[wid]; if (w) fn(w); });
  if (persist) saveWork(wid);
}
export const ui = (wid: string, fn: (u: Work['ui']) => void) => updateWork(wid, w => fn(w.ui), false);   // 보는 화면 상태: '안 저장'으로 치지 않음 (저장할 때 같이 저장)

// ---------- 설정 (이 브라우저에만 저장) ----------
const PREFS = 'scene-composer.prefs';
export interface Prefs { maskView: Work['ui']['maskView']; cmpMode: Work['ui']['cmpMode'] }
export function getPrefs(): Prefs {
  try { return { maskView: 'color', cmpMode: 'slider', ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { maskView: 'color', cmpMode: 'slider' }; }
}
export function setPrefs(p: Partial<Prefs>) { localStorage.setItem(PREFS, JSON.stringify({ ...getPrefs(), ...p })); }
/** 화면 크기 조절(무대 높이 · 단계 목록 폭 · 오른쪽 패널 폭)을 기본값으로 */
export const LAYOUT_KEYS = ['scene-composer.stageH', 'scene-composer.stepsW', 'scene-composer.sideW'];
export function resetLayout() { LAYOUT_KEYS.forEach(k => localStorage.removeItem(k)); window.dispatchEvent(new Event('sc-layout-reset')); flash(tr(S, 'flash.layoutReset')); }

/** 자동으로 붙인 이름인가 (새 작업(3) 등) — 이름을 직접 썼으면 내용이 있는 것으로 침 */
const isAutoTitle = (t: string) => { const b = tr(S, 'newWork'); return !t.trim() || t === b || (t.startsWith(b + '(') && /^\(\d+\)$/.test(t.slice(b.length))); };
/** 겹치지 않는 새 이름: 새 작업(1), 새 작업(2) … */
function nextTitle(base: string) {
  const used = new Set(Object.values(get().works).map(w => w.title));
  let n = 1; while (used.has(`${base}(${n})`)) n++;
  return `${base}(${n})`;
}
export function newWork(title = nextTitle(tr(S, 'newWork'))): string {
  const pf = getPrefs();
  const w: Work = {
    id: uid('w'), title, bg: null, size: { w: 1024, h: 1024 }, steps: [makeStep()], regions: [], workPresets: [], finish: false, picking: true, draft: true,
    ui: { cur: 0, origin: false, viewRes: null, cmp2: null, tool: 'select', op: 'add', maskView: pf.maskView, cmpMode: pf.cmpMode, split: .5, selR: null, overview: false },
  };
  set(s => { s.works[w.id] = w; s.panel = 'work'; });
  openTab({ id: 'w-' + w.id, type: 'work', workId: w.id });
  return w.id;
}

/** 템플릿 고르기 (템플릿은 templates/addons/ 의 파일 하나씩). opts = 카드의 체크 상자 값,
 *  bg = 배경(장면) 또는 기준 그림(표정·행동·착용)으로 시작할 그림 */
export function applyTemplate(wid: string, tpl: Template, o: { opts?: Record<string, boolean>; bg?: { a: Asset; file?: string } } = {}) {
  const def = ADDONS[tpl]; if (!def) return flash(tr(S, 'flash.noTemplate', { id: tpl }));
  const opts = Object.fromEntries((def.options ?? []).map(x => [x.key, o.opts?.[x.key] ?? x.default]));
  /** 애드온이 쓰는 프리셋: 없으면 만듦 (폴더가 없으면 맨 위). 작업을 고친 뒤에 한꺼번에 넣음 */
  const add: (Omit<Preset, 'folder'> & { folder?: string })[] = [];
  const ensurePreset = (p: Omit<Preset, 'folder'> & { folder?: string }) => { if (!get().presets.some(x => x.id === p.id) && !add.some(x => x.id === p.id)) add.push(p); return p.id; };
  const blank = !get().works[wid]?.title.trim() ? nextTitle(tr(S, 'newWork')) : null;   // 이름을 지웠으면 새 번호로
  updateWork(wid, w => {
    if (blank) w.title = blank;
    w.tpl = tpl; delete w.picking;
    if (def.size) w.size = { ...def.size };
    if (def.freedom !== 'normal') w.steps[0].freedom = def.freedom;
    def.onApply?.(w, { opts, ensurePreset, lang: getLang() === 'en' ? 'en' : 'ko' });
    if (isVariant(w)) w.ui.origin = true;   // 기준 그림과 고르기 칸이 있는 원본 화면부터
  });
  if (add.length) presetsDo(s => { add.forEach(p => s.presets.push({ ...p, folder: p.folder && s.folders.some(f => f.id === p.folder) ? p.folder : null })); });
  if (o.bg) setBg(wid, o.bg.a, o.bg.file);
}
/** 결과 하나로 다음 작업을 새로 엶: 그 그림을 새 작업의 배경 · 기준 그림으로 */
export function fromResult(wid: string, i: number, k: number, tpl: Template = 'scene') {
  const src = get().works[wid], r = src?.steps[i]?.results[k]; if (!r) return;
  const a = ADDONS[tpl]; if (!a) return flash(tr(S, 'flash.noTemplate', { id: tpl }));
  const id = newWork(atext(a, 'title', { title: src.title }) || src.title);
  applyTemplate(id, tpl);
  updateWork(id, w => {
    if (!a.keepSize) w.size = { ...src.size };
    w.bg = { assetId: null, url: r.url, name: src.title, path: r.saved?.path || tr(S, 'tpl.unsavedPath', { title: src.title, i: i + 1, k: k + 1, seed: r.seed }) };
  });
  flash(tr(S, 'flash.fromResult', { k: k + 1, what: atext(a, 'what') || atext(a, 'name') }));
}

// ---------- 표정 · 행동 · 착용 (단계마다 기준 그림에서 따로) ----------
const baseItem = (w: Work) => w.bg ? { assetId: w.bg.assetId, name: w.bg.name, kind: 'character' as const } : null;
/** 빈 첫 단계가 있으면 거기에, 아니면 새 단계를 만들어 fill 로 채움 */
function variantStep(wid: string, fill: (s: Step, w: Work) => void) {
  updateWork(wid, w => {
    const empty = w.steps.length === 1 && !w.steps[0].variant && !w.steps[0].results.length && !w.steps[0].prompt.trim();
    const s = empty ? w.steps[0] : makeStep();
    if (!empty) { s.freedom = w.steps[0].freedom; s.count = w.steps[0].count; w.steps.push(s); }
    s.item = baseItem(w); fill(s, w);
  });
}
/** 칩 켜기/끄기: 켜면 단계 하나, 끄면 그 단계를 뺌 (결과가 있으면 빼지 않음) */
export function toggleChip(wid: string, c: Chip) {
  const w = get().works[wid], at = w.steps.findIndex(s => s.chip === c.key);
  if (at < 0) return variantStep(wid, s => { s.chip = c.key; s.variant = getLang() === 'en' ? c.en : c.ko; s.prompt = c.prompt; });
  if (w.steps[at].results.length) return flash(tr(S, 'flash.chipHasResults', { name: w.steps[at].variant || '' }));
  updateWork(wid, x => { if (x.steps.length === 1) { x.steps[0] = makeStep(); x.steps[0].freedom = ADDONS[x.tpl!]?.freedom ?? 'normal'; } else x.steps.splice(at, 1); x.ui.cur = Math.min(x.ui.cur, x.steps.length - 1); });
}
/** 직접 쓴 이름으로 단계 하나 (프롬프트는 단계에서 씀) */
/** 직접 쓴 표정 · 행동: 쓴 글을 그대로 프롬프트로 (비우면 AI 가 무엇을 할지 모름) */
export function addVariantText(wid: string, name: string) { variantStep(wid, s => { s.variant = name; s.prompt = name; }); }
/** 착용: 옷·물건을 끌어 놓으면 그것을 입은(든) 단계 하나 */
export function addWearItem(wid: string, x: { key: string; name: string; url: string | null; path: string }, use: 'wear' | 'hold' = 'wear') {
  variantStep(wid, s => { s.variant = x.name; s.extras = [{ key: x.key, name: x.name, url: x.url, path: x.path, use }]; });
}
/** 세트 저장: 단계마다 ★한 결과(없으면 첫 결과)를 "기준이름-단계이름.jpg"로 한 폴더에. 같은 이름이 있으면 (1)… */
export async function saveSet(wid: string, dir: string) {
  const w = get().works[wid]; let n = 0;
  for (let i = 0; i < w.steps.length; i++) {
    const s = w.steps[i], k = s.pick ?? (s.results.length ? 0 : -1); if (k < 0) continue;
    await saveResult(wid, i, k, { kind: 'final', dir, file: `${safeName(w.bg?.name || w.title)}-${safeName(s.variant || String(i + 1))}.jpg`, memo: '' }); n++;
  }
  flash(tr(S, 'flash.setSaved', { n, dir }));
}

// 예제 작업: 이름·프롬프트·영역 메모는 작업 파일에 저장되는 데이터라 번역하지 않음 (프롬프트는 그림 모델에 보내는 글)
function demoWork(assets: Asset[]): Work {
  const A = (id: string) => assets.find(a => a.id === id);
  const img = (id: string, f: string) => { const a = A(id), i = a?.images.find(x => x.file === f); return a && i ? { url: i.url, path: `${a.dir}/${i.file}` } : null; };
  const item = (id: string): ItemRef | null => { const a = A(id); return a ? { assetId: a.id, name: a.name, kind: a.kind } : null; };
  const store = A('convenience-store'), bgImg = img('convenience-store', '04hour.jpg');
  const s1 = makeStep(), s2 = makeStep(), s3 = makeStep();
  s1.item = item('hwan'); s1.refs = [img('hwan', 'face-ref.jpg'), img('hwan', 'default.jpg')].filter(Boolean) as Step['refs'];
  s1.extras = [{ key: 'vest', name: '편의점 조끼', url: null, path: 'props/vest (그림 없음)', use: 'wear' },
               { key: 'pose-sample', name: '엎드린 자세 (예제)', url: poseSample(), path: '(예제 그림)', use: 'pose' }];
  s1.prompt = '그림 2의 남자가 계산대에 엎드려 팔에 뺨을 댐. 조명과 카메라 각도는 그림 1에 맞춤';
  s2.presetsOff = ['notext']; s3.presetsOff = ['notext'];
  s2.item = item('phone'); s2.prompt = '계산대 위에 휴대폰이 화면을 위로 하고 놓여 있음, 화면 불빛이 켜져 있음';
  s3.item = item('lucia'); s3.refs = [img('lucia', 'default.jpg')].filter(Boolean) as Step['refs'];
  const R = (o: Omit<Region, 'id'>): Region => ({ id: uid('g'), ...o });
  return {
    id: 'p2-1', title: 'P2-1 편의점 계산대',
    bg: store && bgImg ? { assetId: store.id, url: bgImg.url, name: store.name, path: bgImg.path } : null,
    size: { w: 1248, h: 832 }, steps: [s1, s2, s3], workPresets: ['webtoon', 'notext'], finish: false,
    regions: [
      R({ step: '*', op: 'cut', kind: 'rect', x: .905, y: .165, w: .078, h: .122, memo: '벽시계' }),
      R({ step: s1.id, op: 'add', kind: 'rect', x: .66, y: .40, w: .24, h: .32 }),
      R({ step: s1.id, op: 'cut', kind: 'rect', x: .728, y: .47, w: .062, h: .095, memo: '포스기' }),
      R({ step: s2.id, op: 'add', kind: 'rect', x: .745, y: .645, w: .07, h: .05 }),
      R({ step: s3.id, op: 'add', kind: 'poly', x: 0, y: 0, w: 0, h: 0, pts: [{ x: .40, y: .40 }, { x: .48, y: .40 }, { x: .50, y: .84 }, { x: .385, y: .84 }] }),
    ],
    ui: { cur: 0, origin: false, viewRes: null, cmp2: null, tool: 'select', op: 'add', maskView: 'color', cmpMode: 'slider', split: .5, selR: null, overview: false },
  };
}

/** 작업 저장 (저장 버튼 · Ctrl+S). 임시 작업이면 임시를 풀고 서버에 파일을 만듦 */
export function commitWork(wid: string, quiet = false) {
  const w = get().works[wid]; if (!w) return;
  if (w.picking) return flash(tr(S, 'flash.pickFirst'));   // 템플릿을 고르기 전에는 저장할 것이 없음
  const was = w.draft;
  if (!quiet && (!w.title.trim() || w.title === tr(S, 'newWork'))) {   // 이름부터: 원본 이름 칸으로
    set(s => { s.askName = wid; }); ui(wid, x => { x.origin = true; x.viewRes = null; });
    return flash(tr(S, 'flash.needName'));
  }
  if (was) updateWork(wid, x => { delete x.draft; }, false);
  clearTimeout(timers['w:' + wid]); delete timers['w:' + wid];   // 기다리던 자동 저장 대신 지금 바로
  writeWork(wid).then(() => { if (!quiet) flash(was ? tr(S, 'flash.workSaved') : tr(S, 'flash.savedAt', { time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) })); }).catch(fail);
}
/** 내용이 하나라도 있는가 (기준 그림 · 영역 · 프롬프트 · 결과 · 고른 표정 등) */
export const hasContent = (w: Work) => !isAutoTitle(w.title) || !!w.bg || w.regions.length > 0 || w.workPresets.length > 0 || w.steps.length > 1 || w.steps.some(s => s.prompt.trim() || s.results.length || s.variant || s.item || s.refs?.length);

export async function deleteWork(wid: string) {
  // 예약된 저장이 지운 뒤에 다시 파일을 만들지 않게: 예약을 먼저 취소하고 화면에서 먼저 뺌 (실패하면 되돌림)
  clearTimeout(timers['w:' + wid]); delete timers['w:' + wid];
  const keep = get().works[wid];
  const draft = keep?.draft;
  set(s => { delete s.works[wid]; });
  closeTab('w-' + wid);
  if (wid in get().wf.in) wfDo(wf => { delete wf.in[wid]; });   // 폴더 위치 기록도
  if (draft) return;   // 서버에 파일이 없음
  try { await api.deleteWork(wid); }
  catch (e) { set(s => { s.works[wid] = keep; }); openTab({ id: 'w-' + wid, type: 'work', workId: wid }); return fail(e); }
}

/** 배경 바꾸기 (null = 빈 그림) */
export function setBg(wid: string, a: Asset | null, file?: string) {
  updateWork(wid, w => {
    if (!a) { w.bg = null; }
    else {
      const im = (file && a.images.find(i => i.file === file)) || a.images[a.cover] || a.images[0];
      if (!im) return;
      w.bg = { assetId: a.id, url: im.url, name: a.name, path: `${a.dir}/${im.file}` };
    }
    w.steps.forEach(s => { if (s.results.length) s.stale = true; });
  });
  const w = get().works[wid], had = w.steps.some(s => s.results.length);
  flash(w.bg ? tr(S, 'flash.bgChanged', { name: w.bg.name, had: had ? 1 : 0 }) : tr(S, 'flash.bgBlank'));
  // 배경 그림 크기에 맞춤
  if (w.bg && !addonOf(w)?.keepSize) { const im = new Image(); im.onload = () => updateWork(wid, x => { x.size = fitSize(im.naturalWidth, im.naturalHeight); }); im.src = abs(w.bg.url); }
}
/** 원본 비율 유지, 긴 변 1248 · 16의 배수 */
function fitSize(nw: number, nh: number) {
  const k = 1248 / Math.max(nw, nh), r = (v: number) => Math.max(256, Math.round(v * k / 16) * 16);
  return { w: r(nw), h: r(nh) };
}

/** i단계에 넣을 것 넣기. 다른 대상이 이미 있으면 바로 뒤에 새 단계를 만듦 (한 단계에 하나) */
export function setItem(wid: string, i: number, a: Asset, file?: string) {
  if (a.kind === 'background') return setBg(wid, a, file);
  const im = file ? a.images.find(x => x.file === file) : a.images[a.cover] || a.images[0];
  const ref = im ? { url: im.url, path: `${a.dir}/${im.file}` } : null;
  let at = i;
  updateWork(wid, w => {
    let s = w.steps[i];
    if (s.item && s.item.assetId === a.id) {   // 같은 대상: 참고 그림만 더함
      if (ref && !s.refs.some(r => r.url === ref.url)) s.refs.push(ref);
    } else {
      if (s.item) { const n = makeStep(); w.steps.splice(i + 1, 0, n); s = n; at = i + 1; }
      s.item = { assetId: a.id, name: a.name, kind: a.kind }; s.refs = ref ? [ref] : [];
      s.extras = s.extras.filter(x => x.use === 'style' || (isPerson(s) ? x.use !== 'on' && x.use !== 'top' : x.use !== 'wear' && x.use !== 'hold'));
    }
    w.ui.cur = at; w.ui.origin = false; w.ui.viewRes = null; w.ui.overview = false;
  });
  flash(tr(S, at !== i ? 'flash.itemNewStep' : 'flash.itemSet', { name: a.name, i: at + 1 }));
  return at;
}

/** 소품 · 동작 · 그림체 넣기 */
export function addExtra(wid: string, i: number, grp: UseGroup, x: Omit<Extra, 'use'> & { use?: Use }) {
  const w = get().works[wid], s = w.steps[i];
  if (grp !== 'style' && !s.item) return flash(tr(S, 'flash.needItemFirst'));
  const use: Use = grp === 'style' ? 'style' : grp === 'pose' ? 'pose' : x.use && propUses(s).includes(x.use) ? x.use : propUses(s)[isPerson(s) ? 1 : 0];
  updateWork(wid, w2 => {
    const s2 = w2.steps[i], old = s2.extras.findIndex(e => e.key === x.key);
    if (old >= 0) s2.extras.splice(old, 1);   // 같은 그림을 다른 줄에 놓으면 옮김
    s2.extras.push({ key: x.key, name: x.name, url: x.url, path: x.path, use });
  });
  flash(tr(S, 'flash.extraAdded', { name: x.name, where: grp === 'style' ? tr(S, 'extra.style') : grp === 'pose' ? poseName(s) : tr(S, 'extra.prop', { use: USES[use].ko }) }));
}

export function setPick(wid: string, i: number, k: number | null, quiet = false) {
  updateWork(wid, w => {
    w.steps[i].pick = k;
    if (!isVariant(w)) for (let j = i + 1; j < w.steps.length; j++) if (w.steps[j].results.length) w.steps[j].stale = true;   // 표정·행동·착용은 서로 안 이어짐
  });
  if (!quiet && k != null) { const w = get().works[wid]; flash(tr(S, isVariant(w) ? 'flash.pickSet' : i + 1 < w.steps.length ? 'flash.pickToNext' : 'flash.pickFinal', { k: k + 1, i: i + 2 })); }
}

// ---------- 생성 ----------
/** 노드가 한 번에 받는 그림 수 (그림 1 포함) */
export const MAX_IMAGES = 10;
export async function generate(wid: string, i: number) {
  const w = get().works[wid], s = w.steps[i];
  const input = inputUrl(w, i);
  if (isVariant(w) && !w.bg) { set(x => { delete x.runs[wid]; }); return flash(tr(S, 'flash.needBase')); }
  if (input === undefined) { set(x => { delete x.runs[wid]; }); return flash(tr(S, 'flash.pickPrevFirst', { i })); }
  if (!s.item && !s.prompt.trim()) { set(x => { delete x.runs[wid]; }); return flash(tr(S, 'flash.needItemOrPrompt')); }
  const base = s.seedMode === 'fix' && Number.isFinite(s.seed) ? (s.seed as number) : Math.floor(Math.random() * 99999);
  const seeds = Array.from({ length: s.count }, (_, k) => base + k);
  const t2i = isT2I(w, i), mask = sendsMask(w, s, i) ? maskCanvas(w, s).toDataURL('image/png') : null;
  const keep = sendsKeep(w, s, i) ? keepCanvas(w).toDataURL('image/png') : null;   // 마스크 없이 보낼 때 보호 영역은 서버가 되돌림
  // 단계에서 고른 크기: 결과도 이 크기. 마스크로 고치는 단계는 무시 (입력 · 마스크와 위치가 맞아야 함)
  const gs = s.genSize && !mask && !keep ? (([a, b]) => ({ w: a, h: b }))(s.genSize.split('x').map(Number)) : null;
  // 동작 그림은 회색 실루엣으로 바꿔 보냄 (자세만 따르게)
  const images = [...s.refs.map(r => r.url), ...await Promise.all(exOrder(s).filter(j => s.extras[j].url).map(j => { const x = s.extras[j]; return USES[x.use].g === 'pose' ? poseSilhouette(x.url!).catch(() => x.url!) : Promise.resolve(x.url!); }))];
  if ((input ? 1 : 0) + images.length > MAX_IMAGES) { set(x => { delete x.runs[wid]; }); return flash(tr(S, 'flash.tooManyImages', { n: (input ? 1 : 0) + images.length, max: MAX_IMAGES })); }
  updateWork(wid, w2 => {
    const s2 = w2.steps[i]; s2.results = []; delete s2.fails; s2.pick = null; s2.status = 'gen'; s2.progress = 0;
    if (w2.ui.cur === i) { w2.ui.viewRes = null; w2.ui.cmp2 = null; }
    for (let j = i + 1; j < w2.steps.length; j++) if (w2.steps[j].results.length) w2.steps[j].stale = true;
  });
  try {
    const { jobId } = await api.generate({
      input: input ?? null, size: gs ?? w.size, mask, keep, images, prompt: fullPrompt(w, s, get().presets),
      method: t2i ? 't2i' : mask ? 'mask' : 'whole', seeds, steps: 4, label: s.item?.name, ...(gs ? { genSize: gs } : {}),
      strength: insertsItem(w, s, !!mask) && !t2i ? 1 : FREEDOM[freedomOf(s)].strength, guidance: FREEDOM[freedomOf(s)].guidance,
    });
    set(x => { x.jobs[jobId] = { wid, sid: s.id }; });
    flash(tr(S, 'flash.genStart', { title: w.title, i: i + 1, n: s.count, method: t2i ? tr(S, 'gen.t2i') : mask ? tr(S, 'gen.mask') : tr(S, 'gen.whole') }));
  } catch (e) {
    updateWork(wid, w2 => { w2.steps[i].status = 'idle'; }); set(x => { delete x.runs[wid]; }); fail(e);
  }
}
/** 생성 멈추기: 남은 장은 건너뛰고, 노드에서 그리던 것도 취소. 전체 실행 중이면 다음 단계로 안 넘어감 */
export async function stopGen(wid: string, i: number) {
  const sid = get().works[wid]?.steps[i]?.id, jobId = Object.entries(get().jobs).find(([, j]) => j.wid === wid && j.sid === sid)?.[0];
  set(x => { delete x.runs[wid]; });
  try { if (jobId) { await api.stopJob(jobId); return; } } catch { /* 서버가 그 생성을 모름 (서버를 다시 띄움 등) */ }
  // 끝났다는 알림이 올 곳이 없으니 화면에서 바로 풀어 줌
  set(x => { if (jobId) delete x.jobs[jobId]; });
  updateWork(wid, w => { const s = w.steps[i]; if (s) s.status = 'idle'; });
}
export function generateAll(wid: string) {
  set(s => { s.runs[wid] = true; }); generate(wid, 0);
}

/** 결과 저장: 중간은 임시 저장 위치, 최종은 고른 폴더. 같은 이름이 있으면 서버가 (1)…(n) 을 붙임 */
export async function saveResult(wid: string, i: number, k: number, d: { kind: StepRole; dir: string; file: string; memo: string }) {
  const w = get().works[wid], r = w.steps[i].results[k];
  if (!d.dir) return flash(tr(S, 'flash.pickDest'));
  const gen = genInfo(w, i, k, get().presets);
  try {
    const out = await api.saveTo(r.url, { dir: d.dir, file: d.file.trim(), kind: d.kind, memo: d.memo.trim(), gen });
    updateWork(wid, w2 => { const r2 = w2.steps[i].results[k]; r2.saved = { path: out.path, memo: d.memo.trim(), gen, kind: d.kind }; delete r2.draft; });
    flash(tr(S, out.renamed ? 'flash.savedRenamed' : 'flash.saved', { path: out.path }));
    if (out.assetId) reloadLibrary(); else loadSaveConf();
  } catch (e) { fail(e); }
}

// ---------- 대상 ----------
export function setAssetLocal(id: string, fn: (a: Asset) => void) { set(s => { const a = s.assets.find(x => x.id === id); if (a) fn(a); }); }
export function setMemo(id: string, file: string, memo: string) {
  setAssetLocal(id, a => { const im = a.images.find(x => x.file === file); if (im) im.memo = memo; });
  later(`memo:${id}/${file}`, 500, () => api.setMemo(id, file, memo));
}
export async function patchAsset(id: string, p: { name?: string; kind?: Asset['kind']; tags?: string[]; phrase?: string; cover?: string }) {
  try { await api.patchAsset(id, p); await reloadLibrary(); flash(tr(S, 'flash.assetSaved')); } catch (e) { fail(e); }
}

// ---------- 프리셋 ----------
export function presetsDo(fn: (s: State) => void) { set(fn); savePresets(); }
export const pfPath = (folders: PFolder[], id: string | null): string => {
  if (!id) return tr(S, 'pfRoot');
  const out: string[] = []; let f = folders.find(x => x.id === id);
  while (f) { out.unshift(f.name); f = f.parent ? folders.find(x => x.id === f!.parent) : undefined; }
  return out.join(' / ');
};

// ---------- 탭 ----------
/** 홈 탭: 탭 목록에 없고 항상 맨 앞에 고정, 닫을 수 없음 */
export const HOME = 'home';
export function openTab(t: Tab) {
  set(s => { if (!s.tabs.some(x => x.id === t.id)) { const works = s.tabs.filter(x => x.type === 'work').length; s.tabs.splice(t.type === 'work' ? works : s.tabs.length, 0, t); } s.active = t.id; });
}
export function closeTab(id: string) {
  set(s => {
    const i = s.tabs.findIndex(t => t.id === id); if (i < 0) return;
    const t = s.tabs[i];
    s.tabs.splice(i, 1); delete s.dirtyTabs[id];
    if (t.type === 'work') {   // 저장 안 한 것은 버림: 새 작업은 통째로, 저장된 작업은 마지막 저장본으로
      const wid = t.workId;
      if (s.works[wid]?.draft) { delete s.works[wid]; if (s.editWork === wid) s.editWork = null; }
      else if (s.unsaved[wid] && savedCopy[wid]) s.works[wid] = structuredClone(savedCopy[wid]);
      delete s.unsaved[wid];
    }
    if (s.active === id) s.active = s.tabs[Math.min(i, s.tabs.length - 1)]?.id || HOME;
  });
}
export const setActive = (id: string) => set(s => { s.active = id; });
export const setPanel = (p: Panel) => set(s => { s.panel = p; s.sideOpen = true; });
/** 오른쪽 아이콘: 지금 펼친 패널의 아이콘을 다시 누르면 접고, 아니면 그 패널을 펼침 */
export const railClick = (p: Panel) => set(s => { if (s.sideOpen && s.panel === p) s.sideOpen = false; else { s.panel = p; s.sideOpen = true; } });
export const setDrag = (d: DragPayload | null) => set(s => { s.drag = d; });
export const setTabDirty = (id: string, v: boolean) => set(s => { if (v) s.dirtyTabs[id] = true; else delete s.dirtyTabs[id]; });
export const selectAssetImage = (id: string, file: string) => set(s => { s.assetSel[id] = file; });
export const setEditWork = (id: string | null) => set(s => { s.editWork = id; });
export const setSelPF = (id: string | null) => set(s => { s.selPF = id; });
export const renameWork = (wid: string, title: string) => updateWork(wid, w => { w.title = title; });

export { useStore as default };

// ---------- 작업 정리 폴더 (닫은 작업) ----------
/** 폴더 · 작업 위치를 바꾸고 presets.json 에 저장 (작업 파일은 그대로) */
export function wfDo(fn: (wf: WorkFolders) => void) { set(s => { fn(s.wf); }); savePresets(); }
/** 작업을 폴더로 (null = 맨 위) */
export const moveWork = (wid: string, folder: string | null) => wfDo(wf => { if (folder) wf.in[wid] = folder; else delete wf.in[wid]; });
/** 폴더를 다른 폴더 안으로 (자기 안쪽으로는 못 옮김) */
export function moveWFolder(id: string, parent: string | null) {
  const fs = get().wf.folders;
  for (let p = parent; p; p = fs.find(f => f.id === p)?.parent ?? null) if (p === id) return;
  wfDo(wf => { const f = wf.folders.find(x => x.id === id); if (f) f.parent = parent; });
}
/** 폴더 지우기: 안의 작업과 폴더는 한 단계 위로 */
export function delWFolder(id: string) {
  wfDo(wf => {
    const f = wf.folders.find(x => x.id === id); if (!f) return;
    Object.keys(wf.in).forEach(k => { if (wf.in[k] === id) { if (f.parent) wf.in[k] = f.parent; else delete wf.in[k]; } });
    wf.folders.forEach(x => { if (x.parent === id) x.parent = f.parent; });
    wf.folders = wf.folders.filter(x => x.id !== id);
  });
}
/** 저장 안 한 것이 있는가 (새로고침 · 브라우저 닫기 전에 확인) */
export const anyUnsaved = () => { const s = get(); return Object.keys(s.unsaved).some(id => s.works[id]) || Object.values(s.works).some(w => w.draft && !w.picking && hasContent(w)); };
