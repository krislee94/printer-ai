import { useState, type FormEvent } from 'react';
import { completeSpec } from '../quotation/conversation';
import { useTrial } from '../atelier/useTrial';
import { money } from '../services/utils';
import { useNavigate } from 'react-router-dom';
import type { DesignVariant, PrintSpec } from '../types';
import type { Inquiry, PublicInquiry, PublicTemplate, RequestInfo } from '../quotation/model';
import { useOffice, usePortal, usePost } from '../quotation/session';
import { FINISHES, PAPERS, PRODUCTS } from '../services/catalog';
import { validQty } from '../services/pricing';
import { attributesText, changeFinish, printModes, requestedShapes } from '../quotation/spec';
import { parseQuantity, quantityOptions } from '../services/ai';
import { ErrorNote, Field, Input, Num, quantityText } from './Fields';
import Modal from './Modal';
import Icon from './Icon';

export interface StartRequest {
  templateId?: string;
  spec?: PrintSpec;
  design?: DesignVariant;
  source?: Inquiry | PublicInquiry;
  revise?: Inquiry | PublicInquiry;
  message?: string;
  withFile?: boolean;
  initialFile?: File;
  customer?: string;
  name?: string;
  fromTrial?: boolean;
}

export function fileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('文件读取失败，请重选文件'));
    reader.readAsDataURL(file);
  });
}

export function BasicSpec({ spec, onChange, materials = [], custom, setCustom, withAttributes = false }: {
  spec: PrintSpec; onChange: (next: PrintSpec) => void; materials?: string[];
  custom: string; setCustom: (value: string) => void; withAttributes?: boolean;
}) {
  const set = (patch: Partial<PrintSpec>) => onChange({ ...spec, ...patch,
    ...('size' in patch || 'paper' in patch ? {requestedNup:undefined} : {}) });
  const toggle = (name: string) => set(changeFinish(spec,name,spec.finishes.includes(name) ? 'exclude' : 'add'));
  const append = () => {
    const name = custom.trim();
    if (name && !spec.finishes.includes(name)) toggle(name);
    setCustom('');
  };
  const unit = PRODUCTS[spec.product!].unit;
  return <>
    <div className="form-grid three">
      <Num label={'数量（' + unit + '）'} value={spec.quantity ?? 0} min={1} step={1} max={100000000} onChange={quantity => set({ quantity })}/>
      <Input label="成品尺寸" value={spec.size ?? ''} onChange={size => set({ size })} placeholder="150×60mm"/>
      <Field label={spec.product === 'badge' ? '纸盒用纸' : '主要材质'}>
        <input aria-label={spec.product === 'badge' ? '纸盒用纸' : '主要材质'} list="paper-options" value={spec.paper || ''} maxLength={80} placeholder="输入或选择" onChange={e => set({ paper: e.target.value })} />
        <datalist id="paper-options">{[...new Set([...materials, ...PAPERS.map(x => x.name)])].map(x => <option value={x} key={x} />)}</datalist>
      </Field>
    </div>
    {spec.requestedNup!==undefined && <div className="tier-choice">
      <span>指定 {spec.requestedNup} 拼</span>
      <button className="text-link" type="button" onClick={()=>set({requestedNup:undefined})}>恢复模板拼数</button>
    </div>}
    {spec.quantityOptions && spec.quantityOptions.length > 1 &&
      <div className="tier-choice">
        <strong>选择本次报价数量</strong>
        <div className="finish-list">
          {spec.quantityOptions.map(n => <button type="button" key={n} className={'chip' + (spec.quantity === n ? ' on' : '')}
            aria-pressed={spec.quantity === n} onClick={() => set({quantity:n})}>{quantityText({...spec,quantity:n})}</button>)}
          <button type="button" className="text-link" onClick={()=>set({quantityOptions:undefined})}>仅保留当前数量</button>
        </div>
        <small>{spec.quantityOptions.length > 6 ? '一次最多比较 6 档，请只保留当前数量或修改需求。' : '其余数量一并提交，供营业员比较。每版报价对应一个数量。'}</small>
      </div>}
    {withAttributes && <details className="request-extra request-attributes">
      <summary>{attributesText(spec) || '印刷面、形状与成品单重（选填）'}</summary>
      <div className="form-grid three">
        <Field label={spec.product === 'badge' ? '纸盒印刷' : '印刷面与印色'}>
          <select aria-label={spec.product === 'badge' ? '纸盒印刷' : '印刷面与印色'} value={spec.printMode || ''} onChange={e=>set({printMode:(e.target.value || undefined) as PrintSpec['printMode']})}>
            <option value="">按模板核对</option>
            {printModes.map(x=><option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label={spec.product === 'badge' ? '徽章形状' : '成品形状'}>
          <select aria-label={spec.product === 'badge' ? '徽章形状' : '成品形状'} value={spec.shape || ''} onChange={e=>set({shape:(e.target.value || undefined) as PrintSpec['shape']})}>
            <option value="">按模板核对</option>
            {requestedShapes.map(x=><option key={x}>{x}</option>)}
          </select>
        </Field>
        <Num nullable label={spec.product === 'badge' ? '整套单重 g' : '成品单重 g'} value={spec.pieceWeight ?? null}
          min={0.001} max={1000000} placeholder="留空由报价员核对" onChange={value=>set({pieceWeight:value ?? undefined})}/>
      </div>
    </details>}
    <div className="field"><span>需要的工艺</span>
      <div className="finish-list">{[...new Set([...FINISHES.map(x => x.name), ...spec.finishes, ...(spec.excludedFinishes || [])])].map(name =>
        <button key={name} type="button" className={'chip' + (spec.finishes.includes(name) ? ' on' : '')}
          aria-pressed={spec.finishes.includes(name)} onClick={() => toggle(name)}>{spec.finishes.includes(name) && <Icon name="check" size={13}/>}{name}</button>)}
      </div>
      {!!spec.excludedFinishes?.length && <small className="subtle">按要求不做{spec.excludedFinishes.join('、')}。重新选中即可加回。</small>}
      <div className="inline-fields"><input aria-label="其他工艺" value={custom} placeholder="其他工艺，例如丝印、打码" maxLength={36}
        onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); append(); } }}/>
        <button className="btn sm" type="button" onClick={append} disabled={!custom.trim()}>添加工艺</button></div>
      {custom.trim() && <small className="subtle">请点“添加工艺”或清空输入后再提交。</small>}
    </div>
  </>;
}

export default function CustomerForm({ start, onClose, onDone }: {
  start: StartRequest; onClose: () => void; onDone?: (id: string, request: RequestInfo) => void;
}) {
  const portal = usePortal();
  const office = useOffice();
  const nav = useNavigate();
  const { busy, error, setError, post } = usePost();
  const { source, revise } = start;
  const ref = revise || source;
  const previous = ref?.request;
  const spec = start.spec ?? previous?.spec;
  const templates = portal.templates;
  const first = templates.find(t => t.id === (start.templateId || previous?.templateId))
    ?? templates.find(t => t.id === 'T-' + spec?.product)
    ?? templates.find(t => t.product === spec?.product) ?? templates[0];
  const origin = office ? '营业代录' : start.withFile ? '客户来稿' : start.design || start.message ? '对话询价' : '模板询价';
  const [request, setRequest] = useState<RequestInfo>(() => ({
    name: start.name || previous?.name || (spec && !spec.product ? '' : first?.name) || '',
    spec: spec ?? first?.spec ?? { finishes: [], notes: [] },
    templateId: first?.id || '', customer: start.customer || previous?.customer || (office ? '' : '访客'),
    contact: previous?.contact || '', po: revise?.request.po || '', due: revise?.request.due || '',
    description: start.message || (source ? '参考 ' + source.id + ' 再印，请重新核价。' : ''),
    origin: source ? '历史翻单' : origin,
    sourceId: source?.id, design: start.design ?? previous?.design,
  }));
  const [custom, setCustom] = useState('');
  const [kept, setKept] = useState('');
  const [file, setFile] = useState<File | undefined>(start.initialFile);
  const mismatch = !revise && !templates.some(t => t.id === request.templateId && t.product === request.spec?.product);
  const quoteNow=!!(!source && !revise && !mismatch && validQty(request.spec.quantity||0) && request.spec.paper?.trim() && request.spec.size?.trim());
  const {trial,trialError,retryTrial}=useTrial({spec:request.spec,templateId:request.templateId},portal.catalogRevision,portal.simulation.settings.r1!==false,quoteNow);
  const noted = revise && quantityOptions(request.description).length < 2 ? parseQuantity(request.description) : undefined;
  const descriptionLimit = revise ? 500 : 4000;
  const tooLong = request.description.length > descriptionLimit;
  const noteKey = request.description + '/' + request.spec?.quantity;
  const conflict = noted !== undefined && validQty(noted) && noted !== request.spec?.quantity && kept !== noteKey;
  const [reading, setReading] = useState(false);
  const set = (patch: Partial<RequestInfo>) => setRequest(current => ({...current, ...patch}));
  const choose = (t: PublicTemplate) => {
    setCustom('');
    set({ templateId: t.id, name: t.name, spec: completeSpec(t.spec, spec), design: undefined, sourceId: undefined, origin });
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (reading || busy || tooLong || !!custom.trim() || mismatch || conflict || (quoteNow && !trial)) return;
    setError('');
    const { spec } = request;
    if ((spec.quantityOptions?.length || 0) > 6) return setError('请将比较的印量调整至 6 档以内。');
    if (!validQty(spec.quantity ?? 0) || !spec.size?.trim() || !spec.paper?.trim()) return setError('请填写正整数印量、尺寸和材质。');
    if (!request.customer.trim() || !request.name.trim()) return setError('请填写客户称呼和项目名称。');
    if (revise && !request.description.trim()) return setError('请说明本次需要调整的内容。');
    if (file && (!file.size || file.size > 10 * 1024 * 1024)) return setError('请选择一个非空且不超过 10 MB 的文件。');
    const design = request.design ? { ...request.design, spec } : undefined;
    setReading(true);
    try {
      const fileData = file ? await fileBase64(file) : undefined;
      const result = revise
        ? await post({ kind: 'revise', id: revise.id, revision: revise.revision, spec, note: request.description, design, fromTrial:start.fromTrial }, '已送回核价，原报价已失效')
        : await post({ kind: 'create', reference:quoteNow?trial?.reference:undefined, request: { ...request, design, file: file && { id: '', name: file.name, size: file.size } }, fileData }, '已提交询价');
      if (!result) return;
      onDone?.(result.id!, { ...request, design });
      onClose();
      if (!onDone) nav((office ? '/admin/quote/' : '/inquiries/') + result.id);
    } catch (e) { setError((e as Error).message); }
    finally { setReading(false); }
  };
  const title = revise ? '调整需求并重新核价' : source ? '按原单再印' : start.withFile ? '上传文件询价' : '核对询价需求';
  return <Modal title={title} onClose={onClose} wide>
    {!first && !revise ? <p className="empty-sm">暂无可用模板，请营业员先启用产品模板。</p> :
    <form className="stack quick-request" onSubmit={submit}>
      {ref && <p className="soft-note">{ref.id} · V{ref.version}　{revise ? '提交后本单进入新版本，旧报价不再有效。' : '沿用规格，不沿用旧价格或附件。'}</p>}
      {!request.spec.product ? <p className="soft-note">请选择产品模板，已填写的规格会一并带入。</p> : mismatch && <p className="warning">当前品类的模板已停用。请重新选择合适的产品模板，或请营业员启用原模板。</p>}
      {!revise && <div className="form-grid three">
        <Field label="产品模板">
          <select aria-label="产品模板" value={mismatch ? "" : request.templateId} disabled={!!source && first.id === source.request.templateId}
            onChange={e => choose(templates.find(t => t.id === e.target.value)!)}>
            {mismatch && <option value="" disabled>请选择产品模板</option>}
            {templates.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Input label="项目名称" value={request.name} onChange={name => set({name})}/>
        <Input label="客户称呼" value={request.customer} placeholder="公司或姓名" onChange={customer => set({customer})} max={80}/>
      </div>}
      {request.design && <p className="muted">当前效果稿 · {request.design.name}，仅供外观参考</p>}
      {request.spec.product && <BasicSpec withAttributes spec={request.spec} onChange={spec => set({spec})} custom={custom} setCustom={setCustom} materials={portal.stockNames}/>}
      {!revise && <details className="request-extra" open={Boolean(start.withFile || office || previous?.contact)}>
        <summary>上传采购单或稿件、填写交期和联系方式（选填）{file && ' · 已选文件'}</summary>
        <div className="form-grid three">
          <Input label="联系方式（选填）" value={request.contact} onChange={contact => set({contact})} />
          <Input label="采购单号（选填）" value={request.po} onChange={po => set({po})} max={100}/>
          <Field label="希望交期（选填）"><input type="date" value={request.due} onChange={e => set({due:e.target.value})}/></Field>
        </div>
        <Field label="采购单或稿件（选填，10 MB 以内）">
          {file && <span>{file.name}　<button type="button" className="text-link" onClick={()=>setFile(undefined)}>移除</button></span>}
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.docx,.doc,.zip,.ai,.psd,.tif,.tiff"
            onChange={e => setFile(e.target.files?.[0])}/>
        </Field>
      </details>}
      <Field label={revise ? '变更或议价说明' : '需求原文与补充说明'}>
        <textarea value={request.description} maxLength={descriptionLimit} aria-invalid={tooLong} rows={revise || request.description.length > 65 ? 3 : 2}
          placeholder={revise ? '例如改成 2 万张，请重新报价' : '可补充形状、重量、部件及分批配送要求'}
          onChange={e => set({description: e.target.value})}/>
      </Field>
      {tooLong && <p className="warning" role="alert">说明共 {request.description.length} 字，请精简至 {descriptionLimit} 字以内再提交。</p>}
      {revise && office && <small className="muted">变更说明会在客户页显示。内部计价依据请填在后台核价说明中。</small>}
      {conflict && <div className="warning stack tight" role="alert">
        <span>说明中的印量与本单不同，请确认这次按哪个数量核价。</span>
        <div className="actions">
          <button type="button" className="btn sm" onClick={()=>set({spec:{...request.spec,quantity:noted,quantityOptions:undefined}})}>
            按说明改为 {quantityText({...request.spec,quantity:noted})}</button>
          <button type="button" className="btn sm" onClick={()=>setKept(noteKey)}>保留 {quantityText(request.spec)}</button>
        </div>
      </div>}
      <ErrorNote message={error}/>
      <div className="actions end sticky-action">
        {quoteNow && <span className="dk-form-trial" aria-live="polite">{trialError
          ? <button type="button" className="text-link" onClick={retryTrial}>{trialError} · 重试</button>
          : !trial ? '正在试算…' : trial.current.total===null?'需报价员补充核算':'含税参考价 '+money(trial.current.total)}</span>}
        <button type="button" className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" disabled={busy || reading || tooLong || !!custom.trim() || conflict || mismatch || (quoteNow && !trial)}>{busy || reading ? '正在提交…' : revise ? '提交变更并重核' : '提交询价'}</button>
      </div>
    </form>}
  </Modal>;
}
