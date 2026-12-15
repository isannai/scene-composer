import { defineTemplate } from '../types';

/** 착용: 같은 캐릭터에 옷을 입히거나 물건을 들림. 입힐 것 하나 = 단계 하나 */
export default defineTemplate({
  id: 'wear', category: 'char', order: 40, icon: '👕',
  ko: { name: '착용', desc: '같은 캐릭터에 옷을 입히거나 물건을 들려요', drop: '캐릭터 그림을 이 카드에 끌어 놓으면 바로 시작',
    from: '결과 #{k}로 착용 만들기', title: '{title} 착용', what: '기준 그림으로 착용' },
  en: { name: 'Outfits', desc: 'Dress the same character or put items in their hands', drop: 'Drop a character image on this card to start with it',
    from: 'Outfits from result #{k}', title: '{title} outfits', what: 'as the base of new outfits' },
  mods: ['bg', 'regions', 'input', 'props', 'variants'], freedom: 'strict', dropStart: true,
  line: 'Keep the same person, face, pose and background. Change only what is worn or held as described.',
  lines: (_w, s, imgNo) => s.extras.flatMap((x, j) => {
    if (x.use !== 'wear' && x.use !== 'hold') return [];
    const n = imgNo(j), what = n ? `the ${x.name} shown in image ${n}` : `a ${x.name}`;
    return [x.use === 'wear' ? `The person is wearing ${what}.` : `The person is holding ${what}.`];
  }),
});
