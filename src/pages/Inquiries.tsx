import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { PublicInquiry } from '../quotation/model';
import { attributesText, finishText } from '../quotation/spec';
import { usePortal } from '../quotation/session';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import { AttachmentLink, quantityText, SectionHead, Status } from '../components/Fields';
import Icon from '../components/Icon';
import ProductPreview from '../components/ProductPreview';
import DesignPreview from '../components/DesignPreview';
import { isPackaging } from '../components/PackagingArtwork';
import QuotePanel from '../components/QuotePanel';
import Stepper from '../components/Stepper';
import { fmtDate, fmtTime, money } from '../services/utils';
import { useStore } from '../store';

export function InquiryRows({ list, select }: { list: PublicInquiry[]; select?: (q:PublicInquiry) => void }) {
  return <div className="inquiry-rows">
    {list.map(q => {
      const r = q.request;
      const inner = <>
        <span className="list-art">{r.design ? <DesignPreview design={r.design} /> : <Icon name="file" size={23}/>}</span>
        <span className="list-title">
          <strong>{r.name}</strong>{q.sample && <small className="sample-mark">示例</small>}
          <span>{r.customer} · {q.id} · V{q.version}</span>
        </span>
        <span className="list-spec">{quantityText(r.spec)}<small>{r.spec.size}</small></span>
        <span className="list-time">{fmtTime(q.updated)}</span>
        <span className="list-money">{q.offer ? money(q.offer.total) : '—'}</span>
        {select ? <span className="text-link">用这张单</span> : <Status>{q.status}</Status>}
        <Icon name="arrow" size={16}/>
      </>;
      return select ? <button className="inquiry-row" key={q.id} onClick={() => select(q)}>{inner}</button> :
        <Link className="inquiry-row" key={q.id} to={'/inquiries/' + q.id}>{inner}</Link>;
    })}
  </div>;
}

export default function Inquiries() {
  const { inquiries } = usePortal();
  const [params, setParams] = useSearchParams();
  const repeat = params.has('repeat');
  const [start, setStart] = useState<StartRequest>();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('全部');
  const list = inquiries.filter(q => (!search || [q.id, q.request.name, q.request.customer, q.request.po, q.offer?.id].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    && (filter === '全部' || filter === q.status)).sort((a,b) => b.updated-a.updated);
  return <div className="stack page">
    <SectionHead title={repeat ? '选择历史询价' : '我的询价'} text={repeat ? '复用原单规格，调整数量和要求后重新核价。' : '查看已发布的报价，或选择原单再次询价。'}>
      {repeat ? <button className="btn" onClick={() => setParams({})}>返回询价列表</button> :
        <div className="actions">
          <Link className="btn" to="/workspace"><Icon name="box"/>打样工作台</Link>
          <Link className="btn primary" to="/?new=1"><Icon name="add"/>新建询价</Link>
        </div>}
    </SectionHead>
    <section className="card">
      <div className="table-tools">
        <div className="text-tabs">{['全部', '待核价', '待您确认', '已接受', '已登记', '已过期'].map(k =>
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{k}</button>)}</div>
        <label className="search-box"><Icon name="search"/><input placeholder="项目、客户或单号" aria-label="搜索询价" value={search} onChange={e => setSearch(e.target.value)} /></label>
      </div>
      {list.length ? <InquiryRows list={list} select={repeat ? source => setStart({ source }) : undefined}/> :
        <div className="empty"><p>暂无匹配的询价</p><button className="btn" onClick={() => {setFilter('全部');setSearch('');}}>清除筛选</button></div>}
    </section>
    {start && <CustomerForm start={start} onClose={() => setStart(undefined)} />}
  </div>;
}

export function InquiryDetail() {
  const { id } = useParams();
  const { inquiries, customerOnly } = usePortal();
  const q = inquiries.find(item => item.id === id);
  const [start, setStart] = useState<StartRequest>();
  if (!q) return <div className="empty"><p>未找到这张询价单</p><Link to="/inquiries">查看我的询价</Link></div>;
  const r = q.request;
  const d = r.design;
  return <div className="stack page public-detail">
    <Link className="back-link" to="/inquiries"><Icon name="back" size={16}/>我的询价</Link>
    <SectionHead title={r.name} text={q.id + ' · V' + q.version + '　' + fmtDate(q.updated) + ' 更新' + (q.sample ? '　示例' : '')}>
      <div className="actions">
        <Link className="btn" to={'/?stage=quote&id=' + encodeURIComponent(q.id)}><Icon name="chat"/>本单会话</Link>
        <Link className="btn" to={'/workspace?stage=darkroom&id=' + encodeURIComponent(q.id)}><Icon name="box"/>按此单打样</Link>
        <button className="btn" onClick={() => setStart({ source: q })}><Icon name="history"/>按此单再印</button>
        {!customerOnly && <Link className="btn ghost" to={'/admin/quote/' + q.id}><Icon name="work"/>后台处理此单</Link>}
      </div>
    </SectionHead>
    <Stepper step={q.status === '待核价' ? 1 : q.status === '待您确认' || q.status === '已过期' ? 2 : 3}/>
    <div className="public-columns">
      <section className="card panel-pad stack no-print">
        <div className="line-head"><h2>本次需求</h2><Status>{q.status}</Status></div>
        {q.feedback && <p className="soft-note">最新回复 · {q.feedback}</p>}
        <dl className="info-grid">
          <dt>客户</dt><dd>{r.customer}{r.contact && ' · ' + r.contact}</dd>
          <dt>数量与尺寸</dt><dd>{quantityText(r.spec)} · {r.spec.size}</dd>
          {r.spec.quantityOptions && r.spec.quantityOptions.length > 1 && <><dt>另需比较</dt><dd>{r.spec.quantityOptions.filter(n => n !== r.spec.quantity).map(n=>quantityText({...r.spec, quantity:n})).join('、')}</dd></>}
          <dt>主要材质</dt><dd>{r.spec.paper}</dd>
          {attributesText(r.spec) && <><dt>制作要求</dt><dd>{attributesText(r.spec)}</dd></>}
          <dt>工艺要求</dt><dd>{finishText(r.spec,'按模板核对')}</dd>
          {r.po && <><dt>采购单号</dt><dd>{r.po}</dd></>}
          {r.sourceId && <><dt>翻单来源</dt><dd><Link to={'/inquiries/' + r.sourceId}>{r.sourceId}</Link></dd></>}
          {r.due && <><dt>希望交期</dt><dd>{r.due}</dd></>}
          {r.description && <><dt>初次需求</dt><dd>{r.description}</dd></>}
          {r.file && <><dt>原始附件</dt><dd><AttachmentLink file={r.file}/></dd></>}
        </dl>
        {d && <>
          <div className="line-head"><h3>效果参考</h3><Link className="text-link" to={'/preview/' + d.id + '?from=' + q.id}>{isPackaging(d) ? '打开 3D 效果' : '查看大图'}</Link></div>
          <ProductPreview design={d}/>
        </>}
      </section>
      <QuotePanel key={q.id + '-' + q.revision} q={q} onRevise={() => setStart({ revise: q })} />
    </div>
    {start && <CustomerForm start={start} onClose={() => setStart(undefined)}/>}
  </div>;
}

export function PreviewPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const { inquiries } = usePortal();
  const { state } = useStore();
  const published = inquiries.find(q => (!from || q.id === from) && q.request.design?.id === id)?.request.design;
  const local = state.project.designs.find(d => d.id === id);
  const design = from ? published : local ?? published;
  const back = from ? '/inquiries/' + from : '/';
  if (!design) return <div className="empty card"><p>该稿件链接已失效或不在当前浏览器。</p><Link to={back}>返回询价</Link></div>;
  return <div className="page preview-page stack">
    <Link to={back} className="back-link"><Icon name="back"/>返回询价</Link>
    <div className="card panel-pad stack">
      <SectionHead title={isPackaging(design) ? '3D 包装效果' : '印刷效果预览'} text={design.name + ' · 第 ' + design.version + ' 版'}/>
      <ProductPreview design={design} expanded/>
      <p>{design.spec.size} · {design.spec.paper}　{design.spec.finishes.join(' / ')}</p>
      <p className="muted">屏幕效果仅供参考，颜色、材质和工艺以正式打样为准。</p>
    </div>
  </div>;
}
