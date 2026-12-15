// i18n: 화면 글자 한국어 / English.
// - 글자는 묶음(namespace)별 파일에 { ko, en } 로 둠 (예: i18n/side.ts). en 은 ko 와 같은 키를 모두 가져야 함 (타입으로 검사).
// - 값은 문자열 ('{name} 추가') 이나 함수 (v => ...) — 한국어 조사·영어 복수형처럼 단순 치환으로 안 되는 경우 함수로.
// - 컴포넌트: const t = useT(ns);  store·lib 처럼 훅을 못 쓰는 곳: tr(ns, key, vars)
// - 언어를 바꾸면 App 이 화면 전체를 다시 그림 (key={lang})
import { create } from 'zustand';

export type Lang = 'ko' | 'en';
export const LANGS: Lang[] = ['ko', 'en'];
const KEY = 'scene-composer.lang';

const initial: Lang = (() => {
  const v = localStorage.getItem(KEY);
  if (v === 'ko' || v === 'en') return v;
  return navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en';
})();
document.documentElement.lang = initial;

export const useLang = create<{ lang: Lang }>(() => ({ lang: initial }));
export const getLang = () => useLang.getState().lang;
export function setLang(l: Lang) { localStorage.setItem(KEY, l); document.documentElement.lang = l; useLang.setState({ lang: l }); }

export type Vars = Record<string, string | number | undefined>;
export type Val = string | ((v: Vars) => string);
export interface NS<K extends string> { ko: Record<K, Val>; en: Record<K, Val> }
/** 묶음 정의: en 이 ko 의 키를 빠짐없이 가졌는지 타입으로 검사 */
export const defineNS = <K extends string>(ns: NS<K>) => ns;

function fmt(v: Val | undefined, vars?: Vars): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v === 'function') return v(vars || {});
  return vars ? v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m) + '') : v;
}
/** 훅 없이 번역 (store · lib · 이벤트 처리 안) */
export function tr<K extends string>(ns: NS<K>, key: K, vars?: Vars): string {
  return fmt(ns[getLang()][key], vars) ?? fmt(ns.ko[key], vars) ?? key;
}
/** 컴포넌트용: 언어가 바뀌면 다시 그려짐 */
export function useT<K extends string>(ns: NS<K>) {
  useLang(s => s.lang);
  return (key: K, vars?: Vars) => tr(ns, key, vars);
}
