// 템플릿 고르기 화면의 분류. 순서대로 나옴. 애드온의 category 가 여기 없으면 "기타"로 감
export interface Category { id: string; ko: string; en: string }
export const CATEGORIES: Category[] = [
  { id: 'new', ko: '새로 그리기', en: 'Draw from scratch' },
  { id: 'scene', ko: '장면 만들기', en: 'Build a scene' },
  { id: 'char', ko: '인물', en: 'Character' },
];
export const OTHER: Category = { id: 'other', ko: '기타', en: 'Other' };
