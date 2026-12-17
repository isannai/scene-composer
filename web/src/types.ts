// 화면 전체에서 쓰는 자료 모양

/** 종류 id (서버 API 와 같음). 화면 이름은 i18n/common 의 kind.* */
export type Kind = 'background' | 'character' | 'object';
export const KINDS: Kind[] = ['background', 'character', 'object'];
/** 예전 데이터의 한글 종류 이름 → id */
export const normKind = (k: unknown): Kind => k === 'background' || k === '배경' ? 'background' : k === 'character' || k === '인물' ? 'character' : 'object';

/** 결과를 저장할 때 자동으로 남는 생성 정보 */
/** AI 자유도: 엄격 = 지시한 것만 바꿈, 자유 = AI가 어울리는 것을 스스로 더함 */
export type Freedom = 'strict' | 'normal' | 'free';

export interface GenInfo {
  work: string;       // 작업 이름 · 단계
  model: string;
  seed: number;
  steps: number;
  size: string;       // 1248×832
  method: string;
  inputs: string[];   // "그림 1 · 입력 · 원본 — docs/art/…/04hour.jpg"
  mask: string;
  presets: string[];
  prompt: string;     // 실제로 보낸 최종 프롬프트
  freedom?: string;   // AI 자유도 (이름 · 바꾸는 정도 · 프롬프트 따르는 정도)
  node: string;
  when: string;
}

/** 대상 폴더 안의 그림 파일 하나 */
export interface AssetImage {
  file: string;
  url: string;        // 화면에서 쓰는 주소 (/art/… 또는 data:)
  size: number;       // 바이트
  memo: string;
  gen?: GenInfo;      // 생성해서 저장한 그림이면 있음
}

/** 대상: 배경 / 인물 / 오브젝트. 보통 폴더 하나 = 대상 하나 */
export interface Asset {
  id: string;
  src: string;        // 소스 폴더 id (main = 첫 번째)
  name: string;
  kind: Kind;
  dir: string;        // 소스 폴더 기준 상대 경로 (characters/hwan). 앞 부분이 리소스 목록의 묶음 이름

  tags: string[];
  phrase: string;     // 고정 문구
  cover: number;
  images: AssetImage[];
}

export interface PFolder { id: string; name: string; parent: string | null }
export interface Preset { id: string; folder: string | null; kind: string; name: string; text: string }
/** 작업 정리 폴더 (오른쪽 작업 패널의 닫은 작업). in = 작업 id → 폴더 id. 작업 파일은 건드리지 않음 */
export interface WorkFolders { folders: PFolder[]; in: Record<string, string> }

export type Op = 'add' | 'cut';
export type Shape = 'rect' | 'ellipse' | 'poly';
export interface Pt { x: number; y: number }
/** 영역 (0~1 비율 좌표). step = 단계 id, '*' = 모든 단계에서 빼기 */
export interface Region {
  id: string;
  step: string;
  op: Op;
  kind: Shape;
  x: number; y: number; w: number; h: number;
  pts?: Pt[];
  memo?: string;
}

/** 소품(입고·들고 / 달고·얹고) · 동작(모양) · 그림체 */
export type Use = 'wear' | 'hold' | 'on' | 'top' | 'pose' | 'style';
export type UseGroup = 'prop' | 'pose' | 'style';
export interface Extra { key: string; name: string; url: string | null; path: string; use: Use }

export interface ItemRef { assetId: string | null; name: string; kind: Kind }

export interface SaveDraft { dir?: string; file: string; memo: string }
export interface Result {
  id: string;
  seed: number;
  node: string;
  url: string;                                        // 목업: data URL
  remote?: string;                                    // isann 노드의 작업 번호 (job_id)
  saved?: { path: string; memo: string; gen: GenInfo; kind?: 'mid' | 'final' };
  draft?: SaveDraft;
}

export type Method = 'mask' | 'crop' | 'paste';
export interface Step {
  id: string;
  item: ItemRef | null;
  refs: { url: string; path: string }[];  // 넣을 것의 참고 그림
  extras: Extra[];
  freedom?: Freedom;          // AI 자유도 (없으면 보통)
  variant?: string;           // 표정·행동·착용 작업에서 이 단계의 이름 (예: 미소, 달리기, 편의점 조끼)
  chip?: string;              // 칩으로 만든 단계면 칩 key
  presets: string[];
  usePre: boolean;
  presetsOff?: string[];     // 작업 프리셋 중 이 단계에서 끈 것 (프리셋은 원본에서만 넣고 뺌)
  prompt: string;
  method: Method;            // 예전 「보낼 방법」 (지금은 안 씀)
  noMask?: boolean;          // 마스크 없이 보냄: 그림 전체가 바뀜, 보호 영역만 서버가 되돌림
  count: number;
  seedMode: 'rand' | 'fix';
  /** 노드가 그릴 크기 ('1536x1024'). 없으면 노드 기본 크기. 마스크로 고치는 단계에서는 안 씀 (위치가 어긋남) */
  genSize?: string;
  seed: number | null;
  results: Result[];
  fails?: { n: number; reason: string; remote?: string }[];   // 이번 생성에서 실패한 칸 (n = 몇 번째 칸, 이유는 노드가 준 그대로)
  pick: number | null;
  status: 'idle' | 'gen';
  progress: number;
  stale: boolean;
  role?: 'mid' | 'final';    // 중간 / 최종. 없으면 마지막 단계만 최종
}

export type Tool = 'select' | 'rect' | 'ellipse' | 'poly' | 'lasso';
export type MaskView = 'color' | 'bw' | 'dim' | 'off';
export type CmpMode = 'slider' | 'hold' | 'side';

export interface WorkUi {
  cur: number;
  origin: boolean;            // 단계 목록에서 '원본'을 고름
  viewRes: number | null;     // 무대에서 보는 결과
  cmp2: number | null;        // 결과끼리 비교
  tool: Tool;
  op: Op | 'keep';           // 그리면 만들어지는 영역: 더하기 · 빼기 · 보호(모든 단계)
  maskView: MaskView;
  cmpMode: CmpMode;
  split: number;
  selR: string | null;
  overview: boolean;          // 모든 단계 영역 보기
  hidden?: string[];          // 무대에서만 숨긴 영역 id (생성에는 그대로 적용)
}

export interface Work {
  id: string;
  title: string;
  bg: { assetId: string | null; url: string; name: string; path: string } | null;  // null = 빈 그림
  size: { w: number; h: number };
  steps: Step[];
  regions: Region[];
  workPresets: string[];      // 작업 전체 규칙
  finish: boolean;            // 마무리 보정
  tpl?: Template;             // 시작할 때 고른 템플릿 (예전 작업은 없음 = 배경 위에 그리기)
  picking?: boolean;
  draft?: boolean;            // 아직 한 번도 저장 안 한 새 작업 (서버에 파일 없음). 저장하거나 생성하면 풀림          // 아직 템플릿을 고르는 중 (새 작업을 막 만든 상태)
  ui: WorkUi;
}

/** 작업 템플릿 id (templates/addons/ 의 파일 하나 = 템플릿 하나. 예: text · scene · char · face · act · wear) */
export type Template = string;

export type Tab =
  | { id: string; type: 'work'; workId: string }
  | { id: string; type: 'asset'; assetId: string }
  | { id: string; type: 'preset'; presetId: string };

export type Panel = 'work' | 'res' | 'pre' | 'set';

/** 끌어다 놓기로 옮기는 것 */
export type DragPayload =
  | { t: 'asset'; assetId: string }
  | { t: 'image'; assetId: string; file: string }
  | { t: 'preset'; presetId: string }
  | { t: 'pfolder'; folderId: string }
  | { t: 'work'; workId: string }           // 닫은 작업 (폴더로 옮기기)
  | { t: 'wfolder'; folderId: string }      // 닫은 작업 폴더
  | { t: 'sample'; key: string };          // 예제 그림 (동작 등)
