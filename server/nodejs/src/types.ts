// API 로 주고받는 모양 (server/API.md 와 같음. web/src/types.ts 와 맞춰야 함)

export type Kind = 'background' | 'character' | 'object';
/** Older data used Korean kind names; map them (and unknown values) to the English ids */
export const normKind = (k: unknown): Kind | undefined =>
  k === 'background' || k === '배경' ? 'background' : k === 'character' || k === '인물' ? 'character' : k === 'object' || k === '오브젝트' ? 'object' : undefined;

export interface GenInfo {
  work: string; model: string; seed: number; steps: number; size: string; method: string;
  inputs: string[]; mask: string; presets: string[]; prompt: string; node: string; when: string;
}
export interface AssetImage { file: string; url: string; size: number; memo: string; gen?: GenInfo }
export interface Asset { id: string; src: string; name: string; kind: Kind; dir: string; tags: string[]; phrase: string; cover: number; images: AssetImage[] }
export interface SourceInfo { id: string; path: string; alias: string; ok: boolean; count: number }
export interface LibraryResponse { root: string; sources: SourceInfo[]; assets: Asset[] }

export interface PFolder { id: string; name: string; parent: string | null }
export interface Preset { id: string; folder: string | null; kind: string; name: string; text: string }
export interface PresetsDoc { folders: PFolder[]; presets: Preset[]; workFolders?: { folders: PFolder[]; in: Record<string, string> } }   // workFolders = 작업 정리 폴더

/** 대상 폴더 안 asset.json (원본 정보) */
export interface AssetJson {
  name?: string; kind?: Kind; tags?: string[]; phrase?: string; cover?: string;
  images?: Record<string, { memo?: string; generated?: GenInfo }>;
}

export interface GenerateRequest {
  input: string | null;          // 그림 1 주소 (/art/… · /api/jobs/… · data:) — null = 글로 생성
  size: { w: number; h: number };
  /** 노드가 그리는 크기 (단계에서 고름). 없으면 노드 기본 크기 */
  genSize?: { w: number; h: number };
  mask: string | null;           // 흑백 마스크 PNG data URL
  /** 보호 영역(흰 곳)을 결과에 원본(그림 1)으로 되돌려 붙임. 마스크 없이 보낼 때만 씀 (마스크가 있으면 마스크의 검은 곳으로 이미 지켜짐) */
  keep?: string | null;
  images: string[];              // 그림 2, 3 …
  prompt: string;
  method: string;
  seeds: number[];
  steps: number;
  label?: string;                // 가짜 생성 그림에 쓸 이름 (넣을 것)
  strength?: number;             // 바꾸는 정도 0~1 (단계의 AI 자유도: 엄격 0.6 · 보통 0.85 · 자유 1)
  guidance?: number;             // 프롬프트를 따르는 정도 (엄격 5 · 보통 3.5 · 자유 2)
  fill?: boolean;                // 칠한 자리에 새로 넣기: 그림 1의 마스크 자리를 흰색으로 칠해 보냄 (모델은 마스크를 못 봄)
}

export type ServerEvent =
  | { type: 'progress'; jobId: string; done: number; total: number }
  | { type: 'image'; jobId: string; index: number; seed: number; node: string; url: string; remote?: string }
  | { type: 'remote'; jobId: string; index: number; remoteId: string; status: string; position?: number }   // 노드에 맡긴 작업 번호 · 상태 (isann)
  | { type: 'failed'; jobId: string; index: number; reason: string }
  | { type: 'done'; jobId: string }
  | { type: 'library-changed'; assetIds: string[] };

export interface SaveResultRequest { assetId: string; file: string; memo: string; gen: GenInfo }
