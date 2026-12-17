// 작업 탭: 위 = 무대, 아래 왼쪽 = 단계 목록, 아래 오른쪽 = 고른 단계의 상세
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPE } from 'react';
import { useStore, updateWork, ui, setItem, setBg, flash, addWorkPresets } from '../../store';
import { useDrop, Confirm2 } from '../common';
import { Stage, type Peek } from './Stage';
import { Detail } from './Detail';
import type { DragPayload } from '../../types';
import { makeStep, stepRole, stepTitle } from '../../lib/work';
import { isVariant, shows } from '../../templates';
import { abs } from '../../api';
import { useT, tr } from '../../i18n';
import wtNS from '../../i18n/worktab';
import { TemplatePicker } from './TemplatePicker';

const SPLIT_KEY = 'scene-composer.stageH', STEPS_KEY = 'scene-composer.stepsW';

export function WorkTab({ wid }: { wid: string }) {
  const t = useT(wtNS);
  const exists = useStore(s => !!s.works[wid]), picking = useStore(s => !!s.works[wid]?.picking);
  const [peek, setPeek] = useState<Peek | null>(null);
  // 무대 화면을 바꾸는 상태(단계 · 원본 · 모든 단계 영역 보기 · 결과 보기 · 비교 · 영역 보기 · 고른 영역 · 도구)가 바뀌면
  // 크게 보기(peek)는 끔. 크게 보기는 무대에서 무엇보다 먼저 그려져서, 남아 있으면 바뀐 화면을 가림
  const view = useStore(st => { const u = st.works[wid]?.ui; return u ? [u.origin, u.cur, u.overview, u.viewRes, u.cmp2, u.maskView, u.selR, u.tool, u.op].join('|') : ''; });
  useEffect(() => { setPeek(null); }, [view]);
  const [stageH, setStageH] = useState(() => Number(localStorage.getItem(SPLIT_KEY)) || 50);
  const [stepsW, setStepsW] = useState(() => Math.min(420, Math.max(250, Number(localStorage.getItem(STEPS_KEY)) || 250)));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const f = () => { setStageH(50); setStepsW(250); }; addEventListener('sc-layout-reset', f); return () => removeEventListener('sc-layout-reset', f); }, []);
  if (!exists) return <div className="empty">{t('notFound')}</div>;
  if (picking) return <TemplatePicker wid={wid} />;
  // 무대와 아래 영역 사이 경계선을 끌어 높이 조절 (전체 높이의 25~80%), 두 번 누르면 반반
  const onSplit = (e: RPE) => {
    const el = box.current; if (!el) return;
    const top = el.getBoundingClientRect().top, h = el.clientHeight; let v = stageH;
    const mv = (ev: PointerEvent) => { v = Math.round(Math.min(80, Math.max(25, (ev.clientY - top) / h * 100))); setStageH(v); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); localStorage.setItem(SPLIT_KEY, String(v)); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); e.preventDefault();
  };
  // 단계 목록과 상세 사이 경계선을 끌어 목록 폭 조절 (250~420px), 두 번 누르면 기본 폭
  const onSplitW = (e: RPE) => {
    const left = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().left; let v = stepsW;
    const mv = (ev: PointerEvent) => { v = Math.round(Math.min(420, Math.max(250, ev.clientX - left))); setStepsW(v); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); localStorage.setItem(STEPS_KEY, String(v)); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); e.preventDefault();
  };
  return (
    <div className="work" ref={box} style={{ '--stageH': stageH + '%', '--stepsW': stepsW + 'px' } as CSSProperties}>
      <Stage wid={wid} peek={peek} setPeek={setPeek} />
      <div className="vsplit" title={t('split.stageTip')} onPointerDown={onSplit} onDoubleClick={() => { setStageH(50); localStorage.setItem(SPLIT_KEY, '50'); }} />
      <div className="lower">
        <StepList wid={wid} unpeek={() => setPeek(null)} />
        <div className="hsplit" title={t('split.stepsTip')} onPointerDown={onSplitW} onDoubleClick={() => { setStepsW(250); localStorage.setItem(STEPS_KEY, '250'); }} />
        <Detail wid={wid} setPeek={setPeek} peeking={!!peek} />
      </div>
    </div>
  );
}

function StepList({ wid, unpeek }: { wid: string; unpeek: () => void }) {
  const t = useT(wtNS);
  const w = useStore(s => s.works[wid])!, u = w.ui;
  const go = (i: number) => { unpeek(); ui(wid, x => { if (x.cur !== i) { x.cur = i; x.viewRes = null; x.cmp2 = null; x.selR = null; } x.origin = false; x.overview = false; }); };
  return (
    <div className="steps">
      <OriginRow wid={wid} unpeek={unpeek} />
      {shows(w, 'input') && <div className="arrow">{t(isVariant(w) ? 'steps.arrowAll' : 'steps.arrow')}</div>}
      {w.steps.map((s, i) => <StepRow key={s.id} wid={wid} i={i} on={!u.origin && u.cur === i} go={() => go(i)} />)}
      <AddStepRow wid={wid} />
      <label className="fin" title={t('finish.tip')}>
        <input type="checkbox" checked={w.finish} onChange={e => { updateWork(wid, x => { x.finish = e.target.checked; }); flash(t(e.target.checked ? 'flash.finishOn' : 'flash.finishOff')); }} /> {t('finish.label')}
      </label>
    </div>
  );
}

const acceptStep = (d: DragPayload) => d.t === 'asset' || d.t === 'image' || d.t === 'preset' || d.t === 'pfolder';
function dropOnStep(wid: string, i: number, d: DragPayload) {
  const st = useStore.getState();
  if (d.t === 'preset' || d.t === 'pfolder') {
    const ids = d.t === 'preset' ? [d.presetId] : presetsIn(d.folderId);
    const n = addWorkPresets(wid, ids);   // 프리셋은 원본의 작업 프리셋으로 (단계에서는 끄고 켜기만)
    return flash(tr(wtNS, 'flash.presetsToWork', { count: n }));
  }
  if (d.t !== 'asset' && d.t !== 'image') return;
  const a = st.assets.find(x => x.id === d.assetId); if (!a) return;
  setItem(wid, i, a, d.t === 'image' ? d.file : undefined);
}
export function presetsIn(folderId: string): string[] {
  const { folders, presets } = useStore.getState(), ids = new Set([folderId]);
  let grow = true; while (grow) { grow = false; folders.forEach(f => { if (f.parent && ids.has(f.parent) && !ids.has(f.id)) { ids.add(f.id); grow = true; } }); }
  return presets.filter(p => p.folder && ids.has(p.folder)).map(p => p.id);
}

function OriginRow({ wid, unpeek }: { wid: string; unpeek: () => void }) {
  const t = useT(wtNS);
  const w = useStore(s => s.works[wid])!;
  const drop = useDrop(d => d.t === 'preset' || d.t === 'pfolder' || ((d.t === 'asset' || d.t === 'image') && useStore.getState().assets.find(a => a.id === d.assetId)?.kind === 'background'), d => {
    if (d.t === 'preset' || d.t === 'pfolder') { const ids = d.t === 'preset' ? [d.presetId] : presetsIn(d.folderId); updateWork(wid, x => { ids.forEach(id => { if (!x.workPresets.includes(id)) x.workPresets.push(id); }); }); return flash(t('flash.workRules', { count: ids.length })); }
    if (d.t === 'asset' || d.t === 'image') { const a = useStore.getState().assets.find(x => x.id === d.assetId)!; setBg(wid, a, d.t === 'image' ? d.file : undefined); }
  });
  return (
    <div className={`li orig ${w.ui.origin ? 'on' : ''} ${drop.over ? 'over' : ''}`} {...drop.props} onClick={() => { unpeek(); ui(wid, x => { x.origin = true; x.overview = false; x.viewRes = null; x.selR = null; }); }}>
      <span className="no">◎</span>
      {w.bg ? <img src={abs(w.bg.url)} /> : <span className="blankth">{t('origin.blankThumb')}</span>}
      <span className="nm">{t('origin.name')} <small>{w.bg ? w.bg.name : t('origin.blank', { w: w.size.w, h: w.size.h })}</small></span>
      {w.workPresets.length > 0 && <span className="b">{t('origin.rules', { count: w.workPresets.length })}</span>}
    </div>
  );
}

function StepRow({ wid, i, on, go }: { wid: string; i: number; on: boolean; go: () => void }) {
  const t = useT(wtNS);
  const s = useStore(st => st.works[wid].steps[i]), role = useStore(st => isVariant(st.works[wid]) ? null : stepRole(st.works[wid], i));
  const drop = useDrop(acceptStep, d => dropOnStep(wid, i, d));
  const thumb = s.pick != null ? s.results[s.pick]?.url : s.refs[0]?.url;
  const badge = s.status === 'gen' ? <span className="b gen">⟳ {s.progress}/{s.count}</span>
    : s.stale ? <span className="b warn">{t('badge.stale')}</span>
    : s.pick != null ? <span className="b ok">✓ #{s.pick + 1}</span>
    : s.results.length ? <span className="b new">{t('badge.results', { count: s.results.length })}</span>
    : <span className="b">{t(s.item || s.prompt.trim() ? 'badge.ready' : 'badge.empty')}</span>;
  return (
    <div className={`li ${on ? 'on' : ''} ${drop.over ? 'over' : ''}`} onClick={go} {...drop.props}>
      <span className="no">{i + 1}</span>
      {thumb ? <img src={abs(thumb)} /> : <span className="blankth">{s.item ? '✎' : '·'}</span>}
      <span className="nm">{stepTitle(s)}</span>
      {role === 'final' && <span className="rolechip final" title={t('role.tip')}>{t('role.final')}</span>}
      {badge}
    </div>
  );
}

function AddStepRow({ wid }: { wid: string }) {
  const t = useT(wtNS);
  const drop = useDrop(d => d.t === 'asset' || d.t === 'image', d => {
    if (d.t !== 'asset' && d.t !== 'image') return;
    const a = useStore.getState().assets.find(x => x.id === d.assetId); if (!a) return;
    if (a.kind === 'background') return setBg(wid, a, d.t === 'image' ? d.file : undefined);
    let i = 0; updateWork(wid, x => { x.steps.push(makeStep()); i = x.steps.length - 1; x.ui.cur = i; x.ui.origin = false; });
    setItem(wid, i, a, d.t === 'image' ? d.file : undefined);
  });
  return <div className={`li add ${drop.over ? 'over' : ''}`} {...drop.props} onClick={() => { updateWork(wid, x => { x.steps.push(makeStep()); x.ui.cur = x.steps.length - 1; x.ui.origin = false; x.ui.viewRes = null; }); flash(t('flash.stepAdded')); }}>{t('add.label')}</div>;
}

export function StepTools({ wid, i }: { wid: string; i: number }) {
  const t = useT(wtNS);
  const n = useStore(s => s.works[wid].steps.length);
  const move = (d: number) => updateWork(wid, x => { const j = i + d; if (j < 0 || j >= x.steps.length) return; const [s] = x.steps.splice(i, 1); x.steps.splice(j, 0, s); x.ui.cur = j; x.steps.forEach((st, k) => { if (k >= Math.min(i, j) && st.results.length) st.stale = true; }); });
  return (
    <span className="steptools">
      <button disabled={i === 0} onClick={() => move(-1)} title={t('tools.up')}>▲</button>
      <button disabled={i === n - 1} onClick={() => move(1)} title={t('tools.down')}>▼</button>
      <Confirm2 className="danger" armed={t('tools.deleteArmed')} title={t('tools.deleteTip')} onConfirm={() => {
        updateWork(wid, x => { const id = x.steps[i].id; x.regions = x.regions.filter(r => r.step !== id); x.steps.splice(i, 1); x.steps.forEach((st, k) => { if (k >= i && st.results.length) st.stale = true; }); if (!x.steps.length) x.steps.push(makeStep()); x.ui.cur = Math.min(i, x.steps.length - 1); x.ui.viewRes = null; });
        flash(t('flash.stepDeleted', { n: i + 1 })); }}>✕</Confirm2>
    </span>
  );
}
