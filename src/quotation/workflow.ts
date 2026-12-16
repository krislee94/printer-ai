import { advanceStage, cancelSimulation, DEFAULT_RULES, simulation, trackAcceptance } from '../atelier/simulation';
import type { DesignVariant, PrintSpec } from '../types';
import { calculateTrial, referencePrice, templateFor, type TrialRequest } from './trial';
import { PRODUCTS } from '../services/catalog';
import { estimate, validQty } from '../services/pricing';
import { printModes, requestedShapes } from './spec';
import { adaptRecipe, applyTemplate, refreshRates } from './recipe';
import { requireValue as check, textField, validateEntry } from './data';
import type { Action, Attachment, Database, Inquiry, Material, Portal, Process, PublicInquiry, Recipe, RequestInfo, Result, Role, SalesPrice } from './model';

function cleanSpec(raw: PrintSpec): PrintSpec {
  check(raw && raw.product && Object.hasOwnProperty.call(PRODUCTS, raw.product), '请选择印刷品类');
  check(validQty(raw.quantity ?? 0), '请填写 1 至 1 亿之间的整数印量');
  if (raw.requestedNup !== undefined) check(validQty(raw.requestedNup), '请填写有效拼数');
  check(Array.isArray(raw.finishes) && raw.finishes.length <= 50, '请核对工艺清单');
  if (raw.excludedFinishes) check(Array.isArray(raw.excludedFinishes) && raw.excludedFinishes.length <= 50, '请核对排除的工艺');
  if (raw.quantityOptions) check(Array.isArray(raw.quantityOptions) && raw.quantityOptions.length <= 6 &&
    raw.quantityOptions.every(validQty), '一单最多比较 6 档有效印量');
  check(!raw.printMode || printModes.includes(raw.printMode), '请核对印刷面要求');
  check(!raw.shape || requestedShapes.includes(raw.shape), '请核对成品形状');
  check(raw.pieceWeight === undefined || (Number.isFinite(raw.pieceWeight) && raw.pieceWeight > 0 && raw.pieceWeight <= 1000000), '单件重量须为 0 至 1000000 克之间的正数');
  const opt = (v: unknown, label: string) => v === undefined ? undefined : textField(v, label, 100, true);
  return {
    product: raw.product, quantity: raw.quantity, requestedNup: raw.requestedNup, quantityOptions: raw.quantityOptions?.slice(), size: textField(raw.size, '成品尺寸', 80),
    printMode: raw.printMode || undefined, shape: raw.shape || undefined, pieceWeight: raw.pieceWeight,
    paper: textField(raw.paper, '材质', 80), finishes: [...new Set(raw.finishes.map(x => textField(x, '工艺', 50)))],
    excludedFinishes: raw.excludedFinishes?.map(x => textField(x, '排除的工艺', 50)),
    brandName: opt(raw.brandName, '品牌'), colorTheme: opt(raw.colorTheme, '颜色'), style: opt(raw.style, '风格'),
    slogan: opt(raw.slogan, '标语'), notes: [],
  };
}

export function previewInquiry(db: Database, input: TrialRequest) {
  const trial = calculateTrial(db, {templateId: input.templateId, spec: cleanSpec(input.spec)});
  if (db.simulation?.settings.r1 === false) trial.suggestion = null;
  return trial;
}

function designFor(spec: PrintSpec, raw?: DesignVariant) {
  if (!raw) return;
  check(['classic','modern','bold'].includes(raw.layout), '效果图版式错误');
  const { bg, primary, accent, text } = raw.palette;
  check([bg, primary, accent, text].every(c => /^#[a-f0-9]{3,8}$/i.test(c)), '配色参数错误');
  return {
    id: textField(raw.id, '效果图编号'), version: Number(raw.version) || 1, createdAt: Number(raw.createdAt) || 0,
    name: textField(raw.name, '方案名'), description: textField(raw.description, '方案说明', 250, true),
    spec, layout: raw.layout, palette: { bg, primary, accent, text },
  };
}

function requestFor(raw: RequestInfo, file?: Attachment): RequestInfo {
  const spec = cleanSpec(raw.spec);
  return {
    spec, templateId: textField(raw.templateId, '产品模板'), name: textField(raw.name, '项目名称'),
    customer: textField(raw.customer, '客户称呼', 80), contact: textField(raw.contact, '联系信息', 150, true),
    po: textField(raw.po, '采购单号', 100, true), due: textField(raw.due, '交期', 50, true),
    description: textField(raw.description, '需求', 4000, true), origin: textField(raw.origin, '来源', 40),
    sourceId: raw.sourceId ? textField(raw.sourceId, '原询价编号') : undefined,
    design: designFor(spec, raw.design), file,
  };
}

/** 按字段构造对客响应。核价行、供应商、内部说明、未发布版本和过程记录不下发。 */
export function publicInquiry(q: Inquiry, now = Date.now()): PublicInquiry {
  const { id, version, revision, created, updated, request, sample, feedback } = q;
  const status = q.stage === 'recorded' ? '已登记' : q.stage === 'accepted' ? '已接受'
    : q.stage !== 'published' || q.offer?.version !== version ? '待核价'
    : now >= q.offer.expires ? '已过期' : '待您确认';
  const offer = ['待您确认', '已接受', '已登记'].includes(status) ? q.offer : undefined;
  return { id, version, revision, created, updated, request, status, offer, sample, feedback };
}
export function publicView(db: Database, customerOnly: boolean, now = Date.now()): Portal {
  return {
    customerOnly, revision: db.revision, catalogRevision:db.catalogRevision,
    simulation: simulation(db),
    stockNames:db.materials.filter(m=>m.enabled).map(m=>m.name),
    templates: db.templates.filter(t => t.enabled).map(({id, product, spec, name}) => ({ id, product, spec, name })),
    inquiries: db.inquiries.map(q => publicInquiry(q, now)),
  };
}

function validateRecipe(recipe: Recipe) {
  check(recipe && [recipe.papers, recipe.parts, recipe.operations].every(a => Array.isArray(a) && a.length <= 100), '请核对纸张、部件和工艺明细');
  const rows = [...recipe.papers, ...recipe.parts, ...recipe.operations];
  check(rows.every(x => typeof x.id === 'string' && x.id) && new Set(rows.map(x => x.id)).size === rows.length, '明细编号须唯一');
  check(recipe.papers.every(x => typeof x.auto === 'boolean'), '请选择自动拼数或手动拼数');
  textField(recipe.template, '模板名');
  textField(recipe.terms, '交付条件', 500, true);
  textField(recipe.memo, '内部说明', 1000, true);
}

function mergeRows<T extends Material | Process>(prev: T[], updates: T[], type: 'material' | 'process', source: T['source']) {
  const codes = new Set<string>();
  const rows = [...prev];
  for (const update of updates) {
    validateEntry(update, type);
    const code = update.code.toUpperCase();
    check(!codes.has(code), '本次导入编码重复 ' + code);
    codes.add(code);
    const item = { ...update, source, code, name: update.name.trim() };
    const ix = rows.findIndex(r => r.code === item.code);
    if (ix === -1) rows.unshift(item);
    else rows[ix] = item;
  }
  check(new Set(rows.map(r => r.name)).size === rows.length, '出现同名不同编码，请按原编码更新或修改名称');
  return rows;
}

function archive(q: Inquiry, reason: string) {
  const { cost, total } = estimate(q.request.spec, q.recipe);
  q.history.unshift({ version: q.version, request: structuredClone(q.request), recipe: structuredClone(q.recipe), offer: q.offer, reason, total, cost });
  q.version++;
  q.stage = 'pricing';
  q.offer = undefined;
  q.reference = undefined;
  q.feedback = undefined;
  q.recipe.override = null;
  q.recipe.memo = '';
}

export function approvalHint(amount: number, repeat: boolean) {
  if (repeat || amount <= 100000) return '营业经理复核';
  if (amount <= 300000) return '营业经理复核、分管负责人加签';
  return '营业经理复核、分管负责人加签、总经理审批';
}

/** 营业复核只能调整加价率或含税总额。沿用已核成本、税率与交付条件。 */
export function sellingRecipe(base: Recipe, terms: SalesPrice): Recipe {
  const note = terms.reason.trim();
  return {
    ...base, markup: terms.markup, override: terms.override,
    memo: [base.memo,note && '营业改价依据 · ' + note].filter(Boolean).join('\n'),
  };
}

export function salesPreview(q: Inquiry, markup: number, reason: string) {
  const selling = markup === q.recipe.markup ? undefined : {markup, override:null, reason};
  const recipe = selling ? sellingRecipe(q.recipe, selling) : q.recipe;
  return {selling, recipe, result:estimate(q.request.spec, recipe)};
}

export function offerFor(q: Inquiry, now = Date.now()) {
  const { total, unitPrice, issues } = estimate(q.request.spec,q.recipe);
  check(!issues.length,issues.join('，'));
  const { days, terms, tax, leadDays } = q.recipe;
  return {
    paper: q.recipe.papers[0]?.material.name || q.request.spec.paper!,
    id: q.id.replace('XJ-', 'BJ-') + '-V' + q.version, version: q.version, quantity: q.request.spec.quantity!,
    total, unitPrice, tax, leadDays, terms, publishedAt: now, expires: now + days * 86400000,
  };
}

/** 在服务端对副本执行一次转换。仅成功后持久化，版本冲突须重读。 */
export function transition(db: Database, role: Role, action: Action, now = Date.now(), file?: Attachment): Result {
  const { kind } = action;
  const staff = role === 'sales' || role === 'pricer' || role === 'admin';
  const finish = (id?: string) => ({ id, revision: ++db.revision });
  if (action.kind === 'advance') {
    check(staff, '仅限后台操作');
    advanceStage(db, action.orderId, action.stageIndex, now);
    return finish();
  }
  if (action.kind === 'rule' || action.kind === 'remind') {
    check(staff, '仅限后台操作');
    check(action.revision === db.revision && typeof action.enabled === 'boolean','设置已变化，请刷新后重试');
    if (action.kind === 'rule') {
      check(DEFAULT_RULES.some(r=>r.id===action.rule) && action.rule !== 'r4', '该规则不能修改');
      const sim = simulation(db);
      sim.settings[action.rule] = action.enabled;
      db.simulation = sim;
    } else {
      const name = textField(action.customer, '客户', 80);
      check(db.inquiries.some(q=>q.request.customer===name),'没有对应的客户记录');
      db.reminders = (db.reminders ?? []).filter(c=>c!==name);
      if (action.enabled) db.reminders.unshift(name);
    }
    return finish();
  }
  if (action.kind === 'catalog' || action.kind === 'template') {
    check(staff, '仅限内部人员');
    check(db.catalogRevision === action.catalogRevision, '基础资料已更新，请刷新后再提交');
    if (action.kind === 'catalog') {
      const { materials, processes, source } = action;
      check(['手工','CSV','ERP 文件','ERP 模拟'].includes(source), '来源无法识别');
      const n = materials.length + processes.length;
      check(n > 0 && n <= 500, '请核对导入条数');
      const nextMaterials = mergeRows(db.materials, materials, 'material', source);
      const nextProcesses = mergeRows(db.processes, processes, 'process', source);
      db.materials = nextMaterials;
      db.processes = nextProcesses;
      db.changes.unshift({ time: now, source, text: '材料 ' + materials.length + ' 条，工艺 ' + processes.length + ' 条' });
    } else {
      const t = structuredClone(action.template);
      const spec = cleanSpec(t.spec);
      check(spec.product === t.product && typeof t.enabled === 'boolean', '模板品类不匹配');
      validateRecipe(t.recipe);
      estimate(spec, t.recipe);
      t.name = textField(t.name, '模板名', 40);
      t.id = textField(t.id, '模板编号', 64);
      check(/^[A-Za-z0-9_-]+$/.test(t.id), '模板编号格式不正确');
      check(!db.templates.some(x => x.id !== t.id && x.name === t.name), '已有同名模板，请更换名称');
      t.spec = { product: spec.product, size: spec.size, paper: spec.paper, quantity: spec.quantity, finishes: spec.finishes, notes: [] };
      t.recipe = { ...t.recipe, template: t.name, memo: '', override: null };
      db.templates = [t, ...db.templates.filter(x => x.id !== t.id)];
      db.changes.unshift({ time: now, source: '手工', text: '保存模板“' + t.name + '”' });
    }
    db.catalogRevision++;
    return finish();
  }
  if (action.kind === 'create') {
    const request = requestFor(action.request, file);
    const template = templateFor(db,request);
    const src = request.sourceId ? db.inquiries.find(q => q.id === request.sourceId) : undefined;
    if (request.sourceId) check(src && src.request.spec.product === request.spec.product, '无法找到相应的翻单来源');
    const recipe = src && src.request.templateId === request.templateId
      ? adaptRecipe(refreshRates(src.recipe, db), src.request.spec, request.spec, db)
      : applyTemplate(template, request.spec, db);
    const reference = action.reference && referencePrice(db,estimate(request.spec,recipe));
    if (reference) {
      check(action.reference!.catalogRevision === reference.catalogRevision && action.reference!.total === reference.total &&
        action.reference!.nup === reference.nup, '当前资料或金额已变化，请重新试算后提交');
    }
    const id = 'XJ-' + new Date(now + 8 * 3600000).toISOString().slice(2, 10).replace(/-/g, '') + '-' + String(++db.seq).padStart(3, '0');
    db.inquiries.unshift({
      id, version: 1, revision: 1, request, recipe, reference, created: now, updated: now, printNo: '',
      stage: 'pricing', history: [], events: [{ time: now, role, version: 1, action: src ? '翻单送核' : '提交询价', note: src ? '参考 ' + src.id + '，按现行资料重新核价' : request.origin }],
    });
    return finish(id);
  }

  const q = db.inquiries.find(i => i.id === action.id);
  check(q, '找不到该询价单');
  check(q.revision === action.revision, '此单已有新版本或新操作，请刷新后重试');
  const log = (label: string, note = '') => {
    q.events.unshift({ time: now, role, version: q.version, action: label, note });
    q.updated = now;
    q.revision++;
    return finish(q.id);
  };
  const review = () => {
    const result = estimate(q.request.spec, q.recipe);
    check(!result.issues.length, result.issues.join('，'));
    return result;
  };
  switch (action.kind) {
    case 'edit':
    case 'price': {
      check(staff && q.stage === 'pricing', '只能在待核价阶段编辑');
      check(kind === 'edit' || role === 'pricer', '须由报价员完成核价');
      validateRecipe(action.recipe);
      const result = estimate(q.request.spec, action.recipe);
      if (kind === 'price') check(!result.issues.length, result.issues.join('，'));
      q.printNo = textField(action.printNo, '印号', 60, true);
      q.recipe = structuredClone(action.recipe);
      if (kind === 'price') q.stage = 'sales';
      return log(kind === 'price' ? '核价确认' : '保存试算', result.issues.length ? result.issues.join('，') : '成本 ' + result.cost.toFixed(2) + ' 元，拟报 ' + result.total.toFixed(2) + ' 元');
    }
    case 'confirm': {
      check(role === 'sales' && q.stage === 'sales', '报价员核价后由营业员确认');
      const original = review();
      let note = textField(action.note || '', '备注', 500, true);
      let confirmed = original.total;
      let finalRecipe = q.recipe;
      if (action.selling) {
        const reason = textField(action.selling.reason, '营业改价依据', 500);
        const changed = sellingRecipe(q.recipe, action.selling);
        check(changed.override === null || changed.markup === q.recipe.markup, '手工总额和加价率不能同时修改');
        const result = estimate(q.request.spec, changed);
        check(!result.issues.length, result.issues.join('，'));
        check(result.cost === original.cost, '核价成本已变，请退回核价');
        note = '含税总额从 ' + original.total.toFixed(2) + ' 元调整为 ' + result.total.toFixed(2) + ' 元，'
          + (changed.override === null ? '成本加价率 ' + changed.markup + '%' : '手工改价') + '。依据 · ' + reason;
        finalRecipe = changed;
        confirmed = result.total;
      }
      check(action.expectedTotal === undefined || action.expectedTotal === confirmed, '确认金额有变化，请重新核对');
      q.recipe = finalRecipe;
      q.stage = 'ready';
      return log('营业确认', note);
    }
    case 'publish': {
      check(role === 'sales' && q.stage === 'ready', '须完成核价与营业确认才可发布');
      const offer = offerFor(q, now);
      check(action.expectedTotal === undefined || action.expectedTotal === offer.total, '发布金额有变化，请重新核对');
      q.offer = offer;
      const { total } = offer;
      q.stage = 'published';
      return log('发布对客报价', q.offer.id + ' · ' + total.toFixed(2) + ' 元');
    }
    case 'return':
    case 'reopen': {
      if (kind === 'return') check(role === 'sales' && (q.stage === 'sales' || q.stage === 'ready'), '当前不可退回');
      else check(staff && (q.stage === 'published' || q.stage === 'accepted'), '当前不可重开报价');
      const reason = textField(action.note, '原因', 500);
      cancelSimulation(db,q);
      archive(q, reason);
      return log(kind === 'return' ? '退回核价' : '撤回并重核', reason);
    }
    case 'revise': {
      check(q.stage !== 'recorded', '已登记的询价请使用翻单');
      const spec = cleanSpec(action.spec);
      const reason = textField(action.note, '变更说明', 500);
      check(spec.product === q.request.spec.product, '更换产品请另建询价');
      const before = q.request.spec;
      if (action.fromTrial) check(staff && q.stage === 'pricing', '请先在后台进入待核价版本');
      const recipe = adaptRecipe(q.recipe, before, spec, db, action.fromTrial === true);
      const design = designFor(spec, action.design ?? q.request.design);
      cancelSimulation(db,q);
      archive(q, reason);
      q.request = { ...q.request, spec, design };
      q.recipe = recipe;
      q.feedback = reason;
      return log('变更送核', reason);
    }
    case 'offline':
    case 'accept': {
      const offline = kind === 'offline';
      check(offline ? role === 'sales' : role === 'customer', '请核对当前岗位');
      check(q.stage === 'published' && q.offer && q.offer.id === action.offerId && q.offer.version === q.version, '当前版本尚未发布或已失效');
      check(now < q.offer.expires, '报价已过期，请申请重核');
      q.feedback = offline ? '已线下确认' : textField(action.note || '接受本次报价', '客户回复', 500);
      const note = offline ? textField(action.note, '线下确认依据', 500) : q.feedback;
      q.stage = 'accepted';
      if (action.simulate === true) trackAcceptance(db,q,now);
      return log(offline ? '登记线下确认' : '客户接受报价', note);
    }
    case 'record':
      check(role === 'sales' && q.stage === 'accepted', '请先取得客户确认');
      q.stage = 'recorded';
      return log('营业员核对登记', textField(action.note || '客户回复与当前报价一致', '登记说明', 500));
    default: throw new Error('不支持的操作');
  }
}
