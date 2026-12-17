// 서버 API 호출 (server/API.md). 화면 코드는 이 파일만 통해 서버와 대화함.
import type { Asset, AssetImage, GenInfo, PFolder, Preset, Work } from '../types';

/** 서버 주소. 설정 화면에서 바꾼 값(이 브라우저) > 빌드 때 VITE_API_BASE > 비우면 화면과 같은 주소 (개발 중에는 vite 가 5181 로 넘김) */
export type StepRole = 'mid' | 'final';
export interface SaveConf { tempDir: string; tempDefault?: boolean; lastDir: string; temp: { ok: boolean; count: number; bytes: number } | null }
/** 생성 엔진 설정 (서버의 data/engine.json). token 은 가린 값(끝 4자리)만 옴 */
/** size = 노드 기본 크기, sizes = 단계에서 고를 수 있는 크기 목록 (설정에서 사람이 적음) */
export interface EngineNodeConf { id: string; name: string; hasToken: boolean; token: string; size: string; sizes: string[] }
export interface EngineConf { mode: 'mock' | 'isann'; isannd: string; service: string; main: string; nodes: EngineNodeConf[] }
/** 저장할 때: token 이 없으면(undefined) 기존 토큰 유지, '' 면 지움 */
export interface EngineNodePut { id: string; name: string; token?: string; size?: string; sizes?: string[] }
export const SERVER_KEY = 'scene-composer.server';
export const BUILD_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
export const BASE = (localStorage.getItem(SERVER_KEY) || BUILD_BASE).trim().replace(/\/$/, '');
/** 서버 주소를 바꾸고 다시 불러옴 (비우면 기본값) */
export function setServer(url: string) {
  const v = url.trim().replace(/\/$/, '');
  if (v && v !== BUILD_BASE) localStorage.setItem(SERVER_KEY, /^https?:\/\//.test(v) ? v : 'http://' + v); else localStorage.removeItem(SERVER_KEY);
  location.reload();
}
/** 서버가 준 /art/… · /api/jobs/… 주소를 화면에서 쓸 수 있는 주소로 */
export const abs = (u: string) => (u.startsWith('/') ? BASE + u : u);

export interface SourceInfo { id: string; path: string; alias: string; ok: boolean; count: number }
export interface DirList { path: string; parent: string | null; dirs: string[] }
export interface Library { root: string; sources: SourceInfo[]; assets: Asset[] }
export interface PresetsDoc { folders: PFolder[]; presets: Preset[]; workFolders?: { folders: PFolder[]; in: Record<string, string> } }   // workFolders = 작업 정리 폴더
export interface GenerateRequest {
  input: string | null; size: { w: number; h: number }; mask: string | null; images: string[];
  fill?: boolean;   // 칠한 자리에 새로 넣기 (서버가 그림 1의 마스크 자리를 흰색으로 칠해 보냄)
  keep?: string | null;
  prompt: string; method: string; seeds: number[]; steps: number; label?: string;
  strength?: number; guidance?: number;
  /** 노드가 그리는 크기 (단계에서 고름). 없으면 노드 기본 크기 */
  genSize?: { w: number; h: number };   // AI 자유도에서 정해짐 (바꾸는 정도 0~1 · 프롬프트 따르는 정도)
}
export type ServerEvent =
  | { type: 'progress'; jobId: string; done: number; total: number }
  | { type: 'image'; jobId: string; index: number; seed: number; node: string; url: string; remote?: string }
  | { type: 'remote'; jobId: string; index: number; remoteId: string; status: string; position?: number }   // 노드에 맡긴 작업 번호 · 상태 (isann)
  | { type: 'failed'; jobId: string; index: number; reason: string }
  | { type: 'done'; jobId: string }
  | { type: 'library-changed'; assetIds: string[] };

/** 서버 오류: message 는 서버가 준 영어 문장, code · params 로 화면 언어에 맞는 글자를 찾음 (store 의 fail) */
export class ApiError extends Error {
  status: number; code: string; params?: Record<string, string | number>;
  constructor(msg: string, status: number, code = 'BAD_REQUEST', params?: Record<string, string | number>) { super(msg); this.status = status; this.code = code; this.params = params; }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch { throw new ApiError('Cannot reach the server', 0, 'NETWORK'); }
  const txt = await res.text(); let data: any = null;
  try { data = txt ? JSON.parse(txt) : null; } catch { /* JSON 아님 */ }
  if (!res.ok) throw new ApiError(data?.error || `HTTP ${res.status}`, res.status, data?.code, data?.params);
  return data as T;
}
const enc = encodeURIComponent;

export const api = {
  library: () => call<Library>('GET', '/api/library'),
  addSource: (path: string, alias?: string) => call<SourceInfo[]>('POST', '/api/sources', { path, alias }),
  /** 서버 컴퓨터에 Windows 폴더 선택 창을 띄움 → 고른 경로 (취소 = null) */
  pickFolder: (start: string, title?: string) => call<{ path: string | null }>('POST', '/api/pick-folder', { start, title }),
  cancelPick: () => call('POST', '/api/pick-folder/cancel'),
  setSourceAlias: (id: string, alias: string) => call<SourceInfo[]>('PATCH', `/api/sources/${enc(id)}`, { alias }),
  /** 서버 컴퓨터의 폴더 목록 (폴더 고르기용). path 가 비면 드라이브 목록 */
  dirs: (path: string) => call<DirList>('GET', `/api/dirs?path=${enc(path)}`),
  removeSource: (id: string) => call<SourceInfo[]>('DELETE', `/api/sources/${enc(id)}`),
  patchAsset: (id: string, p: { name?: string; kind?: string; tags?: string[]; phrase?: string; cover?: string }) => call('PATCH', `/api/assets/${enc(id)}`, p),
  setMemo: (id: string, file: string, memo: string) => call('PATCH', `/api/assets/${enc(id)}/images/${enc(file)}`, { memo }),
  presets: () => call<PresetsDoc>('GET', '/api/presets'),
  savePresets: (doc: PresetsDoc) => call('PUT', '/api/presets', doc),
  works: () => call<{ id: string; title: string; updated: number }[]>('GET', '/api/works'),
  work: (id: string) => call<Work>('GET', `/api/works/${enc(id)}`),
  saveWork: (w: Work) => call('PUT', `/api/works/${enc(w.id)}`, w),
  deleteWork: (id: string) => call('DELETE', `/api/works/${enc(id)}`),
  generate: (req: GenerateRequest) => call<{ jobId: string }>('POST', '/api/generate', req),
  stopJob: (jobId: string) => call<{ ok: boolean }>('DELETE', `/api/jobs/${encodeURIComponent(jobId)}`),
  /** 결과 저장: url 은 서버가 준 /api/jobs/{jobId}/{n} */
  saveResult: (jobUrl: string, p: { assetId: string; file: string; memo: string; gen: GenInfo }) =>
    call<{ path: string; image: AssetImage }>('POST', jobUrl + '/save', p),
  /** 저장 위치 설정 (임시 저장 위치 · 지난번 최종 저장 위치) */
  saveConf: () => call<SaveConf>('GET', '/api/save-settings'),
  setTempDir: (tempDir: string) => call<SaveConf>('PUT', '/api/save-settings', { tempDir }),
  /** 생성 엔진 설정 (isannd 주소 · 노드별 토큰 · 대표 노드) */
  engineConf: () => call<EngineConf>('GET', '/api/engine-settings'),
  putEngineConf: (c: { mode?: string; isannd?: string; main?: string; nodes?: EngineNodePut[] }) => call<EngineConf>('PUT', '/api/engine-settings', c),
  testNode: (id: string) => call<{ ok: boolean; status: number; ms: number; detail: string }>('POST', '/api/engine-settings/test', { id }),
  /** 결과를 폴더에 저장. 같은 이름이 있으면 서버가 이름(1).jpg … 로 바꿔 저장 */
  saveTo: (jobUrl: string, p: { dir: string; file: string; kind: StepRole; memo: string; gen: GenInfo }) =>
    call<{ path: string; file: string; renamed: boolean; assetId: string | null }>('POST', jobUrl + '/save-to', p),
  /** 서버 알림 받기. 끊기면 브라우저가 알아서 다시 붙음 */
  events(on: (e: ServerEvent) => void, conn?: (ok: boolean) => void): () => void {
    const es = new EventSource(BASE + '/api/events');
    es.onopen = () => conn?.(true); es.onerror = () => conn?.(false);
    es.onmessage = m => { try { on(JSON.parse(m.data)); } catch { /* 무시 */ } };
    return () => es.close();
  },
};
