// 설정 → 생성 엔진: 로컬 isannd 주소 · 노드 목록(노드별 토큰) · 대표 노드. 서버의 data/engine.json 에 저장
import { useEffect, useState } from 'react';
import { api, type EngineConf, type EngineNodePut } from '../../api';
import { flash } from '../../store';
import { Confirm2, Dropdown } from '../common';
import { useT } from '../../i18n';
import S from '../../i18n/side';

/** 화면에서 고치는 노드 한 줄. token: undefined = 저장된 값 유지, 문자열 = 새 값('' 이면 지움) */
interface Row { key: string; id: string; name: string; token?: string; saved: string; size: string; custom?: boolean }
type Test = { busy?: boolean; ok?: boolean; text?: string };

let seq = 0;
const toRows = (c: EngineConf): Row[] => c.nodes.map(n => ({ key: 'n' + ++seq, id: n.id, name: n.name, saved: n.hasToken ? n.token : '', size: n.size }));
/** 노드가 받는 크기 (노드가 1248x832 를 거절하며 알려 준 목록 + 받아 준 1536x1024). 그 밖은 「직접 입력」 */
export const NODE_SIZES = ['512x512', '512x768', '768x768', '768x1024', '1024x1024', '1024x1536', '1536x1024', '1536x1536', '2048x2048'];
const normSize = (v: string) => v.trim().toLowerCase().replace(/[×*\s]/g, 'x');

/** 엔진 설정은 화면 여러 곳(설정, 단계의 크기 고르기)이 같이 씀: 한 번 읽고, 저장하면 모두에 알림 */
let shared: EngineConf | null = null;
const subs = new Set<(c: EngineConf) => void>();
const share = (c: EngineConf) => { shared = c; subs.forEach(f => f(c)); };
export function useEngineConf() {
  const [conf, setConf] = useState<EngineConf | null>(shared);
  useEffect(() => { subs.add(setConf); if (!shared) api.engineConf().then(share).catch(() => {}); return () => { subs.delete(setConf); }; }, []);
  return [conf, share] as const;
}
/** 생성에 쓰는 노드 (실제 엔진일 때 대표 노드) */
export const mainNode = (c: EngineConf | null) => (c?.mode === 'isann' ? c.nodes.find(n => n.id === c.main) : undefined);

/** 접혔을 때 머리에 보이는 요약 */
export function EngineSummary({ conf }: { conf: EngineConf | null }) {
  const t = useT(S);
  if (!conf) return null;
  if (conf.mode !== 'isann') return <>{t('eng.sumMock')}</>;
  const n = conf.nodes.find(x => x.id === conf.main);
  return <>{t('eng.sumIsann', { node: n ? n.name || n.id.slice(0, 14) + '…' : t('eng.noMain') })}</>;
}

export function EngineSettings({ conf, setConf }: { conf: EngineConf | null; setConf: (c: EngineConf) => void }) {
  const t = useT(S);
  const [mode, setMode] = useState<'mock' | 'isann'>('mock'), [isannd, setIsannd] = useState(''), [main, setMain] = useState('');
  const [rows, setRows] = useState<Row[]>([]), [dirty, setDirty] = useState(false), [tests, setTests] = useState<Record<string, Test>>({});
  const load = (c: EngineConf) => { setMode(c.mode); setIsannd(c.isannd); setMain(c.main); setRows(toRows(c)); setDirty(false); };
  useEffect(() => { if (conf) load(conf); }, [conf]);
  if (!conf) return null;

  const touch = () => setDirty(true);
  const upd = (key: string, p: Partial<Row>) => { setRows(rs => rs.map(r => (r.key === key ? { ...r, ...p } : r))); touch(); };
  const save = async () => {
    const nodes: EngineNodePut[] = rows.filter(r => r.id.trim()).map(r => ({ id: r.id.trim(), name: r.name, size: normSize(r.size), sizes: [], ...(r.token !== undefined ? { token: r.token } : {}) }));
    try { const c = await api.putEngineConf({ mode, isannd, main, nodes }); setConf(c); load(c); flash(t('eng.saved')); }
    catch (e) { flash(String((e as Error).message || e)); }
  };
  const test = async (id: string) => {
    setTests(s => ({ ...s, [id]: { busy: true } }));
    try { const r = await api.testNode(id); setTests(s => ({ ...s, [id]: { ok: r.ok, text: r.ok ? t('eng.testOk', { ms: r.ms }) : t('eng.testFail', { status: r.status, detail: r.detail.slice(0, 120) }) } })); }
    catch (e) { setTests(s => ({ ...s, [id]: { ok: false, text: String((e as Error).message || e) } })); }
  };
  const savedIds = new Set(conf.nodes.map(n => n.id));

  return (
    <>
      <div className="setrow"><span>{t('eng.mode')}</span><div className="seg2">{(['mock', 'isann'] as const).map(m =>
        <button key={m} className={mode === m ? 'on' : ''} onClick={() => { setMode(m); touch(); }}>{t(`eng.${m}`)}</button>)}</div></div>
      <div className="setrow"><span>{t('eng.isannd')}</span>
        <input className="srvin" value={isannd} spellCheck={false} placeholder="http://127.0.0.1:8443" onChange={e => { setIsannd(e.target.value); touch(); }} /></div>
      <div className="setrow"><span>{t('eng.nodes')}</span><span className="grow" /></div>
      <div className="srclist">
        {rows.map(r => {
          const tr = tests[r.id.trim()];
          return (
            <div key={r.key} className="srcitem">
              <div className="srctop">
                <label title={t('eng.mainTitle')} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <input type="radio" name="eng-main" checked={main === r.id.trim() && !!r.id.trim()} onChange={() => { setMain(r.id.trim()); touch(); }} />
                  <small>{t('eng.main')}</small>
                </label>
                <input className="alias" value={r.name} placeholder={t('eng.name')} onChange={e => upd(r.key, { name: e.target.value })} />
                <Confirm2 className="xs" armed={t('eng.removeArmed')} title="" onConfirm={() => { setRows(rs => rs.filter(x => x.key !== r.key)); touch(); }}>✕</Confirm2>
              </div>
              <input className="srvin" style={{ width: '100%' }} value={r.id} spellCheck={false} placeholder={t('eng.id')} onChange={e => upd(r.key, { id: e.target.value })} />
              <div className="srctop">
                <input className="srvin" style={{ flex: 1 }} type="password" autoComplete="off" value={r.token ?? ''}
                  placeholder={r.saved && r.token === undefined ? t('eng.tokenKeep', { mask: r.saved }) : t('eng.token')}
                  onChange={e => upd(r.key, { token: e.target.value })} />
                {r.saved && r.token === undefined && <button className="ghost" title={t('eng.clearToken')} onClick={() => upd(r.key, { token: '', saved: '' })}>✕</button>}
                <button disabled={!savedIds.has(r.id.trim()) || dirty || tr?.busy} title={dirty ? t('eng.dirty') : ''} onClick={() => test(r.id.trim())}>
                  {tr?.busy ? <><i className="spin" />{t('eng.testing')}</> : t('eng.test')}</button>
              </div>
              <div className="srctop">
                <small className="muted" style={{ whiteSpace: 'nowrap', width: 92 }}>{t('eng.size')}</small>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Dropdown value={r.custom || !NODE_SIZES.includes(r.size) ? '' : r.size} width="100%"
                    options={[...NODE_SIZES.map(z => ({ value: z, label: z.replace('x', '×') })), { value: '', label: t('eng.sizeCustom') }]}
                    onChange={v => upd(r.key, v ? { size: v, custom: false } : { custom: true })} />
                </div>
                {(r.custom || !NODE_SIZES.includes(r.size)) && <input className="srvin" style={{ width: 110 }} value={r.size} spellCheck={false} placeholder="1248x832" onChange={e => upd(r.key, { size: e.target.value })} />}
              </div>
              {tr?.text && <small className={tr.ok ? 'muted' : 'bad'}>{tr.text}</small>}
            </div>
          );
        })}
      </div>
      <div className="setrow">
        <button className="ghost" onClick={() => { setRows(rs => [...rs, { key: 'n' + ++seq, id: '', name: '', saved: '', size: '1024x1024' }]); touch(); }}>{t('eng.addNode')}</button>
        <span className="grow" />
        {dirty && <span className="muted small">{t('eng.dirty')}</span>}
        <button className="primary" disabled={!dirty} onClick={save}>{t('eng.save')}</button>
      </div>
      <div className="hint">{t('eng.hint')}</div>
    </>
  );
}
