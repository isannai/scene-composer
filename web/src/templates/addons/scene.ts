import { defineTemplate } from '../types';

/** 배경 위에 그리기: 배경을 깔고 영역마다 넣을 것을 그려 넣음 (예전 작업과 같은 방식) */
export default defineTemplate({
  id: 'scene', category: 'scene', order: 10, icon: '🎬',
  ko: { name: '배경 위에 그리기', desc: '배경 그림을 깔고 원하는 자리에 그려 넣어요', drop: '배경 그림을 이 카드에 끌어 놓으면 그 배경으로 바로 시작',
    from: '결과 #{k}로 장면 만들기', title: '{title} 장면', what: '배경으로 장면' },
  en: { name: 'Draw on a background', desc: 'Lay down a background and draw into the spots you choose', drop: 'Drop a background image on this card to start with it',
    from: 'Build a scene from result #{k}', title: '{title} scene', what: 'as the background of a new scene' },
  mods: ['bg', 'keeps', 'regions', 'input', 'item'], freedom: 'normal', dropStart: true,
});
