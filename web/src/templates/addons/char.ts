import { defineTemplate } from '../types';

/** 인물 생성: 흰 바탕에 캐릭터 한 명, 세로 그림. 결과로 표정·행동·착용 작업을 열 수 있음 */
export default defineTemplate({
  id: 'char', category: 'char', order: 10, icon: '🧍',
  ko: { name: '생성', desc: '흰 바탕에 캐릭터 한 명을 새로 그려요' },
  en: { name: 'Create', desc: 'Draw one new character on a white background' },
  mods: ['refs', 'next'], freedom: 'free', next: ['face', 'act', 'wear'], size: { w: 1024, h: 1024 },
  line: 'A single character, full body, standing on a plain white background. No other objects.',
});
