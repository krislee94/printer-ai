/**
 * 报价引擎
 * 价格 = 材料印工(基础单价 × 纸张系数 × 阶梯折扣 × 数量) + 工艺费 + 制版费 + 运费 + 加急费 + 税
 * 真实项目中由后端 ERP/MIS 报价服务计算，这里前端模拟用于即时预估。
 */
import type { PrintSpec, Quote, QuoteItem } from '../types';
import { FINISHES, PAPERS, PRODUCTS } from './catalog';
import { uid } from './utils';

const TAX_RATE = 0.13;
const DAY = 86400000;

export function tierDiscount(qty: number) {
  if (qty >= 20000) return 0.55;
  if (qty >= 10000) return 0.62;
  if (qty >= 5000) return 0.72;
  if (qty >= 2000) return 0.82;
  if (qty >= 1000) return 0.9;
  return 1;
}

export function calcQuote(spec: PrintSpec, designId: string, rush = false): Quote {
  const meta = PRODUCTS[spec.product!];
  const qty = spec.quantity ?? meta.defaultQty;
  const paper = PAPERS.find((p) => p.name === spec.paper);
  const paperFactor = paper?.factor ?? 1;
  const tier = tierDiscount(qty);

  const items: QuoteItem[] = [];
  const material = meta.basePrice * paperFactor * qty;
  items.push({
    label: '材料及印工',
    amount: material,
    note: `${meta.basePrice.toFixed(2)}元 × 纸张系数${paperFactor} × ${qty.toLocaleString()}${meta.unit}`,
  });

  let extraDays = 0;
  for (const f of spec.finishes) {
    const fm = FINISHES.find((x) => x.name === f);
    if (!fm) continue;
    extraDays = Math.max(extraDays, fm.extraDays);
    items.push({
      label: `工艺 · ${fm.name}`,
      amount: fm.perUnit * qty + fm.setup,
      note: `${fm.perUnit}元/${meta.unit}${fm.setup ? ` + 开版 ${fm.setup}元` : ''}`,
    });
  }

  items.push({ label: 'CTP 制版费', amount: 4 * 80, note: 'CMYK 四色 × 80元/块' });
  items.push({ label: 'AI 设计服务', amount: 0, note: '选用 AI 方案，设计费全免' });

  const weightKg = (meta.weight * qty) / 1000;
  const shipping = Math.max(20, Math.ceil(weightKg) * 2.5);
  items.push({ label: '物流运费', amount: shipping, note: `约 ${weightKg.toFixed(1)}kg，同城/省内快运` });

  const pre = items.reduce((s, i) => s + i.amount, 0);
  const discount = material * (1 - tier);
  if (rush) items.push({ label: '加急费', amount: (pre - discount) * 0.2, note: '优先排产，工期缩短' });

  const subtotal = items.reduce((s, i) => s + i.amount, 0);
  const afterDiscount = subtotal - discount;
  const tax = afterDiscount * TAX_RATE;
  const total = Math.round((afterDiscount + tax) * 100) / 100;

  const baseDays = qty >= 10000 ? 6 : qty >= 3000 ? 4 : 3;
  const leadDays = Math.max(2, baseDays + extraDays - (rush ? 2 : 0));

  return {
    id: uid('Q'),
    designId,
    spec: { ...spec, quantity: qty },
    rush,
    items,
    subtotal,
    discount,
    tax,
    total,
    unitPrice: total / qty,
    leadDays,
    createdAt: Date.now(),
    validUntil: Date.now() + 7 * DAY,
  };
}
