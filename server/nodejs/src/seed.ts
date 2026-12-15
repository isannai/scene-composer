// 처음 실행할 때 쓰는 기본 정보. 대상 폴더에 asset.json 이 있으면 그쪽이 우선.
import type { GenInfo, Kind, PFolder, Preset } from './types.ts';

/** 소스 폴더 규칙: 하위 폴더 하나 = 대상 하나 */
export const SOURCES: { dir: string; kind: Kind }[] = [
  { dir: 'places', kind: 'background' },
  { dir: 'characters', kind: 'character' },
  { dir: 'props', kind: 'object' },
];

interface Meta { name: string; tags?: string[]; phrase?: string; cover?: number; memos?: Record<string, string>; gens?: Record<string, GenInfo> }

export const META: Record<string, Meta> = {
  'convenience-store': {
    name: '편의점', tags: ['1화', '실내', '새벽'],
    phrase: 'Korean convenience store, counter right beside the glass door, big enough for about 30 adults, ceiling 3 m',
    memos: { '04hour.jpg': '새벽 4시 편의점 · P2 계산대 장면 배경', 'p2-1-ref.jpg': 'P2-1 계산대 시안. 환이 엎드린 구도' },
    gens: {
      'p2-1-ref.jpg': {
        work: 'P2-1 편의점 계산대 · 1단계', model: 'FLUX.2 klein 4B (sd.cpp)', seed: 51377, steps: 4, size: '1248×832', method: '마스크 같이 보내기',
        inputs: ['그림 1 · 입력 · 원본 (places/convenience-store/04hour.jpg)', '그림 2 · 환 (characters/hwan/face-ref.jpg)'],
        mask: '더하기 1 · 빼기 2', presets: ['글자 금지'],
        prompt: '그림 2의 남자가 계산대에 엎드려 팔에 뺨을 댐. 조명과 카메라 각도는 그림 1에 맞춤\nNo text, no logo, no watermark, no speech bubbles.',
        node: 'node-7f', when: '2026-12-09 22:41',
      },
    },
  },
  'jaetgol-village': { name: '잿골 마을', tags: ['1화', '실외', '전경'], phrase: 'small frontier mining village, fantasy kingdom inspired by traditional Korea' },
  'jaetgol-forge': { name: '대장간', tags: ['1화'] },
  'sea-hut': { name: '세아의 오두막', tags: ['1화'], cover: 1 },
  'quarry-dungeon': { name: '채석장 던전', tags: ['1화', '던전'], cover: 1 },
  embergrid: { name: '엠버그리드', tags: ['현실', '운영진'] },
  'hwan-room-s1': { name: '도윤 원룸', tags: ['현실', '실내'] },
  hwan: { name: '환', tags: ['주인공', '1화'], phrase: 'short messy black hair, sharp narrow dark eyes, long narrow face, sharp jawline', memos: { 'face-ref.jpg': '얼굴 참고 · 정면' } },
  lucia: { name: '루치아', tags: ['동료'] },
  lina: { name: '리나', tags: ['동료'] },
  jin: { name: '진', tags: ['동료'] },
  cheolho: { name: '강철호', tags: ['동료'] },
  maya: { name: '마야', tags: ['동료'] },
};

/** 그림 없는 오브젝트 (글로만 넣음) */
export const TEXT_OBJECTS = [
  { id: 'phone', name: '휴대폰', phrase: 'smartphone lying face up, screen lit and blank', tags: ['1화', '현실'] },
  { id: 'vest', name: '편의점 조끼', phrase: 'green convenience store staff vest', tags: ['1화', '옷'] },
  { id: 'cupnoodle', name: '컵라면', phrase: 'cup noodle', tags: ['1화'] },
  { id: 'lamp', name: '유리 갓 등불', phrase: 'glass-chimney hurricane lamp (not a genie lamp)', tags: ['던전'] },
];

/** 프리셋 기본값 — data/presets.json 이 없을 때만 씀 */
export const DEFAULT_PFOLDERS: PFolder[] = [
  { id: 'f-style', name: '그림체', parent: null },
  { id: 'f-rule', name: '규칙', parent: null },
  { id: 'f-ep1', name: '1화', parent: 'f-style' },
];
export const DEFAULT_PRESETS: Preset[] = [
  { id: 'webtoon', folder: 'f-style', kind: '그림체', name: '웹툰', text: 'Korean webtoon style, clean line art, soft cel shading.' },
  { id: 'ep1', folder: 'f-ep1', kind: '그림체', name: '1화 색감', text: 'Muted night colors, cold fluorescent light, slight blue tint.' },
  { id: 'face', folder: 'f-rule', kind: '규칙', name: '얼굴 유지', text: 'Keep the face and hairstyle identical to the reference images.' },
  { id: 'notext', folder: 'f-rule', kind: '규칙', name: '글자 금지', text: 'No text, no logo, no watermark, no speech bubbles.' },
  { id: 'hand', folder: 'f-rule', kind: '규칙', name: '손 정확히', text: 'Correct hands with five fingers, natural pose.' },
  { id: 'hq', folder: null, kind: '품질', name: '고화질', text: 'High detail, sharp focus.' },
];
