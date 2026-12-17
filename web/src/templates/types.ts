// 템플릿 애드온의 모양. 새 템플릿은 addons/ 에 이 모양의 파일 하나를 넣으면 됨 (README.md)
import type { Freedom, Preset, Step, Work } from '../types';

/** 화면 칸(모듈) — 템플릿마다 보일 칸을 고름
 *  bg        원본의 배경(기준 그림) 칸 · 무대에 배경 끌어 놓기
 *  keeps     원본의 "보호 영역" 칸 (어느 단계에서도 그대로 둘 자리)
 *  regions   무대의 영역 도구 · 단계의 마스크 칸
 *  input     단계의 입력 그림 칸
 *  item      넣을 것(대상 하나) + 그 대상의 참고 그림
 *  refs      참고 그림만 (대상 없이 아무 그림이나)
 *  props     소품 (입기·들기 / 달기·얹기)
 *  pose      동작 그림
 *  variants  원본 화면의 "고르기" 칩과 세트 저장 (단계마다 기준 그림에서 따로 시작)
 *  next      결과 아래 "다음" 칸 (이 결과로 다른 템플릿 작업 열기) */
export type Mod = 'bg' | 'keeps' | 'regions' | 'input' | 'item' | 'refs' | 'props' | 'pose' | 'variants' | 'next';

/** 화면 글자 (언어별). {title} {k} 같은 자리는 그때 값으로 바뀜 */
export interface AddonText {
  name: string;                // 카드 이름 (예: 표정)
  desc: string;                // 카드 설명
  drop?: string;               // 카드에 그림을 끌어 놓을 때 안내 (dropStart 가 있을 때)
  from?: string;               // 다른 작업의 "다음" 버튼 (예: 결과 #{k}로 표정 만들기)
  title?: string;              // "다음"으로 열 때 새 작업 이름 (예: {title} 표정)
  what?: string;               // "다음"으로 열 때 알림 (예: 기준 그림으로 표정)
}

/** 표정 · 행동 같은 고르기 칩 하나 = 단계 하나. prompt 는 그림 모델에 보내는 영어 문장 */
export interface Chip { key: string; ko: string; en: string; prompt: string }

/** 카드의 체크 상자 (예: 사람 없이) */
export interface AddonOption { key: string; default: boolean; ko: { label: string; tip?: string }; en: { label: string; tip?: string } }

/** 템플릿을 고를 때 애드온이 쓸 수 있는 것 */
export interface ApplyCtx {
  opts: Record<string, boolean>;
  /** 프리셋이 없으면 만들고 id 를 돌려줌 (folder = 프리셋 폴더 id, 없으면 맨 위) */
  ensurePreset: (p: Omit<Preset, 'folder'> & { folder?: string }) => string;
  lang: 'ko' | 'en';
}

export interface TemplateAddon {
  id: string;                  // 작업 파일에 저장되는 이름. 한 번 정하면 바꾸지 말 것
  category: string;            // categories.ts 의 id (없는 id 면 "기타")
  order: number;               // 같은 분류 안에서 카드 순서 (작을수록 앞)
  icon: string;
  ko: AddonText; en: AddonText;
  mods: Mod[];                 // 보일 칸
  freedom: Freedom;            // 첫 단계의 AI 자유도
  line?: string;               // 프롬프트 끝에 늘 붙는 영어 문장
  shared?: boolean;            // 영역을 모든 단계가 같이 씀 (표정: 얼굴 영역 한 번)
  next?: string[];             // 결과 아래 "다음" 칸에 나올 템플릿 id
  size?: { w: number; h: number };   // 처음 그림 크기
  keepSize?: boolean;                // 기준 그림 · 배경을 넣어도 size 를 그대로 둠 (행동: 가로로 긴 시트를 넣어도 전신이 안 잘리게 정사각)
  dropStart?: boolean;         // 카드에 그림을 끌어 놓으면 그 그림을 배경 · 기준 그림으로 바로 시작
  chips?: Chip[];              // variants 칸의 고르기 칩
  options?: AddonOption[];     // 카드의 체크 상자
  /** 고른 순간 추가 설정 (예: 프리셋 켜기). w 를 고치면 됨 */
  onApply?: (w: Work, ctx: ApplyCtx) => void;
  /** 프롬프트에 붙일 문장 (line 앞에 붙음). imgNo(j) = 단계의 j번째 소품 그림이 몇 번째 그림인지 (없으면 0) */
  lines?: (w: Work, s: Step, imgNo: (j: number) => number) => string[];
}

/** 애드온 파일에서 쓰는 도우미: 타입 검사만 해 줌 */
export const defineTemplate = (a: TemplateAddon) => a;
