// 작업 템플릿 등록소: addons/ 폴더의 파일을 모두 읽어 템플릿으로 등록함 (파일을 넣고 빼면 끝)
import type { Step, Work } from '../types';
import { getLang } from '../i18n';
import { CATEGORIES, OTHER, type Category } from './categories';
import type { Mod, TemplateAddon, AddonText } from './types';
export type { Mod, Chip, TemplateAddon, AddonText, AddonOption, ApplyCtx } from './types';

const files = import.meta.glob<{ default: TemplateAddon }>('./addons/*.ts', { eager: true });
/** 등록된 템플릿 (id → 애드온) */
export const ADDONS: Record<string, TemplateAddon> = {};
for (const [path, m] of Object.entries(files)) {
  const a = m.default;
  if (!a?.id) { console.warn(`[templates] ${path}: export default 가 없거나 id 가 없음. 건너뜀`); continue; }
  if (ADDONS[a.id]) console.warn(`[templates] ${path}: id "${a.id}" 가 겹침. 나중 파일로 덮어씀`);
  ADDONS[a.id] = a;
}

/** 분류별 템플릿 (분류 순서 → 카드 순서) */
export function addonGroups(): { cat: Category; list: TemplateAddon[] }[] {
  const all = Object.values(ADDONS), known = new Set(CATEGORIES.map(c => c.id));
  const groups = [...CATEGORIES, OTHER].map(cat => ({ cat, list: all.filter(a => cat === OTHER ? !known.has(a.category) : a.category === cat.id).sort((x, y) => x.order - y.order) }));
  return groups.filter(g => g.list.length);
}
export const addonOf = (w: Work | { tpl?: string }) => (w.tpl ? ADDONS[w.tpl] : undefined);
/** 지금 언어의 글자 ({이름} 자리 채움) */
export function atext(a: TemplateAddon | undefined, key: keyof AddonText, vars: Record<string, string | number> = {}): string {
  const s = a ? (a[getLang() === 'en' ? 'en' : 'ko'][key] ?? a.ko[key]) : undefined;
  return (s || '').replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
export const catName = (c: Category) => (getLang() === 'en' ? c.en : c.ko);

/** 예전 작업(템플릿 기록 없음)이나 없어진 템플릿은 지금까지처럼 전부 보임 */
const LEGACY: Mod[] = ['bg', 'keeps', 'regions', 'input', 'item', 'props', 'pose'];
export const shows = (w: Work, m: Mod) => (addonOf(w)?.mods ?? LEGACY).includes(m);
/** 고르기 칩 작업: 단계마다 기준 그림(원본)에서 따로 시작 */
export const isVariant = (w: Work) => shows(w, 'variants');
/** 모든 단계가 같이 쓰는 영역의 단계 표시 */
export const SHARED = '@base';
export const sharedRegions = (w: Work) => !!addonOf(w)?.shared;

/** 프롬프트 끝에 템플릿이 붙이는 문장들: 애드온의 lines + line */
export function tplLines(w: Work, s: Step, imgNo: (j: number) => number): string[] {
  const a = addonOf(w); if (!a) return [];
  return [...(a.lines?.(w, s, imgNo) ?? []), ...(a.line ? [a.line] : [])];
}
