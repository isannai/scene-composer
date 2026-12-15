import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStore, applyTemplate, updateWork } from '../../store';
import { useDrop } from '../common';
import { useT, getLang } from '../../i18n';
import type { Asset, DragPayload } from '../../types';
import { addonGroups, atext, catName, type TemplateAddon } from '../../templates';
import L from '../../i18n/template';

/** 끌어 온 자료 → 그 그림 (자료 하나 또는 그림 하나) */
const dragged = (d: DragPayload): { a: Asset; file?: string } | null => {
  if (d.t !== 'asset' && d.t !== 'image') return null;
  const a = useStore.getState().assets.find(x => x.id === d.assetId);
  return a ? { a, file: d.t === 'image' ? d.file : undefined } : null;
};

/** 템플릿 카드 하나 (templates/addons/ 의 애드온 하나). dropStart 면 그림을 끌어 놓아 바로 시작 */
function Card({ a, wid }: { a: TemplateAddon; wid: string }) {
  const [opts, setOpts] = useState<Record<string, boolean>>(() => Object.fromEntries((a.options ?? []).map(o => [o.key, o.default])));
  const pick = () => applyTemplate(wid, a.id, { opts });
  const dz = useDrop(d => !!a.dropStart && (d.t === 'asset' || d.t === 'image'), d => { const g = dragged(d); if (g) applyTemplate(wid, a.id, { opts, bg: g }); });
  const en = getLang() === 'en';
  return (
    <div className={`tplcard ${dz.over ? 'over' : ''}`} role="button" tabIndex={0} onClick={pick} onKeyDown={e => e.key === 'Enter' && pick()} {...(a.dropStart ? dz.props : {})}>
      <div className="ic">{a.icon}</div>
      <b>{atext(a, 'name')}</b>
      <span className="muted">{atext(a, 'desc')}</span>
      {(a.options ?? []).map(o => { const tx = en ? o.en : o.ko; return (
        <label key={o.key} className="chk" title={tx.tip} onClick={e => e.stopPropagation()}>
          <input type="checkbox" checked={!!opts[o.key]} onChange={e => setOpts(x => ({ ...x, [o.key]: e.target.checked }))} /> {tx.label}
        </label>); })}
      {a.dropStart && atext(a, 'drop') && <span className="muted small hint">{atext(a, 'drop')}</span>}
    </div>
  );
}

/** 새 작업을 열면 무대 자리에 나오는 템플릿 고르기 (팝업 아님). 카드는 templates/addons/ 에서 자동으로 만들어짐 */
export function TemplatePicker({ wid }: { wid: string }) {
  const t = useT(L);
  const title = useStore(s => s.works[wid]?.title ?? ''), nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { nameRef.current?.focus(); nameRef.current?.select(); }, [wid]);   // 바로 이름부터 쓸 수 있게
  const groups = addonGroups();
  const sections: ReactNode[] = groups.map(g => (
    <section key={g.cat.id}>
      <div className="tplcat">{catName(g.cat)}</div>
      <div className="tplrow">{g.list.map(a => <Card key={a.id} a={a} wid={wid} />)}</div>
    </section>
  ));
  return (
    <div className="tplpick">
      <label className="tplname"><span className="muted">{t('name')}</span>
        <input ref={nameRef} value={title} placeholder={t('namePh')} onChange={e => updateWork(wid, w => { w.title = e.target.value; })} /></label>
      <h2>{t('head')}</h2>
      <div className="muted small">{t('sub')}</div>
      <div className="tplcats">{sections}</div>
      {!groups.length && <div className="hint warn">{t('none')}</div>}
    </div>
  );
}
