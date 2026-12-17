// 작업(단계·영역·프롬프트) 계산 도우미. 화면 상태를 바꾸지 않는 순수 함수만.
import type { Extra, Freedom, GenInfo, Preset, Region, Step, Use, UseGroup, Work } from '../types';
import { tracePath, unionBox } from './geom';
import { tr } from '../i18n';
import { isVariant, SHARED, sharedRegions, tplLines } from '../templates';
import L from '../i18n/lib';

let seq = 0;
export const uid = (p: string) => `${p}${Date.now().toString(36)}${(++seq).toString(36)}`;

export const MODEL = 'FLUX.2 klein 4B (sd.cpp)';
// 이름 글자는 읽을 때마다 화면 언어로 (getter). 이름 METHOD_KO · USES[].ko 는 예전 그대로 둠
export const METHOD_KO: Record<Step['method'], string> = {
  get mask() { return tr(L, 'method.mask'); }, get crop() { return tr(L, 'method.crop'); }, get paste() { return tr(L, 'method.paste'); },
};
// 노드가 flux 모델이라 1024x1024 가 기본 (생성 엔진은 늘 1024x1024 로 그리고 작업 크기에 맞춤)
export const SIZES = [
  { w: 1024, h: 1024, get n() { return tr(L, 'size.square'); } },
  { w: 1248, h: 832, get n() { return tr(L, 'size.landscape'); } },
  { w: 832, h: 1248, get n() { return tr(L, 'size.portrait'); } },
];

export function makeStep(): Step {
  return { id: uid('s'), item: null, refs: [], extras: [], presets: [], usePre: true, prompt: '', method: 'mask', count: 8,
    seedMode: 'rand', seed: null, results: [], pick: null, status: 'idle', progress: 0, stale: false };
}

export const regsOf = (w: Work, s: Step) => w.regions.filter(r => r.step === s.id || (r.step === SHARED && sharedRegions(w)));
export const addsOf = (w: Work, s: Step) => regsOf(w, s).filter(r => r.op === 'add');
export const cutsOf = (w: Work, s: Step) => regsOf(w, s).filter(r => r.op === 'cut');
export const keepsOf = (w: Work) => w.regions.filter(r => r.step === '*');
export const hasMask = (w: Work, s: Step) => addsOf(w, s).length > 0;
/** 노드에 마스크를 보내는지: 더하기 영역이 있고 「마스크 같이 보내기」가 켜짐 */
export const sendsMask = (w: Work, s: Step, i: number) => !isT2I(w, i) && hasMask(w, s) && !s.noMask;
/** 마스크 없이 보낼 때 보호 영역을 서버가 원본으로 되돌리는지 */
export const sendsKeep = (w: Work, s: Step, i: number) => !isT2I(w, i) && !sendsMask(w, s, i) && keepsOf(w).length > 0;
export const isT2I = (w: Work, i: number) => !w.bg && (i === 0 || isVariant(w));
/** 참고 그림 첫 번호 (입력 그림이 없으면 그림 1부터) */
export const r0 = (w: Work, i: number) => (isT2I(w, i) ? 1 : 2);

// ---------- 소품 · 동작 · 그림체 ----------
const use = (u: Use, icon: string, g: UseGroup) => ({ get ko() { return tr(L, `use.${u}`); }, icon, g });
export const USES: Record<Use, { readonly ko: string; icon: string; g: UseGroup }> = {
  wear: use('wear', '👕', 'prop'), hold: use('hold', '✋', 'prop'),
  on: use('on', '🔗', 'prop'), top: use('top', '⬇', 'prop'),
  pose: use('pose', '🤸', 'pose'), style: use('style', '🎨', 'style'),
};
export const isPerson = (s: Step) => s.item?.kind === 'character';
export const propUses = (s: Step): Use[] => (isPerson(s) ? ['wear', 'hold'] : ['on', 'top']);
export const poseName = (s: Step) => tr(L, isPerson(s) ? 'pose.person' : 'pose.thing');
const GRP: Record<UseGroup, number> = { prop: 0, pose: 1, style: 2 };
/** 보내는 순서: 참고 그림 → 소품 → 동작 → 그림체 */
export const exOrder = (s: Step) => s.extras.map((_, j) => j).sort((a, b) => GRP[USES[s.extras[a].use].g] - GRP[USES[s.extras[b].use].g] || a - b);
export function exNo(w: Work, i: number, j: number) {
  const s = w.steps[i]; if (!s.extras[j].url) return 0;
  const o = exOrder(s).filter(q => s.extras[q].url);
  return r0(w, i) + s.refs.length + o.indexOf(j);
}
/** '로/으로': 받침이 있고 ㄹ 받침이 아니면 '으로' */
export const ro = (word: string) => { const c = word.charCodeAt(word.length - 1), j = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0; return word + (j && j !== 8 ? '으로' : '로'); };
export const josa = (word: string, a: string, b: string) => { const c = word.charCodeAt(word.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b; };
/** 이름을 누르면 프롬프트에 넣는 문장 (자동으로 넣지 않음) */
export function exSentence(w: Work, i: number, x: Extra, j: number) {
  const s = w.steps[i], n = exNo(w, i, j), g = n ? `(그림 ${n})` : '', me = s.refs.length ? `그림 ${r0(w, i)}` : s.item?.name || '';
  const nm = x.name + g;
  switch (x.use) {
    case 'wear': return `${nm}${josa(x.name, '을', '를')} 입음`;
    case 'hold': return `${nm}${josa(x.name, '을', '를')} 손에 듦`;
    case 'on': return `${nm}${josa(x.name, '이', '가')} 달려 있음`;
    case 'top': return `${nm}${josa(x.name, '이', '가')} 위에 얹혀 있음`;
    case 'pose': return isPerson(s) ? `${n ? '그림 ' + n : x.name}의 자세를 따라 함. 얼굴·머리·옷은 ${me}를 따름 (그림 ${n || '?'}의 사람은 그리지 않음)` : `${n ? '그림 ' + n : x.name}의 모양을 따름. 생김새·색은 ${me}를 따름`;
    case 'style': return n ? `그림체·색감은 그림 ${n}처럼` : `그림체는 ${x.name}처럼`;
  }
}

// ---------- AI 자유도 ----------
/** 단계마다 하나 고름. strength = 바꾸는 정도(0~1), guidance = 프롬프트를 따르는 정도, line = 프롬프트 끝에 붙는 문장 */
export const FREEDOM: Record<Freedom, { strength: number; guidance: number; line: string }> = {
  strict: { strength: 0.6, guidance: 5, line: 'Change only what is described. Keep the composition, people, objects and colors that are not mentioned exactly as they are.' },
  normal: { strength: 0.85, guidance: 3.5, line: '' },
  free: { strength: 1, guidance: 2, line: 'Feel free to add fitting details, props and lighting that suit the mood.' },
};
export const freedomOf = (s: Step): Freedom => s.freedom || 'normal';

// ---------- 프롬프트 ----------
/** 이 단계에 붙는 프리셋: 원본의 작업 프리셋 중 이 단계에서 끄지 않은 것 */
export const stepPresets = (w: Work, s: Step) => w.workPresets.filter(id => !s.presetsOff?.includes(id));
export function fullPrompt(w: Work, s: Step, presets: Preset[]) {
  const texts = (s.usePre ? stepPresets(w, s) : []).map(id => presets.find(p => p.id === id)?.text).filter(Boolean) as string[];
  const i = w.steps.findIndex(x => x.id === s.id);
  const own = s.prompt.trim(), lead = i < 0 ? [own] : insertsItem(w, s, hasMask(w, s)) && !isT2I(w, i) ? [insertLine(w, i, s), own] : [own || itemLine(w, i, s)];
  return [...lead, ...tplLines(w, s, j => (i < 0 ? 0 : exNo(w, i, j))), ...texts, FREEDOM[freedomOf(s)].line].filter(Boolean).join('\n');
}

/** 칠한 자리에 「넣을 것」을 새로 넣는 단계인지 (표정 · 행동 · 착용은 원래 모습을 고치는 것이라 아님).
 *  이때는 원본을 칠하지 않고 보내고, 위치는 문장으로 알림. 모델은 마스크를 못 보고, 흰 칸을 칠해 보내면
 *  그 칸을 사람으로 꽉 채워 거인이 됨 (2026-12-17 시험). strength 는 1 (원래 있던 것이 비쳐 보이지 않게) */
export const insertsItem = (w: Work, s: Step, mask: boolean) => mask && !!s.item && !isVariant(w);

/** 마스크(더하기 영역 전체)가 화면 어디쯤인지 글로. 모델이 마스크를 못 보므로 자리를 글로 알려야 함 */
function whereLine(w: Work, s: Step) {
  const rs = addsOf(w, s); if (!rs.length) return '';
  const x0 = Math.min(...rs.map(r => r.x)), x1 = Math.max(...rs.map(r => r.x + r.w)), y1 = Math.max(...rs.map(r => r.y + r.h));
  const cx = (x0 + x1) / 2;
  const side = cx < 0.36 ? 'on the left side' : cx > 0.64 ? 'on the right side' : 'in the middle';
  const depth = y1 > 0.93 ? ', close to the viewer' : y1 < 0.72 ? ', far back' : '';
  return `${side} of image 1${depth}`;
}

/** 배경에 넣을 것을 넣는 단계의 앞 문장. 사용자가 쓴 프롬프트(위치 · 행동)는 이 뒤에 붙음 */
function insertLine(w: Work, i: number, s: Step) {
  const ref = s.refs.length ? ` from image ${r0(w, i)}` : '', where = whereLine(w, s);
  if (isPerson(s)) return `Put the person${ref} into the scene in image 1, standing on the floor ${where}, doing something natural for the place. `
    + `They are an ordinary adult of about 170 cm, not taller: compare their height with the shelves, doors and furniture around them, with correct perspective for where they stand, and cast a soft shadow on the floor. `
    + (ref ? `Keep the same face, hair and clothes as image ${r0(w, i)}. ` : '') + `Keep the rest of image 1 unchanged and match its lighting and camera angle.`;
  return `Put the ${s.item!.name}${ref} into the scene in image 1, ${where}, with a realistic size compared with the objects around it, correct perspective and a soft shadow. `
    + `Keep the rest of image 1 unchanged and match its lighting and camera angle.`;
}

/** 프롬프트를 비우고 넣을 것만 고른 단계: AI 에게 보낼 기본 문장 (비우면 AI 가 아무것도 안 그림. 2026-12-16 시험) */
function itemLine(w: Work, i: number, s: Step) {
  if (!s.item || isVariant(w)) return '';   // 표정 · 행동 · 착용은 템플릿 문장이 대신함
  const who = (isPerson(s) ? 'the person' : 'the ' + s.item.name) + (s.refs.length ? ` from image ${r0(w, i)}` : '');
  if (isT2I(w, i)) return `Draw ${who}.`;
  return hasMask(w, s) ? `Draw ${who} in the white area of the mask on image 1. Match lighting, scale and camera angle to image 1.`
    : `Add ${who} to image 1. Match lighting, scale and camera angle to image 1.`;
}

/** 그림 번호 목록 (보내는 순서 그대로) */
export function numberedInputs(w: Work, i: number): string[] {
  const s = w.steps[i], out: string[] = [];
  if (!isT2I(w, i)) out.push(tr(L, 'input.input', { label: inputLabel(w, i) }));
  s.refs.forEach((r, j) => out.push(tr(L, 'input.ref', { n: j + r0(w, i), name: s.item?.name || '', path: r.path })));
  exOrder(s).forEach(j => { const x = s.extras[j], n = exNo(w, i, j); if (n) out.push(tr(L, 'input.extra', { n, name: x.name, use: USES[x.use].g === 'pose' ? poseName(s) : USES[x.use].ko, path: x.path })); });
  return out;
}
function inputLabel(w: Work, i: number) {
  if (i === 0 || isVariant(w)) return w.bg ? tr(L, 'input.original', { path: w.bg.path }) : tr(L, 'input.blank');
  const p = w.steps[i - 1], r = p.pick != null ? p.results[p.pick] : null;
  return tr(L, 'input.prev', { i, k: (p.pick ?? 0) + 1, where: r?.saved ? r.saved.path : tr(L, 'input.unsaved', { seed: r?.seed ?? '?' }) });
}

/** i단계의 입력 그림 주소 (null = 아직 앞 단계 결과를 안 고름 / 빈 그림) */
export function inputUrl(w: Work, i: number): string | null | undefined {
  if (i === 0 || isVariant(w)) return w.bg ? w.bg.url : null;   // 표정·행동·착용은 단계마다 기준 그림에서
  const p = w.steps[i - 1]; return p.pick != null ? p.results[p.pick]?.url : undefined;
}

/** 흑백 마스크: 흰 곳 = 바뀜. 더하기 − (빼기 + 보호 영역) */
/** 보호 영역만 흰색 (서버가 결과의 그 자리를 원본으로 되돌림) */
export function keepCanvas(w: Work): HTMLCanvasElement {
  const { w: W, h: H } = w.size, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; keepsOf(w).forEach(r => { g.beginPath(); tracePath(g, r, W, H); g.fill(); });
  return c;
}

export function maskCanvas(w: Work, s: Step): HTMLCanvasElement {
  const { w: W, h: H } = w.size, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; addsOf(w, s).forEach(r => { g.beginPath(); tracePath(g, r, W, H); g.fill(); });
  g.fillStyle = '#000'; [...cutsOf(w, s), ...keepsOf(w)].forEach(r => { g.beginPath(); tracePath(g, r, W, H); g.fill(); });
  return c;
}

/** 생성 기록 (asset.json 에 저장). 이름표 글자는 만들 때의 화면 언어로 저장됨 */
export function genInfo(w: Work, i: number, k: number, presets: Preset[]): GenInfo {
  const s = w.steps[i], r = s.results[k], t2i = isT2I(w, i);
  const now = new Date(), pad = (n: number) => String(n).padStart(2, '0');
  return {
    work: tr(L, 'gen.work', { title: w.title, i: i + 1 }), model: MODEL, seed: r.seed, steps: 4, size: s.genSize && !sendsMask(w, s, i) && !sendsKeep(w, s, i) ? s.genSize.replace('x', '×') : `${w.size.w}×${w.size.h}`,
    method: t2i ? tr(L, 'gen.t2i') : sendsMask(w, s, i) ? tr(L, 'method.mask') : tr(L, 'gen.whole'),
    inputs: numberedInputs(w, i),
    mask: hasMask(w, s) && !t2i ? tr(L, 'gen.mask', { add: addsOf(w, s).length, cut: cutsOf(w, s).length + keepsOf(w).length }) : tr(L, 'gen.noMask'),
    presets: (s.usePre ? stepPresets(w, s) : []).map(id => presets.find(p => p.id === id)?.name || id),
    prompt: fullPrompt(w, s, presets), node: r.node,
    freedom: (f => tr(L, 'gen.freedom', { name: tr(L, `freedom.${f}`), strength: FREEDOM[f].strength, guidance: FREEDOM[f].guidance }))(freedomOf(s)),
    when: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

export function stepTitle(s: Step) { return s.variant ? s.variant : s.item ? s.item.name : s.prompt.trim() ? s.prompt.trim().split('\n')[0].slice(0, 14) : tr(L, 'step.empty'); }

export function regionLabel(w: Work, r: Region) {
  if (r.memo) return r.memo;
  const same = w.regions.filter(x => x.step === r.step && x.op === r.op);
  return tr(L, r.step === '*' ? 'region.keep' : r.op === 'add' ? 'region.add' : 'region.cut', { n: same.indexOf(r) + 1 });
}

export const addBoxOf = (w: Work, s: Step) => unionBox(addsOf(w, s));

/** 단계가 중간인지 최종인지. 직접 고르지 않았으면 마지막 단계만 최종 */
export const stepRole = (w: Work, i: number): 'mid' | 'final' => w.steps[i]?.role ?? (i === w.steps.length - 1 ? 'final' : 'mid');
/** 파일 이름에 못 쓰는 글자 · 공백 빼기 */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '').trim() || 'scene';
