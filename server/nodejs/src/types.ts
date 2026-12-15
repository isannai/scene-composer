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
  mask: string | null;           // 흑백 마스크 PNG data URL
  images: string[];              // 그림 2, 3 …
  prompt: string;
  method: string;
  seeds: number[];
  steps: number;
  label?: string;                // 가짜 생성 그림에 쓸 이름 (넣을 것)
  strength?: number;             // 바꾸는 정도 0~1 (단계의 AI 자유도: 엄격 0.6 · 보통 0.85 · 자유 1)
  guidance?: number;             // 프롬프트를 따르는 정도 (엄격 5 · 보통 3.5 · 자유 2)
}

export type ServerEvent =
  | { type: 'progress'; jobId: string; done: number; total: number }
  | { type: 'image'; jobId: string; index: number; seed: number; node: string; url: string; remote?: string }
  | { type: 'remote'; jobId: string; index: number; remoteId: string; status: string; position?: number }   // 노드에 맡긴 작업 번호 · 상태 (isann)
  | { type: 'failed'; jobId: string; index: number; reason: string }
  | { type: 'done'; jobId: string }
  | { type: 'library-changed'; assetIds: string[] };

export interface SaveResultRequest { assetId: string; file: string; memo: string; gen: GenInfo }
