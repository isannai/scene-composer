// 단계 상세 (입력 → 마스크 → 넣을 것 → 프롬프트 → 결과 → 자료로 저장) · 원본 상세
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore, updateWork, ui, commitWork, setItem, setBg, addExtra, setPick, generate, generateAll, stopGen, saveResult, MAX_IMAGES, presetsDo, flash, openTab, deleteWork, srcPath, setPanel, addWorkPresets, removeWorkPreset, fromResult, toggleChip, addVariantText, addWearItem, saveSet } from '../../store';
import { FolderPicker, groupsOf } from '../side/SidePanel';
import { useDrop, Confirm2, InlineInput, Dropdown, Help } from '../common';
import { GenRows } from '../tabs/AssetTab';
import { StepTools, presetsIn } from './WorkTab';
import type { Peek } from './Stage';
import { KINDS, type Asset, type DragPayload, type SaveDraft, type Step, type UseGroup, type Work } from '../../types';
import { useEngineConf, mainNode, NODE_SIZES } from '../side/EngineSettings';
import { addsOf, cutsOf, regsOf, exNo, exOrder, exSentence, fullPrompt, genInfo, hasMask, inputUrl, isPerson, isT2I, keepsOf, maskCanvas, sendsMask, sendsKeep, poseName, propUses, r0, freedomOf, regionLabel, SIZES, stepPresets, stepTitle, uid, USES, stepRole, safeName, insertsItem } from '../../lib/work';
import { blankUrl, poseSample } from '../../lib/images';
import { abs, api } from '../../api';
import { tr, useT, getLang } from '../../i18n';
import common from '../../i18n/common';
import L from '../../i18n/detail';
import LL from '../../i18n/lib';
import { ADDONS, addonOf, atext, shows, isVariant, sharedRegions, SHARED } from '../../templates';

/** 단계 화면의 칸 하나. 왼쪽 제목을 누르면 접고 펼침. 접은 상태는 칸 제목별로 이 브라우저에 기억 */
const Sec = ({ t, children }: { t: ReactNode; children: ReactNode }) => {
  const key = 'scene-composer.sec.' + (typeof t === 'string' ? t : '');
  const [fold, setFold] = useState(() => typeof t === 'string' && localStorage.getItem(key) === '1');
  const tog = () => setFold(f => { if (typeof t === 'string') { if (f) localStorage.removeItem(key); else localStorage.setItem(key, '1'); } return !f; });
  return (
    <div className={`sec ${fold ? 'folded' : ''}`}>
      <div className="sh" onClick={tog}><span className="chev">▸</span>{t}</div>
      <div className="sb">{fold ? <span className="muted small sfold" onClick={tog}>…</span> : children}</div>
    </div>
  );
};

export function Detail({ wid, setPeek, peeking = false }: { wid: string; setPeek: (p: Peek | null) => void; peeking?: boolean }) {
  const origin = useStore(s => s.works[wid].ui.origin);
  const cur = useStore(s => s.works[wid].steps[s.works[wid].ui.cur]?.id);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [origin, cur]);   // 다른 단계를 고르면 맨 위부터
  return <div className="detail" ref={box}>{origin ? <OriginDetail wid={wid} setPeek={setPeek} /> : <StepDetail wid={wid} setPeek={setPeek} peeking={peeking} />}</div>;
}

// ---------- 원본 ----------
function OriginDetail({ wid, setPeek }: { wid: string; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!, presets = useStore(s => s.presets);
  const t = useT(L);
  const vr = isVariant(w);   // 표정·행동·착용: 배경 대신 기준 그림 (캐릭터)
  const dirty = useStore(s => !!s.works[wid]?.draft || !!s.unsaved[wid]);
  const askName = useStore(s => s.askName === wid), nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (askName) { nameRef.current?.focus(); nameRef.current?.select(); useStore.setState({ askName: null }); } }, [askName]);
  const drop = useDrop(d => (d.t === 'asset' || d.t === 'image') && (vr || useStore.getState().assets.find(a => a.id === d.assetId)?.kind === 'background'),
    d => { if (d.t === 'asset' || d.t === 'image') setBg(wid, useStore.getState().assets.find(a => a.id === d.assetId)!, d.t === 'image' ? d.file : undefined); });
  const pdrop = useDrop(d => d.t === 'preset' || d.t === 'pfolder', d => {
    const ids = d.t === 'preset' ? [d.presetId] : d.t === 'pfolder' ? presetsIn(d.folderId) : [];
    flash(t('flash.workPresetsAdded', { n: addWorkPresets(wid, ids) }));
  });
  return (
    <>
      <div className="dh"><h2>{vr ? t('origin.baseTitle', { name: w.bg ? w.bg.name : t('origin.noBaseYet') }) : t('origin.title', { name: w.bg ? w.bg.name : t('origin.blank') })}</h2><span className="sp" />
        {dirty ? <button className="pri" onClick={() => commitWork(wid)}>{t('origin.save')}</button> : <span className="muted small">{t('origin.saved')}</span>}
        <button className={w.ui.overview ? 'on' : ''} onClick={() => ui(wid, x => { x.overview = !x.overview; })}>{t('origin.overview')}</button></div>
      <Sec t={t('origin.sec.work')}>
        <div className="row"><span className="muted">{t('name')}</span><input ref={nameRef} className={w.draft ? 'needname' : ''} style={{ width: 280 }} value={w.title} onKeyDown={e => { if (e.key === 'Enter' && dirty) commitWork(wid); }} onChange={e => updateWork(wid, x => { x.title = e.target.value; })} />
          <span className="sp" />
          <Confirm2 className="danger" armed={t('origin.deleteArmed')} onConfirm={() => deleteWork(wid)}>{t('origin.delete')}</Confirm2></div>
        {dirty && <div className="muted small" style={{ marginTop: 4, color: 'var(--warn)' }}>{t('origin.draftHint')}</div>}
        {!shows(w, 'bg') && <div className="row" style={{ marginTop: 6 }}><span className="muted">{t('origin.size')}</span><Dropdown value={`${w.size.w}x${w.size.h}`} options={SIZES.map(z => ({ value: `${z.w}x${z.h}`, label: `${z.n} ${z.w}×${z.h}` }))} onChange={v => { const [a, b] = v.split('x').map(Number); updateWork(wid, x => { x.size = { w: a, h: b }; }); }} /></div>}
      </Sec>
      {shows(w, 'bg') && <Sec t={t(vr ? 'origin.sec.base' : 'origin.sec.image')}>
        <div className={`row ${drop.over ? 'over' : ''}`} {...drop.props}>
          <img className="thumb" src={abs(w.bg ? w.bg.url : blankUrl(w.size.w, w.size.h))} />
          <div>
            {w.bg ? <>
              <div><b>{w.bg.path.split('/').pop()}</b> · {w.size.w}×{w.size.h}</div>
              <div className="muted mono small">{w.bg.path}</div>
              <div className="muted small">{t(vr ? 'origin.baseHint' : 'origin.bgHint')}</div>
              {!vr && <button style={{ marginTop: 6 }} onClick={() => setBg(wid, null)}>{t('origin.startBlank')}</button>}
            </> : vr ? <div className="slot wide">{t('origin.dropBase')}</div> : <>
              <div className="muted small">{t('origin.noBg.pre')}<b>{t('origin.noBg.bold')}</b>{t('origin.noBg.post')}</div>
              <div className="row" style={{ marginTop: 6 }}>{t('origin.size')} <Dropdown value={`${w.size.w}x${w.size.h}`} options={SIZES.map(z => ({ value: `${z.w}x${z.h}`, label: `${z.n} ${z.w}×${z.h}` }))} onChange={v => { const [a, b] = v.split('x').map(Number); updateWork(wid, x => { x.size = { w: a, h: b }; }); }} /></div>
              <div className="slot wide" style={{ marginTop: 6 }}>{t('origin.dropBg')}</div>
            </>}
          </div>
        </div>
      </Sec>}
      {shows(w, 'variants') && <VariantPanel wid={wid} setPeek={setPeek} />}
      {shows(w, 'keeps') && <Sec t={t('origin.sec.keeps')}>
        <div className="row">{keepsOf(w).map(r => <RegionChip key={r.id} wid={wid} r={r} setPeek={setPeek} />)}{!keepsOf(w).length && <span className="muted">{t('none')}</span>}</div>
        <div className="muted small">{t('origin.keepsHint')}</div>
      </Sec>}
      <Sec t={t('origin.sec.workPresets')}>
        <div className={`pset drop ${pdrop.can ? 'can' : ''} ${pdrop.over ? 'over' : ''}`} {...pdrop.props}>
          {w.workPresets.map(id => { const p = presets.find(q => q.id === id); return <span key={id} className={`pc on ${p ? '' : 'gone'}`} title={p?.text || t('preset.gone')}>
            {p ? `${p.kind} · ${p.name}` : id}<i className="x" title={t('preset.removeTitle')} onClick={() => removeWorkPreset(wid, id)}>✕</i></span>; })}
          {!w.workPresets.length && <span className="muted small dropph">{t('preset.dropHere')}</span>}
        </div>
        <div className="muted small">{t('origin.workPresetsHint')}</div>
      </Sec>
      <Sec t={t('origin.sec.steps')}>
        <table className="ovtbl">
          <thead><tr><th>#</th><th>{t('ov.step')}</th><th className="n">{t('ov.regions')}</th><th className="n">{t('ov.results')}</th><th>{t('ov.pick')}</th><th>{t('ov.state')}</th></tr></thead>
          <tbody>{w.steps.map((s, i) => <tr key={s.id} onClick={() => ui(wid, x => { x.cur = i; x.origin = false; })} title={t('ov.open')}>
            <td className="no">{i + 1}</td><td className="nm">{stepTitle(s)}</td>
            <td className="n">{addsOf(w, s).length + cutsOf(w, s).length}</td><td className="n">{s.results.length}</td>
            <td>{s.pick != null ? <span className="star">★ #{s.pick + 1}</span> : <span className="muted">—</span>}</td>
            <td>{s.status === 'gen' ? <span className="st gen">{t('ov.st.gen')}</span> : s.stale ? <span className="st stale">{t('ov.st.stale')}</span>
              : s.pick != null ? <span className="st ok">{t('ov.st.picked')}</span> : s.results.length ? <span className="st">{t('ov.st.choose')}</span> : <span className="muted">{t('ov.st.none')}</span>}</td>
          </tr>)}</tbody>
        </table>
      </Sec>
    </>
  );
}

/** 표정·행동·착용 고르기 + 세트 (원본 화면). 칩 하나 = 단계 하나, 단계마다 기준 그림에서 따로 생성 */
function VariantPanel({ wid, setPeek }: { wid: string; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!, assets = useStore(s => s.assets), conf = useStore(s => s.saveConf), running = useStore(s => !!s.runs[wid]);
  const t = useT(L), tpl = w.tpl!;
  const [txt, setTxt] = useState(''), [dir, setDir] = useState(''), [busy, setBusy] = useState(false);
  const chips = addonOf(w)?.chips ?? [];
  const own = assets.find(a => a.id === w.bg?.assetId);
  const target = normDir(dir || (own ? `${srcPath(own.src)}/${own.dir}` : conf.tempDir || ''));
  const wdrop = useDrop(d => d.t === 'asset' || d.t === 'image', d => { const x = fromDrag(d); if (x) addWearItem(wid, x); });
  const add = () => { const v = txt.trim(); if (!v) return; if (tpl === 'wear') addWearItem(wid, { key: 'txt-' + uid('x'), name: v, url: null, path: '' }); else addVariantText(wid, v); setTxt(''); };
  const steps = w.steps.filter(s => s.variant);
  const ready = steps.filter(s => s.results.length).length;
  const pick = async () => { setBusy(true); try { const x = await api.pickFolder(target, t('save.pickTitle')); if (x.path) setDir(normDir(x.path)); } catch { /* 취소 */ } finally { setBusy(false); } };
  return (
    <>
      <Sec t={t(`var.sec.${tpl}` as 'var.sec.face')}>
        {chips.length > 0 && <div className="vchips">{chips.map(c => { const on = w.steps.some(s => s.chip === c.key);
          return <span key={c.key} className={`vchip ${on ? 'on' : ''}`} title={c.prompt} onClick={() => toggleChip(wid, c)}>{on ? '✓ ' : ''}{getLang() === 'en' ? c.en : c.ko}</span>; })}</div>}
        {tpl === 'wear' && <div className={`slot wide ${wdrop.over ? 'over' : ''}`} {...wdrop.props}>{t('var.wearDrop')}</div>}
        <div className="row" style={{ marginTop: 6 }}>
          <input value={txt} placeholder={t(`var.textPh.${tpl}` as 'var.textPh.face')} style={{ width: 240 }} onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === 'Enter' && add()} />
          <button disabled={!txt.trim()} onClick={add}>{t('var.add')}</button>
        </div>
        <div className="muted small">{t(`var.hint.${tpl}` as 'var.hint.face')}</div>
        {sharedRegions(w) && <div className="row" style={{ marginTop: 6 }}>{w.regions.filter(r => r.step === SHARED).map(r => <RegionChip key={r.id} wid={wid} r={r} setPeek={setPeek} />)}{!w.regions.some(r => r.step === SHARED) && <span className="warn small">{t('var.needFace')}</span>}</div>}
      </Sec>
      <Sec t={t('var.sec.set')}>
        {!steps.length ? <span className="muted">{t('var.empty')}</span> : <div className="vset">{steps.map(s => { const i = w.steps.indexOf(s), k = s.pick ?? (s.results.length ? 0 : -1);
          return <div key={s.id} className="vcell" onClick={() => ui(wid, x => { x.cur = i; x.origin = false; x.viewRes = k >= 0 ? k : null; })}>
            {k >= 0 ? <img src={abs(s.results[k].url)} /> : <div className="ph0">{s.status === 'gen' ? '⟳' : t('var.notYet')}</div>}
            <span>{s.variant}{k >= 0 ? ` · ${s.pick != null ? '★' : ''}#${k + 1}` : ''}{s.results[k]?.saved ? ' ✓' : ''}</span></div>; })}</div>}
        <div className="row" style={{ marginTop: 8 }}>
          <button className="pri" disabled={!steps.length || running || !w.bg} onClick={() => generateAll(wid)}>{running ? t('var.running') : t('var.runAll', { n: steps.length })}</button>
          <span className="sp" />
          <button className="pri" disabled={!ready || !target} onClick={() => saveSet(wid, target)}>{t('var.saveSet', { n: ready })}</button>
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <span className="muted small" style={{ flex: 'none' }}>{t('var.saveTo')}</span><code className="vdir" title={target}>{target || '-'}</code>
          <button disabled={busy} onClick={pick}>{t('save.change')}</button>
        </div>
        <div className="muted small">{t('var.setHint', { name: w.bg?.name || w.title })}</div>
      </Sec>
    </>
  );
}

/** 영역 칩: 누르면 무대에 그 영역을 보여 주고 고름 (크게 보던 그림·결과는 닫고, 영역 보기가 꺼져 있으면 켬) */
function RegionChip({ wid, r, setPeek }: { wid: string; r: Work['regions'][number]; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!;
  const t = useT(L);
  const k = r.step === '*' ? 'keep' : r.op, hid = !!w.ui.hidden?.includes(r.id);
  return <span className={`rchip ${k} ${w.ui.selR === r.id ? 'sel' : ''} ${hid ? 'hid' : ''}`} onClick={() => { setPeek(null); ui(wid, x => { x.hidden = x.hidden?.filter(id => id !== r.id); x.selR = r.id; x.tool = 'select'; x.origin = x.origin && r.step === '*'; x.viewRes = null; x.cmp2 = null; x.overview = false; if (x.maskView === 'off') x.maskView = 'color'; }); }}>
    <b className="eye" title={hid ? t('chip.show') : t('chip.hide')} onClick={e => { e.stopPropagation(); ui(wid, x => {
      x.hidden = hid ? (x.hidden ?? []).filter(id => id !== r.id) : [...(x.hidden ?? []), r.id]; if (!hid && x.selR === r.id) x.selR = null; }); }}>👁</b>
    {r.step === '*' ? '🔒' : r.op === 'add' ? '＋' : '－'} {regionLabel(w, r)} {r.kind === 'rect' ? '▭' : r.kind === 'ellipse' ? '◯' : '⬠'}
    <i onClick={e => { e.stopPropagation(); updateWork(wid, x => { x.regions = x.regions.filter(z => z.id !== r.id); }); }}>✕</i></span>;
}

// ---------- 단계 ----------
function StepDetail({ wid, setPeek, peeking }: { wid: string; setPeek: (p: Peek | null) => void; peeking: boolean }) {
  const w = useStore(s => s.works[wid])!, presets = useStore(s => s.presets), i = w.ui.cur, s = w.steps[i];
  const t = useT(L);
  const up = (fn: (s: Step) => void) => updateWork(wid, x => fn(x.steps[i]));
  const t2i = isT2I(w, i), adds = addsOf(w, s), inU = inputUrl(w, i);
  return (
    <>
      <div className="dh"><h2>{t('step.title', { n: i + 1, title: stepTitle(s) })}</h2>{s.stale && <span className="b warn">{t('step.stale')}</span>}{!isVariant(w) && <RoleSeg wid={wid} i={i} />}<span className="sp" /><StepTools wid={wid} i={i} /></div>
      {shows(w, 'input') && <Sec t={t('step.sec.input')}>
        <div className="row">
          {inU === undefined ? <div className="ph0">{t('step.waiting')}</div> : <img className="thumb" src={abs(inU ?? blankUrl(w.size.w, w.size.h))} onClick={() => {
            if (!inU) return;
            /* 영역을 쓰는 단계: 작업 화면을 「입력 + 영역」 편집 화면으로. 아니면 입력 그림만 크게 */
            if (shows(w, 'regions')) { setPeek(null); ui(wid, x => { x.viewRes = null; x.cmp2 = null; x.origin = false; x.overview = false; x.maskView = 'color'; }); }
            else setPeek({ url: inU, label: t('step.inputPeek') });
          }} />}
          <div className="muted small">{isVariant(w) ? (w.bg ? t('step.input.base', { name: w.bg.name, path: w.bg.path }) : t('step.input.noBase')) : i === 0 ? (w.bg ? t('step.input.origin', { name: w.bg.name, path: w.bg.path }) : t('step.input.blank', { w: w.size.w, h: w.size.h })) : inU === undefined ? t('step.input.pending', { n: i }) : t('step.input.from', { n: i, k: (w.steps[i - 1].pick ?? 0) + 1 })}{shows(w, 'regions') && <><br />{t(sharedRegions(w) ? 'step.input.drawShared' : 'step.input.drawHint')}</>}</div>
        </div>
      </Sec>}
      {shows(w, 'regions') && <Sec t={t('step.sec.mask')}>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {adds.length ? <MaskThumb w={w} s={s} onClick={() => { setPeek(null); ui(wid, x => { /* 다른 그림을 보는 중이면 바로 흑백 마스크, 아니면 흑백 ↔ 색 */ x.maskView = peeking || x.viewRes != null || x.maskView !== 'bw' ? 'bw' : 'color'; x.viewRes = null; }); }} /> : <div className="ph0">{t('step.noMask')}</div>}
          <div style={{ flex: 1 }}>
            <div className="row">{[...regsOf(w, s), ...keepsOf(w)].map(r => <RegionChip key={r.id} wid={wid} r={r} setPeek={setPeek} />)}{!regsOf(w, s).length && !keepsOf(w).length && <span className="muted">{t('step.noRegions')}</span>}</div>
            <div className="muted small" style={{ marginTop: 6 }}>{adds.length ? t('step.maskStats', { add: adds.length, cut: cutsOf(w, s).length, keep: keepsOf(w).length })
              : <span className="warn">{t('step.noAdd')}{t2i ? t('step.noAdd.t2i') : t('step.noAdd.whole')}{keepsOf(w).length ? t('step.noAdd.keeps') : ''}</span>}</div>
          </div>
        </div>
      </Sec>}
      {shows(w, 'item') && <Sec t={t('step.sec.item')}><ItemSection wid={wid} i={i} setPeek={setPeek} /></Sec>}
      {shows(w, 'refs') && <Sec t={t('step.sec.refs')}><RefsSection wid={wid} i={i} setPeek={setPeek} /></Sec>}
      {!shows(w, 'item') && shows(w, 'props') && <Sec t={t('step.sec.wear')}><ExtraRow wid={wid} i={i} grp="prop" setPeek={setPeek} slot={t('item.propSlot')} /></Sec>}
      {!shows(w, 'item') && shows(w, 'pose') && <Sec t={t('step.sec.pose')}><ExtraRow wid={wid} i={i} grp="pose" setPeek={setPeek} slot={t('item.poseSlot', { pose: poseName(s) })} /></Sec>}
      <Sec t={t('step.sec.prompt')}><PromptSection wid={wid} i={i} setPeek={setPeek} /></Sec>
      <Sec t={t('step.sec.results')}><Results wid={wid} i={i} /></Sec>
      {shows(w, 'next') && w.tpl && w.ui.viewRes != null && s.results[w.ui.viewRes] && <Sec t={t('tpl.next')}><div className="row">{(addonOf(w)?.next ?? []).filter(n => ADDONS[n]).map((n, j) => <button key={n} className={j === 0 ? 'pri' : ''} onClick={() => fromResult(wid, i, w.ui.viewRes!, n)}>{ADDONS[n].icon} {atext(ADDONS[n], 'from', { k: w.ui.viewRes! + 1 })}</button>)}<span className="muted small">{t('tpl.fromHint')}</span></div></Sec>}
      {w.ui.viewRes != null && s.results[w.ui.viewRes] && <Sec t={t('step.sec.save')}><SaveBox wid={wid} i={i} k={w.ui.viewRes} /></Sec>}
    </>
  );
}

function MaskThumb({ w, s, onClick }: { w: Work; s: Step; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current!, m = maskCanvas(w, s), k = 160 / m.height; c.width = m.width * k; c.height = 160; c.getContext('2d')!.drawImage(m, 0, 0, c.width, c.height); });
  return <canvas ref={ref} className="thumb" onClick={onClick} title={tr(L, 'mask.thumbTitle')} />;
}

/** 리소스 끌기 → 그림 주소·이름·경로 */
function fromDrag(d: DragPayload): { key: string; name: string; url: string | null; path: string; asset?: Asset } | null {
  if (d.t === 'sample') return { key: 'pose-sample', name: tr(L, 'drag.sampleName'), url: poseSample(), path: tr(L, 'drag.samplePath') };
  if (d.t !== 'asset' && d.t !== 'image') return null;
  const a = useStore.getState().assets.find(x => x.id === d.assetId); if (!a) return null;
  const im = d.t === 'image' ? a.images.find(x => x.file === d.file) : a.images[a.cover];
  return { key: `${a.id}/${im?.file || ''}`, name: a.name, url: im?.url || null, path: im ? `${a.dir}/${im.file}` : tr(L, 'drag.noImage', { dir: a.dir }), asset: a };
}

function ItemSection({ wid, i, setPeek }: { wid: string; i: number; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!, s = w.steps[i];
  const t = useT(L), tc = useT(common);
  const [txt, setTxt] = useState('');
  const itemDrop = useDrop(d => d.t === 'asset' || d.t === 'image', d => { const x = fromDrag(d); if (x?.asset) setItem(wid, i, x.asset, d.t === 'image' ? d.file : undefined); });
  const refDrop = useDrop(d => d.t === 'asset' || d.t === 'image', d => {
    const x = fromDrag(d); if (!x?.asset) return;
    if (!s.item || x.asset.kind === 'background') return setItem(wid, i, x.asset, d.t === 'image' ? d.file : undefined);
    if (!x.url) return flash(t('flash.noImage'));
    updateWork(wid, q => { const st = q.steps[i]; if (!st.refs.some(r => r.url === x.url)) st.refs.push({ url: x.url!, path: x.path }); }); flash(t('flash.refAdded', { path: x.path }));
  });
  if (!s.item) return (
    <div className="row">
      <div className={`slot wide ${itemDrop.over ? 'over' : ''}`} {...itemDrop.props}>{t('item.drop')}</div>
      <input placeholder={t('item.textPh')} value={txt} onChange={e => setTxt(e.target.value)} style={{ width: 220 }}
        onKeyDown={e => { if (e.key === 'Enter' && txt.trim()) { updateWork(wid, q => { q.steps[i].item = { assetId: null, name: txt.trim(), kind: 'object' }; }); setTxt(''); } }} />
      <button disabled={!txt.trim()} onClick={() => { updateWork(wid, q => { q.steps[i].item = { assetId: null, name: txt.trim(), kind: 'object' }; }); setTxt(''); }}>{t('item.add')}</button>
      <span className="muted small">{t('item.promptOnly')}</span>
    </div>
  );
  const it = s.item, opt = isPerson(s) ? null : <i className="opt">{t('item.opt')}</i>;
  return (
    <>
      <div className="row"><b>{!it.assetId ? '✎' : it.kind === 'character' ? '👤' : '📦'} {it.name}</b><span className="pill">{tc(`kind.${it.kind}` as const)}</span>
        {it.assetId && <button className="link" onClick={() => openTab({ id: 'a-' + it.assetId, type: 'asset', assetId: it.assetId! })}>{t('item.details')}</button>}
        <span className="sp" /><button onClick={() => updateWork(wid, q => { const st = q.steps[i]; st.item = null; st.refs = []; st.extras = st.extras.filter(x => x.use === 'style'); })} title={t('item.clearTitle')}>{t('item.clear')}</button></div>
      <div className="sub">{t('item.refsHead', { name: it.name })}</div>
      <div className="row top">
        {s.refs.map((r, j) => <div key={r.url} className="pic"><img src={abs(r.url)} onClick={() => setPeek({ url: r.url, label: t('img.label', { n: j + r0(w, i), name: it.name }) })} title={r.path} />
          <span className="x" onClick={() => updateWork(wid, q => { q.steps[i].refs.splice(j, 1); })}>✕</span>{t('img.n', { n: j + r0(w, i) })}</div>)}
        <div className={`slot ${refDrop.over ? 'over' : ''}`} {...refDrop.props}>＋ {it.name}<br />{t('item.refSlotImg')}<br />{t('dropHere')}</div>
      </div>
      {(shows(w, 'props') || s.extras.some(x => USES[x.use].g === 'prop')) && <ExtraRow wid={wid} i={i} grp="prop" setPeek={setPeek} noSlot={!shows(w, 'props')} title={<>{isPerson(s) ? t('item.props.person', { name: it.name }) : t('item.props.thing', { name: it.name })}{opt}</>} slot={t('item.propSlot')} />}
      {(shows(w, 'pose') || s.extras.some(x => x.use === 'pose')) && <ExtraRow wid={wid} i={i} grp="pose" setPeek={setPeek} noSlot={!shows(w, 'pose')} title={<>{poseName(s)}: {isPerson(s) ? t('item.pose.person') : t('item.pose.thing')}{opt}</>} slot={t('item.poseSlot', { pose: poseName(s) })} />}
    </>
  );
}

/** 참고 그림만 (처음부터 그리기·인물 생성): 대상 없이 아무 그림이나 넣고 프롬프트에서 그림 번호로 가리킴 */
function RefsSection({ wid, i, setPeek }: { wid: string; i: number; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!, s = w.steps[i];
  const t = useT(L);
  const drop = useDrop(d => d.t === 'asset' || d.t === 'image' || d.t === 'sample', d => {
    const x = fromDrag(d); if (!x) return; if (!x.url) return flash(t('flash.noImage'));
    updateWork(wid, q => { const st = q.steps[i]; if (!st.refs.some(r => r.url === x.url)) st.refs.push({ url: x.url!, path: x.path }); }); flash(t('flash.refAdded', { path: x.path }));
  });
  return (
    <>
      <div className="row top">
        {s.refs.map((r, j) => <div key={r.url} className="pic"><img src={abs(r.url)} title={r.path} onClick={() => setPeek({ url: r.url, label: t('img.label', { n: j + r0(w, i), name: r.path.split('/').pop() || '' }) })} />
          <span className="x" onClick={() => updateWork(wid, q => { q.steps[i].refs.splice(j, 1); })}>✕</span>{t('img.n', { n: j + r0(w, i) })}</div>)}
        <div className={`slot ${drop.over ? 'over' : ''}`} {...drop.props}>{t('refs.slot')}<br />{t('dropHere')}</div>
      </div>
      <div className="muted small">{t('refs.hint')}</div>
    </>
  );
}

function ExtraRow({ wid, i, grp, title, slot, setPeek, compact, noSlot }: { wid: string; i: number; grp: UseGroup; title?: ReactNode; slot: string; setPeek: (p: Peek | null) => void; compact?: boolean; noSlot?: boolean }) {
  const w = useStore(s => s.works[wid])!, s = w.steps[i];
  const t = useT(L);
  const drop = useDrop(d => d.t === 'asset' || d.t === 'image' || d.t === 'sample', d => { const x = fromDrag(d); if (x) addExtra(wid, i, grp, { key: x.key, name: x.name, url: x.url, path: x.path }); });
  const list = exOrder(s).filter(j => USES[s.extras[j].use].g === grp);
  return (
    <>
      {title && <div className="sub">{title}</div>}
      <div className={`row top ${compact ? 'compact' : ''}`}>
        {list.map(j => { const x = s.extras[j], n = exNo(w, i, j); return (
          <div key={x.key} className="pic">
            {x.url ? <img src={abs(x.url)} title={x.path} onClick={() => setPeek({ url: x.url!, label: t('img.label', { n, name: x.name }) })} /> : <div className="noimg" title={t('extra.noImgTitle')}>✎<small>{t('extra.textOnly')}</small></div>}
            <span className="x" onClick={() => updateWork(wid, q => { q.steps[i].extras.splice(j, 1); })}>✕</span>{n ? t('img.label', { n, name: x.name }) : x.name}
            {grp === 'prop' && <div className="uchips">{propUses(s).map(u2 => <span key={u2} className={x.use === u2 ? 'on' : ''} onClick={() => updateWork(wid, q => { q.steps[i].extras[j].use = u2; })}>{USES[u2].ko}</span>)}</div>}
          </div>); })}
        {!noSlot && <div className={`slot ${compact ? 'sm' : ''} ${drop.over ? 'over' : ''}`} {...drop.props}>{slot}<br />{t('dropHere')}</div>}
      </div>
    </>
  );
}

function PromptSection({ wid, i, setPeek }: { wid: string; i: number; setPeek: (p: Peek | null) => void }) {
  const w = useStore(s => s.works[wid])!, presets = useStore(s => s.presets), s = w.steps[i];
  const t = useT(L), tl = useT(LL);
  const up = (fn: (s: Step) => void) => updateWork(wid, x => fn(x.steps[i]));
  const t2i = isT2I(w, i), adds = addsOf(w, s), inU = inputUrl(w, i);
  const hint = !t2i && insertsItem(w, s, adds.length > 0) ? (isPerson(s) ? 'prompt.insertHint.person' as const : 'prompt.insertHint.thing' as const) : null;
  const nImg = s.refs.length + s.extras.filter(x => x.url).length;   // 그림 1 뒤에 붙는 그림 수

  // 단계에 끌어 놓아도 원본의 작업 프리셋으로 들어감 (프리셋은 원본에서만 관리)
  const pdrop = useDrop(d => d.t === 'preset' || d.t === 'pfolder', d => { const ids = d.t === 'preset' ? [d.presetId] : d.t === 'pfolder' ? presetsIn(d.folderId) : []; flash(t('flash.workPresetsAdded', { n: addWorkPresets(wid, ids) })); });
  const refs: ReactNode[] = [];
  if (!t2i) refs.push(<span key="in"><b>{t('img.n', { n: 1 })}</b> {t('ref.input')}</span>);
  if (sendsMask(w, s, i)) refs.push(<span key="m"><b>{t('ref.mask')}</b> {t('ref.maskHint')}</span>);
  s.refs.forEach((r, j) => refs.push(<span key={r.url}><b>{t('img.n', { n: j + r0(w, i) })}</b> {shows(w, 'item') && s.item ? s.item.name : r.path.split('/').pop()}</span>));
  exOrder(s).forEach(j => { const x = s.extras[j], n = exNo(w, i, j), sen = exSentence(w, i, x, j), u2 = USES[x.use].g === 'pose' ? poseName(s) : USES[x.use].ko;
    refs.push(<a key={x.key} className="ins" title={t('ref.insTitle', { sen })} onClick={() => { if (s.prompt.includes(sen)) return flash(t('flash.dupSentence')); up(st => { st.prompt = st.prompt.replace(/\s*$/, '') + (st.prompt.trim() ? '\n' : '') + sen; }); flash(t('flash.inserted', { sen })); }}>{n ? <b>{t('img.n', { n })} </b> : null}{x.name} · {u2} ＋</a>); });
  // 프롬프트 칸의 예시 문장: 참고 그림이 있으면 그 번호로, 사람이면 자세, 물건이면 놓인 자리
  const ex = s.item ? t('prompt.ex', { ref: s.refs.length ? r0(w, i) : '', person: isPerson(s) ? 1 : 0, name: s.item.name, light: isT2I(w, i) ? 0 : 1 }) : '';
  const can = s.status !== 'gen' && inU !== undefined && (!!s.item || !!s.prompt.trim());
  const [eng] = useEngineConf(), mn = mainNode(eng), lockSize = sendsMask(w, s, i) || sendsKeep(w, s, i);   // 그림 크기: 대표 노드의 크기 목록에서 고름. 마스크 단계는 작업 크기 고정
  const used = stepPresets(w, s);
  const [fold, setFold] = useState(false);   // 프롬프트 칸 접기 (접으면 한 줄 미리보기)
  return (
    <div className="prompt">
      <div>
        <div className="hd fold" onClick={() => setFold(f => !f)}><span className={`chev ${fold ? '' : 'open'}`}>▸</span>{t('prompt.head')}
          {(refs.length > 0 || hint) && <span onClick={e => e.stopPropagation()} style={{ marginLeft: 6 }}><Help>{refs.length > 0 && <div className="helprefs">{refs}</div>}{hint && <div>{t(hint)}</div>}</Help></span>}</div>
        {fold
          ? <div className="pfold" title={s.prompt} onClick={() => setFold(false)}>{s.prompt.trim() ? s.prompt.replace(/\s+/g, ' ') : <span className="muted">{t('prompt.empty')}</span>}</div>
          : <textarea value={s.prompt} rows={4} onChange={e => up(st => { st.prompt = e.target.value; })}
          placeholder={t2i ? t('prompt.ph.t2i') : ex || (adds.length ? t('prompt.ph.mask') : t('prompt.ph.whole'))} />}
        {s.extras.length > 0 && <div className="muted small">{t('prompt.extrasHint', { pose: poseName(s) })}</div>}
        <div className={`pset ${pdrop.over ? 'over' : ''}`} {...pdrop.props} title={t('preset.stepTitle')}>
          <span className="pl">{t('preset.head')}</span>
          {w.workPresets.map(id => { const p = presets.find(q => q.id === id); if (!p) return null; const on = !s.presetsOff?.includes(id);
            return <span key={id} className={`pc ${on ? 'on' : 'off'}`} title={p.text + '\n' + t(on ? 'preset.turnOff' : 'preset.turnOn')}
              onClick={() => up(st => { st.presetsOff = on ? [...(st.presetsOff || []), id] : (st.presetsOff || []).filter(q => q !== id); })}>{on ? '✓ ' : ''}{p.kind} · {p.name}</span>; })}
          {!w.workPresets.length && <span className="muted small">{t('preset.none')}</span>}
          <a className="link small" onClick={() => ui(wid, x => { x.origin = true; x.overview = false; })}>{t('preset.manage')}</a>
        </div>
        {s.extras.some(x => USES[x.use].g === 'style') && <div className="stl"><span className="muted small">{t('style.legacy')}</span><ExtraRow wid={wid} i={i} grp="style" setPeek={setPeek} slot="" compact noSlot /></div>}
        <details className="full"><summary>{t('prompt.full')} {used.length ? t('prompt.fullPresets', { n: used.length }) : ''}</summary><pre>{fullPrompt(w, s, presets) || t('prompt.empty')}</pre></details>
      </div>
      <div className="run">
        <div className="muted small one">{t('run.sent')}{t2i ? t('run.prompt') : t('run.inputPrompt')}{sendsMask(w, s, i) ? t('run.mask') : ''}{nImg ? t('run.images', { n: nImg }) : ''}</div>
        {(t2i ? 0 : 1) + nImg > MAX_IMAGES && <div className="warn small">{t('run.over', { n: (t2i ? 0 : 1) + nImg, max: MAX_IMAGES })}</div>}
        {t2i ? <span className="small" style={{ color: '#9fc0ff' }}>{t('run.t2i')}</span>
          : adds.length ? <><div className="row small" style={{ gap: 6 }}><label className="row" style={{ gap: 6, cursor: 'pointer' }}><input type="checkbox" checked={!s.noMask} onChange={e => up(st => { if (e.target.checked) delete st.noMask; else st.noMask = true; })} />{t('mask.send')}</label><Help>{t(s.noMask ? 'mask.offTip' : 'mask.onTip')}</Help></div>
            {s.noMask && <div className="small one warn">{t('mask.off')}</div>}</>
          : shows(w, 'regions') ? <span className="warn small">{t('run.noRegion')}</span> : <span className="small" style={{ color: '#9fc0ff' }}>{t('run.whole')}</span>}
        <div className="freedom" title={t('free.tip')}>
          <span className="muted small">{t('free.label')}</span>
          <div className="seg2">{(['strict', 'normal', 'free'] as const).map(f => <button key={f} className={freedomOf(s) === f ? 'on' : ''} onClick={() => up(st => { if (f === 'normal') delete st.freedom; else st.freedom = f; })}>{tl(`freedom.${f}`)}</button>)}</div>
        </div>
        <div className="muted small">{t(`free.hint.${freedomOf(s)}`)}</div>
        <Dropdown value={s.count} options={[1, 2, 4, 8, 16].map(n => ({ value: n, label: t('run.count', { n }) }))} onChange={v => up(st => { st.count = v; })} />
        {mn && (lockSize ? <div className="muted small" title={t('run.sizeLockTip')}>{t('run.sizeLock', { w: w.size.w, h: w.size.h })}</div>
          : <><Dropdown value={s.genSize && s.genSize !== mn.size && NODE_SIZES.includes(s.genSize) ? s.genSize : ''} title={t('run.sizeTip')}
              options={[{ value: '', label: t('run.sizeDef', { size: mn.size.replace('x', '×') }) }, ...NODE_SIZES.filter(z => z !== mn.size).map(z => ({ value: z, label: z.replace('x', '×') }))]}
              onChange={v => up(st => { if (v) st.genSize = v; else delete st.genSize; })} />
            {s.genSize && i < w.steps.length - 1 && (([a, b]) => Math.abs(a / b - w.size.w / w.size.h) > 0.01)(s.genSize.split('x').map(Number)) && <div className="warn small">{t('run.sizeAspect', { w: w.size.w, h: w.size.h })}</div>}</>)}
        <div className="seedrow">
          <Dropdown value={s.seedMode} options={[{ value: 'rand' as Step['seedMode'], label: t('seed.rand') }, { value: 'fix' as Step['seedMode'], label: t('seed.fix') }]} onChange={v => up(st => { st.seedMode = v; })} />
          {s.seedMode === 'fix' && <input type="number" placeholder={t('seed.ph')} value={s.seed ?? ''} onChange={e => up(st => { st.seed = e.target.value === '' ? null : Math.floor(+e.target.value); })} />}
          <Help>{t('seed.help')}</Help>
        </div>
        <div className="muted small one">{s.seedMode === 'fix' ? (Number.isFinite(s.seed) ? t('seed.range', { count: s.count, a: s.seed as number, b: (s.seed as number) + s.count - 1 }) : t('seed.enter')) : null}
          {s.seedMode === 'fix' && w.ui.viewRes != null && s.results[w.ui.viewRes] && s.seed !== s.results[w.ui.viewRes].seed && ' · '}
          {w.ui.viewRes != null && s.results[w.ui.viewRes] && s.seed !== s.results[w.ui.viewRes].seed && <a className="link" onClick={() => up(st => { st.seedMode = 'fix'; st.seed = st.results[w.ui.viewRes!].seed; })}>{t('seed.useResult', { k: w.ui.viewRes + 1 })}</a>}</div>
        <div className="r2">
          <button className="pri" disabled={!can} onClick={() => generate(wid, i)}>{s.status === 'gen' ? t('gen.running', { p: s.progress, n: s.count }) : s.results.length ? t('gen.again') : t('gen.step', { n: i + 1 })}</button>
          {s.status === 'gen' ? <button onClick={() => stopGen(wid, i)}>{t('gen.stop')}</button>
            : <button onClick={() => generateAll(wid)} title={t('gen.allTitle')}>{t('gen.all')}</button>}
        </div>
        {inU === undefined && <div className="warn small">{t('gen.needPick', { n: i })}</div>}
      </div>
    </div>
  );
}

function Results({ wid, i }: { wid: string; i: number }) {
  const w = useStore(s => s.works[wid])!, s = w.steps[i], u = w.ui;
  const t = useT(L);
  const remote = useStore(st => Object.values(st.jobs).find(j => j.wid === wid && j.sid === s.id)?.remote);
  if (!s.results.length && !s.fails?.length && s.status !== 'gen') return <span className="muted">{t('res.empty')}</span>;
  const stText = (x: { status: string; position?: number }) => x.status === 'queued' ? t('res.queued') + (x.position ? ' · ' + t('res.position', { n: x.position }) : '') : x.status === 'running' ? t('res.running') : x.status;
  return (
    <>
      <div className="muted small">{t('res.help')}</div>
      <div className="grid">
        {s.results.map((r, k) => (
          <div key={r.id} className={`th ${u.viewRes === k ? 'view' : ''} ${u.cmp2 === k ? 'cmp' : ''} ${s.pick === k ? 'pick' : ''}`}
            onClick={e => ui(wid, x => { if ((e.ctrlKey || e.metaKey) && x.viewRes != null && x.viewRes !== k) x.cmp2 = x.cmp2 === k ? null : k; else { x.viewRes = x.viewRes === k ? null : k; x.cmp2 = null; } x.origin = false; })}>
            <img src={abs(r.url)} />
            {r.remote && <span className="jid" title={t('res.jobTitle')}>job {r.remote}</span>}
            <span className="n">#{k + 1} · {r.seed}</span>
            <span className={`star ${s.pick === k ? 'on' : ''}`} title={t('res.pickTitle')} onClick={e => { e.stopPropagation(); setPick(wid, i, s.pick === k ? null : k); }}>★</span>
            <span className={`save ${r.saved ? 'done' : ''}`} title={r.saved ? t('res.savedTitle', { path: r.saved.path }) : t('step.sec.save')} onClick={e => { e.stopPropagation(); ui(wid, x => { x.viewRes = k; x.cmp2 = null; }); setTimeout(() => document.querySelector('.savebox')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }}>{r.saved ? '✓' : '💾'}</span>
          </div>
        ))}
        {s.fails?.map(f => (
          <div key={'f' + f.n} className="th failed" title={f.reason}>
            <span className="pinfo"><b>⚠ {t('res.failed', { n: f.n })}</b><span className="why">{f.reason}</span>{f.remote && <code title={t('res.jobTitle')}>job {f.remote}</code>}</span>
          </div>
        ))}
        {s.status === 'gen' && Array.from({ length: Math.max(0, s.count - s.results.length - (s.fails?.length ?? 0)) }, (_, k) => {
          const rm = remote?.[s.results.length + (s.fails?.length ?? 0) + k];
          return <div key={'p' + k} className="th pending">{rm
            ? <span className="pinfo"><span>⟳ {stText(rm)}</span><code title={t('res.jobTitle')}>job {rm.id}</code></span>
            : <span>{k === 0 ? '⟳' : t('res.waiting')}</span>}</div>;
        })}
      </div>
    </>
  );
}

const BAD = /[\\/:*?"<>|]/;
const normDir = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '');
/** 이 단계가 중간인지 최종인지 고르기 */
export function RoleSeg({ wid, i }: { wid: string; i: number }) {
  const w = useStore(s => s.works[wid])!, t = useT(L), role = stepRole(w, i);
  return <div className="seg2 role" title={t('role.tip')}>{(['mid', 'final'] as const).map(r =>
    <button key={r} className={`${r} ${role === r ? 'on' : ''}`} onClick={() => updateWork(wid, x => { x.steps[i].role = r; })}>{t(`role.${r}`)}</button>)}</div>;
}
/** 결과 저장. 중간 단계 → 임시 저장 위치에 자동 이름(작업-단계_유닉스시간.jpg), 최종 단계 → 고른 폴더에 직접 쓴 이름.
 *  폴더는 이번만 바꿀 수 있음. 같은 이름이 있으면 서버가 이름(1).jpg … 로 저장 */
function SaveBox({ wid, i, k }: { wid: string; i: number; k: number }) {
  const w = useStore(s => s.works[wid])!, assets = useStore(s => s.assets), presets = useStore(s => s.presets), conf = useStore(s => s.saveConf), sources = useStore(s => s.sources);
  const s = w.steps[i], r = s.results[k];
  const t = useT(L), tc = useT(common);
  const [browse, setBrowse] = useState(false), [busy, setBusy] = useState(false);
  const role = stepRole(w, i);
  const d: SaveDraft = r.draft || { file: '', memo: '' };
  const setD = (p: Partial<SaveDraft>) => updateWork(wid, x => { const rr = x.steps[i].results[k]; rr.draft = { ...(rr.draft || { file: '', memo: '' }), ...p }; });
  if (r.saved) return (
    <div className="savebox">
      <div className="kv"><span>{t('save.saved')}</span><div className="path">✓ {/^([a-z]:|\/)/i.test(r.saved.path) ? r.saved.path : useStore.getState().root + '/' + r.saved.path}{r.saved.kind && <span className={`rolechip ${r.saved.kind}`}>{t(`role.${r.saved.kind}`)}</span>}</div>
        {r.saved.memo && <><span>{t('save.memo')}</span><div className="memo">{r.saved.memo}</div></>}
        <span /><div><button onClick={() => updateWork(wid, x => { delete x.steps[i].results[k].saved; })}>{t('save.again')}</button></div></div>
      <details className="full"><summary>{t('save.genInfo')}</summary><GenRows g={r.saved.gen} /></details>
    </div>
  );
  const midBase = `${safeName(w.title)}-${safeName(t('save.stepN', { n: i + 1 }))}`;
  // 최종: 지난번 위치 > 단계 대상의 자료 폴더 > 작업 배경의 자료 폴더
  const own = assets.find(a => a.id === s.item?.assetId) || assets.find(a => a.id === w.bg?.assetId);
  const dir = normDir(d.dir || (role === 'mid' ? conf.tempDir : conf.lastDir || (own ? `${srcPath(own.src)}/${own.dir}` : '')));
  const file = role === 'mid' ? '' : (d.file || `${safeName(w.title)}.jpg`), f = file.trim();
  const bad = !dir ? t(role === 'mid' ? 'save.bad.noTemp' : 'save.bad.noDir')
    : role === 'mid' ? '' : !f ? t('save.bad.file') : !/\.(jpe?g|png|webp)$/i.test(f) ? t('save.bad.ext') : BAD.test(f) ? t('save.bad.chars') : '';
  const inAsset = dir ? assets.find(a => normDir(`${srcPath(a.src)}/${a.dir}`).toLowerCase() === dir.toLowerCase()) : undefined;
  const pick = async () => {
    setBusy(true);
    try { const x = await api.pickFolder(dir || sources[0]?.path || '', t('save.pickTitle')); if (x.path) setD({ dir: normDir(x.path) }); }
    catch (e) { if ((e as { status?: number }).status === 409) flash(String((e as Error).message)); else setBrowse(true); }
    finally { setBusy(false); }
  };
  const go = () => saveResult(wid, i, k, { kind: role, dir, file: role === 'mid' ? `${midBase}_${Math.floor(Date.now() / 1000)}.jpg` : f, memo: inAsset ? d.memo : '' });
  return (
    <div className="savebox">
      <div className="kv">
        {!isVariant(w) && <><span>{t('save.role')}</span><div className="row"><RoleSeg wid={wid} i={i} /><span className="muted small">{t(role === 'mid' ? 'save.roleMidHint' : 'save.roleFinalHint')}</span></div></>}
        <span>{t('save.folder')}</span>
        <div className="savedir">
          {dir ? <code title={dir}>{dir}</code> : <em className="warn small">{bad}</em>}
          {d.dir && <span className="pill">{t('save.thisTime')}</span>}
          <button disabled={busy} onClick={pick}>{busy ? <><i className="spin" />{t('save.picking')}</> : t(dir ? 'save.change' : 'save.pick')}</button>
          {busy && <button className="ghost" onClick={() => api.cancelPick().catch(() => {})}>{t('save.cancel')}</button>}
          <Dropdown value="" placeholder={t('save.toAsset')} title={t('save.toAssetTip')}
            options={sources.flatMap(sr => { const mine = assets.filter(a => a.src === sr.id); return groupsOf(mine).flatMap(g => mine.filter(a => a.dir.split('/')[0] === g).map(a => ({ value: normDir(`${sr.path}/${a.dir}`), label: <>{a.name}<small className="ddsub">{a.dir.split('/').slice(1).join('/')}</small></>, group: sources.length > 1 ? `${sr.alias} / ${g}` : g }))); })}
            onChange={v => setD({ dir: v })} />
          {d.dir && <button className="link" onClick={() => setD({ dir: undefined })}>{t(role === 'mid' ? 'save.backToTemp' : 'save.backToLast')}</button>}
          {role === 'mid' && !conf.tempDir && <button className="link" onClick={() => setPanel('set')}>{t('save.openSettings')}</button>}
        </div>
        {browse && <><span /><FolderPicker start={dir || sources[0]?.path || ''} onPick={p => { setD({ dir: normDir(p) }); setBrowse(false); }} onClose={() => setBrowse(false)} /></>}
        <span>{t('save.file')}</span>
        {role === 'mid' ? <div className="path">{midBase}_<i>{t('save.unixTime')}</i>.jpg <span className="muted small">({t('save.autoName')})</span></div>
          : <input value={file} onChange={e => setD({ file: e.target.value })} />}
        <span>{t('save.path')}</span>
        <div className="path">{dir ? <>{dir}/<b>{role === 'mid' ? `${midBase}_…` + '.jpg' : f || '…'}</b></> : null}{bad && dir && <em>⚠ {bad}</em>}
          <div className="muted small">{t('save.dupHint')}{inAsset ? ' · ' + t('save.inAsset', { name: inAsset.name }) : ''}</div></div>
        {inAsset && <><span>{t('save.memo')}</span><textarea rows={3} value={d.memo} placeholder={t('save.memoPh')} onChange={e => setD({ memo: e.target.value })} /></>}
        <span /><div><button className="pri" disabled={!!bad || busy} onClick={go}>{t(role === 'mid' ? 'save.buttonMid' : 'save.button', { k: k + 1 })}</button></div>
      </div>
      <details className="full"><summary>{t(inAsset ? 'save.genAuto' : 'save.genNotRecorded')}</summary><GenRows g={genInfo(w, i, k, presets)} /></details>
    </div>
  );
}

