// 오른쪽 패널: 작업(열린 탭) / 리소스(소스 폴더 트리) / 프리셋
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useStore, railClick, setActive, newWork, renameWork, setEditWork, openTab, selectAssetImage, reloadLibrary, presetsDo, pfPath, setSelPF, flash, deleteWork, wfDo, moveWork, moveWFolder, delWFolder, addSource, removeSource, setSourceAlias, setTempDir, getPrefs, setPrefs, resetLayout, type Prefs } from '../../store';
import { dragProps, useDrop, InlineInput, Confirm2, Svg, ICON } from '../common';
import { TabClose, useTabLabel } from '../../App';
import { KINDS, type Asset, type Preset, type Tab, type Work } from '../../types';
import { extOf, fmtBytes } from '../../lib/images';
import { abs, api, BASE, BUILD_BASE, setServer, type DirList } from '../../api';
import { uid } from '../../lib/work';
import { useT, useLang, setLang, LANGS } from '../../i18n';
import S from '../../i18n/side';
import C from '../../i18n/common';
import { EngineSettings, EngineSummary, useEngineConf } from './EngineSettings';

/** 패널 접기 (오른쪽 아이콘 줄만 남김) */
function SideClose() {
  const t = useT(S);
  return <button className="sideclose" title={t('side.close')} onClick={() => railClick(useStore.getState().panel)}>»</button>;
}

export function SidePanel() {
  const panel = useStore(s => s.panel);
  return <div className="side">{panel === 'work' ? <WorkPanel /> : panel === 'res' ? <ResourcePanel /> : panel === 'set' ? <SettingsPanel /> : <PresetPanel />}</div>;
}

// ---------- 작업: 진행 중 (열린 탭) / 닫은 작업 (폴더로 정리) ----------
function WorkPanel() {
  const tabs = useStore(s => s.tabs), works = tabs.filter(t => t.type === 'work'), others = tabs.filter(t => t.type !== 'work'), tt = useT(S);
  const nClosed = useStore(s => Object.keys(s.works).length) - works.length;
  const [edit, setEdit] = useState<string | null>(null);
  const newFolder = () => { const id = uid('wf'); wfDo(wf => { wf.folders.push({ id, name: tt('work.newFolderName'), parent: null }); }); setEdit(id); setAcc('closed', true); };
  const [, rerender] = useState(0);
  const setAcc = (k: string, v: boolean) => { localStorage.setItem('scene-composer.acc.' + k, v ? '1' : '0'); rerender(x => x + 1); };
  return (
    <>
      <div className="sidehead"><SideClose /><span>{tt('work.head')}</span>
        <span className="hic"><button title={tt('work.newTitle')} onClick={() => newWork()}><Svg d={ICON.newWork} /></button></span></div>
      <div className="sidebody accs">
        <Acc id="open" title={tt('work.secOpen')} n={works.length + others.length} setAcc={setAcc}>
          {works.map(t => <OpenRow key={t.id} t={t} />)}
          <div className="ot add" onClick={() => newWork()}>{tt('work.add')}</div>
          {others.length > 0 && <div className="otg">{tt('work.othersGroup', { n: others.length })}</div>}
          {others.map(t => <OpenRow key={t.id} t={t} />)}
        </Acc>
        <Acc id="closed" title={tt('work.secClosed')} n={nClosed} setAcc={setAcc}
          act={<button title={tt('work.newFolder')} onClick={e => { e.stopPropagation(); newFolder(); }}><Svg d={ICON.newFolder} size={15} /></button>}>
          <ClosedWorks open={works.map(t => t.type === 'work' ? t.workId : '')} edit={edit} setEdit={setEdit} />
        </Acc>
      </div>
    </>
  );
}
/** VS Code 옆 패널처럼 접고 펴는 칸. 펼침 상태는 이 브라우저에 기억 */
function Acc({ id, title, n, act, setAcc, children }: { id: string; title: string; n: number; act?: ReactNode; setAcc: (k: string, v: boolean) => void; children: ReactNode }) {
  const open = localStorage.getItem('scene-composer.acc.' + id) !== '0';
  return (
    <div className={`acc ${open ? 'open' : ''}`}>
      <div className="acch" onClick={() => setAcc(id, !open)}>
        <span className="chev">›</span><span className="att">{title}</span><small>{n}</small><span className="sp" />
        {act && <span className="hic">{act}</span>}
      </div>
      {open && <div className="accb">{children}</div>}
    </div>
  );
}
/** 탭을 닫은 작업 — 폴더로 정리. 누르면 다시 열림, 끌어서 폴더로 옮김 */
function ClosedWorks({ open, edit, setEdit }: { open: string[]; edit: string | null; setEdit: (v: string | null) => void }) {
  const all = useStore(s => s.works), wf = useStore(s => s.wf), t = useT(S);
  const [fold, setFold] = useState<Record<string, boolean>>({});
  const list = Object.values(all).filter(w => !open.includes(w.id)).sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  const where = (wid: string) => wf.folders.some(f => f.id === wf.in[wid]) ? wf.in[wid] : null;   // 없어진 폴더면 맨 위
  // 폴더 안의 작업 · 폴더를 끄는 중이면 맨 위에 「폴더에서 꺼내기」 자리를 보여 줌
  const drag = useStore(s => s.drag);
  const inFolder = !!drag && ((drag.t === 'work' && !!where(drag.workId)) || (drag.t === 'wfolder' && !!wf.folders.find(f => f.id === drag.folderId)?.parent));
  const root = useDrop(d => d.t === 'work' || d.t === 'wfolder', d => { if (d.t === 'work') moveWork(d.workId, null); if (d.t === 'wfolder') moveWFolder(d.folderId, null); });
  const rows = (parent: string | null, dep: number): ReactNode[] => [
    ...wf.folders.filter(f => f.parent === parent).sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(f => {
      const isOpen = fold[f.id] !== false;
      const n = list.filter(w => where(w.id) === f.id).length;
      return <WFolderRow key={f.id} id={f.id} name={f.name} n={n} dep={dep} open={isOpen} toggle={() => setFold(o => ({ ...o, [f.id]: !isOpen }))} edit={edit === f.id} setEdit={setEdit}>
        {isOpen && rows(f.id, dep + 1)}</WFolderRow>;
    }),
    ...list.filter(w => where(w.id) === parent).map(w => <ClosedRow key={w.id} w={w} dep={dep} folder={parent} />),
  ];
  return (
    <div className={`wtree ${root.over ? 'over' : ''}`} {...root.props}>
      {inFolder && <div className={`wout ${root.over ? 'over' : ''}`}>{t('work.dropOut')}</div>}
      {rows(null, 0)}
      {!list.length && !wf.folders.length && <div className="hint">{t('work.closedEmpty')}</div>}
      <div className="hint">{t('work.closedHint')}</div>
    </div>
  );
}
/** 닫은 작업 한 줄. 다른 작업을 이 줄에 놓으면 이 줄과 같은 폴더로 옮김 */
function ClosedRow({ w, dep, folder }: { w: Work; dep: number; folder: string | null }) {
  const t = useT(S);
  const drop = useDrop(d => d.t === 'work' && d.workId !== w.id, d => { if (d.t === 'work') moveWork(d.workId, folder); });
  return (
    <div className={`ot closed ${drop.over ? 'over' : ''}`} style={{ paddingLeft: 6 + dep * 14 }} {...dragProps({ t: 'work', workId: w.id })} {...drop.props}
      onClick={() => openTab({ id: 'w-' + w.id, type: 'work', workId: w.id })} title={t('work.closedOpen')}>
      <span>🎬</span><span className="nm">{w.title}</span>
      <small className="muted">{t('work.steps', { n: w.steps.length })}</small>
      <span className="ract"><Confirm2 armed={t('work.delArmed')} title={t('work.delTitle')} onConfirm={() => deleteWork(w.id)}>🗑</Confirm2></span>
    </div>
  );
}

function WFolderRow({ id, name, n, dep, open, toggle, edit, setEdit, children }: { id: string; name: string; n: number; dep: number; open: boolean; toggle: () => void; edit: boolean; setEdit: (v: string | null) => void; children: ReactNode }) {
  const t = useT(S);
  const drop = useDrop(d => d.t === 'work' || (d.t === 'wfolder' && d.folderId !== id), d => { if (d.t === 'work') moveWork(d.workId, id); if (d.t === 'wfolder') moveWFolder(d.folderId, id); });
  return (
    <>
      <div className={`ot fold ${drop.over ? 'over' : ''}`} style={{ paddingLeft: 6 + dep * 14 }} {...dragProps({ t: 'wfolder', folderId: id })} {...drop.props}
        onClick={e => { e.stopPropagation(); toggle(); }} onDoubleClick={e => { e.stopPropagation(); setEdit(id); }}>
        <span className="tw">{open ? '▾' : '▸'}</span>📁
        {edit ? <InlineInput value={name} onDone={v => { if (v) wfDo(wf => { wf.folders.find(x => x.id === id)!.name = v; }); setEdit(null); }} /> : <span className="nm">{name}</span>}
        <small>{n}</small>
        <span className="ract"><button title={t('pre.rename')} onClick={e => { e.stopPropagation(); setEdit(id); }}>✎</button>
          <Confirm2 armed={t('pre.delArmed')} title={t('work.delFolder')} onConfirm={() => delWFolder(id)}>🗑</Confirm2></span>
      </div>
      {children}
    </>
  );
}
function OpenRow({ t }: { t: Tab }) {
  const active = useStore(s => s.active === t.id), label = useTabLabel(t), edit = useStore(s => t.type === 'work' && s.editWork === t.workId);
  const gen = useStore(s => t.type === 'work' ? s.works[t.workId]?.steps.find(x => x.status === 'gen') : undefined);
  const nres = useStore(s => t.type === 'work' ? s.works[t.workId]?.steps.reduce((n, x) => n + x.results.length, 0) : 0), tt = useT(S);
  return (
    <div className={`ot ${active ? 'on' : ''}`} onClick={() => setActive(t.id)}>
      <span>{t.type === 'work' ? '🎬' : t.type === 'asset' ? '📁' : '⚙'}</span>
      {edit && t.type === 'work'
        ? <InlineInput value={label} placeholder={tt('work.namePh')} onDone={v => { if (v) renameWork(t.workId, v); setEditWork(null); }} />
        : <span className="nm" onDoubleClick={() => t.type === 'work' && setEditWork(t.workId)} title={t.type === 'work' ? tt('work.renameTitle') : ''}>{label}</span>}
      {gen ? <span className="b gen">⟳ {gen.progress}/{gen.count}</span> : nres ? <span className="b new">{tt('work.results', { n: nres })}</span> : null}
      <TabClose t={t} />
    </div>
  );
}

// ---------- 리소스: 소스 폴더 트리 ----------
function ResourcePanel() {
  const assets = useStore(s => s.assets), sources = useStore(s => s.sources), t = useT(S);
  const [q, setQ] = useState(''), [open, setOpen] = useState<Record<string, boolean>>({});
  const match = (a: Asset) => !q || [a.name, a.id, ...a.tags, ...a.images.map(i => i.file + ' ' + i.memo)].join(' ').toLowerCase().includes(q.toLowerCase());
  const tog = (k: string) => setOpen(o => ({ ...o, [k]: !o[k] }));            // 대상: 처음엔 닫힘
  const togG = (k: string) => setOpen(o => ({ ...o, [k]: o[k] === false }));  // 소스 폴더 · 묶음: 처음엔 열림
  const pose = useMemo(() => ({ t: 'sample' as const, key: 'pose' }), []);
  return (
    <>
      <div className="sidehead"><SideClose /><span>{t('res.head')} <small>{t('res.assets', { n: assets.length })}</small></span>
        <span className="hic"><button title={t('res.rescan')} onClick={() => { reloadLibrary(); flash(t('res.rescanned')); }}><Svg d={ICON.reload} /></button></span></div>
      <div className="sidebody">
        <input className="search" placeholder={t('res.search')} value={q} onChange={e => setQ(e.target.value)} />
        {sources.map(sr => {
          const mine = assets.filter(a => a.src === sr.id), sk = 'src:' + sr.id, sOpen = open[sk] !== false;
          return (
            <div key={sr.id}>
              <div className="srch" title={t('res.srcTitle', { path: sr.path })} onClick={() => togG(sk)}>{sOpen || q ? '▾' : '▸'} <Svg d={ICON.folder} size={14} /> <span>{sr.alias}</span> <small>{mine.length}</small></div>
              {(sOpen || q) && groupsOf(mine).map(g => {
                const list = mine.filter(a => a.dir.split('/')[0] === g && match(a)), gk = sr.id + '/' + g, gOpen = open[gk] !== false;
                if (q && !list.length) return null;
                return (
                  <div key={g} className="ind">
                    <div className="tg" title={`${sr.path}/${g}`} onClick={() => togG(gk)}>{gOpen || q ? '▾' : '▸'} {g} <small>{list.length}</small></div>
                    {(gOpen || q) && list.map(a => <AssetRow key={a.id} a={a} q={q} open={!!open[a.id]} toggle={() => tog(a.id)} />)}
                  </div>
                );
              })}
              {!sr.ok && <div className="hint warn">{t('res.missing')}</div>}
            </div>
          );
        })}
        <div className="tg">{t('res.samples')}</div>
        <div className="tr file" {...dragProps(pose)} title={t('res.poseTitle')}>{t('res.pose')} <span className="ext">{t('res.poseExt')}</span></div>
        <div className="hint">{t('res.hint')}</div>
      </div>
    </>
  );
}
/** 묶음 폴더 이름 순서: places · characters · props 먼저, 나머지는 이름순 */
const FIRST = ['places', 'characters', 'props'];
/** 리소스 묶음 = 대상 폴더의 윗 폴더 이름 그대로 (places · characters · props 먼저) */
export function groupsOf(list: Asset[]) {
  const g = [...new Set(list.map(a => a.dir.split('/')[0]))];
  return g.sort((x, y) => ((FIRST.indexOf(x) + 1 || 99) - (FIRST.indexOf(y) + 1 || 99)) || x.localeCompare(y));
}

function AssetRow({ a, q, open, toggle }: { a: Asset; q: string; open: boolean; toggle: () => void }) {
  const cover = a.images[a.cover], t = useT(S);
  return (
    <>
      <div className="tr" {...dragProps({ t: 'asset', assetId: a.id })} onClick={toggle} onDoubleClick={() => openTab({ id: 'a-' + a.id, type: 'asset', assetId: a.id })} title={t('res.assetTitle', { dir: a.dir })}>
        <span className="tw">{a.images.length ? (open || q ? '▾' : '▸') : ' '}</span>
        {cover ? <img src={abs(cover.url)} /> : <span className="ph">✎</span>}
        <span className="nm">{a.name}</span><small>{a.images.length || t('res.textOnly')}</small>
      </div>
      {(open || q) && a.images.map(im => (
        <div key={im.file} className="tr file" {...dragProps({ t: 'image', assetId: a.id, file: im.file })} title={im.memo || im.file}
          onClick={() => { selectAssetImage(a.id, im.file); openTab({ id: 'a-' + a.id, type: 'asset', assetId: a.id }); }}>
          <img src={abs(im.url)} /><span className="nm">{im.file}</span>{im.gen && <span className="pill gen">{t('res.gen')}</span>}<span className="ext">{extOf(im.file)}</span>
        </div>
      ))}
    </>
  );
}

// ---------- 프리셋 ----------
function PresetPanel() {
  const folders = useStore(s => s.folders), presets = useStore(s => s.presets), sel = useStore(s => s.selPF), active = useStore(s => s.active);
  const [open, setOpen] = useState<Record<string, boolean>>({}), [edit, setEdit] = useState<string | null>(null), t = useT(S);
  const newFolder = () => { const id = uid('f'); presetsDo(s => { s.folders.push({ id, name: t('pre.newFolderName'), parent: sel }); }); setOpen(o => ({ ...o, [id]: true, ...(sel ? { [sel]: true } : {}) })); setEdit(id); };
  const newPreset = () => { const id = uid('p'); presetsDo(s => { s.presets.push({ id, folder: sel, kind: '내 프리셋', name: t('pre.newPresetName'), text: '' }); }); if (sel) setOpen(o => ({ ...o, [sel]: true })); setEdit(id); };
  const rows = (parent: string | null, dep: number): ReactNode[] => [
    ...folders.filter(f => f.parent === parent).map(f => <FolderRow key={f.id} id={f.id} dep={dep} open={!!open[f.id]} toggle={() => setOpen(o => ({ ...o, [f.id]: !o[f.id] }))} edit={edit === f.id} setEdit={setEdit}>{open[f.id] && rows(f.id, dep + 1)}</FolderRow>),
    ...presets.filter(p => p.folder === parent).map(p => <PresetRow key={p.id} p={p} dep={dep} on={active === 'p-' + p.id} edit={edit === p.id} setEdit={setEdit} />),
  ];
  const rootDrop = useDrop(d => d.t === 'preset', d => d.t === 'preset' && presetsDo(s => { const p = s.presets.find(x => x.id === d.presetId); if (p) p.folder = null; }));
  return (
    <>
      <div className="sidehead"><SideClose /><span>{t('pre.head')} <small>{t('pre.count', { n: presets.length })}</small></span>
        <span className="hic">
          <button title={t('pre.newPresetTitle', { path: pfPath(folders, sel) })} onClick={newPreset}><Svg d={ICON.newFile} /></button>
          <button title={t('pre.newFolderTitle', { path: pfPath(folders, sel) })} onClick={newFolder}><Svg d={ICON.newFolder} /></button>
        </span></div>
      <div className={`sidebody ${rootDrop.over ? 'over' : ''}`} onClick={() => setSelPF(null)} {...rootDrop.props}>
        <div className="where">{t('pre.where')}<b>{pfPath(folders, sel)}</b>{sel && <span className="unsel" onClick={e => { e.stopPropagation(); setSelPF(null); }} title={t('pre.unsel')}> ✕</span>}</div>
        {rows(null, 0)}
        <div className="hint">{t('pre.hint')}</div>
      </div>
    </>
  );
}
function FolderRow({ id, dep, open, toggle, edit, setEdit, children }: { id: string; dep: number; open: boolean; toggle: () => void; edit: boolean; setEdit: (v: string | null) => void; children: React.ReactNode }) {
  const f = useStore(s => s.folders.find(x => x.id === id))!, sel = useStore(s => s.selPF === id);
  const n = useStore(s => s.presets.filter(p => p.folder === id).length), t = useT(S);
  const drop = useDrop(d => d.t === 'preset', d => d.t === 'preset' && presetsDo(s => { const p = s.presets.find(x => x.id === d.presetId); if (p) p.folder = id; }));
  const del = () => presetsDo(s => {   // 폴더를 지우면 안의 것은 한 단계 위로
    s.presets.forEach(p => { if (p.folder === id) p.folder = f.parent; }); s.folders.forEach(x => { if (x.parent === id) x.parent = f.parent; });
    s.folders = s.folders.filter(x => x.id !== id); if (s.selPF === id) s.selPF = null;
  });
  return (
    <>
      <div className={`ot fold ${sel ? 'sel' : ''} ${drop.over ? 'over' : ''}`} style={{ paddingLeft: 6 + dep * 14 }} {...dragProps({ t: 'pfolder', folderId: id })} {...drop.props}
        onClick={e => { e.stopPropagation(); setSelPF(sel ? null : id); if (!open) toggle(); }} onDoubleClick={() => setEdit(id)}>
        <span className="tw" onClick={e => { e.stopPropagation(); toggle(); }}>{open ? '▾' : '▸'}</span>📁
        {edit ? <InlineInput value={f.name} onDone={v => { if (v) presetsDo(s => { s.folders.find(x => x.id === id)!.name = v; }); setEdit(null); }} /> : <span className="nm">{f.name}</span>}
        <small>{n}</small>
        <span className="ract"><button title={t('pre.rename')} onClick={e => { e.stopPropagation(); setEdit(id); }}>✎</button>
          <Confirm2 armed={t('pre.delArmed')} title={t('pre.delFolder')} onConfirm={del}>🗑</Confirm2></span>
      </div>
      {children}
    </>
  );
}
function PresetRow({ p, dep, on, edit, setEdit }: { p: Preset; dep: number; on: boolean; edit: boolean; setEdit: (v: string | null) => void }) {
  return (
    <div className={`ot pre ${on ? 'on' : ''}`} style={{ paddingLeft: 20 + dep * 14 }} {...dragProps({ t: 'preset', presetId: p.id })} title={p.text}
      onClick={e => { e.stopPropagation(); openTab({ id: 'p-' + p.id, type: 'preset', presetId: p.id }); }} onDoubleClick={() => setEdit(p.id)}>
      <span>⚙</span>
      {edit ? <InlineInput value={p.name} onDone={v => { if (v) presetsDo(s => { s.presets.find(x => x.id === p.id)!.name = v; }); setEdit(null); if (v) openTab({ id: 'p-' + p.id, type: 'preset', presetId: p.id }); }} />
        : <span className="nm">{p.name}</span>}
      <span className="kind">{p.kind}</span>
    </div>
  );
}

// ---------- 설정 ----------
function SettingsPanel() {
  const sources = useStore(s => s.sources), n = useStore(s => s.assets.length), online = useStore(s => s.online), lang = useLang(s => s.lang), t = useT(S), tc = useT(C);
  const [pf, setPf] = useState<Prefs>(getPrefs), [rev, setRev] = useState(0);
  // 소스 폴더 추가: 폴더 선택 창 → 이름 입력 → 추가. 창을 못 띄우면 패널 안에서 찾기
  const [np, setNp] = useState<string | null>(null), [nm, setNm] = useState(''), [browse, setBrowse] = useState(false), [busy, setBusy] = useState(false);
  const base = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p;
  const chosen = (p: string) => { setNp(p); setNm(base(p)); setBrowse(false); };
  const openPicker = async () => {
    setBusy(true); flash(t('set.pickerOpened'));
    try { const r = await api.pickFolder(np || sources[0]?.path || '', t('set.pickerTitle')); if (r.path) chosen(r.path); else flash(t('set.pickerCanceled')); }
    catch (e) {
      const st = (e as { status?: number }).status;
      if (st === 409) flash(String((e as Error).message));
      else { flash(t('set.pickerFallback', { msg: String((e as Error).message || e) })); setBrowse(true); }
    }
    finally { setBusy(false); }
  };
  const add = async () => { if (np && await addSource(np, nm)) { setNp(null); setNm(''); } };
  const put = (p: Partial<Prefs>) => { setPrefs(p); setPf(getPrefs()); flash(t('set.saved')); };
  const conf = useStore(s => s.saveConf), [tBusy, setTBusy] = useState(false), [tBrowse, setTBrowse] = useState(false);
  const pickTemp = async () => {
    setTBusy(true);
    try { const r = await api.pickFolder(conf.tempDir || sources[0]?.path || '', t('set.tempPickTitle')); if (r.path) setTempDir(r.path); }
    catch (e) { if ((e as { status?: number }).status === 409) flash(String((e as Error).message)); else setTBrowse(true); }
    finally { setTBusy(false); }
  };
  const [eng, setEng] = useEngineConf();
  const [srv, setSrv] = useState(BASE);
  const srvDirty = srv.trim().replace(/\/$/, '') !== BASE;
  return (
    <>
      <div className="sidehead"><SideClose /><span>{t('set.head')}</span>
        <span className="hic"><button className="txt" title={t('set.toggleAllTitle')} onClick={() => { const any = SET_IDS.some(k => localStorage.getItem(SET_KEY + k) === '1'); SET_IDS.forEach(k => localStorage.setItem(SET_KEY + k, any ? '0' : '1')); setRev(r => r + 1); }}>{t('set.toggleAll')}</button></span></div>
      <div className="sidebody setp" key={rev}>
        <SetSec id="lang" icon={ICON.globe} title={t('set.langTitle')} sum={tc(`lang.${lang}`)}>
        <div className="setrow"><div className="seg2">{LANGS.map(l =>
          <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{tc(`lang.${l}`)}</button>)}</div></div>
        </SetSec>
        <SetSec id="res" icon={ICON.folder} title={t('set.res')} sum={t('set.resSum', { sources: sources.length, n })}>
        <div className="srclist">
          {sources.map((sr, i) => (
            <div key={sr.id} className={`srcitem ${sr.ok ? '' : 'bad'}`}>
              <div className="srctop">
                <Svg d={ICON.folder} size={14} />
                <input className="alias" key={sr.alias} defaultValue={sr.alias} title={t('set.aliasTitle')}
                  onBlur={e => { if (e.target.value.trim() !== sr.alias) setSourceAlias(sr.id, e.target.value); }}
                  onKeyDown={e => { const t = e.target as HTMLInputElement; if (e.key === 'Enter') t.blur(); if (e.key === 'Escape') { t.value = sr.alias; t.blur(); } }} />
                <span className="pen" title={t('set.penTitle')}>✎</span>
                {i === 0 && <span className="pill">{t('set.default')}</span>}
                <small>{sr.ok ? t('set.srcAssets', { n: sr.count }) : t('set.srcMissing')}</small>
                {sources.length > 1 && <Confirm2 className="xs" armed={t('set.removeArmed')} title={t('set.removeTitle')} onConfirm={() => removeSource(sr.id)}>✕</Confirm2>}
              </div>
              <code title={sr.path}>{sr.path}</code>
            </div>
          ))}
        </div>
        {np == null && !browse && <div className="srcadd">
          <button className={`addsrc ${busy ? 'busy' : ''}`} disabled={busy} onClick={openPicker}>
            {busy ? <><i className="spin" />{t('set.pickBusy')}</> : <><Svg d={ICON.newFolder} size={15} />{t('set.addSource')}</>}
          </button>
          {busy ? <button className="ghost" title={t('set.cancelPickTitle')} onClick={() => api.cancelPick().catch(() => {})}>{t('set.cancel')}</button>
            : <button className="ghost" title={t('set.browseTitle')} onClick={() => setBrowse(true)}><Svg d={ICON.folder} size={13} />{t('set.browse')}</button>}
        </div>}
        {browse && <FolderPicker start={np || sources[0]?.path || ''} onPick={chosen} onClose={() => setBrowse(false)} />}
        {np != null && <div className="srcnew">
          <div className="snrow"><span>{t('set.folder')}</span><code title={np}>{np}</code><button className="link" onClick={openPicker}>{t('set.repick')}</button></div>
          <div className="snrow"><span>{t('set.name')}</span><input autoFocus value={nm} placeholder={base(np)} onChange={e => setNm(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add(); if (e.key === 'Escape') setNp(null); }} /></div>
          <div className="snfoot"><span className="muted small">{t('set.nameHint')}</span><button onClick={() => setNp(null)}>{t('set.cancel')}</button><button className="primary" onClick={add}>{t('set.add')}</button></div>
        </div>}
        <div className="setrow"><span>{t('set.assets')}</span><b>{t('set.assetsN', { n })}</b><button onClick={() => { reloadLibrary(); flash(t('set.rereadDone')); }}><Svg d={ICON.reload} size={13} />{t('set.reread')}</button></div>
        <div className="hint">{t('set.resHint1')}<code>{t('set.layoutPattern')}</code>{t('set.resHint2')}</div>

        </SetSec>
        <SetSec id="save" icon={ICON.newFolder} title={t('set.save')} sum={conf.tempDefault ? t('set.saveSumDef') : conf.tempDir ? t('set.saveSum', { name: base(conf.tempDir) }) : t('set.tempNone')}>
        <div className="setrow"><span>{t('set.tempDir')}</span>
          {conf.tempDefault && <span className="pill">{t('set.default')}</span>}{conf.tempDir ? <code className="grow" title={conf.tempDir}>{conf.tempDir}</code> : <span className="muted grow">{t('set.tempNone')}</span>}
          <button disabled={tBusy} onClick={pickTemp}>{tBusy ? <><i className="spin" />{t('set.pickBusy')}</> : t(conf.tempDir ? 'set.change' : 'set.pickFolder')}</button>
          {tBusy ? <button className="ghost" onClick={() => api.cancelPick().catch(() => {})}>{t('set.cancel')}</button>
            : !conf.tempDefault && conf.tempDir && <Confirm2 className="xs" armed={t('set.removeArmed')} title={t('set.tempClearTitle')} onConfirm={() => setTempDir('')}>✕</Confirm2>}
        </div>
        {tBrowse && <FolderPicker start={conf.tempDir || sources[0]?.path || ''} onPick={p => { setTempDir(p); setTBrowse(false); }} onClose={() => setTBrowse(false)} />}
        {conf.temp && <div className="setrow"><span /><span className="muted small">{conf.temp.ok ? t('set.tempStats', { n: conf.temp.count, size: fmtBytes(conf.temp.bytes) }) : t('set.tempMissing')}</span></div>}
        <div className="setrow"><span>{t('set.lastDir')}</span>{conf.lastDir ? <code className="grow" title={conf.lastDir}>{conf.lastDir}</code> : <span className="muted grow">{t('set.lastNone')}</span>}</div>
        <div className="hint">{t('set.saveHint')}</div>
        </SetSec>
        <SetSec id="engine" icon={ICON.sliders} title={t('eng.title')} sum={<EngineSummary conf={eng} />}>
        <EngineSettings conf={eng} setConf={setEng} />
        </SetSec>
        <SetSec id="server" icon={ICON.reload} title={t('set.server')} sum={`${online ? t('set.online') : t('set.offline')} · ${BASE || location.host}`}>
        <div className="setrow"><span>{t('set.address')}</span>
          <input className="srvin" value={srv} spellCheck={false} placeholder={t('set.sameAddr', { origin: location.origin })} onChange={e => setSrv(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && srvDirty) setServer(srv); if (e.key === 'Escape') setSrv(BASE); }} />
          {srvDirty && <button className="primary" onClick={() => setServer(srv)}>{t('set.apply')}</button>}
          {!srvDirty && BASE !== BUILD_BASE && <button title={t('set.toDefault', { base: BUILD_BASE || t('set.sameAddrShort') })} onClick={() => setServer('')}>{t('set.defaultBtn')}</button>}
        </div>
        <div className="setrow"><span>{t('set.status')}</span><span className={`hb ${online ? 'ok' : 'off'}`}><i />{online ? t('set.online') : t('set.offline')}</span></div>
        <div className="hint">{t('set.serverHint1')}<code>http://192.168.0.10:5181</code>{t('set.serverHint2')}</div>

        </SetSec>
        <SetSec id="view" icon={ICON.sliders} title={t('set.view')} sum={t('set.viewSum')}>
        <div className="setrow"><span>{t('set.layout')}</span><button onClick={resetLayout}>{t('set.layoutReset')}</button></div>
        <div className="hint">{t('set.viewHint')}</div>

        </SetSec>
        <SetSec id="new" icon={ICON.newWork} title={t('set.new')} sum={t('set.newSum', { mask: t(`mask.${pf.maskView}`), cmp: t(`cmp.${pf.cmpMode}`) })}>
        <div className="setrow"><span>{t('set.maskView')}</span><div className="seg2">{(['color', 'bw', 'dim', 'off'] as const).map(m =>
          <button key={m} className={pf.maskView === m ? 'on' : ''} onClick={() => put({ maskView: m })}>{t(`mask.${m}`)}</button>)}</div></div>
        <div className="setrow"><span>{t('set.cmpMode')}</span><div className="seg2">{(['slider', 'hold', 'side'] as const).map(m =>
          <button key={m} className={pf.cmpMode === m ? 'on' : ''} onClick={() => put({ cmpMode: m })}>{t(`cmp.${m}`)}</button>)}</div></div>
        <div className="hint">{t('set.newHint')}</div>
        </SetSec>
      </div>
    </>
  );
}

/** 설정의 묶음 하나: 머리를 누르면 펼치고 접음 (Chrome 설정처럼). 펼침 상태는 이 브라우저에 기억 */
/** 설정 칸 열림 상태 (이 브라우저). 처음에는 모두 닫힘: 연 칸만 '1' 로 기억 */
const SET_KEY = 'scene-composer.setOpen.', SET_IDS = ['lang', 'res', 'save', 'engine', 'server', 'view', 'new'];
function SetSec({ id, icon, title, sum, children }: { id: string; icon: string; title: string; sum: React.ReactNode; children: React.ReactNode }) {
  const key = SET_KEY + id;
  const [open, setOpen] = useState(() => localStorage.getItem(key) === '1');
  const tog = () => setOpen(o => { localStorage.setItem(key, o ? '0' : '1'); return !o; });
  return (
    <section className={`setsec ${open ? 'open' : ''}`}>
      <header onClick={tog}>
        <span className="sic"><Svg d={icon} size={15} /></span>
        <span className="stt">{title}</span>
        {!open && <span className="ssum">{sum}</span>}
        <span className="chev">▾</span>
      </header>
      {open && <div className="sbody">{children}</div>}
    </section>
  );
}

/** 폴더 고르기 (설정 패널 안에 펼쳐짐 · 팝업 없음): 서버 컴퓨터의 폴더를 한 칸씩 들어가며 고름 */
export function FolderPicker({ start, onPick, onClose }: { start: string; onPick: (p: string) => void; onClose: () => void }) {
  const [cur, setCur] = useState<DirList | null>(null), [err, setErr] = useState(''), [typed, setTyped] = useState(''), t = useT(S);
  const go = async (p: string) => {
    try { const d = await api.dirs(p); setCur(d); setErr(''); setTyped(d.path); }
    catch (e) { setErr(String((e as Error).message || e)); if (!cur) { try { setCur(await api.dirs('')); } catch { /* 무시 */ } } }
  };
  useEffect(() => { go(start); }, []);
  const join = (d: string) => cur!.path ? cur!.path.replace(/\/$/, '') + '/' + d : d;
  return (
    <div className="fpick">
      <div className="fphead">
        <button title={t('fp.up')} disabled={!cur || cur.parent === null} onClick={() => go(cur!.parent ?? '')}>⬆</button>
        <input className="fppath" value={typed} placeholder={t('fp.pathPh')} spellCheck={false} onChange={e => setTyped(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') go(typed); }} />
        <button title={t('fp.close')} onClick={onClose}>✕</button>
      </div>
      {err && <div className="warn small">⚠ {err}</div>}
      <div className="fplist">
        {cur?.dirs.map(d => <div key={d} className="fpdir" title={t('fp.enter')} onClick={() => go(join(d))}><Svg d={ICON.folder} size={13} /> {d}</div>)}
        {cur && !cur.dirs.length && <div className="muted small">{t('fp.empty')}</div>}
      </div>
      <div className="fpfoot">
        <span className="muted small">{t('fp.hint')}</span>
        <button className="primary" disabled={!cur?.path} onClick={() => onPick(cur!.path)}>{t('fp.pick')}</button>
      </div>
    </div>
  );
}
