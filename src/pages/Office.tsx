import { useState } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { useOffice } from '../quotation/session';
import { stages, type Inquiry } from '../quotation/model';
import { estimate } from '../services/pricing';
import { fmtTime, money } from '../services/utils';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import { quantityText, SectionHead, Status } from '../components/Fields';
import Icon from '../components/Icon';
import QuoteDesk from './QuoteDesk';
import Templates from './Templates';
import CatalogPage from './CatalogPage';

function stageLabel(q: Inquiry) {
  return q.stage === 'published' && q.offer && q.offer.expires <= Date.now() ? '已过期' : stages[q.stage];
}

function DeskList() {
  const { db, role } = useOffice();
  const [start, setStart] = useState<StartRequest>();
  const [filter, setFilter] = useState('全部');
  const [search, setSearch] = useState('');
  const rows = [...db.inquiries].sort((a,b) => b.updated-a.updated).map(q => ({
    q, label: stageLabel(q), result: estimate(q.request.spec, q.recipe),
  }));
  const mine = (q:Inquiry) => role === 'pricer' ? q.stage === 'pricing' : ['sales','ready','accepted'].includes(q.stage);
  const tabs = ['全部','我的待办','待核价','待营业确认','待发布','已发布','客户已接受','已登记','已过期'];
  const matches = (k:string, row:typeof rows[number]) => k === '全部' || (k === '我的待办' ? mine(row.q) : k === row.label);
  const list = rows.filter(row => {
    const {q} = row;
    const r = q.request;
    return matches(filter,row) && [q.id,q.printNo,q.offer?.id,r.name,r.customer,r.po,r.origin,r.sourceId,r.description,r.spec.paper,r.spec.size,
      ...q.history.map(v => v.offer?.id)].join(' ').toLowerCase().includes(search.trim().toLowerCase());
  });
  return <div className="stack page desk-list">
    <SectionHead title="报价台账" text={'共 ' + rows.length + ' 笔询价，' + rows.filter(x => mine(x.q)).length + ' 笔待' + (role === 'pricer' ? '核价' : '营业员处理')}>
      <button className="btn primary" onClick={() => setStart({})}><Icon name="add"/>新建询价</button>
    </SectionHead>
    <div className="card">
      <div className="table-tools">
        <div className="text-tabs">{tabs.map(k => {
          const n = rows.filter(row => matches(k, row)).length;
          if (!n && k !== filter && !['全部','我的待办'].includes(k)) return null;
          return <button key={k} aria-pressed={k === filter} onClick={() => setFilter(k)}>{k}<small>{n}</small></button>;
        })}</div>
        <label className="search-box"><Icon name="search"/><input type="search" aria-label="搜索报价台账" placeholder="客户、产品、印号或采购单号" value={search} onChange={e => setSearch(e.target.value)}/></label>
      </div>
      <div className="desk-grid desk-thead"><span>询价项目</span><span>客户 / 采购单</span><span>数量 / 规格</span><span>状态</span><span>拟报或已报总额</span><span>更新时间</span><span>操作</span></div>
      {list.map(({q,label,result}) => {
        const r = q.request;
        const missing = result.issues.length > 0;
        return <div className="desk-grid desk-row" key={q.id}>
          <div className="desk-project">
            <Link to={'/admin/quote/' + q.id} className="project-name">{r.name}</Link>
            {q.sample && <small className="sample-mark">示例</small>}<small>{q.id} · V{q.version}{r.sourceId ? ' · 翻单' : ''}</small>
          </div>
          <div className="desk-customer">{r.customer}<small>{r.po || r.origin}</small></div>
          <div className="desk-spec">{quantityText(r.spec)}<small>{r.spec.size}</small></div>
          <div className="desk-stage"><Status>{label}</Status>{missing && <small className="danger-text">待补 {result.issues.length} 项</small>}</div>
          <div className="desk-price">{missing ? '待补价' : money(q.offer?.total ?? result.total)}
            <small>{q.offer ? 'V' + q.offer.version + ' 已报' : '内部试算'}</small></div>
          <div className="desk-updated">{fmtTime(q.updated)}</div>
          <div className="desk-actions">
            <Link className="text-link" to={'/admin/quote/' + q.id}>{q.stage === 'pricing' ? '核价' : mine(q) ? '处理' : '查看'}</Link>
            <button className="text-link" onClick={() => setStart({source:q})}>翻单</button>
          </div>
        </div>;
      })}
      {!list.length && <div className="empty"><p>暂无匹配的报价记录</p><button className="btn" onClick={() => { setFilter('全部');setSearch(''); }}>清除筛选</button></div>}
    </div>
    <p className="fine-print">示例与本机新增单据共用本地台账。切换右上角岗位可演示复核，发布后仅在客户页显示，不会发送外部消息。</p>
    {start && <CustomerForm start={start} onClose={() => setStart(undefined)}/>}
  </div>;
}

export default function Office() {
  return <Routes>
    <Route path="/admin" element={<DeskList/>}/>
    <Route path="/admin/quote/:id" element={<QuoteDesk/>}/>
    <Route path="/admin/templates" element={<Templates/>}/>
    <Route path="/admin/data" element={<CatalogPage/>}/>
    <Route path="*" element={<Navigate replace to="/admin"/>}/>
  </Routes>;
}
