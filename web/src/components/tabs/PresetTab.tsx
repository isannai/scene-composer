// 프리셋 탭: 경로 · 이름 · 종류 · 문구 · 붙는 모습. 팝업 없이 이 자리에서 고침
import { useEffect, useState } from 'react';
import { useStore, presetsDo, pfPath, setTabDirty, closeTab, openTab, flash, updateWork } from '../../store';
import { Confirm2, Dropdown } from '../common';
import { uid } from '../../lib/work';
import type { Tab } from '../../types';
import { useT } from '../../i18n';
import tabs from '../../i18n/tabs';

// 프리셋 종류 값은 presets.json 에 그대로 저장되는 데이터라 번역하지 않음
const KINDS = ['그림체', '규칙', '품질', '내 프리셋'];

export function PresetTab({ tab }: { tab: Extract<Tab, { type: 'preset' }> }) {
  const p = useStore(s => s.presets.find(x => x.id === tab.presetId)), folders = useStore(s => s.folders);
  const t = useT(tabs);
  const [d, setD] = useState(p ? { name: p.name, kind: p.kind, text: p.text } : { name: '', kind: '', text: '' });
  useEffect(() => { if (p) setD({ name: p.name, kind: p.kind, text: p.text }); }, [p?.id]);
  const dirty = !!p && (d.name !== p.name || d.kind !== p.kind || d.text !== p.text);
  useEffect(() => { setTabDirty(tab.id, dirty); }, [dirty]);
  if (!p) return <div className="empty">{t('preset.deleted')}</div>;
  const save = () => { presetsDo(s => { Object.assign(s.presets.find(x => x.id === p.id)!, { name: d.name.trim() || p.name, kind: d.kind, text: d.text }); }); flash(t('flash.presetSaved')); };
  return (
    <div className="presettab">
      <div className="crumb">{pfPath(folders, p.folder)} / <b>{d.name || p.name}</b>{dirty && <span className="dot">{t('preset.dirty')}</span>}</div>
      <div className="kv">
        <span>{t('preset.name')}</span><input value={d.name} onChange={e => setD({ ...d, name: e.target.value })} />
        <span>{t('preset.kind')}</span><Dropdown value={d.kind} options={[...new Set([...KINDS, d.kind])].map(k => ({ value: k, label: k }))} onChange={k => setD({ ...d, kind: k })} />
        <span>{t('preset.text')}</span><textarea rows={6} autoFocus={!p.text} key={p.id} value={d.text} placeholder={t('preset.textPlaceholder')} onChange={e => setD({ ...d, text: e.target.value })} />
        <span>{t('preset.preview')}</span><pre className="preview"><i>{t('preset.previewPrompt')}</i>{'\n'}{d.text || t('preset.previewEmpty')}</pre>
        <span>{t('preset.usage')}</span><div className="muted small">{t('preset.usage1')}<b>{t('preset.usageSource')}</b>{t('preset.usage2')}<b>{t('preset.usageStep')}</b>{t('preset.usage3')}</div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="pri" disabled={!dirty} onClick={save}>{t('btn.save')}</button>
        <button disabled={!dirty} onClick={() => setD({ name: p.name, kind: p.kind, text: p.text })}>{t('btn.revert')}</button>
        <button onClick={() => { const id = uid('p'); presetsDo(s => { s.presets.push({ ...p, id, name: p.name + t('preset.copySuffix') }); }); openTab({ id: 'p-' + id, type: 'preset', presetId: id }); }}>{t('preset.duplicate')}</button>
        <span style={{ flex: 1 }} />
        <Confirm2 className="danger" armed={t('preset.deleteArmed')} onConfirm={() => { closeTab(tab.id); presetsDo(s => { s.presets = s.presets.filter(x => x.id !== p.id); });
          Object.values(useStore.getState().works).filter(w => w.workPresets.includes(p.id) || w.steps.some(st => st.presets.includes(p.id)))
            .forEach(w => updateWork(w.id, x => { x.workPresets = x.workPresets.filter(z => z !== p.id); x.steps.forEach(st => { st.presets = st.presets.filter(z => z !== p.id); }); })); flash(t('flash.presetDeleted', { name: p.name })); }}>{t('preset.delete')}</Confirm2>
      </div>
    </div>
  );
}
