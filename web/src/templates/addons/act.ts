import { defineTemplate } from '../types';

/** 행동: 기준 그림 하나로 자세·동작 여러 개. 흰 바탕에 몸 전체를 다시 그림. 동작 그림을 넣으면 그 자세를 따라 함 */
export default defineTemplate({
  id: 'act', category: 'char', order: 30, icon: '🤸',
  ko: { name: '행동', desc: '캐릭터 그림 하나로 자세·동작 여러 개', drop: '캐릭터 그림을 이 카드에 끌어 놓으면 바로 시작',
    from: '결과 #{k}로 행동 만들기', title: '{title} 행동', what: '기준 그림으로 행동' },
  en: { name: 'Actions', desc: 'Many poses and actions from one character image', drop: 'Drop a character image on this card to start with it',
    from: 'Actions from result #{k}', title: '{title} actions', what: 'as the base of new actions' },
  mods: ['bg', 'input', 'pose', 'variants'], freedom: 'normal', dropStart: true,
  size: { w: 1024, h: 1024 }, keepSize: true,   // 흰 바탕 전신 한 명: 기준 그림이 가로로 긴 시트여도 정사각으로 그려야 머리 · 발이 안 잘림
  line: 'The same person with the same face, hairstyle and clothes as image 1, on a plain white background. Change only the pose.',   // 동작 그림은 보낼 때 회색 실루엣으로 바뀜 (store generate)
  lines: (_w, s, imgNo) => s.extras.flatMap((x, j) => { const n = imgNo(j); return x.use === 'pose' && n ? [`Image ${n} is a grey silhouette used only as a pose reference. Take just the body pose from it: where the arms, legs, head and any held object are. Do not copy anything else from image ${n} (its body, skin, joints, material, face, hair or clothes). Draw only one person, the person from image 1, with their own face, hair, body and clothes.`] : []; }),
  chips: [
    { key: 'stand', ko: '서기', en: 'Stand', prompt: 'Standing straight, arms relaxed at the sides.' },
    { key: 'walk', ko: '걷기', en: 'Walk', prompt: 'Walking forward, mid-stride.' },
    { key: 'run', ko: '달리기', en: 'Run', prompt: 'Running, leaning forward, arms swinging.' },
    { key: 'sit', ko: '앉기', en: 'Sit', prompt: 'Sitting on a chair, hands on the knees.' },
    { key: 'crouch', ko: '쪼그려 앉기', en: 'Crouch', prompt: 'Crouching down low.' },
    { key: 'reach', ko: '손 뻗기', en: 'Reach', prompt: 'Reaching one hand forward.' },
    { key: 'cross', ko: '팔짱', en: 'Arms crossed', prompt: 'Standing with arms crossed.' },
    { key: 'point', ko: '가리키기', en: 'Point', prompt: 'Pointing forward with one hand.' },
    { key: 'leanrest', ko: '엎드리기', en: 'Rest head', prompt: 'Leaning forward, resting the head on folded arms.' },
    { key: 'fight', ko: '싸움 자세', en: 'Fighting stance', prompt: 'Fighting stance, fists raised.' },
  ],
});
