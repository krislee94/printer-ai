import type { PrintSpec } from '../types';
import { printColors } from '../quotation/spec';
import { bases, groups, paperUnits, presses, type PaperLine, type Recipe } from '../quotation/model';

export const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const nonNegative = (n: unknown): n is number => n === 0 || positive(n);
const whole = (n: number) => Number.isSafeInteger(n) && n > 0;
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
export const validQty = (n: number) => whole(n) && n <= 100000000;

export function dimensions(size = ''): number[] {
  const value = size.normalize('NFKC').replace(/\s*([×x*])\s*/gi, '$1').replace(/\s+(?=mm|cm|毫米|厘米)/gi, '');
  const rect = value.match(/(\d+(?:\.\d+)?)[×x*](\d+(?:\.\d+)?)(?:[×x*](\d+(?:\.\d+)?))?(cm|厘米|mm|毫米)?/i);
  if (rect) return rect.slice(1, 4).filter(Boolean).map(v => Number(v) * (/^cm|厘米/i.test(rect[4] || '') ? 10 : 1));
  const circle = value.match(/(?:直径|[Φφ⌀Ø])\s*(\d+(?:\.\d+)?)(cm|厘米|mm|毫米)?/i);
  if (circle) return Array(2).fill(Number(circle[1]) * (/^cm|厘米/i.test(circle[2] || '') ? 10 : 1));
  const sheet = value.match(/A([3-6])/i);
  return sheet ? [[297, 420], [210, 297], [148, 210], [105, 148]][Number(sheet[1]) - 3] : [];
}

/** 按面宽、面高、深度估算展开。刀版、纸纹、异形套拼须人工核对。 */
export function blankSize(spec: PrintSpec, line: PaperLine) {
  if (line.flatWidth !== null || line.flatHeight !== null) {
    return [line.flatWidth ?? 0, line.flatHeight ?? 0];
  }
  const [w = 0, h = 0, depth = 0] = dimensions(spec.size);
  if (spec.product === 'box' || spec.product === 'bag') {
    if (!w || !h || !depth) return [0, 0];
    return spec.product === 'box' ? [2 * (w + depth) + 15, h + 2 * depth + 20]
      : [2 * (w + depth) + 20, h + depth / 2 + 45];
  }
  return [w, h];
}

/** 只比较整齐的横排和竖排，枚举开度的因数对。手填拼数不自动改写。 */
export function layoutFor(spec: PrintSpec, line: PaperLine) {
  const { length, width } = line.material;
  const [w, h] = blankSize(spec, line);
  const dx = w + line.bleed * 2;
  const dy = h + line.bleed * 2;
  let best = { w, h, sheetW: 0, sheetH: 0, cols: 0, rows: 0, rotate: false, max: 0, dx, dy };
  if (!whole(line.opening) || line.opening > 32 || ![w,h,length,width].every(positive) ||
      ![line.bleed, line.gripper].every(nonNegative)) return best;
  for (let cut = 1; cut <= line.opening; cut++) {
    if (line.opening % cut !== 0) continue;
    const sheetW = length / cut, sheetH = width / (line.opening / cut);
    for (const rotate of [false, true]) {
      const cols = Math.floor(sheetW / (rotate ? dy : dx));
      const rows = Math.floor(Math.max(0, sheetH - line.gripper) / (rotate ? dx : dy));
      const max = cols * rows;
      if (max > best.max) best = { w, h, cols, rows, rotate, max, sheetW, sheetH, dx, dy };
    }
  }
  return best;
}

export function calculatePaper(spec: PrintSpec, line: PaperLine) {
  const issues: string[] = [];
  const layout = layoutFor(spec, line);
  const m = line.material;
  const nup = line.auto ? layout.max : line.nup;
  if (!m.name.trim() || !paperUnits.includes(m.unit) || ![m.length, m.width, m.gsm, m.factor].every(positive)) issues.push('请补齐原纸规格、克重和系数');
  if (!positive(m.price)) issues.push('材料待核价');
  if (!validQty(line.pp) || !count(line.printWaste) || !count(line.bindWaste)) issues.push('联数须为正整数，申放须为非负整数');
  if (!whole(line.opening) || line.opening > 32 || !nonNegative(line.bleed) || !nonNegative(line.gripper)) issues.push('请检查开度（1–32）、出血及咬口');
  if (!positive(layout.w) || !positive(layout.h)) issues.push('请补齐成品尺寸或手填展开尺寸');
  else if (!layout.max) issues.push('当前纸张无法排下成品，请调整开度、纸张或展开尺寸');
  else if (!whole(nup) || nup > layout.max) issues.push('拼数须为 1 至 ' + layout.max + ' 的整数，请核对排版');
  const net = whole(nup) && validQty(spec.quantity ?? 0) && whole(line.pp)
    ? Math.ceil(spec.quantity! * line.pp / nup) : 0;
  const sheets = net + line.printWaste + line.bindWaste;
  const wholeSheets = sheets / (line.opening || 1);
  // A04 面积口径按原纸长宽 × 含申放张数，只有公斤和单张口径除以上机开度。
  const area = m.length * m.width * sheets / 1e6;
  const kg = area * m.gsm / (line.opening || 1) / 1000;
  const units = m.unit === '公斤' ? kg : m.unit === '面积' ? area : wholeSheets;
  const material = round(units * (m.price ?? 0) * m.factor);
  const run = line.run ?? net;
  const colors = line.front + line.back + 2 * line.special;
  const rate = (line.pressPrice ?? 0) * line.pressFactor;
  let print = 0;
  if (!presses.includes(line.press)) issues.push('请选择印刷机型');
  if (line.press !== '不印刷') {
    if (!positive(line.pressPrice) || !positive(line.pressFactor)) issues.push('印刷工价待核价');
    if (!whole(run) || !whole(line.impressions)) issues.push('请检查上机数量和贴数');
    if (![line.front, line.back, line.special].every(count) || !colors) issues.push('请填写印色数');
    switch (line.press) {
      case '平张胶印':
        print = Math.max(3, Math.ceil(run / 1000)) * colors * rate * line.impressions;
        break;
      case '卷筒柔版':
        print = Math.max(8, Math.ceil(run / 1000)) * rate;
        break;
      case 'UV 印刷':
        print = Math.max(run / 1000 * rate * colors, (line.front + line.back + line.special) * 180) * line.impressions;
        break;
      case '数码印刷':
        print = Math.max(300, run / 1000 * rate);
        break;
    }
  }
  if (!count(line.plateCount) || (line.plateCount > 0 && !positive(line.platePrice))) issues.push('制版数量或单价待核实');
  const plate = round((line.platePrice ?? 0) * line.plateCount);
  return { layout, nup, net, sheets, wholeSheets, area, kg, units, material, run, print: round(print), plate, issues };
}

export const costLabels = ['纸张', '部件', ...groups] as const;
export type CostLabel = typeof costLabels[number];

export function estimate(spec: PrintSpec, recipe: Recipe) {
  const quantity = spec.quantity ?? 0;
  const issues: string[] = [];
  const costs = Object.fromEntries(costLabels.map(k => [k, 0])) as Record<CostLabel, number>;
  const add = (group: CostLabel, amount: number) => { costs[group] = round(costs[group] + amount); };
  if (!validQty(quantity)) issues.push('印量须为 1 至 1 亿的整数');
  if (!recipe.shape.trim() || !nonNegative(recipe.weight)) issues.push('请核对成品形状和重量');
  if (!recipe.papers.length && !recipe.parts.length) issues.push('至少需要一种纸张或部件');
  const main = recipe.papers[0];
  if (spec.printMode) {
    const expected = main && printColors(spec.printMode, main);
    if (!main || main.press === '不印刷' || !expected || main.front !== expected.front || main.back !== expected.back) {
      issues.push('客户要求' + spec.printMode + '，请核对主纸机型与正反色数');
    }
  }
  if (spec.pieceWeight !== undefined && spec.pieceWeight !== recipe.weight) issues.push('成品单重与客户填写的 ' + spec.pieceWeight + ' g 不符');
  const shape = spec.product === 'badge' && recipe.parts.length ? recipe.parts[0].shape : recipe.shape;
  if (spec.shape && shape !== spec.shape) issues.push('形状与客户要求的' + spec.shape + '不符');
  let net = 0, kg = 0, area = 0, partG = 0;
  const papers = recipe.papers.map((p, i) => {
    const data = calculatePaper(spec, p);
    const name = p.name.trim() || '纸张 ' + (i + 1);
    if (!p.name.trim()) issues.push(name + ' 缺少名称');
    issues.push(...data.issues.map(msg => name + ' · ' + msg));
    net += data.net;
    kg += data.kg;
    area += data.area;
    add('纸张', data.material);
    add('印前', data.plate);
    add('印刷', data.print);
    return data;
  });
  if (spec.requestedNup !== undefined && papers[0]?.nup !== spec.requestedNup) {
    issues.push('本版要求 ' + spec.requestedNup + ' 拼，修改拼数须先调整需求');
  }
  const parts = recipe.parts.map((part, i) => {
    if (!part.name.trim() || !part.material.trim() || !part.shape.trim() || !part.size.trim() ||
        !whole(part.count) || !nonNegative(part.grams)) issues.push('部件 ' + (i + 1) + ' 的规格、用量或重量不完整');
    if (!positive(part.price)) issues.push((part.name || '部件 ' + (i + 1)) + ' 待核价');
    partG += part.grams * part.count;
    const amount = round(part.count * quantity * (part.price ?? 0));
    add('部件', amount);
    return amount;
  });
  const weightKg = ((recipe.weight || partG) * quantity) / 1000;
  const operations = recipe.operations.map((op, i) => {
    const label = op.name || '工艺 ' + (i + 1);
    if (!label.trim() || !op.name.trim() || !groups.includes(op.group) || !bases.includes(op.basis)) issues.push(label + ' 请补全名称和计价方式');
    const units = { 每件: quantity, 每正张: net, 每千张: net / 1000, 每批: 1, 每公斤: weightKg, 每平方米: area, 手填数量: 1 }[op.basis] * op.count;
    if (!positive(op.price) || !positive(op.factor)) issues.push(label + ' 待核价');
    if (!positive(units) || !positive(op.count) || !nonNegative(op.minimum) || !nonNegative(op.setup)) issues.push(label + ' 请核对计费数量、最低收费和开机费');
    if (op.group === '外发' && !op.vendor.trim()) issues.push(label + ' 请填写外发加工商');
    const amount = positive(op.price) ? round(Math.max(op.minimum, units * op.price * op.factor + op.setup)) : 0;
    if (groups.includes(op.group)) add(op.group, amount);
    return { units, amount };
  });
  for (const f of spec.finishes) {
    if (!recipe.operations.some(op => op.name === f)) issues.push('客户要求的“' + f + '”尚未列入工艺');
  }
  for (const name of spec.excludedFinishes || []) {
    if (recipe.operations.some(op=>op.name===name)) issues.push('客户已说明不做“' + name + '”，请移除相应费用');
  }
  if (!nonNegative(recipe.markup) || recipe.markup > 500 || !nonNegative(recipe.tax) || recipe.tax > 100) issues.push('请检查加价率和税率');
  if (!whole(recipe.days) || recipe.days > 365 || !whole(recipe.leadDays) || recipe.leadDays > 365) issues.push('有效期与交期须为 1–365 天');
  if (!recipe.terms.trim()) issues.push('请填写对客交付条件');
  const cost = round(costLabels.reduce((n, k) => n + costs[k], 0));
  const suggested = round(cost * (1 + recipe.markup / 100) * (1 + recipe.tax / 100));
  const total = recipe.override === null ? suggested : round(recipe.override);
  const unitPrice = quantity > 0 ? total / quantity : 0;
  const profit = round(total / (1 + recipe.tax / 100) - cost);
  if (recipe.override !== null && (!positive(recipe.override) || !recipe.memo.trim())) issues.push('手工改价须填写正数金额和内部依据');
  if (![cost, total, suggested].every(n => positive(n) && n < 1e11)) issues.push('金额为零或超出范围，请检查明细');
  if (profit < 0) issues.push('税前报出价低于成本，请调整价格或核价参数');
  if (![...papers.flatMap(p => [p.material, p.kg, p.plate, p.print, p.net]), ...parts, ...operations.map(op => op.amount)].every(nonNegative)) issues.push('明细数字无效');
  return { issues, costs, cost, total, suggested, unitPrice, profit, weightKg, papers, parts, operations, kg, net };
}
export type Estimate = ReturnType<typeof estimate>;
