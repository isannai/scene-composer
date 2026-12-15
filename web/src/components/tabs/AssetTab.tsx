// 대상 상세 탭: 그림 카드 · 파일 정보(크기·위치·메모·생성 정보) · 기본 정보
import { useEffect, useState } from 'react';
import { useStore, selectAssetImage, setMemo, patchAsset, flash, setTabDirty, srcPath } from '../../store';
import { dragProps, Dropdown } from '../common';
import { KINDS, type Asset, type GenInfo } from '../../types';
import { extOf, fmtBytes, useImage } from '../../lib/images';
import { abs } from '../../api';
import { useT } from '../../i18n';
import common from '../../i18n/common';
import tabs from '../../i18n/tabs';

export function AssetTab({ id }: { id: string }) {
  const a = useStore(s => s.assets.find(x => x.id === id));
  const sel = useStore(s => s.assetSel[id]);
  const t = useT(tabs), tc = useT(common);
  if (!a) return <div className="empty">{t('asset.notFound')}</div>;
  const cur = a.images.find(i => i.file === sel) ? sel : a.images[a.cover]?.file;
  return (
    <div className="asset">
      <div className="acol">
        <div className="ahead"><h2>{a.name}</h2><span className="pill">{tc(`kind.${a.kind}`)}</span><span className="muted mono">{a.dir}</span></div>
        <h3>{t('asset.files')} <small>{t('asset.filesHint', { n: a.images.length })}</small></h3>
        <div className="cards">
          {a.images.map((im, i) => <Card key={im.file} a={a} i={i} on={im.file === cur} />)}
          {!a.images.length && <div className="muted">{t('asset.noImages')}</div>}
        </div>
        <BasicInfo a={a} />
      </div>
      <div className="acol right">{cur ? <FileInfo a={a} file={cur} /> : <div className="muted">{t('asset.pickImage')}</div>}</div>
    </div>
  );
}

function Card({ a, i, on }: { a: Asset; i: number; on: boolean }) {
  const im = a.images[i], img = useImage(im.url);
  const t = useT(tabs);
  return (
    <div className={`card ${on ? 'on' : ''}`} onClick={() => selectAssetImage(a.id, im.file)} {...dragProps({ t: 'image', assetId: a.id, file: im.file })}>
      <img src={abs(im.url)} />
      <div className="cn">{im.file}</div>
      <div className="cm">{img ? `${img.naturalWidth}×${img.naturalHeight}` : '…'} {im.gen && <span className="pill gen">{t('asset.pill.gen')}</span>} {i === a.cover && <span className="pill">{t('asset.pill.cover')}</span>}</div>
      {im.memo && <div className="memo2">{im.memo}</div>}
    </div>
  );
}

function FileInfo({ a, file }: { a: Asset; file: string }) {
  const im = a.images.find(i => i.file === file)!, img = useImage(im.url), root = useStore(s => s.root);
  const [memo, setM] = useState(im.memo);
  const t = useT(tabs);
  useEffect(() => setM(im.memo), [a.id, file]);   // 다른 그림을 고르면 그 메모로
  return (
    <div className="fileinfo">
      <h3>{t('file.title')} <small>{im.file}</small></h3>
      <img className="big" src={abs(im.url)} />
      <div className="kv">
        <span>{t('file.name')}</span><b>{im.file}</b>
        <span>{t('file.ext')}</span><b>{extOf(im.file)}</b>
        <span>{t('file.dims')}</span><b>{img ? `${img.naturalWidth} × ${img.naturalHeight}` : '…'}</b>
        <span>{t('file.size')}</span><b>{fmtBytes(im.size)}</b>
        <span>{t('file.location')}</span><b className="mono">{srcPath(a.src)}/{a.dir}/{im.file}</b>
        <span>{t('file.memo')}</span>
        <textarea rows={4} value={memo} placeholder={t('file.memoPlaceholder')}
          onChange={e => { setM(e.target.value); setMemo(a.id, im.file, e.target.value); }} />
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button disabled={a.images[a.cover]?.file === im.file} onClick={() => patchAsset(a.id, { cover: im.file })}>{t('file.setCover')}</button>
        <span className="muted small">{t('file.memoSaved')}</span>
      </div>
      {im.gen && <><h3 style={{ marginTop: 14 }}>{t('file.genTitle')} <small>{t('file.genHint')}</small></h3><GenRows g={im.gen} />
        <button style={{ marginTop: 6 }} onClick={() => { navigator.clipboard?.writeText(im.gen!.prompt); flash(t('flash.promptCopied')); }}>{t('file.copyPrompt')}</button></>}
    </div>
  );
}

export function GenRows({ g }: { g: GenInfo }) {
  const t = useT(tabs);
  return (
    <div className="geninfo">
      <span>{t('gen.work')}</span><b>{g.work}</b>
      <span>{t('gen.model')}</span><b>{g.model}</b>
      <span>{t('gen.seed')}</span><b>{g.seed}</b>
      <span>{t('gen.stepsSize')}</span><b>{g.steps} · {g.size}</b>
      <span>{t('gen.method')}</span><b>{g.method}</b>
      <span>{t('gen.inputs')}</span><b>{g.inputs.length ? g.inputs.map((x, i) => <div key={i}>{x}</div>) : t('gen.noInputs')}</b>
      <span>{t('gen.mask')}</span><b>{g.mask}</b>
      <span>{t('gen.presets')}</span><b>{g.presets.join(', ') || t('gen.none')}</b>
      {g.freedom && <><span>{t('gen.freedom')}</span><b>{g.freedom}</b></>}
      <span>{t('gen.nodeTime')}</span><b>{g.node} · {g.when}</b>
      <span>{t('gen.prompt')}</span><pre>{g.prompt}</pre>
    </div>
  );
}

function BasicInfo({ a }: { a: Asset }) {
  const tabId = 'a-' + a.id;
  const t = useT(tabs), tc = useT(common);
  const [d, setD] = useState({ name: a.name, kind: a.kind, tags: a.tags.join(', '), phrase: a.phrase });
  useEffect(() => setD({ name: a.name, kind: a.kind, tags: a.tags.join(', '), phrase: a.phrase }), [a.name, a.kind, a.tags.join(), a.phrase]);
  const dirty = d.name !== a.name || d.kind !== a.kind || d.tags !== a.tags.join(', ') || d.phrase !== a.phrase;
  useEffect(() => { setTabDirty(tabId, dirty); }, [dirty]);
  return (
    <div className="basic">
      <h3>{t('basic.title')} <small>{t('basic.hint')}</small></h3>
      <div className="kv">
        <span>{t('basic.name')}</span><input value={d.name} onChange={e => setD({ ...d, name: e.target.value })} />
        <span>{t('basic.kind')}</span><Dropdown value={d.kind} options={KINDS.map(k => ({ value: k, label: tc(`kind.${k}`) }))} onChange={k => setD({ ...d, kind: k as Asset['kind'] })} />
        <span>{t('basic.folder')}</span><b className="mono">{a.dir}</b>
        <span>{t('basic.tags')}</span><input value={d.tags} placeholder={t('basic.tagsPlaceholder')} onChange={e => setD({ ...d, tags: e.target.value })} />
        <span>{t('basic.phrase')}</span><textarea rows={3} value={d.phrase} placeholder={t('basic.phrasePlaceholder')} onChange={e => setD({ ...d, phrase: e.target.value })} />
      </div>
      <div className="row" style={{ marginTop: 8 }}>
        <button className="pri" disabled={!dirty} onClick={() => patchAsset(a.id, { name: d.name.trim(), kind: d.kind, tags: d.tags.split(',').map(x => x.trim()).filter(Boolean), phrase: d.phrase })}>{t('btn.save')}</button>
        <button disabled={!dirty} onClick={() => setD({ name: a.name, kind: a.kind, tags: a.tags.join(', '), phrase: a.phrase })}>{t('btn.revert')}</button>
      </div>
    </div>
  );
}
