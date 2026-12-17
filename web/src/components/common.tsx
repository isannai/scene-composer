// 여러 곳에서 쓰는 작은 부품: 끌어다 놓기 · 그 자리 이름 입력 · 두 번 눌러 확인 (팝업 없음)
import { useEffect, useRef, useState, type DragEvent, type ReactNode, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { DragPayload } from '../types';
import { setDrag, useStore } from '../store';
import { useT } from '../i18n';
import A from '../i18n/app';

/** 끌기 시작 */
export function dragProps(p: DragPayload) {
  return {
    draggable: true,
    onDragStart: (e: DragEvent) => { e.stopPropagation(); e.dataTransfer.setData('text/plain', JSON.stringify(p)); e.dataTransfer.effectAllowed = 'copyMove'; setDrag(p); },
    onDragEnd: () => setDrag(null),
  };
}

/** 놓는 곳. accept 가 true 일 때만 받고, 올라와 있으면 'over' */
export function useDrop(accept: (d: DragPayload) => boolean, onDrop: (d: DragPayload, e: DragEvent) => void) {
  const drag = useStore(s => s.drag);
  const [over, setOver] = useState(false);
  const ok = !!drag && accept(drag);
  return {
    over: ok && over,
    can: ok,
    props: {
      onDragOver: (e: DragEvent) => { if (!ok) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; if (!over) setOver(true); },
      onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(false); },
      onDrop: (e: DragEvent) => { setOver(false); if (!ok || !drag) return; e.preventDefault(); e.stopPropagation(); const d = drag; setDrag(null); onDrop(d, e); },
    },
  };
}

/** 그 자리 이름 입력: Enter = 확정, Esc = 취소, 다른 곳 누르면 확정 */
export function InlineInput({ value, onDone, placeholder, className = 'inl' }: { value: string; onDone: (v: string | null) => void; placeholder?: string; className?: string }) {
  const [v, setV] = useState(value), ref = useRef<HTMLInputElement>(null), done = useRef(false);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const end = (ok: boolean) => { if (done.current) return; done.current = true; onDone(ok && v.trim() ? v.trim() : null); };
  return <input ref={ref} className={className} value={v} placeholder={placeholder} onChange={e => setV(e.target.value)}
    onClick={e => e.stopPropagation()} onKeyDown={e => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); }} onBlur={() => end(true)} />;
}

/** 두 번 눌러 확인: 첫 누름에서 "한 번 더" 로 바뀌고 3초 뒤 돌아옴 */
export function Confirm2({ children, armed, onConfirm, className = '', title }: { children: ReactNode; armed?: ReactNode; onConfirm: () => void; className?: string; title?: string }) {
  const [arm, setArm] = useState(false), t = useT(A);
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(false), 3000); return () => clearTimeout(t); }, [arm]);
  return <button className={`${className} ${arm ? 'armed' : ''}`} title={title}
    onClick={e => { e.stopPropagation(); if (arm) { setArm(false); onConfirm(); } else setArm(true); }}>{arm ? armed ?? t('confirm.again') : children}</button>;
}

export const Svg = ({ d, size = 18 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />
);

export const ICON = {
  layers: '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5"/>',
  folder: '<path d="M3 6.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  newWork: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M8 5l-2 4M14 5l-2 4M12 12v6M9 15h6"/>',
  newFile: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M12 11v6M9 14h6"/>',
  newFolder: '<path d="M3 6.5a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M12 10.5v6M9 13.5h6"/>',
  reload: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  save: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3"/><rect x="7" y="13" width="10" height="8" rx="1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};

/** 도움말 (?) : 올리거나 누르면 말풍선. 긴 설명을 화면에 늘어놓지 않고 여기에 */
export function Help({ children, label }: { children: ReactNode; label?: ReactNode }) {
  const [pos, setPos] = useState<{ x: number; y: number; up: boolean } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const show = () => { const r = ref.current!.getBoundingClientRect(); setPos({ x: Math.min(Math.max(r.left + r.width / 2, 170), window.innerWidth - 170), y: r.top > 160 ? r.top - 8 : r.bottom + 8, up: r.top > 160 }); };
  return <>
    <span ref={ref} className="help" tabIndex={0} onMouseEnter={show} onMouseLeave={() => setPos(null)} onFocus={show} onBlur={() => setPos(null)}>{label}<i>?</i></span>
    {pos && createPortal(<div className={`helpbox ${pos.up ? 'up' : ''}`} style={{ left: pos.x, top: pos.y }}>{children}</div>, document.body)}
  </>;
}

/** 직접 그린 드롭다운 (기본 select 대체). 목록은 버튼 아래(공간 없으면 위)에 화면 고정 위치로 뜸 */
export type DDOption<V extends string | number> = { value: V; label: ReactNode; group?: string };
export function Dropdown<V extends string | number>({ value, options, onChange, className = '', title, width, placeholder }: { value: V; options: DDOption<V>[]; onChange: (v: V) => void; className?: string; title?: string; width?: number | string; placeholder?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; minW: number; maxH: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null), list = useRef<HTMLDivElement>(null);
  const cur = options.find(o => o.value === value);
  const place = () => {
    const r = btn.current!.getBoundingClientRect(), vh = window.innerHeight, below = vh - r.bottom - 8, above = r.top - 8;
    const up = below < 180 && above > below;
    setPos({ left: Math.min(r.left, window.innerWidth - Math.max(r.width, 160) - 8), minW: r.width, maxH: Math.min(320, up ? above : below), ...(up ? { bottom: vh - r.top + 3 } : { top: r.bottom + 3 }) });
  };
  const show = () => { place(); setHi(Math.max(0, options.findIndex(o => o.value === value))); setOpen(true); };
  const pick = (v: V) => { setOpen(false); if (v !== value) onChange(v); btn.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => { const t = e.target as Node; if (!btn.current?.contains(t) && !list.current?.contains(t)) setOpen(false); };
    const scroll = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', down, true); window.addEventListener('scroll', scroll, true); window.addEventListener('resize', close);
    return () => { document.removeEventListener('pointerdown', down, true); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', close); };
  }, [open]);
  useEffect(() => { if (open && hi >= 0) list.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' }); }, [open, hi]);
  const key = (e: KeyboardEvent) => {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(options.length - 1, h + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (options[hi]) pick(options[hi].value); }
    else if (e.key === 'Tab') setOpen(false);
  };
  let lastG: string | undefined;
  return <>
    <button ref={btn} type="button" className={`dd ${open ? 'on' : ''} ${className}`} style={width != null ? { width } : undefined} title={title} aria-haspopup="listbox" aria-expanded={open}
      onClick={() => open ? setOpen(false) : show()} onKeyDown={key}>
      <span className={`ddv ${cur ? '' : 'ph'}`}>{cur ? cur.label : placeholder ?? String(value)}</span><span className="ddc">▾</span>
    </button>
    {open && pos && createPortal(
      <div ref={list} className="ddlist" role="listbox" style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: pos.minW, maxHeight: pos.maxH }}>
        {options.map((o, i) => {
          const head = o.group !== undefined && o.group !== lastG ? <div className="ddg" key={`g-${o.group}`}>{o.group}</div> : null;
          lastG = o.group;
          return [head, <div key={String(o.value)} data-i={i} role="option" aria-selected={o.value === value}
            className={`ddo ${o.value === value ? 'sel' : ''} ${i === hi ? 'hi' : ''} ${o.group !== undefined ? 'ind' : ''}`}
            onPointerEnter={() => setHi(i)} onClick={() => pick(o.value)}>
            <span className="ddk">{o.value === value ? '✓' : ''}</span>{o.label}</div>];
        })}
      </div>, document.body)}
  </>;
}
