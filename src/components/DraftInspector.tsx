import type { Draft } from '../atelier/draft';
import type { Trial } from '../quotation/trial';
import type { PublicInquiry } from '../quotation/model';
import { Link } from 'react-router-dom';
import { usePortal } from '../quotation/session';
import { quantityText } from './Fields';
import { attributesText, finishText } from '../quotation/spec';
import { money, fmtTime } from '../services/utils';
import { PRODUCTS } from '../services/catalog';
import ImpositionMap from './ImpositionMap';

function SpecRow({label, value}:{label:string;value:string}) {
  return <div className="dk-spec-kv">
    <span className="dk-spec-k">{label}</span>
    <span className="dk-spec-v">{value}</span>
  </div>;
}

export function ReviewInspector({q,onReturn,onAccept}:{
  q?:PublicInquiry; onReturn:()=>void; onAccept:()=>void;
}) {
  const portal=usePortal();
  return <>
    <div className="dk-inspector-scroll">
      {q && <>
        <div className="dk-ins-card">
          <div className="dk-ins-head">本次询价 <span className="dk-mono">V{q.version}</span></div>
          <SpecRow label="询价单号" value={q.id}/>
          <SpecRow label="客户" value={q.request.customer}/>
          <SpecRow label="订购数量" value={quantityText(q.request.spec)}/>
          <SpecRow label="印品项目" value={q.request.name}/>
        </div>
        <div className="dk-ins-card gold-glow">
          <div className="dk-ins-head">{q.status}</div>
          {q.offer ? <>
            <div className="dk-price-hero dk-tnum">{money(q.offer.total)}</div>
            <SpecRow label="报价编号" value={q.offer.id}/>
            <SpecRow label="发布日期" value={fmtTime(q.offer.publishedAt)}/>
            <SpecRow label="有效至" value={fmtTime(q.offer.expires)}/>
            <SpecRow label="交付条件" value={q.offer.terms || '双方另议'}/>
          </> : <p>{q.status==='已过期'?'原报价已失效，可在详情页申请重核。':'已送往核价台账。营业员发布后这里会自动显示正式金额。'}</p>}
          {q.feedback && <SpecRow label="客户反馈" value={q.feedback}/>}
          {!portal.customerOnly && <Link className="dk-btn-gold outline" to={'/admin/costing?id='+q.id}>查看本单核价进度</Link>}
        </div>
        {q.request.design && <Link className="dk-btn-secondary" to={'/preview/'+q.request.design.id+'?from='+q.id}>查看随单设计效果</Link>}
      </>}
      <Link className="text-link" to="/inquiries">全部询价与历史翻单</Link>
    </div>
    <div className="dk-inspector-foot">
      {q?.status==='待您确认' && <button type="button" className="dk-btn-success" onClick={onAccept}>接受当前报价</button>}
      <button type="button" className="dk-btn-secondary" onClick={onReturn}>返回暗房继续打样</button>
    </div>
  </>;
}

export default function DraftInspector({draft,trial,trialError,retryTrial,edit,restore,apply,revert,advanced,submit,error,busy,canSuggest}:{
  draft:Draft; trial?:Trial; trialError?:string; retryTrial:()=>void; edit:()=>void;
  restore:()=>void; apply:()=>void; revert?:(()=>void);
  advanced:()=>void; submit:()=>void; error:string; busy:boolean; canSuggest:boolean;
}) {
  const {spec,customer}=draft;
  const plan=trial?.current;
  const option=trial?.suggestion;
  const unit=PRODUCTS[spec.product!].unit;
  const invalidNup=!!(spec.requestedNup && plan && spec.requestedNup>plan.max);
  return <>
    <div className="dk-inspector-scroll">
      <div className="dk-ins-card">
        <div className="dk-ins-head">
          <span>当前打样规格</span>
          <button className="text-link" onClick={edit}>编辑规格</button>
        </div>
        <SpecRow label="客户" value={customer}/>
        <SpecRow label="成品尺寸" value={spec.size!}/>
        <SpecRow label="材质用纸" value={plan?.paper || spec.paper!}/>
        <SpecRow label="印色方案" value={plan?.printMode || spec.printMode || '按模板'}/>
        {!!(spec.shape || spec.pieceWeight) && <SpecRow label="制作要求" value={attributesText(spec)}/>}
        <SpecRow label="已选工艺" value={finishText(spec,'素面 · 未选表面工艺')}/>
        <SpecRow label="印量档位" value={quantityText(spec)}/>
        {spec.requestedNup && <button type="button" className="text-link" onClick={restore}>指定 {spec.requestedNup} 拼 · 恢复模板拼数</button>}
      </div>

      <div className="dk-ins-card" aria-live="polite">
        <div className="dk-ins-head">
          <span>阶梯参考价</span>
          {plan && <span className="dk-subtle">含税 {plan.tax}%</span>}
        </div>
        {trialError ? <>
          <p role="alert" className="dk-trial-error">{trialError}</p>
          <button type="button" className="dk-btn-secondary" onClick={retryTrial}>重新试算</button>
        </> : !plan ? <span>正在试算…</span> : plan.total===null ? <>
          <div className="dk-trial-error">{invalidNup?'当前规格最多 '+plan.max+' 拼，请调整拼数。':'当前材料、工艺或尺寸需人工核对，暂不显示参考金额。'}</div>
          <button type="button" className="text-link" onClick={edit}>检查打样规格</button>
        </> : <>
          <div className="dk-price-hero dk-tnum">{money(plan.total)}</div>
          <SpecRow label="换算单价" value={'¥'+plan.unitPrice!.toFixed(4)+' / '+unit}/>
          <SpecRow label="预计交期" value={'定稿后 '+plan.leadDays+' 天'}/>
          <span className="dk-subtle">按本机模板试算，正式总额以发布版本为准。</span>
        </>}
      </div>

      {plan && plan.total!==null && plan.nup && <div className={'dk-ins-card'+(option || revert?' gold-glow':'')}>
        <div className="dk-ins-head">
          <span>{option && canSuggest?'拼版降本建议':'当前拼版'}</span>
          <span className="dk-mono dk-plan-badge">{plan.nup} 拼{option && option.next.nup!==plan.nup && ' → '+option.next.nup+' 拼'}</span>
        </div>
        <SpecRow label="原纸规格" value={plan.sheet.join(' × ')+' mm'}/>
        {plan.layout && <SpecRow label="纸张利用率" value={plan.layout.usage+'%'}/>}
        {option && canSuggest ? <>
          <p className="dk-suggest-copy">{option.label}。{option.next.sheets!==plan.sheets?'含加放 '+plan.sheets+' 张降至 '+option.next.sheets+' 张。':''}</p>
          <SpecRow label="方案含税价" value={money(option.next.total!)}/>
          <button type="button" className="dk-btn-gold" onClick={apply} disabled={busy}>采纳降本 · 省 {money(option.saved)}（{option.percent}%）</button>
        </> : revert ? <button className="dk-btn-gold outline" onClick={revert}>已采纳 · 还原原方案</button>
          : canSuggest && <span className="dk-subtle">当前未找到更省的同类方案。</span>}
        <ImpositionMap plan={plan}/>
      </div>}
      {revert && (!plan || plan.total===null) && <button className="dk-btn-secondary" onClick={revert}>还原原方案</button>}
    </div>
    <div className="dk-inspector-foot">
      {error && <div className="dk-trial-error" role="alert">{error}</div>}
      <button type="button" className="dk-btn-primary" disabled={busy || !trial || invalidNup} onClick={submit}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
        {busy?'正在提交核价…':plan?.total===null?'提交人工核价':'提交正式核价'}
      </button>
      <div className="dk-ins-links">
        <Link to="/inquiries">我的询价</Link>
        <button type="button" onClick={advanced}>高级附件询价单</button>
      </div>
    </div>
  </>;
}
