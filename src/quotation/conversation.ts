import { parseRequirement } from '../services/ai';
import { PRODUCTS } from '../services/catalog';
import type { PrintSpec } from '../types';
import type { PublicInquiry, PublicTemplate } from './model';
import { changeFinish } from './spec';

export type ChatDraft = {
  spec: PrintSpec;
  name: string;
  templateId: string;
  customer: string;
};

export function selectedInquiry(items: PublicInquiry[], params: URLSearchParams) {
  if (params.get('new') === '1') return;
  if (params.has('id')) return items.find(item => item.id === params.get('id'));
  if (params.get('stage') === 'quote') return items.find(item => item.status === '待您确认') ?? items[0];
  return items[0];
}

export function draftFromInquiry({ request }: PublicInquiry): ChatDraft {
  const { spec, templateId, name, customer } = request;
  return { spec, templateId, name, customer };
}

export function completeSpec(template: PrintSpec, partial?: PrintSpec): PrintSpec {
  if (!partial || partial.product) return template;
  let spec: PrintSpec = { ...template, ...partial, product: template.product, finishes: template.finishes };
  for (const name of partial.excludedFinishes ?? []) spec = { ...spec, ...changeFinish(spec, name, 'exclude') };
  for (const name of partial.finishes) spec = { ...spec, ...changeFinish(spec, name, 'add') };
  return spec;
}

// Keep a partial request until the customer identifies the product. Use only
// published templates, never the demo customer's name or sample finishes.
export function updateChatDraft(previous: ChatDraft | undefined, text: string, templates: PublicTemplate[]) {
  const initial = previous?.spec ?? { finishes: [], notes: [] };
  let parsed = parseRequirement(text, initial);
  const product = parsed.spec.product;
  let draft = previous ?? { name: '', templateId: '', customer: '访客', spec: initial };
  if (product && product !== initial.product) {
    const template = templates.find(item => item.id === 'T-' + product)
      ?? templates.find(item => item.product === product);
    const base = template?.spec ?? { product, finishes: [], notes: [] };
    const prior = completeSpec(base, previous?.spec);
    parsed = parseRequirement(text, prior);
    parsed.changes.unshift('品类：' + PRODUCTS[product].name);
    draft = { ...draft, templateId: template?.id ?? '', name: template?.name ?? PRODUCTS[product].name };
  }
  let spec = parsed.spec;
  if (/去掉所有工艺|取消全部工艺|工艺全关|所有工艺都不要|不要任何工艺/.test(text)) {
    for (const name of spec.finishes) spec = { ...spec, ...changeFinish(spec, name, 'exclude') };
    parsed.changes.push('清空所选工艺');
  }
  const customer = spec.brandName && spec.brandName !== initial.brandName ? spec.brandName : draft.customer;
  return {
    draft: { ...draft, spec, customer },
    changes: parsed.changes,
    intent: parsed.intent,
  };
}

export function canRevise(q: PublicInquiry | undefined, draft?: ChatDraft) {
  return !!q && q.status !== '已登记' && (!draft || draft.spec.product === q.request.spec.product);
}
