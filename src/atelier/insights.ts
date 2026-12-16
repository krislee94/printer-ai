import type { Inquiry } from '../quotation/model';
import { estimate } from '../services/pricing';
import { fmtDate, money } from '../services/utils';

const accepted = (q:Inquiry) => !!q.offer && (q.stage === 'accepted' || q.stage === 'recorded');

export function quoteStats(rows: Inquiry[]) {
  const offered = rows.filter(q => !!q.offer);
  const agreed = offered.filter(accepted);
  return {
    offers: offered.length, accepted: agreed.length,
    percentage: offered.length ? Math.round(agreed.length / offered.length * 100) : null,
    amount: agreed.reduce((sum,q) => sum + q.offer!.total, 0),
  };
}

export function customerStats(rows: Inquiry[], reminders: string[] = []) {
  const clients = new Map<string, Inquiry[]>();
  for (const q of [...rows].sort((a,b) => b.updated - a.updated)) {
    const name = q.request.customer;
    if (!clients.has(name)) clients.set(name, []);
    clients.get(name)!.push(q);
  }
  return Array.from(clients, ([name,items]) => {
    const last = items[0], stats = quoteStats(items);
    const expiry = items.filter(q=>q.stage==='published' && q.offer && q.offer.expires <= Date.now()).length;
    const waiting = items.filter(q=>q.stage==='published').length - expiry;
    const needsRecord = items.filter(q=>q.stage==='accepted').length;
    const follow = reminders.includes(name);
    return {
      id:name, name, follow, count:items.length, contact:items.find(q=>q.request.contact)?.request.contact || '未留联系方式',
      ltv:money(stats.amount), orders:stats.accepted, score:stats.percentage,
      pref:last.request.name,
      reminder: (follow ? '待跟进 · ' : '') + (needsRecord ? needsRecord+' 单待核对回复' : waiting ? waiting+' 单等待客户确认'
        : expiry ? expiry+' 单已过期，可联系客户重核' : '最近更新 · '+fmtDate(last.updated)),
    };
  }).sort((a,b)=>Number(b.follow)-Number(a.follow));
}

export function trend(rows:Inquiry[], today = new Date()) {
  const days = Array.from({length:14},(_,i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13 + i);
    const key = fmtDate(date.getTime());
    return {key, label:i===13?'今日':key.slice(5).replace('-','/'), count:0, accepted:0};
  });
  const index = new Map(days.map(day => [day.key, day]));
  for (const item of rows) {
    const day = index.get(fmtDate(item.created));
    if (day) {
      day.count++;
      if (accepted(item)) day.accepted++;
    }
  }
  return days;
}

export function unitBenchmark(rows: Inquiry[], active: Inquiry, cost: number, now = Date.now()) {
  const {product, quantity} = active.request.spec;
  const stock = active.recipe.papers[0]?.material.code;
  if (!quantity || !stock) return null;
  let total=0, count=0;
  for (const q of rows) {
    if (!q.offer || q.id === active.id || q.offer.publishedAt < now - 90 * 86400000 ||
        q.request.spec.product !== product || q.recipe.papers[0]?.material.code !== stock ||
        Math.abs(q.offer.quantity - quantity) > quantity * 0.2) continue;
    const result = estimate(q.request.spec, q.recipe);
    if (result.issues.length || result.cost <= 0) continue;
    total += result.cost / q.offer.quantity;
    count++;
  }
  if (!count) return null;
  const avg = total / count;
  return {count, avg, delta: (cost / quantity / avg - 1) * 100};
}

export function marginPct(cost:number, gross:number, tax:number) {
  return gross > 0 ? (1 - cost * (1 + tax/100) / gross) * 100 : 0;
}
