import { defineTemplate } from '../types';

/** 표정: 기준 그림 하나로 표정 여러 개. 얼굴 영역을 한 번 그리면 모든 표정 단계가 같이 씀 */
export default defineTemplate({
  id: 'face', category: 'char', order: 20, icon: '😐',
  ko: { name: '표정', desc: '캐릭터 그림 하나로 표정 여러 개', drop: '캐릭터 그림을 이 카드에 끌어 놓으면 바로 시작',
    from: '결과 #{k}로 표정 만들기', title: '{title} 표정', what: '기준 그림으로 표정' },
  en: { name: 'Expressions', desc: 'Many expressions from one character image', drop: 'Drop a character image on this card to start with it',
    from: 'Expressions from result #{k}', title: '{title} expressions', what: 'as the base of new expressions' },
  mods: ['bg', 'regions', 'input', 'variants'], freedom: 'strict', shared: true, dropStart: true,
  line: 'Change only the facial expression. Keep the same person, face shape, hairstyle, clothes and background.',
  chips: [
    { key: 'smile', ko: '미소', en: 'Smile', prompt: 'Smiling warmly, eyes slightly narrowed.' },
    { key: 'laugh', ko: '웃음', en: 'Laugh', prompt: 'Laughing with the mouth open.' },
    { key: 'angry', ko: '화남', en: 'Angry', prompt: 'Angry, furrowed brows, clenched jaw.' },
    { key: 'sad', ko: '슬픔', en: 'Sad', prompt: 'Sad, teary eyes, mouth turned down.' },
    { key: 'surprised', ko: '놀람', en: 'Surprised', prompt: 'Surprised, wide eyes, mouth slightly open.' },
    { key: 'scared', ko: '겁먹음', en: 'Scared', prompt: 'Scared, wide trembling eyes, tense face.' },
    { key: 'flustered', ko: '당황', en: 'Flustered', prompt: 'Flustered, awkward smile, eyes looking aside.' },
    { key: 'shy', ko: '부끄러움', en: 'Shy', prompt: 'Embarrassed, blushing cheeks, looking away.' },
    { key: 'serious', ko: '진지함', en: 'Serious', prompt: 'Serious, determined look, lips pressed together.' },
    { key: 'neutral', ko: '무표정', en: 'Neutral', prompt: 'Neutral, expressionless face.' },
  ],
});
