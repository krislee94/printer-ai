import type { PrintSpec } from '../types';
import type { Database, Recipe, ReferencePrice, Template } from './model';
import { dimensions, estimate, round, type Estimate } from '../services/pricing';
import { applyTemplate } from './recipe';
import { requireValue as check } from './data';

export type TrialRequest = { templateId: string; spec: PrintSpec };
export type PlanPatch = Pick<PrintSpec, 'requestedNup' | 'paper' | 'size'>;

export function templateFor(db: Database, input: TrialRequest) {
  const template = db.templates.find(t => t.id === input.templateId);
  check(template && template.enabled && template.product === input.spec.product, '请选择可用的同品类模板');
  return template;
}

export function referencePrice(db: Database, result: Estimate): ReferencePrice {
  return {
    catalogRevision: db.catalogRevision,
    total: result.issues.length ? null : result.total,
    nup: result.papers[0]?.nup || null,
  };
}

// 只输出客户可见的净规格和含税参考额。缺价时连部分总额也不返回。
function visible(spec: PrintSpec, recipe: Recipe, result: Estimate) {
  const line = recipe.papers[0];
  const sheet = result.papers[0];
  const valid = !result.issues.length;
  return {
    quantity: spec.quantity!,
    total: valid ? result.total : null,
    unitPrice: valid ? result.unitPrice : null,
    tax: recipe.tax,
    leadDays: recipe.leadDays,
    paper: line?.material.name || spec.paper!,
    printMode: line && line.press !== '不印刷'
      ? '正面 ' + line.front + ' 色' + (line.back ? ' / 反面 ' + line.back + ' 色' : '') + (line.special ? ' + ' + line.special + ' 专色' : '')
      : '按模板',
    nup: sheet?.nup || null,
    max: sheet?.layout.max || 0,
    sheets: valid && sheet ? sheet.sheets : null,
    net: valid && sheet ? sheet.net : null,
    sheet: line ? [line.material.length, line.material.width] : [],
    layout: sheet?.layout.max ? {
      cols: sheet.layout.cols, rows: sheet.layout.rows,
      width: sheet.layout.w, height: sheet.layout.h, sheetW:sheet.layout.sheetW, sheetH:sheet.layout.sheetH,
      rotated:sheet.layout.rotate, gripper:line.gripper,
      usage: Math.round(sheet.nup * sheet.layout.w * sheet.layout.h / (sheet.layout.sheetW * sheet.layout.sheetH) * 1000) / 10,
      bleed: line.bleed,
    } : null,
  };
}

export type TrialAmount = ReturnType<typeof visible>;
export type Suggestion = {
  patch: PlanPatch;
  label: string;
  next: TrialAmount;
  saved: number;
  percent: number;
};

function suggest(db: Database, template: Template, spec: PrintSpec, result: Estimate, recipe: Recipe): Suggestion | null {
  const first = result.papers[0], line = recipe.papers[0];
  if (result.issues.length || !first || spec.requestedNup !== undefined || recipe.parts.length || recipe.papers.length !== 1 || line.run !== null || line.material.pinned) return null;
  const candidates: Suggestion[] = [];
  const consider = (patch: PlanPatch, label: string) => {
    const adjusted = { ...spec, ...patch };
    const plan = applyTemplate(template, adjusted, db);
    const trial = estimate(adjusted, plan);
    const saved = round(result.total - trial.total);
    if (trial.issues.length || saved <= 0) return;
    candidates.push({patch, label, next:visible(adjusted, plan, trial), saved, percent:round(saved / result.total * 100)});
  };
  // 手动拼法只试多一拼，不能超过含出血及咬口后的物理上限。
  if (!line.auto && first.nup < first.layout.max) {
    consider({ requestedNup: first.nup + 1 }, '同纸同尺寸，多排一拼');
  }
  if (line.auto && spec.product === 'box' && line.flatWidth == null && line.flatHeight == null) {
    const [w,h,d] = dimensions(spec.size);
    if (d > 2) {
      for (const delta of [1,2]) {
        consider({size:[w,h,round(d - delta)].join('×') + 'mm'}, '盒高减 ' + delta + ' mm，需确认装配余量');
      }
    }
  }
  // 仅比较目录明确以正度/大度区分的同名同克重材料，换纸需由客户采纳。
  const group = (name:string) => name.replace(/[（(](正度|大度)[)）]$/, '');
  const stock = line.material;
  for (const m of db.materials) {
    if (!m.enabled || m.gsm !== stock.gsm || m.code === stock.code ||
        group(m.name) !== group(stock.name) || (m.length === stock.length && m.width === stock.width)) continue;
    consider({paper:m.name}, '同纸种换用 ' + m.length + '×' + m.width + ' mm 原纸');
  }
  return candidates.sort((a,b)=>b.saved-a.saved)[0] ?? null;
}

export function calculateTrial(db: Database, input: TrialRequest) {
  const template = templateFor(db, input);
  const {spec}=input;
  const recipe=applyTemplate(template,spec,db);
  const result=estimate(spec,recipe);
  const current=visible(spec,recipe,result);
  const tiers=(spec.quantityOptions?.length ? spec.quantityOptions : [spec.quantity!]).map(quantity => {
    const changed={...spec,quantity};
    const item=quantity===spec.quantity ? result : estimate(changed,applyTemplate(template,changed,db));
    return { quantity, total:item.issues.length ? null : item.total, unitPrice:item.issues.length ? null : item.unitPrice };
  });
  return {current,tiers,reference:referencePrice(db,result),suggestion:suggest(db,template,spec,result,recipe)};
}
export type Trial = ReturnType<typeof calculateTrial>;
