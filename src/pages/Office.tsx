import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { useFlash, useOffice, usePost } from '../quotation/session';
import { stages, type Inquiry } from '../quotation/model';
import { estimate } from '../services/pricing';
import { fmtTime, money } from '../services/utils';
import { PRODUCTION_STAGES, useAtelier } from '../atelier/store';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import { quantityText } from '../components/Fields';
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

/* =========================================================
   MODULE 1: 经营与 AI 洞察驾驶舱
   ========================================================= */
function InsightsView() {
  const { db } = useOffice();
  const { data: atelier } = useAtelier();
  const navigate = useNavigate();

  const pendingCount = db.inquiries.filter(q => ['pricing', 'sales', 'ready'].includes(q.stage)).length;
  const totalValue = useMemo(
    () =>
      db.inquiries.reduce((sum, q) => {
        const res = estimate(q.request.spec, q.recipe);
        return sum + (q.offer?.total ?? (Number.isFinite(res.total) ? res.total : 0));
      }, 0),
    [db.inquiries],
  );

  const machines = [
    { name: '海德堡 CD102 五色+连线上光', pct: 88, color: '#D4A853', note: '88%' },
    { name: '全自动高速烫金模切机 #2', pct: 94, color: '#E11D48', note: '94% · 接近满负荷' },
    { name: '小森 LS40 四色平张胶印', pct: 72, color: '#17C964', note: '72%' },
    { name: '卷筒柔版不干胶印刷线', pct: 61, color: '#17C964', note: '61%' },
  ];

  const papers = [
    { name: '350g 博汇白卡', delta: '+3.2%', tone: '#FDA4AF', price: '¥6,840', unit: '/ 吨', note: '较上周上调 ¥210 · 建议锁价备库' },
    { name: '350g 森林绿细纹特种纸', delta: '持平', tone: 'var(--dk-text-2)', price: '¥14.60', unit: '/ 全开张', note: '现有常备库存 4,200 张 · 充足' },
    { name: '进口哑金电化铝箔', delta: '+4.5%', tone: 'var(--dk-gold-bright)', price: '¥42.50', unit: '/ 卷', note: '节前礼盒旺季需求拉升' },
    { name: '250g 环保再生艺术纸', delta: '-1.8%', tone: '#6EE7B7', price: '¥8.90', unit: '/ 全开张', note: '适合书店兑换券与文创卡' },
  ];

  return (
    <div className="dk-admin-content">
      <div className="dk-kpi-grid">
        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>当前台账询价单</span>
            <span className="dk-mono" style={{ color: '#6EE7B7', fontSize: 12 }}>+18.4%</span>
          </div>
          <div className="dk-kpi-num dk-tnum">{db.inquiries.length} <span style={{ fontSize: 16 }}>单</span></div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>AI 识图与暗房自助发起占比 76%</div>
        </div>

        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>AI 自助核价转化率</span>
            <span className="dk-mono" style={{ color: '#6EE7B7', fontSize: 12 }}>+6.2%</span>
          </div>
          <div className="dk-kpi-num dk-tnum">64.2%</div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>较人工首轮沟通缩短 4.2 小时</div>
        </div>

        <button
          type="button"
          className="dk-kpi-card clickable"
          style={{ textAlign: 'left' }}
          onClick={() => navigate('/admin/costing')}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>待核价 / 待营业审批</span>
            <span style={{ color: '#FDA4AF', fontSize: 12 }}>{pendingCount > 0 ? '需处理' : '已清零'}</span>
          </div>
          <div className="dk-kpi-num dk-tnum" style={{ color: pendingCount > 0 ? '#FDA4AF' : '#6EE7B7' }}>
            {pendingCount} <span style={{ fontSize: 16 }}>单</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>点击直达智能核价台账处理</div>
        </button>

        <div className="dk-kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--dk-text-2)' }}>
            <span>本机台账拟报总额</span>
            <span className="dk-mono" style={{ color: '#6EE7B7', fontSize: 12 }}>在产 {atelier.orders.length} 单</span>
          </div>
          <div className="dk-kpi-num dk-tnum">{money(totalValue)}</div>
          <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>包装礼盒与定制票券占核心产值</div>
        </div>
      </div>

      <div className="dk-bento-2">
        <div className="dk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>近 14 日询价量与 AI 成交转化趋势</div>
              <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>每日总询价单数对比 AI 拼版建议促成下单数</div>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 12, color: 'var(--dk-text-2)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 2, background: '#D4A853', display: 'inline-block' }} /> 总询价
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 2, background: '#E11D48', display: 'inline-block' }} /> AI 促成转单
              </span>
            </div>
          </div>

          <svg viewBox="0 0 600 185" width="100%" aria-label="14日询价转化趋势图">
            <defs>
              <linearGradient id="goldFillDk" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#D4A853" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#D4A853" stopOpacity="0.01" />
              </linearGradient>
              <linearGradient id="vermFillDk" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E11D48" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#E11D48" stopOpacity="0.01" />
              </linearGradient>
            </defs>
            {[30, 75, 120, 160].map((y, idx) => (
              <g key={y}>
                <line x1="42" y1={y} x2="585" y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                <text x="32" y={y + 4} textAnchor="end" fill="#787485" fontSize="11" fontFamily="monospace">
                  {[35, 25, 15, 5][idx]}
                </text>
              </g>
            ))}
            <path d="M 48 118 Q 100 92 145 96 T 250 76 T 365 62 T 470 46 T 575 34 L 575 160 L 48 160 Z" fill="url(#goldFillDk)" />
            <path d="M 48 118 Q 100 92 145 96 T 250 76 T 365 62 T 470 46 T 575 34" fill="none" stroke="#D4A853" strokeWidth="2.2" />
            <path d="M 48 142 Q 100 124 145 128 T 250 108 T 365 96 T 470 78 T 575 68 L 575 160 L 48 160 Z" fill="url(#vermFillDk)" />
            <path d="M 48 142 Q 100 124 145 128 T 250 108 T 365 96 T 470 78 T 575 68" fill="none" stroke="#E11D48" strokeWidth="2.2" />
            <circle cx="575" cy="34" r="4" fill="#E8C57B" />
            <circle cx="575" cy="68" r="4" fill="#F43F5E" />
            {['12/02', '12/05', '12/08', '12/11', '今日'].map((d, i) => (
              <text key={d} x={48 + i * 131} y="179" textAnchor={i === 4 ? 'end' : 'middle'} fill="#787485" fontSize="11" fontFamily="monospace">
                {d}
              </text>
            ))}
          </svg>
        </div>

        <div className="dk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>重点机台负荷监控</div>
              <div style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>实时排产占用率 · 预警线 90%</div>
            </div>
            <span className="dk-chip ready">烫金机高负荷</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 4 }}>
            {machines.map(m => (
              <div key={m.name}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                  <span>{m.name}</span>
                  <span className="dk-mono" style={{ color: m.color }}>{m.note}</span>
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
          <div key={p.name} className="dk-card" style={{ gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              <span className="dk-mono" style={{ color: p.tone, fontSize: 12 }}>{p.delta}</span>
            </div>
            <div className="dk-mono" style={{ fontSize: 20, fontWeight: 700 }}>
              {p.price} <span style={{ fontSize: 12, color: 'var(--dk-text-3)', fontWeight: 400 }}>{p.unit}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>{p.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* =========================================================
   MODULE 2: 智能核价与审批台账 + 右侧常驻 AI 审单抽屉
   ========================================================= */
function CostingLedgerView() {
  const { db, role, switchRole } = useOffice();
  const { post, busy, error } = usePost();
  const { isRuleEnabled, setNotif } = useAtelier();
  const [searchParams] = useSearchParams();

  const [filter, setFilter] = useState<string>('全部');
  const [search, setSearch] = useState('');
  const [startModal, setStartModal] = useState<StartRequest | undefined>();
  const [selectedId, setSelectedId] = useState<string>(() => searchParams.get('id') || db.inquiries[0]?.id || '');
  const [markupDraft, setMarkupDraft] = useState<number>(18);

  const rows = useMemo(
    () =>
      [...db.inquiries]
        .sort((a, b) => b.updated - a.updated)
        .map(q => ({ q, label: stageLabel(q), result: estimate(q.request.spec, q.recipe) })),
    [db.inquiries],
  );

  const tabs = ['全部', '待核价', '待营业确认', '待发布', '已发布', '客户已接受', '已登记'];
  const filtered = useMemo(
    () =>
      rows.filter(({ q, label }) => {
        const matchTab = filter === '全部' || label === filter;
        const text = [q.id, q.printNo, q.offer?.id, q.request.name, q.request.customer, q.request.po, q.request.spec.paper]
          .join(' ')
          .toLowerCase();
        return matchTab && (!search.trim() || text.includes(search.trim().toLowerCase()));
      }),
    [rows, filter, search],
  );

  const selectedRow = useMemo(
    () => rows.find(r => r.q.id === selectedId) || filtered[0] || rows[0],
    [rows, filtered, selectedId],
  );

  useEffect(() => {
    const paramId = searchParams.get('id');
    if (paramId && rows.some(r => r.q.id === paramId)) {
      setSelectedId(paramId);
    }
  }, [searchParams, rows]);

  useEffect(() => {
    if (selectedRow) {
      setMarkupDraft(selectedRow.q.recipe.markup);
    }
  }, [selectedRow?.q.id, selectedRow?.q.revision]);

  const handlePricerConfirm = async (q: Inquiry) => {
    if (role !== 'pricer') {
      switchRole('pricer');
    }
    const res = await post(
      { kind: 'price', id: q.id, revision: q.revision, recipe: q.recipe, printNo: q.printNo },
      '报价员已确认成本，已流转至营业员审批',
    );
    if (res) {
      setNotif({ text: `${q.id} 成本已核准，待营业确认发布`, tone: 'gold', to: `/admin/costing?id=${q.id}` });
    }
  };

  const handleSalesConfirm = async (q: Inquiry) => {
    if (role !== 'sales') {
      switchRole('sales');
    }
    const changed = markupDraft !== q.recipe.markup;
    const res = await post(
      {
        kind: 'confirm',
        id: q.id,
        revision: q.revision,
        note: changed ? `营业员调整加价率至 ${markupDraft}%` : '按核价单原价确认',
        selling: changed ? { markup: markupDraft, override: null, reason: `暗房审单抽屉调整加价率至 ${markupDraft}%` } : undefined,
      },
      '营业员已确认报价，请点击「发布正式报价」推送客户端',
    );
    if (res) {
      setNotif({ text: `${q.id} 已确认，待发布给客户`, tone: 'gold', to: `/admin/costing?id=${q.id}` });
    }
  };

  const handlePublish = async (q: Inquiry) => {
    if (role !== 'sales') {
      switchRole('sales');
    }
    const res = await post(
      { kind: 'publish', id: q.id, revision: q.revision, note: '暗房印厂中枢发布正式报价单' },
      '正式报价单已发布至客户端暗房工作台',
    );
    if (res) {
      setNotif({ text: `${q.id} 正式报价已发布 · 客户端可签收`, tone: 'alert', to: '/?stage=quote' });
    }
  };

  const handleRecord = async (q: Inquiry) => {
    if (role !== 'sales') switchRole('sales');
    await post({ kind: 'record', id: q.id, revision: q.revision, note: '营业员核对登记完成' }, '客户回复已登记归档');
  };

  const marginRuleOn = isRuleEnabled('r2');
  const benchmarkRuleOn = isRuleEnabled('r3');

  return (
    <div className="dk-admin-content">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {tabs.map(t => {
            const count = t === '全部' ? rows.length : rows.filter(r => r.label === t).length;
            if (!count && t !== '全部' && filter !== t) return null;
            return (
              <button
                key={t}
                type="button"
                className={'dk-order-tab' + (filter === t ? ' active' : '')}
                onClick={() => setFilter(t)}
              >
                {t} <span className="dk-mono" style={{ opacity: 0.75, marginLeft: 4 }}>{count}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label className="search-box">
            <input
              type="search"
              placeholder="搜索客户、印品、单号或纸张"
              value={search}
              onChange={e => setSearch(e.target.value)}
              aria-label="搜索核价台账"
            />
          </label>
          <button type="button" className="dk-btn-primary" style={{ padding: '8px 14px', fontSize: 13 }} onClick={() => setStartModal({})}>
            新建询价
          </button>
        </div>
      </div>

      {error && <div className="warning">{error}</div>}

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
                    onClick={() => setSelectedId(q.id)}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--dk-text-1)' }}>
                        {q.request.name}
                        {q.sample && <span className="sample-mark" style={{ marginLeft: 6 }}>示例</span>}
                      </div>
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
                        {q.id} · V{q.version} · {fmtTime(q.updated)}
                      </div>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>{q.request.customer}</td>
                    <td className="dk-mono" style={{ fontSize: 13 }}>
                      {quantityText(q.request.spec)}
                      <div style={{ fontSize: 12, color: 'var(--dk-gold-bright)' }}>{q.request.spec.size}</div>
                    </td>
                    <td className="dk-mono" style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>
                      {missing ? '待补项' : money(result.cost)}
                    </td>
                    <td className="dk-mono" style={{ fontSize: 14, fontWeight: 600 }}>
                      {missing ? <span style={{ color: '#FDA4AF' }}>待补 {result.issues.length} 项</span> : money(q.offer?.total ?? result.total)}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', background: 'rgba(12,11,14,0.45)', fontSize: 12, color: 'var(--dk-text-3)' }}>
            <span>当前显示 {filtered.length} / 共 {rows.length} 笔询价 · AI 自动预核平均耗时 42 秒</span>
            <span>点击左侧任意单据在右侧展开内部成本与 AI 对标</span>
          </div>
        </div>

        {/* Right Docked AI Costing & Approval Drawer */}
        {selectedRow && (() => {
          const { q, label, result } = selectedRow;
          const previewRecipe = q.stage === 'sales' ? { ...q.recipe, markup: markupDraft, override: null } : q.recipe;
          const previewResult = estimate(q.request.spec, previewRecipe);
          const preTaxSell = previewResult.total / (1 + previewRecipe.tax / 100);
          const marginPct = preTaxSell > 0 ? Number((((preTaxSell - previewResult.cost) / preTaxSell) * 100).toFixed(1)) : 0;
          const lowMargin = marginPct < 15;
          const paperTotal = previewResult.papers.reduce((s, p) => s + p.material, 0);
          const pressTotal = previewResult.papers.reduce((s, p) => s + p.plate + p.print, 0);
          const partTotal = previewResult.parts.reduce((s, p) => s + p, 0);
          const opTotal = previewResult.operations.reduce((s, o) => s + o.amount, 0);
          const firstPaper = previewResult.papers[0];

          return (
            <div className="dk-costing-drawer">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{q.request.name}</div>
                  <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)', marginTop: 2 }}>
                    {q.id} · 内部核算抽屉（客户端不可见）
                  </div>
                </div>
                <span className={'dk-chip ' + chipClass(q)}>{label}</span>
              </div>

              <div style={{ fontSize: 13, color: 'var(--dk-text-2)', lineHeight: 1.5 }}>
                {q.request.spec.size} · {q.request.spec.paper} · {q.request.spec.finishes.join(' + ') || '标准工艺'}
              </div>

              <div className="dk-cost-box">
                {firstPaper && (
                  <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-gold-bright)', marginBottom: 4 }}>
                    拼版核算：{firstPaper.nup} 拼 · 正数 {firstPaper.net.toLocaleString()} 张 · 含申放 {firstPaper.sheets.toLocaleString()} 大张
                  </div>
                )}
                <div className="dk-cost-row"><span>纸张材料费</span><span className="dk-mono">{money(paperTotal)}</span></div>
                <div className="dk-cost-row"><span>印前制版与印刷工价</span><span className="dk-mono">{money(pressTotal)}</span></div>
                {partTotal > 0 && <div className="dk-cost-row"><span>组合部件与外购件</span><span className="dk-mono">{money(partTotal)}</span></div>}
                <div className="dk-cost-row"><span>后道工艺、手工与运输</span><span className="dk-mono">{money(opTotal)}</span></div>
                <div className="dk-cost-row total">
                  <span>内部合计成本</span>
                  <span className="dk-mono">{money(previewResult.cost)}</span>
                </div>
              </div>

              {result.issues.length > 0 && (
                <div className="dk-margin-alert low">
                  <span>待补核价项：{result.issues.join('；')}（请进入完整核价工作台补齐）</span>
                </div>
              )}

              {benchmarkRuleOn && (
                <div className="dk-benchmark">
                  AI 历史相似单基准对比：近 90 天同品类历史均价偏差 <strong className="dk-mono">-2.4%</strong>，纸张与工价结构合理。
                </div>
              )}

              <div className={'dk-margin-alert ' + (lowMargin && marginRuleOn ? 'low' : 'healthy')}>
                <span>
                  {lowMargin && marginRuleOn
                    ? `毛利率预警：当前税前毛利 ${marginPct}% 低于 15% 红线，建议上调加价率至 18% 以上`
                    : `毛利健康：当前加价 ${previewRecipe.markup}% · 预估毛利率 ${marginPct}% · 对客含税 ${money(previewResult.total)}`}
                </span>
              </div>

              {/* Action Controls by Real Stage */}
              {q.stage === 'pricing' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {role !== 'pricer' && (
                    <button type="button" className="dk-btn-secondary" onClick={() => switchRole('pricer')}>
                      当前为营业员视角 · 点此切至报价员核价
                    </button>
                  )}
                  <button
                    type="button"
                    className="dk-btn-gold"
                    style={{ width: '100%' }}
                    disabled={busy || result.issues.length > 0 || role !== 'pricer'}
                    onClick={() => handlePricerConfirm(q)}
                  >
                    报价员确认成本并提交营业审批
                  </button>
                </div>
              )}

              {q.stage === 'sales' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ padding: 12, borderRadius: 12, background: 'var(--dk-well)', border: '1px solid var(--dk-border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>营业员加价率调节</span>
                      <span className="dk-mono" style={{ fontSize: 16, fontWeight: 700, color: 'var(--dk-gold-bright)' }}>{markupDraft}%</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={35}
                      step={1}
                      value={markupDraft}
                      onChange={e => setMarkupDraft(Number(e.target.value))}
                      style={{ width: '100%', accentColor: '#E11D48' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--dk-text-3)', marginTop: 6 }}>
                      <span>含税总价：<strong className="dk-mono" style={{ color: 'var(--dk-text-1)' }}>{money(previewResult.total)}</strong></span>
                      <span>单价：<strong className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>¥{previewResult.unitPrice.toFixed(2)}</strong></span>
                    </div>
                  </div>
                  {role !== 'sales' && (
                    <button type="button" className="dk-btn-secondary" onClick={() => switchRole('sales')}>
                      当前为报价员视角 · 点此切至营业员审批
                    </button>
                  )}
                  <button
                    type="button"
                    className="dk-btn-primary"
                    style={{ width: '100%' }}
                    disabled={busy || role !== 'sales'}
                    onClick={() => handleSalesConfirm(q)}
                  >
                    营业员确认加价并进入待发布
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
                    disabled={busy || role !== 'sales'}
                    onClick={() => handlePublish(q)}
                  >
                    发布正式报价单至客户端
                  </button>
                </div>
              )}

              {q.stage === 'published' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="dk-margin-alert healthy">
                    正式报价已生效（含税 {money(q.offer?.total ?? result.total)}），等待客户在线确认。
                  </div>
                  <Link to="/?stage=quote" className="dk-btn-secondary" style={{ width: '100%' }}>
                    切回客户端查看正式报价单
                  </Link>
                </div>
              )}

              {q.stage === 'accepted' && (
                <button type="button" className="dk-btn-success" style={{ width: '100%' }} disabled={busy} onClick={() => handleRecord(q)}>
                  营业员核对并登记归档
                </button>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--dk-border-subtle)' }}>
                <Link to={'/admin/quote/' + q.id} className="text-link">
                  完整配方与多档试价工作台
                </Link>
                <button type="button" className="text-link" onClick={() => setStartModal({ source: q })}>
                  以此单翻单
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {startModal && <CustomerForm start={startModal} onClose={() => setStartModal(undefined)} />}
    </div>
  );
}

/* =========================================================
   MODULE 3: 生产全链路 6 列看板（与客户端生产进度实时同步）
   ========================================================= */
function ProductionKanbanView() {
  const { data: atelier, advanceOrderStage } = useAtelier();
  const flash = useFlash();

  const handleAdvance = (id: string) => {
    const updated = advanceOrderStage(id);
    if (updated) {
      flash(`工单 ${updated.id} 已推进至「${PRODUCTION_STAGES[updated.stageIndex]}」，客户端同步刷新`);
    }
  };

  return (
    <div className="dk-admin-content">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>订单与生产全链路看板</div>
          <div style={{ fontSize: 13, color: 'var(--dk-text-3)', marginTop: 2 }}>
            点击工单上的「推进下一工序」，客户端「生产进度」将实时同步刷新
          </div>
        </div>
        <Link to="/?stage=track" className="dk-btn-secondary">
          切回客户端查看同步效果
        </Link>
      </div>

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
                    <img className="dk-order-thumb" src={o.img} alt={o.product} />
                    <div className="dk-order-body">
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{o.product}</div>
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>{o.id} · {o.qtyText}</div>
                      <div style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>{o.machine}</div>
                      <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
                        交期：<span className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>{o.due}</span>
                      </div>
                      {idx < PRODUCTION_STAGES.length - 1 ? (
                        <button type="button" className="dk-advance-btn" onClick={() => handleAdvance(o.id)}>
                          推进下一工序
                        </button>
                      ) : (
                        <div className="dk-chip accepted" style={{ marginTop: 6, justifyContent: 'center' }}>
                          已发货签收中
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
  const { data: atelier } = useAtelier();
  const flash = useFlash();
  const navigate = useNavigate();

  return (
    <div className="dk-admin-content">
      <div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>企业客户档案与 AI 意向洞察</div>
        <div style={{ fontSize: 13, color: 'var(--dk-text-3)', marginTop: 2 }}>
          结合历史客单、近期以图识工艺频次与拼版降本采纳度自动评估成交概率
        </div>
      </div>

      <div className="dk-crm-grid">
        {atelier.customers.map(c => {
          const circ = 2 * Math.PI * 24;
          const offset = circ * (1 - c.score / 100);
          return (
            <div key={c.id} className="dk-crm-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{c.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--dk-text-2)', marginTop: 2 }}>{c.contact}</div>
                </div>
                <div style={{ position: 'relative', width: 60, height: 60, flexShrink: 0 }} title="AI 成交意向评分">
                  <svg width="60" height="60" viewBox="0 0 60 60">
                    <circle cx="30" cy="30" r="24" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
                    <circle
                      cx="30"
                      cy="30"
                      r="24"
                      fill="none"
                      stroke={c.score >= 85 ? '#D4A853' : '#38BDF8'}
                      strokeWidth="5"
                      strokeDasharray={circ}
                      strokeDashoffset={offset}
                      strokeLinecap="round"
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
                    {c.score}
                  </div>
                </div>
              </div>

              <div className="dk-spec-grid-3">
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">累计客单</div>
                  <div className="dk-spec-cell-v dk-mono">{c.ltv}</div>
                </div>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">历史成交</div>
                  <div className="dk-spec-cell-v dk-mono">{c.orders} 单</div>
                </div>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">AI 意向评级</div>
                  <div className="dk-spec-cell-v" style={{ color: 'var(--dk-gold-bright)' }}>
                    {c.score >= 85 ? '高意向' : '重点培育'}
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: 'var(--dk-text-2)' }}>偏好印品：{c.pref}</div>
              <div className="dk-crm-reminder">{c.reminder}</div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="dk-btn-secondary"
                  onClick={() => flash(`已向营业员推送「${c.name}」跟进任务提醒`)}
                >
                  创建跟进提醒
                </button>
                <button type="button" className="dk-btn-gold outline" onClick={() => navigate('/admin/costing')}>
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
  const { data: atelier, toggleAIRule } = useAtelier();
  const flash = useFlash();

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
            <div style={{ display: 'flex', gap: 8 }}>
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
                    <td className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>
                      {m.price != null ? `¥${m.price}` : '待核价'}
                    </td>
                    <td><span className="dk-chip accepted">{m.source}</span></td>
                  </tr>
                ))}
                {db.processes.slice(0, 4).map(p => (
                  <tr key={p.code}>
                    <td style={{ fontWeight: 500 }}>{p.name}</td>
                    <td style={{ fontSize: 12, color: 'var(--dk-text-2)' }}>{p.group} · {p.basis}</td>
                    <td className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>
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
              即时生效于客户端 AI 印艺总监与后台核价审单抽屉
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                  onClick={() => {
                    toggleAIRule(rule.id);
                    flash(`规则「${rule.title}」已${rule.enabled ? '关闭' : '启用'}`);
                  }}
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
  const pendingCount = db.inquiries.filter(q => ['pricing', 'sales', 'ready'].includes(q.stage)).length;
  const roleLabel = role === 'pricer' ? '报价员' : atelier.adminBadgeRole === 'sales' ? '营业员' : '管理员';

  return (
    <div className="dk-admin-shell">
      <div className="dk-admin-subbar">
        <nav className="dk-admin-tabs" aria-label="管理后台板块">
          <NavLink to="/admin" end className={({ isActive }) => 'dk-admin-tab' + (isActive ? ' active' : '')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 17l6-6 4 4 8-8" /><path d="M17 7h4v4" /></svg>
            经营洞察
          </NavLink>
          <NavLink to="/admin/costing" className={({ isActive }) => 'dk-admin-tab' + (isActive ? ' active' : '')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 7h8M8 11h8M8 15h4" /></svg>
            智能核价台账
            <span className="dk-tab-badge">{pendingCount}</span>
          </NavLink>
          <NavLink to="/admin/production" className={({ isActive }) => 'dk-admin-tab' + (isActive ? ' active' : '')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="4" width="7" height="16" rx="1.5" /><rect x="14" y="4" width="7" height="10" rx="1.5" /></svg>
            生产全链路
            <span className="dk-tab-badge neutral">{atelier.orders.length}</span>
          </NavLink>
          <NavLink to="/admin/crm" className={({ isActive }) => 'dk-admin-tab' + (isActive ? ' active' : '')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /></svg>
            客户 CRM
          </NavLink>
          <NavLink to="/admin/kb" className={({ isActive }) => 'dk-admin-tab' + (isActive ? ' active' : '')}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5" /></svg>
            资料与 AI 知识库
          </NavLink>
        </nav>

        <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
          当前岗位：<span style={{ color: 'var(--dk-gold-bright)', fontWeight: 600 }}>{roleLabel}</span>
          <span style={{ margin: '0 8px' }}>|</span>
          海德堡车间在线 · 4 台机台运行中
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
