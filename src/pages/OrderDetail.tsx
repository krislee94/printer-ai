import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { TICK_MS, useStore } from '../store';
import DesignPreview from '../components/DesignPreview';
import Modal from '../components/Modal';
import ProductPreview from '../components/ProductPreview';
import { isPackaging } from '../components/PackagingArtwork';
import { PRODUCTS, STAGES } from '../services/catalog';
import { fmtDate, fmtTime, money } from '../services/utils';

export default function OrderDetail() {
  const { id } = useParams();
  const [preview, setPreview] = useState(false);
  const { state, dispatch } = useStore();
  const o = state.orders.find((x) => x.id === id);

  if (!o) {
    return (
      <div className="empty card">
        <div className="empty-icon">🔎</div>
        <p>未找到订单 {id}</p>
        <Link className="btn primary" to="/orders">返回订单列表</Link>
      </div>
    );
  }

  const meta = PRODUCTS[o.quote.spec.product!];
  const done = o.stageIndex === STAGES.length - 1;
  const notices = state.notices.filter((n) => n.orderId === o.id);
  const groups = ['投产', '生产', '运输'] as const;
  const eta = o.createdAt + (o.quote.leadDays + 2) * 86400000;
  const prodPct = o.stageIndex >= 3 ? 100 : o.stageIndex === 2 ? 15 : 0;

  return (
    <div className="detail">
      <div className="detail-head card">
        <div>
          <div className="muted">订单号</div>
          <h2>{o.id}</h2>
          <div className="muted">下单 {fmtTime(o.createdAt)} · 预计送达 {fmtDate(eta)}</div>
        </div>
        <div className="detail-status">
          <span className={'status big s' + o.stageIndex}>{STAGES[o.stageIndex].icon} {STAGES[o.stageIndex].name}</span>
          <div className="demo-ctrl">
            <label className="switch-row">
              <input type="checkbox" checked={o.autoAdvance} disabled={done} onChange={() => dispatch({ type: 'toggleAuto', id: o.id })} />
              <span>实时同步（演示：每 {TICK_MS / 1000}s 推进）</span>
            </label>
            <button className="btn ghost sm" disabled={done} onClick={() => dispatch({ type: 'advance', id: o.id })}>⏭ 推进下一节点</button>
          </div>
        </div>
      </div>

      {/* 全链路流水线 */}
      <div className="pipeline card">
        {groups.map((g) => (
          <div key={g} className="pipe-group">
            <div className="pipe-label">{g}</div>
            <div className="pipe-nodes">
              {STAGES.map((s, i) => ({ s, i })).filter(({ s }) => s.group === g).map(({ s, i }) => {
                const ev = o.events.find((e) => e.stage === s.key);
                const cls = i < o.stageIndex ? 'done' : i === o.stageIndex ? (done ? 'done' : 'active') : '';
                return (
                  <div key={s.key} className={'pipe-node ' + cls}>
                    <div className="pipe-icon">{s.icon}</div>
                    <b>{s.name}</b>
                    <small>{ev ? fmtTime(ev.time) : s.desc}</small>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="detail-body">
        <div className="col">
          <div className="card">
            <div className="card-title">📍 追踪时间线</div>
            <ul className="timeline">
              {[...o.events].reverse().map((e, i) => (
                <li key={e.stage + e.time} className={i === 0 ? 'latest' : ''}>
                  <div className="tl-time">{fmtTime(e.time)}</div>
                  <div className="tl-body">
                    <b>{e.title}</b>
                    <p>{e.detail}</p>
                    <small className="muted">
                      {e.operator && `负责人：${e.operator}`}{e.location && ` · ${e.location}`}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <div className="card-title">📣 客户通知记录 <small>演示通知</small></div>
            {notices.length === 0 && <div className="empty-sm">暂无</div>}
            {notices.map((n) => (
              <div key={n.id} className="notice-row">
                <span className="tag">{n.channel}</span>
                <div>
                  <b>{n.title}</b>
                  <p>{n.content}</p>
                </div>
                <small className="muted">{fmtTime(n.time)}</small>
              </div>
            ))}
          </div>
        </div>

        <div className="col">
          <div className="card">
            <div className="card-title">🏭 生产看板 <small>演示数据</small></div>
            <div className="kpis">
              <div><small>机台</small><b>{o.production.machine}</b></div>
              <div><small>已印数量</small><b>{o.production.printed.toLocaleString()} / {o.quote.spec.quantity?.toLocaleString()}</b></div>
              <div><small>不良率</small><b>{o.production.defectRate ? o.production.defectRate + '%' : '—'}</b></div>
              <div><small>印刷进度</small><b>{prodPct}%</b></div>
            </div>
            <div className="progress lg"><i style={{ width: prodPct + '%' }} /></div>
          </div>

          <div className="card">
            <div className="card-title">🚚 物流追踪</div>
            {o.logistics ? (
              <>
                <div className="muted">{o.logistics.carrier} · 运单号 <b>{o.logistics.trackingNo}</b></div>
                <div className="route">
                  {o.logistics.route.map((r, i) => (
                    <div key={r} className={'route-node' + (i <= o.logistics!.current ? ' passed' : '') + (i === o.logistics!.current ? ' cur' : '')}>
                      <span className="dot">{i === o.logistics!.current ? (done ? '🏁' : '🚚') : ''}</span>
                      <small>{r}</small>
                    </div>
                  ))}
                </div>
                <ul className="logi-events">
                  {[...o.logistics.events].reverse().map((e, i) => (
                    <li key={i}><span className="muted">{fmtTime(e.time)}</span> {e.text}</li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="empty-sm">生产完成后将自动生成运单，届时可实时查看物流轨迹</div>
            )}
          </div>

          <div className="card order-info">
            <div className="card-title">📄 订单信息</div>
            <div className="oi-grid">
              <div className="oi-preview">
                <div className="oi-thumb"><DesignPreview design={o.design} /></div>
                {isPackaging(o.design) && <button className="btn ghost sm" onClick={() => setPreview(true)}>查看 3D 包装</button>}
              </div>
              <dl>
                <dt>产品</dt><dd>{meta.name} · {o.design.name}</dd>
                <dt>规格</dt><dd>{o.quote.spec.quantity?.toLocaleString()}{meta.unit} · {o.quote.spec.size}</dd>
                <dt>材质工艺</dt><dd>{o.quote.spec.paper}{o.quote.spec.finishes.length ? ' · ' + o.quote.spec.finishes.join('/') : ''}</dd>
                <dt>金额</dt><dd className="price">{money(o.quote.total)}{o.quote.rush && <span className="tag">加急</span>}</dd>
                <dt>收货人</dt><dd>{o.customer.name} {o.customer.phone}</dd>
                <dt>地址</dt><dd>{o.customer.address}</dd>
              </dl>
            </div>
          </div>
        </div>
      </div>
      {preview && (
        <Modal title={o.design.name + ' · 包装预览'} wide onClose={() => setPreview(false)}>
          <ProductPreview design={o.design} expanded />
        </Modal>
      )}
    </div>
  );
}
