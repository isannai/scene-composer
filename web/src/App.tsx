import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPE } from 'react';
import { BASE } from './api';
import { useLang, useT, tr } from './i18n';
import A from './i18n/app';
import { useStore, setActive, closeTab, setPanel, railClick, newWork, commitWork, hasContent, anyUnsaved, HOME } from './store';
import { Confirm2, ICON, Svg } from './components/common';
import { SidePanel } from './components/side/SidePanel';
import { WorkTab } from './components/work/WorkTab';
import { AssetTab } from './components/tabs/AssetTab';
import { PresetTab } from './components/tabs/PresetTab';
import type { Tab } from './types';

const SIDE_KEY = 'scene-composer.sideW';

export default function App() {
  const ready = useStore(s => s.ready), sideOpen = useStore(s => s.sideOpen), error = useStore(s => s.error), lang = useLang(s => s.lang), t = useT(A);
  const [sideW, setSideW] = useState(() => Number(localStorage.getItem(SIDE_KEY)) || 290);
  // Ctrl+S: 보고 있는 작업 저장
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      const s = useStore.getState(), t = s.tabs.find(x => x.id === s.active);
      if (t?.type === 'work') commitWork(t.workId);
    };
    addEventListener('keydown', kd); return () => removeEventListener('keydown', kd);
  }, []);
  // 저장 안 한 것이 있으면 새로고침 · 브라우저 닫기 전에 브라우저가 확인을 물음
  useEffect(() => {
    const bu = (e: BeforeUnloadEvent) => { if (anyUnsaved()) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', bu); return () => removeEventListener('beforeunload', bu);
  }, []);
  useEffect(() => { const f = () => setSideW(290); addEventListener('sc-layout-reset', f); return () => removeEventListener('sc-layout-reset', f); }, []);
  // 오른쪽 패널 왼쪽 경계선을 끌어 폭 조절 (220~560px), 두 번 누르면 기본 폭
  const onSplit = (e: RPE) => {
    const right = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().right - 46; let v = sideW;
    const mv = (ev: PointerEvent) => { v = Math.round(Math.min(560, Math.max(220, right - ev.clientX))); setSideW(v); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); localStorage.setItem(SIDE_KEY, String(v)); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); e.preventDefault();
  };
  if (error) return <div className="boot err">{t('boot.error', { error })}<br /><small>{t('boot.errorHint1')}<code>npm run dev</code>{t('boot.errorHint2')}</small></div>;
  if (!ready) return <div className="boot">{t('boot.loading')}</div>;
  return (
    <div className={`app ${sideOpen ? '' : 'noside'}`} key={lang} style={{ '--sideW': sideW + 'px' } as CSSProperties}>
      <Header />
      <div className="main">
        <TabBar />
        <TabBody />
      </div>
      {sideOpen && <div className="hsplit side-split" title={t('split.title')} onPointerDown={onSplit} onDoubleClick={() => { setSideW(290); localStorage.setItem(SIDE_KEY, '290'); }} />}
      {sideOpen && <SidePanel />}
      <Rail />
      <StatusBar />
    </div>
  );
}

function tabLabel(t: Tab, s: ReturnType<typeof useStore.getState>) {
  if (t.type === 'work') return s.works[t.workId]?.title || tr(A, 'tab.work');
  if (t.type === 'asset') return s.assets.find(a => a.id === t.assetId)?.name || tr(A, 'tab.asset');
  return s.presets.find(p => p.id === t.presetId)?.name || tr(A, 'tab.preset');
}
export function useTabLabel(t: Tab) { return useStore(s => tabLabel(t, s)); }

export function TabClose({ t }: { t: Tab }) {
  const tt = useT(A);
  const busy = useStore(s => t.type === 'work' && s.works[t.workId]?.steps.some(x => x.status === 'gen'));
  const dirty = useStore(s => !!s.dirtyTabs[t.id]);
  const draft = useStore(s => { const w = t.type === 'work' ? s.works[t.workId] : undefined; return !!w && (w.draft ? hasContent(w) : !!s.unsaved[w.id]); });
  if (draft && !busy) return <Confirm2 className="x" armed={tt('tab.closeDraft')} onConfirm={() => closeTab(t.id)} title={tt('tab.closeTwice')}>×</Confirm2>;
  if (busy || dirty) return <Confirm2 className="x" armed={busy ? tt('tab.closeGen') : tt('tab.closeDirty')} onConfirm={() => closeTab(t.id)} title={tt('tab.closeTwice')}>×</Confirm2>;
  return <button className="x" onClick={e => { e.stopPropagation(); closeTab(t.id); }} title={tt('tab.close')}>×</button>;
}

function TabBar() {
  const tabs = useStore(s => s.tabs), active = useStore(s => s.active), tt = useT(A);
  const works = tabs.filter(t => t.type === 'work'), others = tabs.filter(t => t.type !== 'work');
  const bar = useRef<HTMLDivElement>(null);
  // 마우스 휠(세로)을 좌우 이동으로 · 고른 탭이 보이게 스크롤
  useEffect(() => {
    const el = bar.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) { el.scrollLeft += e.deltaY; e.preventDefault(); } };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  useEffect(() => { bar.current?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [active]);
  // 겹쳐 뜨는 스크롤 막대: 위치 · 폭을 탭 줄의 스크롤에 맞춤
  const [thumb, setThumb] = useState<{ l: number; w: number } | null>(null), [drag, setDrag] = useState(false);
  useEffect(() => {
    const el = bar.current; if (!el) return;
    const sync = () => { const { scrollWidth: sw, clientWidth: cw, scrollLeft: sl } = el; setThumb(sw > cw + 1 ? { l: sl / sw * cw, w: cw / sw * cw } : null); };
    sync();
    el.addEventListener('scroll', sync);
    const ro = new ResizeObserver(sync); ro.observe(el); Array.from(el.children).forEach(c => ro.observe(c));
    return () => { el.removeEventListener('scroll', sync); ro.disconnect(); };
  }, [tabs.length]);
  const dragThumb = (e: RPE<HTMLDivElement>) => {
    const el = bar.current; if (!el) return;
    e.preventDefault(); const x0 = e.clientX, s0 = el.scrollLeft, k = el.scrollWidth / el.clientWidth;
    setDrag(true);
    const move = (m: PointerEvent) => { el.scrollLeft = s0 + (m.clientX - x0) * k; };
    const up = () => { setDrag(false); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  };
  return (
    <div className="tabwrap">
    {thumb && <div className={`tscroll ${drag ? 'drag' : ''}`}><div className="tthumb" style={{ left: thumb.l, width: thumb.w }} onPointerDown={dragThumb} /></div>}
    <div className="tabbar" ref={bar}>
      <div className={`tab home ${active === HOME ? 'on' : ''}`} onClick={() => setActive(HOME)} title={tt('tab.home')}><span className="ti">🏠</span><span className="tn">{tt('tab.home')}</span></div>
      {works.map(t => <TabBtn key={t.id} t={t} on={t.id === active} />)}
      {others.length > 0 && works.length > 0 && <div className="tsep" />}
      {others.map(t => <TabBtn key={t.id} t={t} on={t.id === active} />)}
      <button className="newtab" title={tt('tab.newTitle')} onClick={() => { setPanel('work'); newWork(); }}>{tt('tab.new')}</button>
    </div>
    </div>
  );
}
function TabBtn({ t, on }: { t: Tab; on: boolean }) {
  const label = useTabLabel(t);
  const gen = useStore(s => t.type === 'work' ? s.works[t.workId]?.steps.find(x => x.status === 'gen') : undefined);
  const dirty = useStore(s => !!s.dirtyTabs[t.id] || (t.type === 'work' && (!!s.works[t.workId]?.draft || !!s.unsaved[t.workId]))), tt = useT(A);
  const saving = useStore(s => t.type === 'work' ? s.saving[t.workId] : undefined);
  return (
    <div className={`tab ${on ? 'on' : ''} ${saving ? 'sv-' + saving : ''}`} onClick={() => setActive(t.id)} title={label}>
      <span className="ti">{t.type === 'work' ? '🎬' : t.type === 'asset' ? '📁' : '⚙'}</span>
      <span className="tn">{label}</span>
      {gen && <span className="b gen">⟳ {gen.progress}/{gen.count}</span>}
      {dirty && <span className="dot" title={t.type === 'work' ? tt('tab.draft') : undefined}>●</span>}
      <TabClose t={t} />
    </div>
  );
}

function TabBody() {
  const t = useStore(s => s.tabs.find(x => x.id === s.active)), home = useStore(s => s.active === HOME), tt = useT(A);
  if (home) return <div className="homepage" />;
  if (!t) return <div className="empty">{tt('tab.empty')}</div>;
  if (t.type === 'work') return <WorkTab key={t.id} wid={t.workId} />;
  if (t.type === 'asset') return <AssetTab key={t.id} id={t.assetId} />;
  return <PresetTab key={t.id} tab={t} />;
}

function Rail() {
  const panel = useStore(s => s.panel), sideOpen = useStore(s => s.sideOpen), gen = useStore(s => Object.values(s.works).filter(w => w.steps.some(x => x.status === 'gen')).length), t = useT(A);
  const items: { k: 'work' | 'res' | 'pre'; icon: string; title: string }[] = [
    { k: 'work', icon: ICON.layers, title: t('rail.work') }, { k: 'res', icon: ICON.folder, title: t('rail.res') }, { k: 'pre', icon: ICON.sliders, title: t('rail.pre') },
  ];
  return (
    <div className="rail">
      {items.map(it => (
        <button key={it.k} className={sideOpen && panel === it.k ? 'on' : ''} title={it.title} onClick={() => railClick(it.k)}>
          <Svg d={it.icon} size={20} />{it.k === 'work' && gen > 0 && <span className="badge">{gen}</span>}
        </button>
      ))}
      <button className={`setbtn ${sideOpen && panel === 'set' ? 'on' : ''}`} title={t('rail.set')} onClick={() => railClick('set')}><Svg d={ICON.gear} size={20} /></button>
    </div>
  );
}

/** 맨 위 줄: 앱 이름 · 지금 보는 탭 · 생성 중 · 서버 연결 */
function Header() {
  const t = useStore(s => s.tabs.find(x => x.id === s.active)), home = useStore(s => s.active === HOME), label = useStore(s => t ? tabLabel(t, s) : ""), online = useStore(s => s.online);
  const gen = useStore(s => Object.values(s.works).reduce((n, w) => n + w.steps.filter(x => x.status === 'gen').length, 0));
  const tt = useT(A);
  const kind = !t ? '' : t.type === 'work' ? tt('tab.work') : t.type === 'asset' ? tt('tab.asset') : tt('tab.preset');
  const server = BASE ? BASE.replace(/^https?:\/\//, '') : location.host;
  return (
    <header className="hdr">
      <span className="logo"><b>◧</b> Scene Composer</span>
      {home && <span className="crumb">{tt('tab.home')}</span>}
      {t && <span className="crumb"><span className="muted">{kind}</span> › {label}</span>}
      <span className="sp" />
      {gen > 0 && <span className="hb gen">{tt('hdr.gen', { n: gen })}</span>}
      <span className={`hb ${online ? 'ok' : 'off'}`} title={tt('hdr.server', { server })}><i />{online ? tt('hdr.online') : tt('hdr.offline')}</span>
    </header>
  );
}

/** 맨 아래 줄: 서버 · 생성 · 알림 · 소스 폴더 */
function StatusBar() {
  const status = useStore(s => s.status), root = useStore(s => s.root), n = useStore(s => s.assets.length), online = useStore(s => s.online);
  const nw = useStore(s => Object.keys(s.works).length), np = useStore(s => s.presets.length), sources = useStore(s => s.sources), t = useT(A);
  return (
    <footer className="statusbar">
      <span className={`seg ${online ? 'ok' : 'off'}`}><i />{online ? t('status.online') : t('status.offline')}</span>
      <span className="msg">{status}</span>
      <span className="seg">{t('status.works', { n: nw })}</span><span className="seg">{t('status.presets', { n: np })}</span><span className="seg">{t('status.assets', { n })}</span>
      <span className="seg src" title={sources.map(x => x.path).join("\n")}>📁 {sources.length > 1 ? t('status.sources', { n: sources.length }) : root}</span>
    </footer>
  );
}
