// 무대: 그림 + 영역 그리기(사각형·타원·다각형·올가미) + 마스크 보기 + 입력↔결과 비교
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { useStore, updateWork, ui, commitWork, setItem, setBg, addExtra, flash, addWorkPresets, addWearItem } from '../../store';
import { useDrop, ICON, Svg } from '../common';
import type { DragPayload, Pt, Region, Shape, Tool, Work } from '../../types';
import { bbox, clamp01, moveRegion, resizeRegion, simplify, tracePath } from '../../lib/geom';
import { addsOf, cutsOf, hasMask, inputUrl, keepsOf, maskCanvas, regionLabel, regsOf, uid } from '../../lib/work';
import { isVariant, shows, sharedRegions, SHARED } from '../../templates';
import { blankUrl, poseSample, useImage } from '../../lib/images';
import { useT, tr } from '../../i18n';
import stageNS from '../../i18n/stage';

export interface Peek { url: string; label: string }

const TOOLS: { t: Tool; ic: string; tip: 'tool.select' | 'tool.rect' | 'tool.ellipse' | 'tool.poly' | 'tool.lasso' }[] = [
  { t: 'select', ic: '↖', tip: 'tool.select' }, { t: 'rect', ic: '▭', tip: 'tool.rect' }, { t: 'ellipse', ic: '◯', tip: 'tool.ellipse' },
  { t: 'poly', ic: '⬠', tip: 'tool.poly' },
  { t: 'lasso', ic: '➰', tip: 'tool.lasso' },
];

export function Stage({ wid, peek, setPeek }: { wid: string; peek: Peek | null; setPeek: (p: Peek | null) => void }) {
  const tt = useT(stageNS);
  const w = useStore(s => s.works[wid])!, u = w.ui, s = w.steps[u.cur];
  const dirty = useStore(s => !!s.works[wid]?.draft || !!s.unsaved[wid]);
  const { w: W, h: H } = w.size;
  const inUrl = inputUrl(w, u.cur), bgUrl = w.bg ? w.bg.url : blankUrl(W, H);
  const res = u.viewRes != null ? s.results[u.viewRes]?.url : undefined, res2 = u.cmp2 != null ? s.results[u.cmp2]?.url : undefined;
  const imgIn = useImage(inUrl === null ? blankUrl(W, H) : inUrl), imgBg = useImage(bgUrl), imgRes = useImage(res), imgRes2 = useImage(res2), imgPeek = useImage(peek?.url);
  // 입력 그림이 없는 템플릿(글로 그리기·생성)은 비교 없이 결과만 크게 (결과끼리 비교는 그대로)
  const only = !shows(w, 'input') && !res2;
  const side = !!res && u.cmpMode === 'side' && !u.origin && !peek && !only;
  const viewing = !!res && !u.origin && !u.overview && !peek;
  const onOrigin = u.origin && !u.overview && !peek;   // 원본 화면: 그리면 바로 "보호 영역"
  const [hold, setHold] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null), ov = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  type Draft = { kind: Shape | 'lasso'; a?: Pt; b?: Pt; pts?: Pt[] } | null;
  const [draft, setDraftState] = useState<Draft>(null), draftRef = useRef<Draft>(null);
  // 포인터 이벤트가 빠르게 이어져도 최신 값을 쓰도록 ref 와 같이 둠
  const setDraft = (v: Draft | ((d: Draft) => Draft)) => { const n = typeof v === 'function' ? v(draftRef.current) : v; draftRef.current = n; setDraftState(n); };

  // ---------- 그리기 ----------
  useEffect(() => {
    const c = cv.current!, g = c.getContext('2d')!; c.width = side ? W * 2 + 16 : W; c.height = H;
    g.fillStyle = '#0e1014'; g.fillRect(0, 0, c.width, H);
    const left = imgRes2 ? imgRes : imgIn, right = imgRes2 || imgRes;
    // 결과는 비율을 지켜 무대 안에 맞춤 (단계에서 다른 크기를 고르면 작업 크기와 비율이 다를 수 있음. 같으면 꽉 참)
    const fit = (im: HTMLImageElement, x0 = 0) => { const k = Math.min(W / im.naturalWidth, H / im.naturalHeight), dw = im.naturalWidth * k, dh = im.naturalHeight * k; g.drawImage(im, x0 + (W - dw) / 2, (H - dh) / 2, dw, dh); };
    if (peek) { if (imgPeek) { const k = Math.min(W / imgPeek.naturalWidth, H / imgPeek.naturalHeight), dw = imgPeek.naturalWidth * k, dh = imgPeek.naturalHeight * k; g.drawImage(imgPeek, (W - dw) / 2, (H - dh) / 2, dw, dh); } }
    else if (u.origin || u.overview) { if (imgBg) g.drawImage(imgBg, 0, 0, W, H); }
    else if (inUrl === undefined) { if (imgBg) { g.globalAlpha = .45; g.drawImage(imgBg, 0, 0, W, H); g.globalAlpha = 1; } }
    else if (!viewing || !right) { if (imgIn) g.drawImage(imgIn, 0, 0, W, H); }
    else if (only) fit(right);
    else if (side) { if (left) fit(left); fit(right, W + 16); }
    else if (u.cmpMode === 'hold') { const im = hold ? left : right; if (im) fit(im); }
    else { fit(right); if (left) { g.save(); g.beginPath(); g.rect(0, 0, W * u.split, H); g.clip(); g.fillStyle = '#0e1014'; g.fillRect(0, 0, W, H); fit(left); g.restore(); } }
    // 마스크 보기 (흑백 / 밖 어둡게)
    const o = ov.current!, og = o.getContext('2d')!; o.width = c.width; o.height = H; og.clearRect(0, 0, o.width, H);
    if (!viewing && !side && !peek && !u.origin && !u.overview && inUrl !== undefined && shows(w, 'regions')) {
      if (u.maskView === 'bw') og.drawImage(maskCanvas(w, s), 0, 0);
      if (u.maskView === 'dim' && hasMask(w, s)) {
        og.fillStyle = 'rgba(0,0,0,.62)'; og.fillRect(0, 0, W, H); og.globalCompositeOperation = 'destination-out';
        addsOf(w, s).forEach(r => { og.beginPath(); tracePath(og, r, W, H); og.fill(); });
        og.globalCompositeOperation = 'source-over'; [...cutsOf(w, s), ...keepsOf(w)].forEach(r => { og.beginPath(); tracePath(og, r, W, H); og.fill(); });
      }
    }
  });

  // ---------- 키 ----------
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input,textarea,select,.dd')) return;
      const k = e.key.toLowerCase();
      if (k === ' ' && viewing && u.cmpMode === 'hold') { e.preventDefault(); setHold(true); return; }
      if (k === 'escape') { setDraft(null); setPeek(null); ui(wid, x => { x.selR = null; }); return; }
      if (draft?.kind === 'poly' && k === 'backspace') { setDraft(d => d && d.pts && d.pts.length > 1 ? { ...d, pts: d.pts.slice(0, -1) } : null); return; }
      if ((k === 'delete' || k === 'backspace') && u.selR) { const id = u.selR; updateWork(wid, x => { x.regions = x.regions.filter(r => r.id !== id); x.ui.selR = null; }); flash(tr(stageNS, 'flash.regionDeleted')); return; }
      const t = ({ v: 'select', r: 'rect', e: 'ellipse', p: 'poly', a: 'lasso' } as Record<string, Tool>)[k];
      if (t && !e.ctrlKey && !e.metaKey) { setPeek(null); ui(wid, x => { x.tool = t; }); }
    };
    const ku = (e: KeyboardEvent) => { if (e.key === ' ') setHold(false); };
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    return () => { removeEventListener('keydown', kd); removeEventListener('keyup', ku); };
  }, [wid, viewing, u.cmpMode, u.selR, draft]);

  const rel = (e: { clientX: number; clientY: number }): Pt => {
    const r = box.current!.getBoundingClientRect(); return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) };
  };
  const addRegion = (r: Omit<Region, 'id' | 'step' | 'op'>) => {
    const id = uid('g');
    if (!sharedRegions(w) && (onOrigin || (u.op === 'keep' && shows(w, 'keeps')))) {
      updateWork(wid, x => { x.regions.push({ id, step: '*', op: 'cut', ...r }); x.ui.selR = id; });
      return flash(tr(stageNS, 'flash.keepAdded'));
    }
    // 표정: 영역은 모든 단계가 같이 씀
    updateWork(wid, x => { x.regions.push({ id, step: sharedRegions(x) ? SHARED : x.steps[x.ui.cur].id, op: sharedRegions(x) && onOrigin ? 'add' : x.ui.op === 'keep' ? 'add' : x.ui.op, ...r }); x.ui.selR = id; });
    if (sharedRegions(w)) return flash(tr(stageNS, 'flash.sharedAdded'));
    flash(tr(stageNS, 'flash.regionAdded', { op: tr(stageNS, u.op === 'add' ? 'op.add' : 'op.cut'), n: u.cur + 1 }));
  };

  // ---------- 포인터 ----------
  const onDown = (e: RPE) => {
    if (e.button !== 0) return;
    if (peek) { setPeek(null); return; }
    if ((u.origin && !onOrigin) || u.overview || side) return;
    const p = rel(e);
    if (u.tool === 'select' || !shows(w, 'regions')) { if (u.selR) ui(wid, x => { x.selR = null; }); return; }
    if (viewing) ui(wid, x => { x.viewRes = null; x.cmp2 = null; });   // 결과 보다가 그리기 시작하면 영역 편집으로
    if (u.tool === 'poly') {
      const cur = draftRef.current, pts = cur?.kind === 'poly' ? cur.pts! : [];
      if (pts.length >= 3 && Math.hypot(pts[0].x - p.x, pts[0].y - p.y) < 0.015) { finishPoly(pts); return; }
      setDraft({ kind: 'poly', pts: [...pts, p] }); return;
    }
    try { (e.target as Element).setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    if (u.tool === 'lasso') setDraft({ kind: 'lasso', pts: [p] }); else setDraft({ kind: u.tool as Shape, a: p, b: p });
  };
  const onMove = (e: RPE) => {
    const draft = draftRef.current; if (!draft) return; const p = rel(e);
    if (draft.kind === 'lasso') setDraft({ ...draft, pts: [...draft.pts!, p] });
    else if (draft.kind === 'rect' || draft.kind === 'ellipse') setDraft({ ...draft, b: p });
    else if (draft.kind === 'poly') setDraft({ ...draft, b: p });
  };
  const onUp = () => {
    const draft = draftRef.current; if (!draft) return;
    if (draft.kind === 'lasso') { const pts = simplify(draft.pts!); if (pts.length >= 3) addRegion({ kind: 'poly', x: 0, y: 0, w: 0, h: 0, pts }); setDraft(null); }
    else if (draft.kind === 'rect' || draft.kind === 'ellipse') {
      const a = draft.a!, b = draft.b!, x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), ww = Math.abs(a.x - b.x), hh = Math.abs(a.y - b.y);
      if (ww > 0.01 && hh > 0.01) addRegion({ kind: draft.kind, x, y, w: ww, h: hh }); setDraft(null);
    }
  };
  const finishPoly = (pts: Pt[]) => { if (pts.length >= 3) addRegion({ kind: 'poly', x: 0, y: 0, w: 0, h: 0, pts }); setDraft(null); };

  /** 영역 옮기기 · 크기 · 꼭짓점 */
  const dragRegion = (e: RPE, r: Region, mode: string) => {
    e.stopPropagation(); e.preventDefault();
    const p0 = rel(e), r0 = r;
    const mv = (ev: PointerEvent) => {
      const p = rel(ev);
      updateWork(wid, x => {
        const i = x.regions.findIndex(q => q.id === r.id); if (i < 0) return;
        if (mode === 'move') x.regions[i] = moveRegion(r0, p.x - p0.x, p.y - p0.y);
        else if (mode.startsWith('v')) { const k = +mode.slice(1); x.regions[i] = { ...r0, pts: r0.pts!.map((q, j) => j === k ? p : q) }; }
        else x.regions[i] = resizeRegion(r0, mode, p);
      }, false);
    };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); updateWork(wid, () => {}); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up);
  };

  // ---------- 놓기 ----------
  const drop = useDrop(d => d.t !== 'pfolder' && d.t !== 'work' && d.t !== 'wfolder', (d, e) => onDropStage(wid, d, rel(e)));

  // ---------- 보이는 영역 ----------
  // 모든 단계 영역 보기: 단계에서 숨긴 영역(👁)과 "영역 보기: 끄기" 를 무시하고 전부 보여 준다 (숨긴 상태는 단계로 돌아가면 그대로)
  const showR = !side && !peek && !viewing && (onOrigin || u.overview || u.maskView !== 'off');
  const vis = !showR ? [] : u.overview ? w.regions : (onOrigin ? [...keepsOf(w), ...(sharedRegions(w) ? w.regions.filter(r => r.step === SHARED) : [])] : [...keepsOf(w), ...regsOf(w, s)]).filter(r => !u.hidden?.includes(r.id));
  const cls = (r: Region) => r.step === '*' ? 'keep' : u.overview && !u.origin && r.step !== s.id ? 'other' : r.op;
  const sr = w.regions.find(r => r.id === u.selR && vis.includes(r));
  const pathD = (r: Region) => r.kind === 'rect' ? null : r.kind === 'ellipse' ? null : r.pts!.map((p, i) => `${i ? 'L' : 'M'}${p.x * W},${p.y * H}`).join('') + 'Z';
  const tagOf = (r: Region) => {
    if (r.step === '*') return tt('tag.allSteps', { label: regionLabel(w, r) });
    if (r.step === SHARED) return tt('tag.shared', { label: regionLabel(w, r) });   // 표정: 모든 단계가 같이 쓰는 얼굴 영역
    const si = w.steps.findIndex(x => x.id === r.step), st = w.steps[si];
    if (!st) return regionLabel(w, r);
    if (u.overview) return tt('tag.step', { n: si + 1, rest: r.op === 'add' ? '＋ ' + (st.item?.name || tt('tag.noItem')) : '－ ' + regionLabel(w, r) });
    return r.op === 'add' ? `＋ ${st.item?.name || tt('tag.noItem')}${r.memo ? ' · ' + r.memo : ''}` : '－ ' + regionLabel(w, r);
  };

  const canKeep = shows(w, 'keeps') && !sharedRegions(w);
  const dop = canKeep && (onOrigin || u.op === 'keep') ? 'keep' : u.op === 'keep' ? 'add' : u.op;   // 그리는 중 테두리 색
  const label = peek ? tt('label.peek', { label: peek.label }) : u.overview ? tt('label.overview') : u.origin ? tt(sharedRegions(w) ? 'label.originShared' : isVariant(w) ? 'label.originBase' : shows(w, 'keeps') ? 'label.origin' : 'label.originPlain', { name: w.bg ? w.bg.name : tt('label.blank') })
    : inUrl === undefined ? tt('label.waiting', { n: u.cur + 1, prev: u.cur })
    : viewing ? ''
    : tt('label.input', { n: u.cur + 1, op: tt(u.op === 'add' ? 'op.add' : u.op === 'keep' && canKeep ? 'op.keep' : 'op.cut') });

  return (
    <div className="stagewrap">
      <div className="tools">
        <button className={`wsave ${dirty ? 'draft' : ''}`} title={tt(dirty ? 'save.draft' : 'save.done')} onClick={() => commitWork(wid)}><Svg d={ICON.save} size={18} /></button>
        {shows(w, 'regions') && <>
        <div className="tsep2" />
        {TOOLS.map(t => <button key={t.t} className={u.tool === t.t ? 'on' : ''} title={tt(t.tip)} onClick={() => { setDraft(null); setPeek(null); ui(wid, x => { x.tool = t.t; }); }}>{t.ic}</button>)}
        <div className="tsep2" />
        {/* 원본 화면: 그리면 늘 보호 영역이라 🔒 하나만. 단계 화면: ＋ 더하기 · － 빼기 · 🔒 보호 */}
        {!onOrigin && <button className={`op add ${u.op === 'add' ? 'on' : ''}`} title={tt('op.addTip')} onClick={() => { setPeek(null); ui(wid, x => { x.op = 'add'; }); }}>＋</button>}
        {!onOrigin && <button className={`op cut ${u.op === 'cut' ? 'on' : ''}`} title={tt('op.cutTip')} onClick={() => { setPeek(null); ui(wid, x => { x.op = 'cut'; }); }}>－</button>}
        {canKeep && <button className={`op keep ${onOrigin || u.op === 'keep' ? 'on' : ''}`} title={tt('op.keepTip')} onClick={() => { setPeek(null); if (!onOrigin) ui(wid, x => { x.op = 'keep'; }); }}>🔒</button>}
        </>}
      </div>
      <div className="stagecol">
        <div className="stagearea" onPointerDown={e => { if (e.target === e.currentTarget && u.selR) ui(wid, x => { x.selR = null; }); }}>
          <div ref={box} className={`stage ${drop.over ? 'over' : ''} tool-${u.tool}`} style={{ aspectRatio: `${side ? W * 2 + 16 : W} / ${H}` }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onDoubleClick={() => draft?.kind === 'poly' && finishPoly(draft.pts!)} {...drop.props}>
            <canvas ref={cv} /><canvas ref={ov} className="ov" />
            <svg viewBox={`0 0 ${side ? W * 2 + 16 : W} ${H}`} preserveAspectRatio="none">
              {vis.map(r => {
                const c = `rg ${cls(r)} ${r.id === u.selR ? 'sel' : ''}`;
                const sel = (e: RPE) => { if (u.tool !== 'select') return; e.stopPropagation(); ui(wid, x => { x.selR = r.id; }); dragRegion(e, r, 'move'); };
                if (r.kind === 'rect') return <rect key={r.id} className={c} x={r.x * W} y={r.y * H} width={r.w * W} height={r.h * H} onPointerDown={sel} />;
                if (r.kind === 'ellipse') return <ellipse key={r.id} className={c} cx={(r.x + r.w / 2) * W} cy={(r.y + r.h / 2) * H} rx={r.w * W / 2} ry={r.h * H / 2} onPointerDown={sel} />;
                return <path key={r.id} className={c} d={pathD(r)!} onPointerDown={sel} />;
              })}
              {draft && (draft.kind === 'rect' || draft.kind === 'ellipse') && draft.a && draft.b && (() => {
                const x = Math.min(draft.a.x, draft.b.x) * W, y = Math.min(draft.a.y, draft.b.y) * H, ww = Math.abs(draft.a.x - draft.b.x) * W, hh = Math.abs(draft.a.y - draft.b.y) * H;
                return draft.kind === 'rect' ? <rect className={`rg ${dop} draft`} x={x} y={y} width={ww} height={hh} /> : <ellipse className={`rg ${dop} draft`} cx={x + ww / 2} cy={y + hh / 2} rx={ww / 2} ry={hh / 2} />;
              })()}
              {draft?.pts && <polyline className={`rg ${dop} draft`} points={[...draft.pts, ...(draft.kind === 'poly' && draft.b ? [draft.b] : [])].map(p => `${p.x * W},${p.y * H}`).join(' ')} />}
              {draft?.kind === 'poly' && draft.pts!.map((p, i) => <circle key={i} className="vdot" cx={p.x * W} cy={p.y * H} r={i === 0 ? 7 : 4} />)}
            </svg>
            {vis.map(r => { const b = bbox(r); return <div key={r.id} className={`tag ${cls(r)}`} style={{ left: b.x * 100 + '%', top: b.y * 100 + '%' }}>{tagOf(r)}</div>; })}
            {sr && u.tool === 'select' && !u.overview && <Handles wid={wid} r={sr} drag={dragRegion} origin={onOrigin} />}
            {viewing && !side && !only && u.cmpMode === 'slider' && (
              <div className="split" style={{ left: `calc(${u.split * 100}% - 1px)` }} onPointerDown={e => {
                e.stopPropagation(); const mv = (ev: PointerEvent) => ui(wid, x => { x.split = rel(ev).x; }); const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
                addEventListener('pointermove', mv); addEventListener('pointerup', up); }}><i>◀▶</i></div>)}
            {viewing && !side && !only && u.cmpMode === 'slider' && <><span className="ctag l">{res2 ? `#${u.viewRes! + 1}` : tt('ctag.input')}</span><span className="ctag r">{res2 ? `#${u.cmp2! + 1}` : tt('ctag.result', { n: u.viewRes! + 1 })}</span></>}
            {side && <><span className="ctag l">{res2 ? `#${u.viewRes! + 1}` : tt('ctag.input')}</span><span className="ctag r">{res2 ? `#${u.cmp2! + 1}` : tt('ctag.result', { n: u.viewRes! + 1 })}</span></>}
            {!w.bg && u.cur === 0 && !viewing && !u.origin && !peek && shows(w, 'regions') && <div className="banner">{tt('banner.blank')}</div>}
            {drop.can && <div className="dropcue">{tt('drop.here')} {cueText(useStore.getState().drag!)}</div>}
          </div>
        </div>
        <div className="stagefoot">
          {label && <div className="curlabel">{tt('label.prefix')} {label}</div>}
          <div className="viewbar">
            {!viewing && !u.overview && shows(w, 'regions') && <><span>{tt('view.mask')}</span>{(['color', 'bw', 'dim', 'off'] as const).map(m => <button key={m} className={u.maskView === m ? 'on' : ''} onClick={() => ui(wid, x => { x.maskView = m; })}>{tt(`view.${m}`)}</button>)}</>}
            {viewing && res && !only && <><span>{tt('view.cmp')}</span>{(['slider', 'hold', 'side'] as const).map(m => <button key={m} className={u.cmpMode === m ? 'on' : ''} onClick={() => ui(wid, x => { x.cmpMode = m; })}>{tt(`cmp.${m}`)}</button>)}
              <button title={tt('cmp.closeTip')} onClick={() => ui(wid, x => { x.viewRes = null; x.cmp2 = null; })}>{tt('cmp.close')}</button></>}
          </div>
        </div>
      </div>
    </div>
  );
}

function cueText(d: DragPayload) {
  if (d.t === 'preset') return tr(stageNS, 'drop.preset');
  if (d.t === 'sample') return tr(stageNS, 'drop.sample');
  if (d.t === 'pfolder') return tr(stageNS, 'drop.pfolder');
  if (d.t === 'work' || d.t === 'wfolder') return '';
  const a = useStore.getState().assets.find(x => x.id === d.assetId);
  return tr(stageNS, a?.kind === 'background' ? 'drop.bg' : 'drop.item');
}

function onDropStage(wid: string, d: DragPayload, p: Pt) {
  const w = useStore.getState().works[wid], i = w.ui.cur;
  if (d.t === 'preset') { addWorkPresets(wid, [d.presetId]); return flash(tr(stageNS, 'flash.presetToWork')); }   // 프리셋은 원본의 작업 프리셋으로
  if (d.t === 'sample') return addExtra(wid, i, 'pose', { key: 'pose-sample', name: tr(stageNS, 'sample.poseName'), url: poseSample(), path: tr(stageNS, 'sample.posePath') });
  if (d.t !== 'asset' && d.t !== 'image') return;
  const a = useStore.getState().assets.find(x => x.id === d.assetId); if (!a) return;
  const file = d.t === 'image' ? d.file : undefined, im = (file && a.images.find(x => x.file === file)) || a.images[a.cover] || a.images[0];
  if (isVariant(w)) {   // 표정·행동·착용: 처음엔 기준 그림, 착용이면 그다음부터 입힐 것
    if (!w.bg) return setBg(wid, a, file);
    if (w.tpl === 'wear' && im) return addWearItem(wid, { key: `${a.id}/${im.file}`, name: a.name, url: im.url, path: `${a.dir}/${im.file}` });
    return flash(tr(stageNS, 'flash.variantDrop'));
  }
  if (!shows(w, 'bg')) {   // 처음부터 그리기·인물 생성: 참고 그림으로
    if (!im) return;
    updateWork(wid, x => { const st = x.steps[i]; if (!st.refs.some(r => r.url === im.url)) st.refs.push({ url: im.url, path: `${a.dir}/${im.file}` }); });
    return flash(tr(stageNS, 'flash.refDropped', { name: a.name }));
  }
  if (a.kind === 'background') return setBg(wid, a, file);
  const at = setItem(wid, i, a, d.t === 'image' ? d.file : undefined);
  const w2 = useStore.getState().works[wid], s = w2.steps[at!];
  if (!hasMask(w2, s)) {   // 영역이 없으면 놓은 자리에 기본 크기 사각형
    const pr = a.kind === 'character', ww = pr ? .14 : .06, hh = pr ? .4 : .05;
    updateWork(wid, x => { x.regions.push({ id: uid('g'), step: s.id, op: 'add', kind: 'rect', x: clamp01(p.x - ww / 2), y: clamp01(p.y - hh / 2), w: ww, h: hh }); });
  }
}

/** 작은 막대 위치: 보통은 영역 아래 왼쪽 맞춤. 무대 아래쪽이면 영역 위로, 오른쪽이면 오른쪽 맞춤 (무대 밖으로 잘리지 않게) */
function barPos(b: { x: number; y: number; w: number; h: number }) {
  const st: Record<string, string> = {};
  if (b.y + b.h > 0.8 && b.y > 0.12) st.bottom = `calc(${(1 - b.y) * 100}% + 26px)`; else st.top = `calc(${Math.min(b.y + b.h, 0.9) * 100}% + 6px)`;
  if (b.x > 0.55) st.right = (1 - Math.min(1, b.x + b.w)) * 100 + '%'; else st.left = Math.max(0, b.x) * 100 + '%';
  return st;
}

/** 고른 영역: 크기 손잡이 · 꼭짓점 · 작은 막대(더하기↔빼기, 모든 단계, 이름, 지우기) */
function Handles({ wid, r, drag, origin }: { wid: string; r: Region; drag: (e: RPE, r: Region, mode: string) => void; origin: boolean }) {
  const tt = useT(stageNS);
  const b = bbox(r);
  const w = useStore(s => s.works[wid])!;
  return (
    <>
      {r.kind === 'poly'
        ? r.pts!.map((p, k) => <div key={k} className="vx" style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }} title={tt('rbar.vertexTip')} onPointerDown={e => drag(e, r, 'v' + k)} />)
        : <div className="rsel" style={{ left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' }}>
            {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => <i key={h} className={`h ${h}`} onPointerDown={e => drag(e, r, h)} />)}
          </div>}
      <div className="rbar" style={barPos(b)} onPointerDown={e => e.stopPropagation()}>
        {r.step !== '*' && <button className={r.op} onClick={() => updateWork(wid, x => { const q = x.regions.find(z => z.id === r.id)!; q.op = q.op === 'add' ? 'cut' : 'add'; })}>{tt(r.op === 'add' ? 'op.add' : 'op.cut')}</button>}
        {r.step === SHARED ? null : origin ? <span className="rkeep">{tt('rbar.allSteps')}</span> : <button className={r.step === '*' ? 'on' : ''} title={tt('rbar.allStepsTip')} onClick={() => updateWork(wid, x => {
          const q = x.regions.find(z => z.id === r.id)!; if (q.step === '*') { q.step = x.steps[x.ui.cur].id; } else { q.step = '*'; q.op = 'cut'; } })}>{tt('rbar.allSteps')}</button>}
        <input className="rname" placeholder={tt('rbar.namePh')} value={r.memo || ''} onChange={e => updateWork(wid, x => { x.regions.find(z => z.id === r.id)!.memo = e.target.value; })} />
        <button className="danger" title={tt('rbar.deleteTip')} onClick={() => { updateWork(wid, x => { x.regions = x.regions.filter(z => z.id !== r.id); x.ui.selR = null; }); flash(tt('flash.regionDeleted')); }}>✕</button>
      </div>
    </>
  );
}
