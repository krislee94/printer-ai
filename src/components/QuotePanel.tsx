import type { DesignVariant, Quote } from '../types';
import { PRODUCTS } from '../services/catalog';
import { fmtDate, money } from '../services/utils';
import { tierDiscount } from '../services/pricing';
import DesignPreview from './DesignPreview';

interface Props {
  quote: Quote;
  design: DesignVariant;
  onChangeQty: (q: number) => void;
  onToggleRush: () => void;
  onBack: () => void;
  onConfirm: () => void;
}

const QTY_PRESETS = [500, 1000, 2000, 5000, 10000];

export default function QuotePanel({ quote, design, onChangeQty, onToggleRush, onBack, onConfirm }: Props) {
  const meta = PRODUCTS[quote.spec.product!];
  const qty = quote.spec.quantity!;
  const tier = tierDiscount(qty);
  const eta = Date.now() + quote.leadDays * 86400000 + 86400000 * 2;

  return (
    <div className="quote">
      <div className="card quote-head">
        <div className="quote-thumb"><DesignPreview design={design} /></div>
        <div className="quote-summary">
          <div className="quote-no">报价单 {quote.id} · 有效期至 {fmtDate(quote.validUntil)}</div>
          <h3>{meta.name} · {design.name}</h3>
          <div className="spec-tags">
            <span>{qty.toLocaleString()}{meta.unit}</span>
            <span>{quote.spec.size}</span>
            <span>{quote.spec.paper}</span>
            <span>CMYK 四色</span>
            {quote.spec.finishes.map((f) => <span key={f}>{f}</span>)}
          </div>
          <div className="quote-total">
            <small>含税总价</small>
            <b>{money(quote.total)}</b>
            <small>≈ {money(quote.unitPrice)} / {meta.unit}</small>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title">印量与加急</div>
        <div className="qty-row">
          {QTY_PRESETS.map((q) => (
            <button key={q} className={'chip' + (qty === q ? ' on' : '')} onClick={() => onChangeQty(q)}>
              {q.toLocaleString()}
            </button>
          ))}
          <input aria-label="报价印量" type="number" min={10} step={100} value={qty} onChange={(e) => onChangeQty(Math.max(10, Number(e.target.value) || 10))} />
          <span className="muted">{meta.unit}</span>
        </div>
        <label className="switch-row">
          <input type="checkbox" checked={quote.rush} onChange={onToggleRush} />
          <span>加急生产（+20%，工期缩短 2 天）</span>
        </label>
        <div className="tier-hint">
          {tier < 1 ? `已享受阶梯价 ${(tier * 10).toFixed(1)} 折` : '满 1000 即享阶梯优惠，数量越多单价越低'}
        </div>
      </div>

      <div className="card">
        <div className="card-title">费用明细</div>
        <table className="quote-table">
          <tbody>
            {quote.items.map((i) => (
              <tr key={i.label}>
                <td>{i.label}<small>{i.note}</small></td>
                <td className={i.amount === 0 ? 'free' : ''}>{i.amount === 0 ? '免费' : money(i.amount)}</td>
              </tr>
            ))}
            {quote.discount > 0 && (
              <tr className="discount"><td>阶梯优惠</td><td>-{money(quote.discount)}</td></tr>
            )}
            <tr><td>增值税（13%）</td><td>{money(quote.tax)}</td></tr>
            <tr className="sum"><td>合计</td><td>{money(quote.total)}</td></tr>
          </tbody>
        </table>
        <div className="eta">
          生产周期 <b>{quote.leadDays}</b> 个工作日 · 预计 <b>{fmtDate(eta)}</b> 前送达
        </div>
      </div>

      <div className="quote-actions">
        <button className="btn ghost" onClick={onBack}>← 返回修改设计</button>
        <button className="btn primary lg" onClick={onConfirm}>同意报价并投产</button>
      </div>
    </div>
  );
}
