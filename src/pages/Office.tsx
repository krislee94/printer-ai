import { useMemo, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useOffice, usePost } from '../quotation/session';
import { customerStats, marginPct, quoteStats, trend, unitBenchmark } from '../atelier/insights';
import { finishText } from '../quotation/spec';
import { offerFor, salesPreview } from '../quotation/workflow';
import { OfferSheet } from '../components/QuotePanel';
import { estimateSections } from '../components/EstimateSheetEditor';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import { roles, stages, type Inquiry } from '../quotation/model';
import { estimate } from '../services/pricing';
import { fmtTime, money } from '../services/utils';
import { orderImageSrc, PRODUCTION_STAGES, useAtelier } from '../atelier/store';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import { AttachmentLink, quantityText } from '../components/Fields';
import QuoteDesk from './QuoteDesk';
import Templates from './Templates';
import CatalogPage from './CatalogPage';

function stageLabel(q: Inquiry) {
  return q.stage === 'published' && q.offer && q.offer.expires <= Date.now() ? '已过期' : stages[q.stage];
}

function chipClass(q: Inquiry) {
  if (q.stage === 'published' && q.offer && q.offer.expires <= Date.now()) return 'expired';
  return q.stage;
}

const isPending = (q: Inquiry) => ['pricing', 'sales', 'ready'].includes(q.stage);
const trendSeries = [
  { key: 'count', label: '总询价', color: 'var(--dk-info)' },
  { key: 'accepted', label: '其中已接受', color: 'var(--dk-success)' },
] as const;

/* =========================================================
   MODULE 1: 经营与 AI 洞察驾驶舱
   ========================================================= */
function InsightsView() {
  const { db } = useOffice();
  const { data: atelier } = useAtelier();
  const navigate = useNavigate();

  const pendingCount = db.inquiries.filter(isPending).length;
  const stats = quoteStats(db.inquiries);
  const days = trend(db.inquiries);
  const step = Math.max(1,Math.ceil(Math.max(...days.map(d=>d.count))/3));
  const x = (i:number) => 48 + i * 527 / 13;
  const y = (n:number) => 160 - n * 130 / (3 * step);

  const machines = [
    { name: '海德堡 CD102 五色+连线上光', pct: 88, color: 'var(--dk-warning)' },
    { name: '全自动高速烫金模切机 #2', pct: 94, color: 'var(--dk-danger)' },
    { name: '小森 LS40 四色平张胶印', pct: 72, color: 'var(--dk-success)' },
    { name: '卷筒柔版不干胶印刷线', pct: 61, color: 'var(--dk-success)' },
  ];

  const papers = db.materials.filter(m=>m.enabled).slice(0,4);
  const pendingColor = pendingCount ? 'var(--dk-warning)' : 'var(--dk-success)';

  return (
    <div className="dk-admin-content">
      <div className="dk-kpi-grid">
        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>当前台账询价单</span>
            <span style={{ color: 'var(--dk-success)', fontSize: 12 }}>含 {db.inquiries.filter(q=>q.sample).length} 单示例</span>
          </div>
          <div className="dk-kpi-num dk-tnum">{db.inquiries.length} <span style={{ fontSize: 16 }}>单</span></div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>当前版本 · {new Set(db.inquiries.map(q=>q.request.customer)).size} 位客户</div>
        </div>

        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>正式报价接受率</span>
            <span style={{ color: 'var(--dk-success)', fontSize: 12 }}>本机台账</span>
          </div>
          <div className="dk-kpi-num dk-tnum">{stats.percentage===null?'—':stats.percentage+'%'}</div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>已接受 {stats.accepted} 单 / 已发布 {stats.offers} 单</div>
        </div>

        <button
          type="button"
          className="dk-kpi-card clickable"
          style={{ textAlign: 'left' }}
          onClick={() => navigate('/admin/costing?filter=待处理')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>待核价 / 待确认及发布</span>
            <span style={{ color: pendingColor, fontSize: 12 }}>{pendingCount > 0 ? '需处理' : '已清零'}</span>
          </div>
          <div className="dk-kpi-num dk-tnum" style={{ color: pendingColor }}>
            {pendingCount} <span style={{ fontSize: 16 }}>单</span>
          </div>
          <div className="actions compact" style={{ fontSize: 12, color: 'var(--dk-success)' }}>查看待处理询价 <Icon name="arrow" size={14}/></div>
        </button>

        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>已接受报价总额</span>
            <span style={{ color: 'var(--dk-success)', fontSize: 12 }}>模拟工单 {atelier.orders.length} 单</span>
          </div>
          <div className="dk-kpi-num dk-tnum">{money(stats.amount)}</div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>含税 · 包含已登记报价，未计入撤回版本</div>
        </div>
      </div>

      <div className="dk-bento-2">
        <div className="dk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>近 14 日询价与接受趋势</div>
              <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>按询价创建日期统计，包括示例单</div>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--dk-text-2)' }}>
              {trendSeries.map(({key,label,color}) => (
                <span key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 12, height: 3, borderRadius: 2, background: color }} />{label}
                </span>
              ))}
            </div>
          </div>

          <svg viewBox="0 0 600 185" width="100%" role="img" aria-label="14日询价转化趋势图">
            <defs>
              {trendSeries.map(({key,color}) => (
                <linearGradient key={key} id={'trend-' + key} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.18" />
                  <stop offset="100%" stopColor={color} stopOpacity="0.01" />
                </linearGradient>
              ))}
            </defs>
            {[3, 2, 1, 0].map(n => (
              <g key={n}>
                <line x1="42" y1={y(n*step)} x2="585" y2={y(n*step)} stroke="var(--dk-border-default)" />
                <text x="32" y={y(n*step)+4} textAnchor="end" fill="var(--dk-text-2)" fontSize="12">{n*step}</text>
              </g>
            ))}
            {trendSeries.map(({key,color})=>{
              const path = 'M'+days.map((day,i)=>x(i)+' '+y(day[key])).join(' L');
              return <g key={key}>
                <path d={path+' L575 160 L48 160 Z'} fill={'url(#trend-' + key + ')'}/>
                <path d={path} fill="none" stroke={color} strokeWidth={2.2}/>
                {days.map((d,i)=><circle key={d.key} cx={x(i)} cy={y(d[key])} r={3} fill={color}>
                  <title>{d.label} · {d.count} 单询价，{d.accepted} 单已接受</title>
                </circle>)}
              </g>;
            })}
            {days.map((d,i) => [0,3,6,9,13].includes(i) && (
              <text key={d.key} x={x(i)} y="179" textAnchor="middle" fill="var(--dk-text-2)" fontSize="12">{d.label}</text>
            ))}
          </svg>
        </div>

        <div className="dk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>重点机台负荷监控</div>
              <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>模拟负荷 · 未连接生产设备</div>
            </div>
            <span className="dk-chip ready">示例数据</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 4 }}>
            {machines.map(m => (
              <div key={m.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap', fontSize: 13 }}>
                  <span>{m.name}</span>
                  <span className="dk-mono" style={{ color: m.color }}>{m.pct}%{m.pct >= 90 && ' · 接近满负荷'}</span>
                </div>
                <div className="dk-load-track">
                  <div className="dk-load-fill" style={{ width: `${m.pct}%`, background: m.color }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="dk-paper-grid">
        {papers.map(p => (
          <div key={p.code} className="dk-card" style={{ gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              <span style={{ color: 'var(--dk-info)', fontSize: 12 }}>{p.source}</span>
            </div>
            <div className="dk-mono" style={{ fontSize: 20, fontWeight: 700 }}>
              {p.price == null ? <span style={{color:'var(--dk-warning)'}}>待核价</span> : <>
                {'¥' + p.price} <span style={{ fontSize: 12, color: 'var(--dk-text-3)', fontWeight: 400 }}>/ {p.unit === '面积' ? '㎡' : p.unit}</span>
              </>}
            </div>
            <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>{p.length} × {p.width} mm · {p.gsm} g/㎡ · 系数 {p.factor}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================
   MODULE 2: 智能核价与审批台账 + 右侧常驻 AI 审单抽屉
   ========================================================= */
function CostingDrawer({ q, label, onCopy, onChange }:{
  q:Inquiry; label:string; onCopy:()=>void; onChange:()=>void;
}) {
  const {db,role,switchRole} = useOffice();
  const {post,busy,error} = usePost();
  const {data, isRuleEnabled,setNotif} = useAtelier();
  const [markupDraft,setMarkupDraft] = useState(q.recipe.markup);
  const [reason,setReason] = useState('');
  const [publishing,setPublishing] = useState(false);
  const {selling,recipe:previewRecipe,result:previewResult} = salesPreview(q,q.stage==='sales'?markupDraft:q.recipe.markup,reason);
  const complete = !previewResult.issues.length;
  const rate = marginPct(previewResult.cost,previewResult.total,previewRecipe.tax);
  const lowMargin = isRuleEnabled('r2') && rate < 15;
  const benchmark = isRuleEnabled('r3') && complete ? unitBenchmark(db.inquiries,q,previewResult.cost) : null;
  const sections = estimateSections(previewRecipe, previewResult);
  const firstPaper = previewResult.papers[0];
  const track = data.orders.find(o=>o.inquiryId===q.id && o.version===q.version);
  const candidate = q.stage==='ready' && complete ? offerFor(q) : null;
  const stamp = {id:q.id, revision:q.revision};

  const advance = async (kind:'price'|'confirm'|'publish'|'record') => {
    const messages = {
      price:'成本已核准，待营业确认', confirm:'营业员已确认，待发布', publish:'正式报价已发布到本机客户页', record:'客户回复已登记',
    };
    const action = kind==='price' ? {kind, recipe:q.recipe, printNo:q.printNo} :
      kind==='confirm' ? {kind, selling, expectedTotal:previewResult.total, note:'按核价单原价确认'} :
      kind==='publish' ? {kind, expectedTotal:candidate?.total} : {kind,note:'已核对客户回复与当前报价'};
    if (await post({...stamp,...action},messages[kind])) {
      setNotif({text:q.id+' · '+messages[kind],tone:'gold',
        to:kind==='publish'?'/?stage=quote&id='+q.id:'/admin/costing?id='+q.id});
      onChange();
    }
  };
  return (
    <aside className="dk-costing-drawer" aria-label="选中询价的核价摘要">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{q.request.name}</div>
          <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
            {q.id} · V{q.version} · 仅内部可见
          </div>
        </div>
        <span className={'dk-chip ' + chipClass(q)}>{label}</span>
      </div>

      <div style={{ fontSize: 13, color: 'var(--dk-text-2)', lineHeight: 1.5 }}>
        {q.request.customer} · {quantityText(q.request.spec)} · {q.request.spec.size} · {q.recipe.papers[0]?.material.name || q.request.spec.paper} · {finishText(q.request.spec,'标准工艺')}
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Link to={'/admin/quote/' + q.id} className="dk-btn-gold outline">
          <Icon name="file" size={16}/> {q.stage === 'pricing' ? '核对估价单' : '查看估价单'}
        </Link>
        <button type="button" className="text-link" onClick={onCopy}><Icon name="copy" size={15}/>以此单翻单</button>
      </div>

      <div className="dk-cost-box">
        {firstPaper && (
          <div style={{ fontSize: 12, color: 'var(--dk-success)', marginBottom: 4 }}>
            主纸 {firstPaper.nup} 拼 · 正数 {firstPaper.net.toLocaleString()} 张 · 含申放 {firstPaper.sheets.toLocaleString()} 张
          </div>
        )}
        {sections.map(({code, title, amount, pending}) => (
          <div key={code} className="dk-cost-row">
            <span><span className="dk-mono" style={{ color: 'var(--dk-success)' }}>{code}</span>　{title}</span>
            {pending ? <span style={{color:'var(--dk-warning)'}}>待核价</span> : <span className="dk-mono">{money(amount)}</span>}
          </div>
        ))}
        <div className="dk-cost-row total">
          <span>内部合计成本</span>
          {complete ? <span className="dk-mono">{money(previewResult.cost)}</span> : <span style={{color:'var(--dk-warning)'}}>待核价</span>}
        </div>
      </div>

      {previewResult.issues.length > 0 && (
        <div className="dk-margin-alert low">
          <span>待补核价项：{previewResult.issues.join('；')}。请打开估价单核对。</span>
        </div>
      )}

      {isRuleEnabled('r3') && complete && (
        <div className="dk-benchmark">
          {benchmark ? <>近 90 天 {benchmark.count} 笔相似报价，平均单位成本 ¥{benchmark.avg.toFixed(4)}，本单偏差 <strong>{benchmark.delta>0?'+':''}{benchmark.delta.toFixed(1)}%</strong>。</>
            : '近 90 天暂无其他同品类、同纸张、印量相差 20% 以内的已发布报价。'}
        </div>
      )}

      {complete && <div className={'dk-margin-alert ' + (lowMargin?'low':'healthy')}>
        <span>{lowMargin && '毛利率低于 15% · '}{previewRecipe.override!==null ? '手工报出' : '加价 '+previewRecipe.markup+'%'}
          {' · 毛利率 '+rate.toFixed(1)+'% · 含税 '}<strong>{money(previewResult.total)}</strong>
        </span>
      </div>}
      {q.reference && <div className="dk-comparison">
        <span>客户提交时参考价 · {q.reference.total===null?'待人工核价':money(q.reference.total)}{q.reference.nup?' · '+q.reference.nup+' 拼':''}</span>
        {q.reference.total!==null && complete && q.reference.total!==previewResult.total && <strong>
          与参考价相差 {previewResult.total>q.reference.total?'+':''}{money(previewResult.total-q.reference.total)}
        </strong>}
      </div>}
      {q.recipe.override!==null && <div className="dk-benchmark">核价依据 · {q.recipe.memo}</div>}
      {q.request.file && <div className="dk-benchmark">附件 · <AttachmentLink file={q.request.file}/></div>}
      {error && !publishing && <div role="alert" className="warning">{error}</div>}

      {/* Action Controls by Real Stage */}
      {q.stage === 'pricing' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {role !== 'pricer' && (
            <button type="button" className="dk-btn-secondary" onClick={() => switchRole('pricer')}>
              当前为{roles[role]}视角 · 点此切至报价员核价
            </button>
          )}
          <button
            type="button"
            className="dk-btn-primary"
            style={{ width: '100%' }}
            disabled={busy || previewResult.issues.length > 0 || role !== 'pricer'}
            onClick={() => advance('price')}
          >
            确认成本并提交营业审批
          </button>
        </div>
      )}

      {q.stage === 'sales' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ padding: 12, borderRadius: 12, background: 'var(--dk-well)', border: '1px solid var(--dk-border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>营业员加价率调节</span>
              <span className="dk-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--dk-success)' }}>{markupDraft}%</span>
            </div>
            <input
              type="range"
              aria-label="营业员加价率"
              disabled={busy || role!=='sales'}
              min={Math.min(8,q.recipe.markup)}
              max={Math.max(35,q.recipe.markup)}
              step={0.5}
              value={markupDraft}
              onChange={e => setMarkupDraft(Number(e.target.value))}
              style={{ width: '100%', accentColor: 'var(--dk-vermilion)' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6, fontSize: 12, color: 'var(--dk-text-3)', marginTop: 6 }}>
              <span>含税总价：<strong className="dk-mono" style={{ color: 'var(--dk-text-1)' }}>{money(previewResult.total)}</strong></span>
              <span>单价：<strong className="dk-mono" style={{ color: 'var(--dk-success)' }}>¥{previewResult.unitPrice.toFixed(4)}</strong></span>
            </div>
          </div>
          {selling && <div className="dk-action-stack">
            <label>营业改价依据（仅内部可见）
              <input className="dk-text-input" value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="填写改价原因后方可确认"/>
            </label>
            <button className="text-link" onClick={()=>{setMarkupDraft(q.recipe.markup);setReason('');}}>恢复核价员报价</button>
          </div>}
          {q.recipe.override!==null && !selling && <small>沿用手工总额。调整滑杆后改按成本加价计算。</small>}
          {role !== 'sales' && (
            <button type="button" className="dk-btn-secondary" onClick={() => switchRole('sales')}>
              当前为{roles[role]}视角 · 点此切至营业员审批
            </button>
          )}
          <button
            type="button"
            className="dk-btn-primary"
            style={{ width: '100%' }}
            disabled={busy || role !== 'sales' || !complete || (!!selling && !reason.trim())}
            onClick={() => advance('confirm')}
          >
            确认 {money(previewResult.total)} 并进入待发布
          </button>
        </div>
      )}

      {q.stage === 'ready' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {role !== 'sales' && (
            <button type="button" className="dk-btn-secondary" onClick={() => switchRole('sales')}>
              切至营业员岗位发布报价
            </button>
          )}
          <button
            type="button"
            className="dk-btn-primary"
            style={{ width: '100%' }}
            disabled={busy || role !== 'sales' || !candidate}
            onClick={() => setPublishing(true)}
          >
            预览并发布正式报价单
          </button>
        </div>
      )}

      {q.offer && (
        <div className="dk-action-stack">
          <div className={'dk-margin-alert '+(label==='已过期'?'low':'healthy')}>
            {q.offer.id} · {money(q.offer.total)} · {label==='已过期'?'已过期，请撤回重核':q.stage==='published'?'等待客户确认':q.feedback || label}
          </div>
          <Link to={'/?stage=quote&id='+q.id} className="dk-btn-secondary">查看客户报价页</Link>
        </div>
      )}

      {q.stage==='accepted' && (role!=='sales'
        ? <button type="button" className="dk-btn-secondary" onClick={()=>switchRole('sales')}>切至营业员核对回复</button>
        : <button type="button" className="dk-btn-success" disabled={busy} onClick={()=>advance('record')}>营业员核对并登记归档</button>)}
      {track && <Link to="/admin/production" className="text-link">模拟工单 {track.id} · {PRODUCTION_STAGES[track.stageIndex]}</Link>}

      {publishing && candidate && <Modal title="核对正式报价" wide onClose={()=>setPublishing(false)}>
        <div className="stack">
          <OfferSheet request={q.request} offer={candidate}/>
          <p className="soft-note">发布后客户页会显示这份报价。仅在本机演示，不会发送外部消息。</p>
          {error && <p role="alert" className="warning">{error}</p>}
          <div className="actions end">
            <button className="btn" onClick={()=>setPublishing(false)}>返回核对</button>
            <button className="btn primary" disabled={busy || role!=='sales'} onClick={()=>advance('publish')}>确认发布 {money(candidate.total)}</button>
          </div>
        </div>
      </Modal>}
    </aside>
  );
}

function CostingLedgerView() {
  const { db, role } = useOffice();
  const [params, setParams] = useSearchParams();
  const [startModal, setStartModal] = useState<StartRequest>();
  const filter=params.get('filter') || '全部';
  const search=params.get('q') || '';
  const customer=params.get('customer');
  const selectedId=params.get('id');
  const select=(id:string)=>setParams({...Object.fromEntries(params),id},{replace:true});
  const filterBy=(key:string,text:string)=>{
    const next=new URLSearchParams(params);
    next.delete('id');
    if (text) next.set(key,text);
    else next.delete(key);
    setParams(next,{replace:true});
  };
  const tabs=['全部','待处理','我的待办',...Object.values(stages),'已过期'];
  const results=useMemo(()=>[...db.inquiries].sort((a,b)=>b.updated-a.updated)
    .map(q=>({q,result:estimate(q.request.spec,q.recipe)})),[db.inquiries]);
  const rows=results.map(row=>({...row,label:stageLabel(row.q)}));
  const searchText=search.trim().toLowerCase();
  const matches=rows.filter(({q})=>{
    if (customer && q.request.customer!==customer) return false;
    return !searchText || [q.id,q.printNo,q.offer?.id,q.request.name,q.request.customer,q.request.po,q.request.spec.paper,
      q.recipe.papers[0]?.material.name,...q.history.map(h=>h.offer?.id)].join(' ').toLowerCase().includes(searchText);
  });
  const matchTab=(t:string,{q,label}:typeof rows[number])=>t==='全部' || t===label || (t==='待处理' && isPending(q)) ||
    (t==='我的待办' && (role==='pricer' ? q.stage==='pricing' : role==='sales' && ['sales','ready','accepted'].includes(q.stage)));
  const filtered=matches.filter(row=>matchTab(filter,row));
  // 过滤结果是唯一可操作集合。指定的单据消失后要明确重选，不能悄悄切到另一单。
  const selectedRow=selectedId ? filtered.find(r=>r.q.id===selectedId) : filtered[0];
  const focus=(id:string)=>setParams({id},{replace:true});

  return (
    <div className="dk-admin-content">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {tabs.map(t => {
            const count = matches.filter(row=>matchTab(t,row)).length;
            if (!count && t !== '全部' && filter !== t) return null;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={filter === t}
                className={'dk-order-tab' + (filter === t ? ' active' : '')}
                onClick={() => filterBy('filter',t)}
              >
                {t} <span className="dk-mono" style={{ marginLeft: 4 }}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="dk-ledger-actions">
          <label className="search-box">
            <Icon name="search" size={16}/>
            <input
              type="search"
              placeholder="搜索客户、印品、单号或纸张"
              value={search}
              onChange={e => filterBy('q',e.target.value)}
              aria-label="搜索核价台账"
            />
          </label>
          <button type="button" className="dk-btn-primary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={() => setStartModal({})}>
            <Icon name="add" size={16}/>新建询价
          </button>
        </div>
      </div>

      {customer && <button className="dk-order-tab active" onClick={()=>filterBy('customer','')}>客户 · {customer}　×</button>}

      <div className="dk-costing-layout">
        {/* Left Table */}
        <div className="dk-table-wrap">
          <table className="dk-table">
            <thead>
              <tr>
                <th>单号 / 印品名称</th>
                <th>客户</th>
                <th>数量与规格</th>
                <th>内部成本</th>
                <th>拟报 / 已报</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ q, label, result }) => {
                const missing = result.issues.length > 0;
                return (
                  <tr
                    key={q.id}
                    className={selectedRow?.q.id === q.id ? 'selected' : ''}
                    tabIndex={0}
                    aria-selected={selectedRow?.q.id===q.id}
                    onKeyDown={e=>{ if (e.key==='Enter' || e.key===' ') {e.preventDefault();select(q.id);} }}
                    onClick={() => select(q.id)}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--dk-text-1)' }}>
                        {q.request.name}
                        {searchText && q.history.some(h=>h.offer?.id.toLowerCase().includes(searchText)) &&
                          <span className="sample-mark">匹配历史报价，当前 V{q.version}</span>}
                        {q.sample && <span className="sample-mark" style={{ marginLeft: 6 }}>示例</span>}
                      </div>
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
                        {q.id} · V{q.version} · {fmtTime(q.updated)}
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>{q.request.customer}</td>
                    <td className="dk-mono" style={{ fontSize: 13 }}>
                      {quantityText(q.request.spec)}
                      <div style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>{q.request.spec.size}</div>
                    </td>
                    <td className="dk-mono" style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>
                      {missing ? '待补项' : money(result.cost)}
                    </td>
                    <td className="dk-mono" style={{ fontSize: 14, fontWeight: 600 }}>
                      {missing ? <span style={{ color: 'var(--dk-warning)' }}>待补 {result.issues.length} 项</span> : money(q.offer?.total ?? result.total)}
                    </td>
                    <td>
                      <span className={'dk-chip ' + chipClass(q)}>{label}</span>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 36, color: 'var(--dk-text-3)' }}>
                    暂无匹配的询价记录
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, padding: '12px 16px', background: 'var(--dk-surface-2)', fontSize: 12, color: 'var(--dk-text-2)' }}>
            <span>当前显示 {filtered.length} / 共 {rows.length} 笔询价</span>
            <span>选择单据查看核算与历史对比</span>
          </div>
        </div>

        {/* Right Docked AI Costing & Approval Drawer */}
        {selectedRow ? <CostingDrawer key={selectedRow.q.id+'-'+selectedRow.q.revision}
          q={selectedRow.q} label={selectedRow.label} onCopy={()=>setStartModal({source:selectedRow.q})}
          onChange={()=>focus(selectedRow.q.id)}/> :
          <div className="dk-card dk-blank-state">
            <span>{filtered.length?'原单已离开当前列表，请重新选择。':'当前没有可复核的询价。'}</span>
            <button className="dk-btn-secondary" onClick={()=>setParams({})}>查看全部</button>
          </div>}
      </div>

      {startModal && <CustomerForm start={startModal} onDone={id=>{setStartModal(undefined);focus(id);}} onClose={() => setStartModal(undefined)} />}
    </div>
  );
}

/* =========================================================
   MODULE 3: 生产全链路 6 列看板（与客户端生产进度实时同步）
   ========================================================= */
function ProductionKanbanView() {
  const { data: atelier, advanceOrderStage, busy, error } = useAtelier();
  const {db} = useOffice();
  const registered = new Set(db.inquiries.filter(q=>q.stage==='recorded').map(q=>q.id));

  return (
    <div className="dk-admin-content">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>订单与生产全链路看板</div>
          <div style={{ fontSize: 13, color: 'var(--dk-text-3)', marginTop: 2 }}>
            本机模拟 · 登记客户回复后可推进，客户页同步显示。未接入 ERP 或物流系统。
          </div>
        </div>
        <Link to="/workspace?stage=track" className="dk-btn-secondary">
          查看客户侧生产进度
        </Link>
      </div>

      {error && <div role="alert" className="warning">{error}</div>}
      <div className="dk-kanban">
        {PRODUCTION_STAGES.map((stageName, idx) => {
          const colOrders = atelier.orders.filter(o => o.stageIndex === idx);
          return (
            <div key={stageName} className="dk-kanban-col">
              <div className="dk-kanban-head">
                <span>{stageName}</span>
                <span className="dk-mono" style={{ color: 'var(--dk-text-3)' }}>{colOrders.length}</span>
              </div>
              {colOrders.length ? (
                colOrders.map(o => (
                  <div key={o.id} className={'dk-order-card' + (o.highlight ? ' highlight' : '')}>
                    <img className="dk-order-thumb" src={orderImageSrc(o.img)} alt={o.product} />
                    <div className="dk-order-body">
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{o.product}</div>
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>{o.id} · {o.qtyText}</div>
                      <div style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>{o.machine}</div>
                      <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
                        交期：<span className="dk-mono" style={{ color: 'var(--dk-text-1)' }}>{o.due}</span>
                      </div>
                      <Link className="text-link" to={'/workspace?stage=track&order='+encodeURIComponent(o.id)}>{o.inquiryId?'查看客户进度':'查看示例进度'}</Link>
                      {o.inquiryId && !registered.has(o.inquiryId)
                        ? <Link className="dk-advance-btn" to={'/admin/costing?id='+o.inquiryId}>核对并登记回复</Link>
                        : idx < PRODUCTION_STAGES.length - 1 ? (
                        <button type="button" className="dk-advance-btn" disabled={busy} onClick={() => void advanceOrderStage(o.id)}>
                          推进下一工序
                        </button>
                      ) : (
                        <div className="dk-chip accepted" style={{ marginTop: 6, justifyContent: 'center' }}>
                          模拟发货完成
                        </div>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div style={{ padding: '18px 8px', textAlign: 'center', fontSize: 12, color: 'var(--dk-text-3)', border: '1px dashed var(--dk-border-subtle)', borderRadius: 12 }}>
                  暂无工单
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   MODULE 4: 客户 CRM 与 AI 销售线索洞察
   ========================================================= */
function CRMView() {
  const { db } = useOffice();
  const {post,busy,error} = usePost();
  const customers = customerStats(db.inquiries,db.reminders);
  const navigate = useNavigate();

  return (
    <div className="dk-admin-content">
      <div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>企业客户档案与报价跟进</div>
        <div style={{ fontSize: 13, color: 'var(--dk-text-3)', marginTop: 2 }}>
          按客户称呼汇总本机询价（含示例）。圆环为当前版本的报价接受率，跟进标记仅保存在本机。
        </div>
      </div>

      {error && <div className="warning" role="alert">{error}</div>}
      {!customers.length && <p>还没有询价记录</p>}
      <div className="dk-crm-grid">
        {customers.map(c => {
          const circ = 2 * Math.PI * 24;
          const offset = circ * (1 - (c.score ?? 0) / 100);
          return (
            <div key={c.id} className="dk-crm-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{c.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--dk-text-2)', marginTop: 2 }}>{c.contact}</div>
                </div>
                <div style={{ position: 'relative', width: 60, height: 60, flexShrink: 0 }} title="报价接受率">
                  <svg width="60" height="60" viewBox="0 0 60 60" aria-hidden="true">
                    <circle cx="30" cy="30" r="24" fill="none" stroke="var(--dk-border-subtle)" strokeWidth="5" />
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill="none"
                      stroke={(c.score ?? 0) >= 85 ? 'var(--dk-success)' : 'var(--dk-info)'}
                      strokeWidth="5"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                      strokeLinecap={c.score ? 'round' : 'butt'}
                      transform="rotate(-90 30 30)"
                    />
                  </svg>
                  <div
                    className="dk-mono"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 15,
                      fontWeight: 700,
                    }}
                  >
                    {c.score===null?'—':c.score+'%'}
                  </div>
                </div>
              </div>

              <div className="dk-spec-grid-3">
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">已接受金额</div>
                  <div className="dk-spec-cell-v dk-mono">{c.ltv}</div>
                </div>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">已接受</div>
                  <div className="dk-spec-cell-v dk-mono">{c.orders} 单</div>
                </div>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">累计询价</div>
                  <div className="dk-spec-cell-v" style={{ color: 'var(--dk-success)' }}>
                    {c.count} 单
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>最近询价 · {c.pref}</div>
              <div className="dk-crm-reminder">{c.reminder}</div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="dk-btn-secondary"
                  disabled={busy}
                  onClick={()=>post({kind:'remind',customer:c.name,enabled:!c.follow,revision:db.revision}, c.follow?'已完成本机跟进':'已加入本机跟进列表')}
                >
                  {c.follow?'完成跟进':'创建跟进提醒'}
                </button>
                <button type="button" className="dk-btn-gold outline" onClick={() => navigate('/admin/costing?customer='+encodeURIComponent(c.name))}>
                  查看关联询价
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   MODULE 5: 基础资料与 AI 知识库规则配置
   ========================================================= */
function KnowledgeBaseView() {
  const { db } = useOffice();
  const { data: atelier, toggleAIRule, busy, error } = useAtelier();

  return (
    <div className="dk-admin-content">
      <div className="dk-kb-split">
        <div className="dk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>纸张材料与工艺价目表</div>
              <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
                已载入 {db.materials.length} 项材料 · {db.processes.length} 项工艺 · {db.templates.length} 套模板
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Link to="/admin/templates" className="dk-btn-secondary">产品模板库</Link>
              <Link to="/admin/data" className="dk-btn-gold outline">维护与 ERP/CSV 同步</Link>
            </div>
          </div>

          <div className="dk-table-wrap">
            <table className="dk-table">
              <thead>
                <tr>
                  <th>材料 / 工艺</th>
                  <th>规格 / 计价</th>
                  <th>内部核算价</th>
                  <th>来源</th>
                </tr>
              </thead>
              <tbody>
                {db.materials.slice(0, 5).map(m => (
                  <tr key={m.code}>
                    <td style={{ fontWeight: 500 }}>{m.name}</td>
                    <td className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>
                      {m.length}×{m.width}mm · {m.unit}
                    </td>
                    <td className="dk-mono" style={{ color: m.price == null ? 'var(--dk-warning)' : 'var(--dk-success)' }}>
                      {m.price != null ? `¥${m.price}` : '待核价'}
                    </td>
                    <td><span className="dk-chip accepted">{m.source}</span></td>
                  </tr>
                ))}
                {db.processes.slice(0, 4).map(p => (
                  <tr key={p.code}>
                    <td style={{ fontWeight: 500 }}>{p.name}</td>
                    <td style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>{p.group} · {p.basis}</td>
                    <td className="dk-mono" style={{ color: p.price == null ? 'var(--dk-warning)' : 'var(--dk-success)' }}>
                      {p.price != null ? `¥${p.price}` : '待核价'}
                    </td>
                    <td><span className="dk-chip ready">{p.source}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="dk-card">
          <div>
            <div style={{ fontSize: 15, fontWeight: 600 }}>AI 印刷知识库与降本规则</div>
            <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
              本机两端同步 · 对客成本隔离始终开启
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {error && <div className="warning" role="alert">{error}</div>}
            {atelier.aiRules.map(rule => (
              <div key={rule.id} className="dk-rule-row">
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{rule.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 3 }}>{rule.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={rule.enabled}
                  className={'dk-switch' + (rule.enabled ? ' on' : '')}
                  aria-label={rule.title}
                  disabled={busy || rule.id==='r4'}
                  title={rule.id==='r4'?'对客成本隔离始终开启':undefined}
                  onClick={() => void toggleAIRule(rule.id)}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   ADMIN SHELL WITH TOP HORIZONTAL 5-MODULE NAVIGATION
   ========================================================= */
export default function Office() {
  const { db, role } = useOffice();
  const { data: atelier } = useAtelier();
  const pendingCount = db.inquiries.filter(isPending).length;
  const roleLabel = roles[role];
  const { pathname } = useLocation();
  const page = pathname.replace(/\/$/, '');
  const quoteId = page.match(/^\/admin\/quote\/([^/]+)$/)?.[1];
  const section = quoteId ? '/admin/costing'
    : ['/admin/templates', '/admin/data'].includes(page) ? '/admin/kb' : page;
  const tab = (path: string) => ({
    to: quoteId && path === '/admin/costing' ? path + '?id=' + encodeURIComponent(quoteId) : path,
    className: 'dk-admin-tab' + (section === path ? ' active' : ''),
    'aria-current': section === path ? 'location' as const : undefined,
  });

  return (
    <div className="dk-admin-shell">
      <div className="dk-admin-subbar">
        <nav className="dk-admin-tabs" aria-label="管理后台板块">
          <Link {...tab('/admin')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 17l6-6 4 4 8-8" /><path d="M17 7h4v4" /></svg>
            经营洞察
          </Link>
          <Link {...tab('/admin/costing')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h8M8 15h4" /></svg>
            智能核价台账
            <span className="dk-tab-badge">{pendingCount}</span>
          </Link>
          <Link {...tab('/admin/production')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="7" height="16" rx="1.5" /><rect x="14" y="4" width="7" height="10" rx="1.5" /></svg>
            生产全链路
            <span className="dk-tab-badge neutral">{atelier.orders.length}</span>
          </Link>
          <Link {...tab('/admin/crm')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /></svg>
            客户 CRM
          </Link>
          <Link {...tab('/admin/kb')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" /></svg>
            资料与 AI 知识库
          </Link>
        </nav>

        <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
          当前岗位：<span style={{ color: 'var(--dk-success)', fontWeight: 600 }}>{roleLabel}</span>
          <span style={{ margin: '0 8px' }}>|</span>
          本机演示 · 生产进度为模拟
        </div>
      </div>

      <Routes>
        <Route path="/admin" element={<InsightsView />} />
        <Route path="/admin/costing" element={<CostingLedgerView />} />
        <Route path="/admin/production" element={<ProductionKanbanView />} />
        <Route path="/admin/crm" element={<CRMView />} />
        <Route path="/admin/kb" element={<KnowledgeBaseView />} />
        <Route path="/admin/quote/:id" element={<div className="dk-admin-content"><QuoteDesk /></div>} />
        <Route path="/admin/templates" element={<div className="dk-admin-content"><Templates /></div>} />
        <Route path="/admin/data" element={<div className="dk-admin-content"><CatalogPage /></div>} />
        <Route path="*" element={<Navigate replace to="/admin" />} />
      </Routes>
    </div>
  );
}
