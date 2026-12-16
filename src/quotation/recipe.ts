import { PRODUCTS } from '../services/catalog';
import { uid } from '../services/utils';
import { printColors } from './spec';
import type { PrintSpec, ProductType } from '../types';
import type { Catalog, Material, Operation, PaperLine, Part, Process, Recipe, Template } from './model';

export const newMaterial = (): Material => ({
  code: '', name: '', price: null, source: '手工', enabled: true, length: 787, width: 1092,
  gsm: 140, unit: '公斤', factor: 1,
});
export const newProcess = (): Process => ({
  code: '', name: '', price: null, source: '手工', enabled: true, group: '装订加工', basis: '每件',
  factor: 1, minimum: 0, setup: 0, vendor: '',
});
export const newPart = (): Part => ({
  id: uid('P'), name: '', material: '', shape: '矩形', size: '', grams: 0, count: 1, price: null, vendor: '',
});
export const newPaper = (material: Material): PaperLine => ({
  id: uid('L'), name: '主纸', material: { ...material }, pp: 1, opening: 1, auto: true, nup: 1,
  printWaste: 100, bindWaste: 50, bleed: 3, gripper: 12, flatWidth: null, flatHeight: null,
  press: '平张胶印', plateCount: 4, platePrice: 60, front: 4, back: 0, special: 0, impressions: 1,
  pressPrice: 33, pressFactor: 1, run: null,
});
export const operation = (op: Process): Operation => ({ ...op, id: uid('G'), count: 1 });
export function addRequested(recipe: Recipe, spec: PrintSpec, catalog: Catalog) {
  for (const name of spec.finishes) {
    if (recipe.operations.some(o => o.name === name)) continue;
    const process = catalog.processes.find(p => p.name === name && p.enabled);
    recipe.operations.push(operation(process ?? { ...newProcess(), name, group: name.startsWith('外发') ? '外发' : '装订加工' }));
  }
}

/** 只在用户主动刷新、创建新单或重新使用模板时套用目录。历史单据保留成本快照。 */
export function refreshRates(recipe: Recipe, catalog: Catalog, keepManual = false): Recipe {
  const fresh = structuredClone(recipe);
  fresh.override = null;
  fresh.papers.forEach(line => {
    if (!line.material.code) return;
    const current = catalog.materials.find(m => m.code === line.material.code && m.enabled);
    if (current && keepManual && line.material.pinned) return;
    line.material = current ? { ...current } : { ...line.material, price: null };
  });
  fresh.operations = fresh.operations.map(op => {
    if (!op.code) return op;
    const current = catalog.processes.find(p => p.code === op.code && p.enabled);
    if (current && keepManual && op.pinned) return op;
    return current ? { ...current, id: op.id, count: op.count } : { ...op, price: null };
  });
  return fresh;
}

export function adaptRecipe(recipe: Recipe, original: PrintSpec, next: PrintSpec, catalog: Catalog, fromTrial = false) {
  const copy = structuredClone(recipe);
  copy.override = null;
  copy.memo = '';
  if (next.paper && copy.papers.length && next.paper !== (fromTrial ? copy.papers[0].material.name : original.paper)) {
    const normalized = (name:string) => name.normalize('NFKC').replace(/\s+/g,'').replace(/(\d)克/,'$1g').toLowerCase();
    const matches = catalog.materials.filter(m => m.enabled && normalized(m.name) === normalized(next.paper!));
    const match = matches.find(m => m.name === next.paper) ?? (matches.length === 1 ? matches[0] : undefined);
    const grams = next.paper.normalize('NFKC').match(/(\d+(?:\.\d+)?)\s*(?:g|克)/i);
    copy.papers[0].material = match ? { ...match } : { ...newMaterial(), name: next.paper, gsm: grams ? Number(grams[1]) : 0 };
  }
  if (next.size !== original.size || next.product !== original.product) {
    if (copy.papers[0] && next.product !== 'badge') {
      Object.assign(copy.papers[0], { auto: true, flatWidth: null, flatHeight: null });
    }
  }
  if (fromTrial || next.quantity !== original.quantity || next.size !== original.size) {
    copy.papers.forEach(p => { p.run = null; });
  }
  const first = copy.papers[0];
  if (first && next.requestedNup !== undefined) {
    Object.assign(first, { auto: false, nup: next.requestedNup, run: null });
  } else if (first && original.requestedNup !== undefined) {
    // 取消客户指定拼数时保留已核的材料和工价，仅还原模板拼法。非标尺寸重新排版。
    const base = catalog.templates.find(t=>t.name===recipe.template && t.product===next.product);
    const defaults = base?.spec.size===next.size ? base?.recipe.papers[0] : undefined;
    Object.assign(first, {auto:defaults?.auto ?? true, nup:defaults?.nup ?? 1, run:null});
  }
  if (first && next.printMode) {
    const {front, back} = printColors(next.printMode, first);
    // 只有原用版数跟随正反色数时才同步。专色、贴数及自定义版数由报价员核对。
    if (first.plateCount === first.front + first.back && !['数码印刷','不印刷'].includes(first.press)) first.plateCount = front + back;
    Object.assign(first, {front, back});
  }
  if (next.pieceWeight !== undefined) copy.weight = next.pieceWeight;
  if (next.product === 'badge' && copy.parts.length) {
    if (next.size && next.size !== original.size) copy.parts[0].size = next.size;
    if (next.shape) copy.parts[0].shape = next.shape;
  } else if (next.shape) copy.shape = next.shape;
  copy.operations = copy.operations.filter(o => {
    if (next.excludedFinishes?.includes(o.name) || next.finishes.includes('外发' + o.name)) return false;
    if ((o.name === '覆哑膜' && next.finishes.includes('覆亮膜')) || (o.name === '覆亮膜' && next.finishes.includes('覆哑膜'))) return false;
    return !original.finishes.includes(o.name) || next.finishes.includes(o.name);
  });
  addRequested(copy, next, catalog);
  return copy;
}

export function applyTemplate(template: Template, spec: PrintSpec, catalog: Catalog): Recipe {
  const copy = refreshRates(template.recipe, catalog, true);
  copy.template = template.name;
  return adaptRecipe(copy, template.spec, spec, catalog);
}

export function defaultSpec(product: ProductType): PrintSpec {
  const meta = PRODUCTS[product];
  return { product, quantity: meta.defaultQty, size: meta.defaultSize, paper: meta.defaultPaper, finishes: [], notes: [] };
}

export function templateCopy(name: string, spec: PrintSpec, recipe: Recipe): Template {
  const { product, size, quantity, finishes } = spec;
  const paper = recipe.papers[0]?.material.name || spec.paper;
  const clean = structuredClone(recipe);
  clean.memo = '';
  clean.template = name;
  clean.override = null;
  return { id: uid('T'), name, product: product!, spec: { product, size, quantity, paper, finishes: [...finishes], notes: [] }, recipe: clean, enabled: true };
}

export function comparedRecipe(recipe: Recipe, material?: Material) {
  const next = structuredClone(recipe);
  next.override = null;
  if (material && next.papers.length) next.papers[0].material = { ...material };
  next.papers.forEach(p => { p.run = null; });
  return next;
}
