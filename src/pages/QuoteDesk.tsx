import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { roles, stages, type Inquiry, type Recipe } from '../quotation/model';
import { useOffice, usePortal, usePost } from '../quotation/session';
import { costingCSV, downloadCSV } from '../quotation/export';
import { applyTemplate, newMaterial, newPaper, refreshRates } from '../quotation/recipe';
import { attributesText, finishText } from '../quotation/spec';
import { marginPct } from '../atelier/insights';
import { approvalHint, offerFor } from '../quotation/workflow';
import { estimate } from '../services/pricing';
import { fmtTime, money } from '../services/utils';
import { AttachmentLink, ErrorNote, Field, quantityText, Status } from '../components/Fields';
import RecipeEditor from '../components/RecipeEditor';
import { Breakdown, Comparison, Summary } from '../components/EstimateSummary';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import TemplateSave from '../components/TemplateSave';
import SalesReview from '../components/SalesReview';
import { OfferSheet } from '../components/QuotePanel';
import Modal from '../components/Modal';
import Icon from '../components/Icon';
import ProductPreview from '../components/ProductPreview';
import EstimateSheetEditor from '../components/EstimateSheetEditor';
import { CatalogEdit } from './CatalogPage';

function History({q}: {q: Inquiry}) {
  return <section className="stack">
    <div className="card panel-pad stack">
      <h2>操作记录</h2>
      <ol className="audit">
        {q.events.map((ev,i) => <li key={i}>
          <small>{fmtTime(ev.time)}</small>
          <div><strong>{ev.action}</strong> · {roles[ev.role]} · V{ev.version}
            <p>{ev.note}</p></div>
        </li>)}
      </ol>
    </div>
    {q.history.map(h => <details key={h.version} className="edit-block archive">
      <summary><Icon name="down"/><strong>V{h.version} · {quantityText(h.request.spec)}</strong>
        <span>{h.offer ? '原报价 ' + money(h.offer.total) + ' · 已失效' : '未发布'}</span></summary>
      <div className="block-body"><p>{h.reason}</p>
        <p>{h.request.spec.size} · {h.request.spec.paper} · {finishText(h.request.spec)}</p>
        <p>当时成本 {money(h.cost)} · 当时拟报 {money(h.total)}</p>
        <Breakdown recipe={h.recipe} result={estimate(h.request.spec,h.recipe)}/>
      </div>
    </details>)}
  </section>;
}

type Prompt = 'return'|'reopen'|'publish'|'offline'|'record'|'rates'|'template'|'discard';
const prompts:Record<Prompt,string> = {
  return:'退回重新核价', reopen:'撤回并重新核价', publish:'发布报价', offline:'登记线下确认',
  record:'核对并登记', rates:'按最新目录更新', template:'应用产品模板', discard:'放弃本次修改',
};

function Editor({ q }: {q: Inquiry}) {
  const {db,role,switchRole} = useOffice();
  const {customerUrl} = usePortal();
  const {busy, error, setError, post} = usePost();
  const [draft,setDraft] = useState<{base:number; recipe:Recipe; no:string}>();
  const [active,setActive] = useState('核价明细');
  const [prompt,setPrompt] = useState<Prompt>();
  const [promptRevision, setPromptRevision] = useState(q.revision);
  const promptChanged = !!prompt && q.revision !== promptRevision;
  const [tpl,setTpl] = useState('');
  const [reason,setReason] = useState('');
  const [saveTemplate,setSaveTemplate] = useState(false);
  const [selling,setSelling] = useState(false);
  const [start,setStart] = useState<StartRequest>();
  const [preview,setPreview] = useState(false);
  const [materialEditor,setMaterialEditor] = useState(false);
  const aside = useRef<HTMLElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const r = q.request;
  const spec = r.spec;
  const recipe = draft?.recipe ?? q.recipe;
  const printNo = draft?.no ?? q.printNo;
  const setRecipe = (next:Recipe, no = printNo) => setDraft({base:draft?.base ?? q.revision, recipe:next, no});
  const patchRecipe = (next:Recipe) => {
    if (next.override === recipe.override && next.memo === recipe.memo && next.override !== null) next = {...next,override:null};
    setRecipe(next);
  };
  const stale = draft && q.revision !== draft.base;
  const result = estimate(spec,recipe);
  const pricing = q.stage === 'pricing';
  const sales = role === 'sales';
  const canEdit = pricing && !stale;
  const expired = q.stage === 'published' && q.offer && q.offer.expires <= Date.now();
  const isComplete = q.stage === 'accepted' || q.stage === 'recorded';
  const stamp = { id:q.id, revision:q.revision };
  const ask = (k:Prompt) => { setError(''); setReason(''); setPromptRevision(q.revision); setPrompt(k); };
  const modalSpec = db.templates.find(t=>t.id===tpl);
  useEffect(() => {
    if (!draft) return;
    const unload = (event:BeforeUnloadEvent) => { event.preventDefault();event.returnValue = ''; };
    const leave = (event:MouseEvent) => {
      if ((event.target as Element).closest('a[href^="#"]') && !event.metaKey && !event.ctrlKey &&
          !window.confirm('本单还有未保存的修改，确定离开？')) event.preventDefault();
    };
    window.addEventListener('beforeunload',unload);
    document.addEventListener('click',leave,true);
    return () => { window.removeEventListener('beforeunload',unload);document.removeEventListener('click',leave,true); };
  },[!!draft]);
  const commit = async (kind:'edit'|'price') => {
    if (stale) return;
    if (await post({...stamp, kind, recipe, printNo}, kind==='price' ? '报价员已确认，等待营业员复核' : '本单试算已保存')) {
      setDraft(undefined);
      setActive('核价明细');
    }
  };
  const confirm = async () => {
    if (!prompt || promptChanged) return;
    if (prompt === 'rates') setRecipe(refreshRates(recipe,db));
    else if (prompt === 'template' && modalSpec) setRecipe(applyTemplate(modalSpec,spec,db));
    else if (prompt === 'discard') setDraft(undefined);
    else if (prompt !== 'template') {
      const messages = { return:'已退回核价，上一版保留在历史中', reopen:'旧报价已撤回，等待重核', publish:'报价已发布到本机客户页',
        offline:'已记录线下确认，等待营业核对', record:'客户回复已登记，未投产' };
      if (!await post({...stamp,kind:prompt,note:reason,offerId:q.offer?.id,expectedTotal:prompt==='publish' ? candidate?.total : undefined},messages[prompt])) return;
    }
    setPrompt(undefined);
  };
  const candidate = q.stage === 'ready' && !result.issues.length ? offerFor(q) : null;
  const next = pricing ? 0 : q.stage==='sales' ? 1 : q.stage==='ready'?2:q.stage==='published'?3:4;
  const staffAction = pricing ? role==='pricer' : sales;
  const canReprice = q.stage === 'published' || q.stage === 'accepted';
  return <div className="page quote-desk stack">
    <div className="line-head desk-crumb">
      <Link className="back-link" to={"/admin/costing?id="+q.id}><Icon name="back"/>报价台账</Link>
      <div className="actions">
        <button className="text-link" disabled={!!stale} title="内部估价单，包含成本明细，请勿对客发送" onClick={()=>
          downloadCSV(q.id + '-V' + q.version + '-内部估价单' + (draft ? '-草稿' : ''),costingCSV(q,recipe,result,printNo,!!draft))}>
          <Icon name="download" size={15}/>导出估价单</button>
        <button className="text-link" disabled={!!stale} onClick={() => setSaveTemplate(true)}><Icon name="copy" size={15}/>另存为模板</button>
        <Link className="text-link" to={'/inquiries/' + q.id}>客户视角 <Icon name="arrow" size={15}/></Link>
      </div>
    </div>
    <div className="quote-banner">
      <div className="quote-id">
        <div className="actions"><h1>{r.name}</h1><Status>{expired ? '已过期':stages[q.stage]}</Status>
          {draft && <small className="dirty-tag">本单有未保存修改</small>}</div>
        <p>{r.customer}　{q.id} · V{q.version}{q.sample ? '　示例' : ''}</p>
      </div>
      <ol className="review-path" aria-label="报价进度">
        {['报价员核价','营业确认','发布报价','客户回复','核对登记'].map((name,i)=>
          <li className={i<next || q.stage==='recorded' ? 'passed' : i===next?'current':''} key={name}>
            <span>{i<next || q.stage==='recorded'? '✓':i+1}</span>{name}</li>)}
      </ol>
    </div>
    {stale && <div className="warning">该单已被其他窗口更新，当前输入没有覆盖新版本。<button className="text-link" onClick={()=>setDraft(undefined)}>载入最新记录</button></div>}
    <section className="request-summary card">
      <div className="line-head">
        <div className="base-spec"><b>{quantityText(spec)}</b><span>{spec.size}</span><span>{spec.paper}</span>
          {spec.requestedNup && <span>指定 {spec.requestedNup} 拼</span>}
          {attributesText(spec) && <span>{attributesText(spec)}</span>}
          <span>{finishText(spec)}</span>
          {r.due && <span>希望 {r.due} 前交付</span>}</div>
        <div className="actions">
          {r.design && <button className="text-link" onClick={()=>setPreview(true)}>查看效果稿</button>}
          {pricing && <button className="text-link" disabled={!!draft} title={draft ? '请先保存本单' : ''} onClick={()=>setStart({revise:q})}><Icon name="edit" size={14}/>修改需求</button>}
        </div>
      </div>
      {spec.quantityOptions && spec.quantityOptions.length > 1 && <button className="text-link tier-link" onClick={()=>setActive('多方案试价')}>
        可比较印量 {spec.quantityOptions.map(n=>quantityText({...spec,quantity:n})).join(' / ')} <Icon name="arrow" size={14}/></button>}
      {q.reference && <p className="dk-ref-line">客户提交时含税参考价 {q.reference.total===null?'待人工核价':money(q.reference.total)}
        {q.reference.total!==null && !result.issues.length && result.total!==q.reference.total && <strong>　当前差额 {money(result.total-q.reference.total)}</strong>}
      </p>}
      {!!q.feedback && <p className="feedback"><b>客户或经办人最新回复</b>　{q.feedback}</p>}
      {q.events[0]?.action==='退回核价' && <p className="danger-text">退回原因　{q.events[0].note}</p>}
      <details className="raw-info">
        <summary>{r.origin}　{r.po && '采购单 ' + r.po + '　'}{r.file ? '含附件　' : ''}{r.description || '查看沟通与联系信息'}</summary>
        <div className="stack tight">
          <p>{r.description || '未填写初次需求'}</p><p>{r.contact && '联系信息 ' + r.contact}{r.sourceId && '　原询价 ' + r.sourceId}</p>
          <AttachmentLink file={r.file}/>
        </div>
      </details>
    </section>
    <button type="button" className="summary-shortcut" onClick={()=>{ aside.current?.focus({preventScroll:true}); aside.current?.scrollIntoView({block:'start'}); }}>
      {result.issues.length ? <strong className="danger-text">待补 {result.issues.length} 项</strong> : <strong>{q.offer ? '本版报价' : '内部试算'}　{money(result.total)}</strong>}
      <span>查看核价汇总 <Icon name="down" size={16}/></span>
    </button>
    <div className="editor-grid" ref={details}>
      <div className="editor-main stack tight">
        <div className="text-tabs view-tabs">
          {['核价明细','多方案试价','版本与记录'].map(t=><button key={t} onClick={()=>setActive(t)} aria-pressed={active===t}>{t}</button>)}
        </div>
        {active==='核价明细' && <>
          {canEdit && <div className="recipe-toolbar">
            <span>模板</span>
            <select aria-label="更换本单模板" value="" onChange={e => { setTpl(e.target.value);ask('template'); }}>
              <option value="" disabled>{recipe.template}</option>
              {db.templates.filter(t=>t.enabled&&t.product===spec.product).map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
            </select>
            <button className="text-link" onClick={()=>ask('rates')}><Icon name="refresh" size={14}/>更新目录价</button>
            <span className="muted">改动仅用于本单</span>
          </div>}
          <EstimateSheetEditor inquiry={q} catalog={db} printNo={printNo} recipe={recipe} result={result}
            setRecipe={canEdit ? patchRecipe : undefined} setPrintNo={canEdit ? no=>setRecipe(recipe,no) : undefined}
            onNewMaterial={canEdit ? () => setMaterialEditor(true) : undefined}/>
          <details className="advanced-recipe-editor">
            <summary>{canEdit ? '高级核价配置' : '核价依据与交付条件'}</summary>
            {canEdit ? <RecipeEditor recipe={recipe} setRecipe={patchRecipe} result={result}/>
              : <Breakdown result={result} recipe={recipe}/>}
          </details>
        </>}
        {active==='多方案试价' && <Comparison draft={!!draft} key={q.version} q={q} recipe={recipe} onSelect={canEdit && !draft ? next=>setStart({ revise:q, spec:next, fromTrial:true,
          message:'采用对比方案，调整为 ' + quantityText(next) + '，' + next.paper }) : undefined}/>}
        {active==='版本与记录' && <History q={q}/>}
      </div>
      <aside aria-label="核价汇总与处理" ref={aside} tabIndex={-1} className="editor-aside stack tight">
        <Summary result={result} recipe={recipe} spec={spec} setRecipe={canEdit ? setRecipe : undefined}>
          {recipe.papers.length>0 && recipe.papers[0].material.name !== spec.paper &&
            <p className="warning">主纸与原需求不同。对客报价将标明 {recipe.papers[0].material.name}，请核对。</p>}
          {!prompt && <ErrorNote message={error}/>}
          {!stale && <div className="stack tight no-print">
            {canEdit && <div className="actions">
              <button className="btn flex" disabled={busy || !draft} onClick={()=>commit('edit')}>保存试算</button>
              {draft && <button className="btn ghost" onClick={()=>ask('discard')}>放弃修改</button>}
            </div>}
            {!staffAction && !isComplete && <button className="btn primary block" onClick={()=>switchRole(pricing?'pricer':'sales')}>切换至{pricing?'报价员':'营业员'}</button>}
            {!sales && q.stage==='accepted' && <button className="btn primary" onClick={()=>switchRole('sales')}>切换至营业员</button>}
            {staffAction && <>
              {pricing && <button className="btn primary block" disabled={busy || !!result.issues.length} onClick={()=>commit('price')}>确认核价，送营业复核</button>}
              {q.stage==='sales' && <button className="btn primary block" disabled={busy} onClick={() => post({...stamp,kind:'confirm',expectedTotal:result.total},'营业员已确认，核对后即可发布')}>营业员确认</button>}
              {q.stage==='sales' && <button className="btn" disabled={busy} onClick={()=>setSelling(true)}>调整报出价</button>}
              {q.stage==='ready' && <button className="btn primary block" onClick={()=>ask('publish')}>预览并发布报价</button>}
              {['sales','ready'].includes(q.stage) && <button className="btn ghost" onClick={()=>ask('return')}>退回核价</button>}
              {q.stage==='published' && !expired && <button className="btn" onClick={()=>ask('offline')}>登记电话或当面确认</button>}
              {q.stage==='accepted' && <button className="btn primary" onClick={()=>ask('record')}>核对并登记客户回复</button>}
            </>}
            {canReprice && <button className="btn ghost" onClick={()=>ask('reopen')}>撤回并重新核价</button>}
          </div>}
          {q.stage==='recorded' && <p className="success-note">回复已登记。未发起生产或 ERP 审批。</p>}
          {q.offer && <div className="stack tight">
            <p className="fine-print">{q.offer.id}　{expired?'已过期':'已发布'}</p>
            {customerUrl && <a className="text-link" href={customerUrl.replace(/\/$/, '') + '/#/inquiries/' + q.id} target="_blank" rel="noreferrer">在客户专用窗口查看</a>}
          </div>}
        </Summary>
        <button className="summary-shortcut" onClick={()=>details.current?.scrollIntoView({block:'start'})}>
          <span>返回明细</span><Icon name="back" size={15}/>
        </button>
        {db.simulation?.settings.r2!==false && !result.issues.length && marginPct(result.cost,result.total,recipe.tax)<15 &&
          <p className="warning">税前毛利率 {marginPct(result.cost,result.total,recipe.tax).toFixed(1)}%，低于 15%，请复核报出价。</p>}
        <p className="fine-print">合同估价参考路径 · {approvalHint(result.total,!!r.sourceId)}。当前仅演示报价两岗确认，未接入 ERP 合同审批。</p>
      </aside>
    </div>
    {prompt && <Modal title={prompts[prompt]} onClose={()=>setPrompt(undefined)} wide={prompt==='publish'}>
      <div className="stack">
        {prompt==='publish' && candidate && <>
          <OfferSheet request={r} offer={candidate}/>
          <p className="soft-note">发布后仅在本机客户页可见，不发送外部消息。</p>
        </>}
        {prompt==='rates' && <p>从基础资料重新读取所有已关联的材料和工艺单价、系数及计费条件，覆盖本单对应的手工修改，清除手工报出价。停用项将转为待核价。保存后才生效。</p>}
        {prompt==='template' && <p>用“{modalSpec?.name}”替换本单用纸、部件和工艺配置。客户提交的数量、尺寸和指定材质优先。原模板保持不变。</p>}
        {prompt==='discard' && <p>恢复本单上次保存的配置？此次尚未保存的试算将丢失。</p>}
        {['return','reopen','record','offline'].includes(prompt) && <>
          <p>{prompt==='record' ? '核对当前报价与客户回复，登记后不再修改本单。生产须另行办理。' :
            prompt==='offline' ? '请输入确认人、沟通时间和确认内容，仅供内部存档。' : '确认后进入新版本，原报价与确认记录只作历史参考。'}</p>
          <Field label={prompt==='record'?'核对备注（选填）':prompt==='offline'?'线下确认依据':'原因（必填）'}>
            <textarea maxLength={500} rows={3} value={reason} onChange={e=>setReason(e.target.value)}/>
          </Field>
        </>}
        {promptChanged && <p className="warning">此单已有新操作，请关闭窗口并重新核对后再处理。</p>}
        <ErrorNote message={error}/>
        <div className="actions end"><button className="btn" onClick={()=>setPrompt(undefined)}>取消</button>
          <button className="btn primary" disabled={busy || promptChanged || (['return','reopen','offline'].includes(prompt)&&!reason.trim())} onClick={confirm}>{prompts[prompt]}</button></div>
      </div>
    </Modal>}
    {start && <CustomerForm start={start} onClose={()=>setStart(undefined)}/>}
    {selling && <SalesReview inquiry={q} close={()=>setSelling(false)}/>}
    {saveTemplate && <TemplateSave spec={spec} recipe={recipe} close={()=>setSaveTemplate(false)}/>}
    {materialEditor && <CatalogEdit initial={newMaterial()} creating close={()=>setMaterialEditor(false)} onSaved={item => {
      if ('unit' in item) {
        setRecipe({ ...recipe, papers: [...recipe.papers, { ...newPaper(item), name: '用纸 ' + (recipe.papers.length + 1) }] });
      }
    }}/>}\r\n    {preview && r.design && <Modal title={r.design.name} onClose={()=>setPreview(false)} wide><ProductPreview design={r.design} expanded/></Modal>}
  </div>;
}

export default function QuoteDesk() {
  const {id} = useParams();
  const {db} = useOffice();
  const q = db.inquiries.find(x=>x.id===id);
  return q ? <Editor key={q.id} q={q}/> : <div className="empty card"><p>未找到这张询价单</p><Link to="/admin/costing">返回报价台账</Link></div>;
}
