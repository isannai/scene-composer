// lib 도우미 글자: lib/work.ts (단계·영역 이름, 생성 기록 genInfo), lib/images.ts
// 이 파일은 lib/work.ts 를 가져오지 않음 (work.ts 가 이 파일을 가져옴 — 서로 가져오기 방지)
import { defineNS } from './index';

export default defineNS({
  ko: {
    // 넣는 방법 · 그림 크기
    'method.mask': '마스크 같이 보내기',
    'method.crop': '영역만 잘라 보내기',
    'method.paste': '전체 그린 뒤 오려 붙이기',
    'size.landscape': '가로', 'size.portrait': '세로', 'size.square': '정사각',
    // 소품 · 동작 · 그림체 쓰임새
    'use.wear': '입고', 'use.hold': '들고', 'use.on': '달고', 'use.top': '얹고', 'use.pose': '동작', 'use.style': '그림체',
    'pose.person': '동작', 'pose.thing': '모양',
    // 단계 · 영역 이름
    'step.empty': '빈 단계',
    'region.add': v => `더하기 ${v.n}`,
    'region.cut': v => `빼기 ${v.n}`,
    'region.keep': v => `보호 ${v.n}`,
    // 그림 번호 목록 (생성 기록)
    'input.input': v => `그림 1 · 입력 · ${v.label}`,
    'input.ref': v => `그림 ${v.n} · ${v.name} (${v.path})`,
    'input.extra': v => `그림 ${v.n} · ${v.name} (${v.use}) · ${v.path}`,
    'input.original': v => `원본 (${v.path})`,
    'input.blank': '빈 그림',
    'input.prev': v => `${v.i}단계 결과 #${v.k} (${v.where})`,
    'input.unsaved': v => `(저장 안 한 중간 결과 · 시드 ${v.seed})`,
    // 생성 기록 (asset.json 에 저장됨)
    'gen.work': v => `${v.title} · ${v.i}단계`,
    'gen.t2i': '글로 생성',
    'gen.whole': '그림 전체 다시 그림',
    'gen.mask': v => `더하기 ${v.add} · 빼기 ${v.cut}`,
    'gen.noMask': '없음',
    'gen.freedom': v => `${v.name} · 바꾸는 정도 ${v.strength} · 프롬프트 따르는 정도 ${v.guidance}`,
    'freedom.strict': '엄격',
    'freedom.normal': '보통',
    'freedom.free': '자유',
    // lib/images.ts
    'img.loadFail': v => `그림을 못 읽음: ${v.url}`,
    'img.blank': v => `빈 그림 · ${v.w}×${v.h}`,
  },
  en: {
    'method.mask': 'Send with mask',
    'method.crop': 'Send cropped region only',
    'method.paste': 'Generate full, then paste region',
    'size.landscape': 'Landscape', 'size.portrait': 'Portrait', 'size.square': 'Square',
    'use.wear': 'Wearing', 'use.hold': 'Holding', 'use.on': 'Attached', 'use.top': 'On top', 'use.pose': 'Pose', 'use.style': 'Style',
    'pose.person': 'Pose', 'pose.thing': 'Shape',
    'step.empty': 'Empty step',
    'region.add': v => `Add ${v.n}`,
    'region.cut': v => `Cut ${v.n}`,
    'region.keep': v => `Protected ${v.n}`,
    'input.input': v => `Image 1 · input · ${v.label}`,
    'input.ref': v => `Image ${v.n} · ${v.name} (${v.path})`,
    'input.extra': v => `Image ${v.n} · ${v.name} (${v.use}) · ${v.path}`,
    'input.original': v => `Original (${v.path})`,
    'input.blank': 'Blank canvas',
    'input.prev': v => `Step ${v.i} result #${v.k} (${v.where})`,
    'input.unsaved': v => `(unsaved intermediate result · seed ${v.seed})`,
    'gen.work': v => `${v.title} · step ${v.i}`,
    'gen.t2i': 'Text to image',
    'gen.whole': 'Redraw whole image',
    'gen.mask': v => `add ${v.add} · cut ${v.cut}`,
    'gen.noMask': 'None',
    'gen.freedom': v => `${v.name} · strength ${v.strength} · guidance ${v.guidance}`,
    'freedom.strict': 'Strict',
    'freedom.normal': 'Normal',
    'freedom.free': 'Free',
    'img.loadFail': v => `Could not load image: ${v.url}`,
    'img.blank': v => `Blank canvas · ${v.w}×${v.h}`,
  },
});
