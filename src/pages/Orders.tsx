import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../store';
import DesignPreview from '../components/DesignPreview';
import { PRODUCTS, STAGES } from '../services/catalog';
import { fmtTime, money } from '../services/utils';

const FILTERS = [
  { key: 'all', name: '全部', test: () => true },
  { key: 'pre', name: '投产准备', test: (i: number) => i <= 1 },
  { key: 'prod', name: '生产中', test: (i: number) => i >= 2 && i <= 6 },
  { key: 'ship', name: '运输中', test: (i: number) => i === 7 },
  { key: 'done', name: '已完成', test: (i: number) => i === 8 },
];

export default function Orders() {
  const { state } = useStore();
  const [f, setF] = useState('all');
  const filter = FILTERS.find((x) => x.key === f)!;
  const list = state.orders.filter((o) => filter.test(o.stageIndex));

  return (
    <div className="orders-page">
      <h1>历史订单演示</h1><p className="muted">仅展示旧版存量订单的模拟进度，本次询价不会自动投产。</p>
      <div className="stats">
        {FILTERS.map((x) => (
          <button key={x.key} className={'stat card' + (f === x.key ? ' on' : '')} aria-pressed={f === x.key} onClick={() => setF(x.key)}>
            <b>{state.orders.filter((o) => x.test(o.stageIndex)).length}</b>
            <span>{x.name}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="empty card">
          <div className="empty-icon">📭</div>
          <p>暂无订单</p>
          <Link className="btn primary" to="/">返回产品询价</Link>
        </div>
      ) : (
        <div className="order-list">
          {list.map((o) => {
            const meta = PRODUCTS[o.quote.spec.product!];
            const stage = STAGES[o.stageIndex];
            const pct = Math.round((o.stageIndex / (STAGES.length - 1)) * 100);
            return (
              <Link key={o.id} className="order-item card" to={'/orders/' + o.id}>
                <div className="order-thumb"><DesignPreview design={o.design} /></div>
                <div className="order-main">
                  <div className="order-row1">
                    <b>{o.id}</b>
                    <span className={'status s' + o.stageIndex}>{stage.icon} {stage.name}</span>
                  </div>
                  <div className="muted">
                    {meta.name} · {o.quote.spec.quantity?.toLocaleString()}{meta.unit} · {o.quote.spec.paper}
                    {o.quote.spec.finishes.length > 0 && ' · ' + o.quote.spec.finishes.join('/')}
                  </div>
                  <div className="progress"><i style={{ width: pct + '%' }} /></div>
                  <div className="order-row3">
                    <span>{o.events[o.events.length - 1].detail}</span>
                    <span className="muted">{fmtTime(o.events[o.events.length - 1].time)}</span>
                  </div>
                </div>
                <div className="order-price">
                  <b>{money(o.quote.total)}</b>
                  <small>下单 {fmtTime(o.createdAt)}</small>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
