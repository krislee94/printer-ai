import { stages, type Inquiry, type Recipe } from './model';
import { costLabels, type Estimate } from '../services/pricing';
import { attributesText, finishText } from './spec';
import { PRODUCTS } from '../services/catalog';

type Cell = string | number | undefined | null;
type Rows = Cell[][];
export type ComparisonRow = { paper: string; quantity: number; result: Estimate };

// 中文 Excel 以 BOM 识别 UTF-8。用户输入按文本转义，禁止在单元格中执行公式。
function csv(rows: Rows) {
  const cell = (value: Cell) => {
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    const text = (value ?? '').replace(/[\u0000-\u001f]+/g, ' ');
    const safe = /^\s*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
const value = (n:number) => +n.toFixed(6);

function heading(q: Inquiry, draft: boolean, title: string): Rows {
  const { request:r, version } = q;
  return [
    [title, '内部试算，请勿对客发送', q.sample ? '示例询价' : '本机演示'],
    ['询价单', q.id, '版本', 'V' + version, '单据状态', draft ? '未保存草稿' : stages[q.stage]],
    ['客户', r.customer, '项目', r.name, '采购单号', r.po],
    ['成品规格', r.spec.size, '原要求用纸', r.spec.paper, '客户指定工艺', finishText(r.spec,'按模板核对')],
    ['本版印量', r.spec.quantity, '单位', PRODUCTS[r.spec.product!].unit, '希望交期', r.due, '制作要求', attributesText(r.spec)],
  ];
}

/** 导出与页面相同的快照。缺价时保留可核对的明细和缺项，不输出建议价。 */
export function costingCSV(q: Inquiry, recipe: Recipe, s: Estimate, printNo: string, draft: boolean) {
  const rows = heading(q, draft, '中华印刷 · 内部估价单');
  rows.push(['印号', printNo, '模板', recipe.template, '形状', recipe.shape, '成品总重 kg', value(s.weightKg)]);
  if (s.issues.length) rows.push(['核价状态','待补资料',...s.issues]);
  rows.push([], ['用纸部位','材料','长 mm','宽 mm','克重','开度','联数 PP','拼数','正数','印刷申放','装订申放','含申放张数','用纸 kg','计价方式','计费量','单价','系数','金额']);
  recipe.papers.forEach((p,i) => {
    const m=p.material, x=s.papers[i];
    rows.push([p.name,m.name,m.length,m.width,m.gsm,p.opening,p.pp,x.nup,x.net,p.printWaste,p.bindWaste,x.sheets,value(x.kg),m.unit,value(x.units),m.price,m.factor,m.price ? x.material : '待核价']);
  });
  rows.push([], ['用纸部位','制版数','制版单价','制版费','机型','上机张数','正色','反色','专色','贴数','印工价','印工系数','印刷费']);
  recipe.papers.forEach((p,i) => {
    const x=s.papers[i];
    rows.push([p.name,p.plateCount,p.platePrice,p.plateCount && !p.platePrice ? '待核价' : x.plate,p.press,x.run,p.front,p.back,p.special,p.impressions,p.pressPrice,p.pressFactor,p.press !== '不印刷' && !p.pressPrice ? '待核价' : x.print]);
  });
  if (recipe.parts.length) {
    rows.push([], ['部件','材质','形状','尺寸','单重 g','每套用量','单价','供应商','金额']);
    recipe.parts.forEach((part,i)=>rows.push([part.name,part.material,part.shape,part.size,part.grams,part.count,part.price,part.vendor,part.price ? s.parts[i] : '待核价']));
  }
  rows.push([], ['工艺名称','分类','方式','计费量','单价','系数','开机费','最低收费','加工商','金额']);
  recipe.operations.forEach((op,i)=>{
    const x=s.operations[i];
    rows.push([op.name,op.group,op.basis,value(x.units),op.price,op.factor,op.setup,op.minimum,op.vendor,op.price ? x.amount : '待核价']);
  });
  rows.push([], ['分类汇总','金额（元）']);
  for (const name of costLabels) rows.push([name,s.costs[name]]);
  rows.push([s.issues.length ? '已计成本小计' : '成本合计',s.cost],['加价率 %',recipe.markup],['税率 %',recipe.tax]);
  if (!s.issues.length) {
    rows.push(['建议含税总额',s.suggested],['本版含税总额',s.total,recipe.override === null ? '按建议价' : '手工改价'],
      ['含税单价',value(s.unitPrice)],['税前差额',s.profit]);
  }
  rows.push(['有效期（天）',recipe.days],['定稿后交期（天）',recipe.leadDays],['交付条件',recipe.terms],['内部依据',recipe.memo]);
  return csv(rows);
}

export function comparisonCSV(q: Inquiry, rows: ComparisonRow[], draft: boolean) {
  const lines = heading(q,draft,'中华印刷 · 多方案试价');
  lines.push(['计算口径','保留工艺与申放，按各档重算印工，手工报出总额不参与比较。'],[],
    ['主纸','印量','正数','用纸 kg','已计成本','建议含税总额','含税单价','核价情况']);
  for (const {paper,quantity,result:s} of rows) {
    lines.push([paper,quantity,s.net,value(s.kg),s.cost,s.issues.length ? '' : s.total,s.issues.length ? '' : value(s.unitPrice),s.issues.join('，') || '可试算']);
  }
  return csv(lines);
}

export function downloadCSV(name: string, csv: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.download = name + '.csv';
  link.click();
  window.setTimeout(()=>URL.revokeObjectURL(link.href), 1000);
}
