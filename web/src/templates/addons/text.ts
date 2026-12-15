import { defineTemplate } from '../types';

/** 글로 그리기: 참고 그림 + 프롬프트만. "사람 없이"를 켜면 사람 없음 프리셋으로 시작 (배경 만들기). 기본은 꺼짐 */
export default defineTemplate({
  id: 'text', category: 'new', order: 10, icon: '✏',
  ko: { name: '글로 그리기', desc: '참고 그림과 설명만으로 AI가 처음부터 그려요' },
  en: { name: 'Draw from text', desc: 'The AI draws from scratch using references and a description' },
  mods: ['refs', 'next'], freedom: 'free', next: ['scene'],
  options: [{ key: 'noPeople', default: false,
    ko: { label: '사람 없이 (배경용)', tip: '"사람 없음" 프리셋을 켜고 시작합니다. 배경을 만들 때 씁니다. 나중에 원본에서 뺄 수 있음' },
    en: { label: 'No people (for backgrounds)', tip: 'Starts with the "No people" preset on. Use it for making backgrounds. You can remove it in the origin view' } }],
  onApply: (w, c) => {
    if (!c.opts.noPeople) return;
    const id = c.ensurePreset({ id: 'nopeople', folder: 'f-rule', kind: '규칙', name: c.lang === 'en' ? 'No people' : '사람 없음', text: 'No people, no characters. Empty scene only.' });
    w.workPresets = [id];
  },
});
