import { useMemo, useState, type ReactNode } from 'react';
import { groups, type Operation, type Recipe } from '../quotation/model';
import { newProcess, operation } from '../quotation/recipe';
import { useOffice } from '../quotation/session';
import { money } from '../services/utils';
import type { Estimate } from '../services/pricing';
import type { PrintSpec } from '../types';

const categoryDefinitions = [
  { key: 'binding-material', title: 'D 装订材料与加工', matches: [groups[2]] },
  { key: 'binding', title: 'E 刀模 / 装订加工', matches: [groups[3]] },
  { key: 'handwork', title: 'F 手工费', matches: [groups[4]] },
  { key: 'afterwork', title: 'G 覆膜、烫金、模切等后工艺', matches: [groups[0], groups[1], groups[5]] },
  { key: 'transport', title: 'H 运输', matches: [groups[6]] },
] as const;

type CategoryKey = typeof categoryDefinitions[number]['key'];
type Props = {
  customer: string;
  orderNo: string;
  printNo?: string;
  spec: PrintSpec;
  recipe: Recipe;
  result: Estimate;
  setRecipe: (recipe: Recipe) => void;
};

const amount = (value: number | null | undefined) => money(value ?? 0);
const quantity = (value: number | null | undefined) => (value ?? 0).toLocaleString('zh-CN');

export default function EstimateSheetEditor({ customer, orderNo, printNo, spec, recipe, result, setRecipe }: Props) {
  const { db } = useOffice();
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<CategoryKey>('binding');
  const [selectedProcess, setSelectedProcess] = useState<Record<CategoryKey, string>>({
    'binding-material': '', binding: '', handwork: '', afterwork: '', transport: '',
  });

  const operationResults = useMemo(() => new Map(recipe.operations.map((op, index) => [op.id, result.operations[index]])), [recipe.operations, result.operations]);
  const paperTotal = result.papers.reduce((sum, row) => sum + row.material, 0);
  const plateTotal = result.papers.reduce((sum, row) => sum + row.plate, 0);
  const printTotal = result.papers.reduce((sum, row) => sum + row.print, 0);
  const partTotal = result.parts.reduce((sum, row) => sum + row, 0);
  const operationTotal = result.operations.reduce((sum, row) => sum + row.amount, 0);
  const quoteTotal = recipe.override ?? result.total;
  const profitRate = quoteTotal > 0 ? ((quoteTotal - result.cost) / quoteTotal) * 100 : 0;

  const patchPaper = (index: number, patch: Partial<Recipe['papers'][number]>) => {
    setRecipe({ ...recipe, papers: recipe.papers.map((paper, i) => i === index ? { ...paper, ...patch } : paper) });
  };

  const patchOperation = (id: string, patch: Partial<Operation>) => {
    setRecipe({ ...recipe, operations: recipe.operations.map(op => op.id === id ? { ...op, ...patch, pinned: true } : op) });
  };

  const addCatalogProcess = (category: typeof categoryDefinitions[number]) => {
    const code = selectedProcess[category.key];
    const process = db.processes.find(item => item.enabled && item.code === code);
    if (!process) return;
    setRecipe({ ...recipe, operations: [...recipe.operations, operation({ ...process })] });
    setSelectedProcess(previous => ({ ...previous, [category.key]: '' }));
  };

  const addCustomProcess = () => {
    const name = customName.trim();
    if (!name) return;
    const category = categoryDefinitions.find(item => item.key === customCategory) ?? categoryDefinitions[1];
    const process = { ...newProcess(), name, group: category.matches[0], price: 0, pinned: true };
    setRecipe({ ...recipe, operations: [...recipe.operations, operation(process)] });
    setCustomName('');
  };

  const operationsFor = (category: typeof categoryDefinitions[number]) => recipe.operations.filter(operationItem => (category.matches as readonly string[]).includes(operationItem.group));

  return <section className="estimate-sheet" aria-label="估价单样式核价明细">
    <div className="estimate-sheet-head">
      <div><span className="estimate-sheet-eyebrow">核价员工作表 · 估价单示例样式</span><h2>印刷品估价单</h2></div>
      <div className="estimate-sheet-actions"><span className="estimate-sheet-status">内部核价草稿</span><span className="estimate-sheet-no">{orderNo}</span></div>
    </div>
    <div className="estimate-sheet-meta">
      <label><span>客户名称</span><strong>{customer}</strong></label>
      <label><span>印单号</span><strong>{printNo || '待登记'}</strong></label>
      <label><span>产品名称</span><strong>{spec.product === 'coupon' ? '\u5151\u6362\u5238' : (spec.product ?? '\u5b9a\u5236\u5370\u5237\u54c1')}</strong></label>
      <label><span>报价数量</span><strong>{quantity(spec.quantity)} 份</strong></label>
      <label><span>成品规格</span><strong>{spec.size}</strong></label>
      <label><span>纸张 / 基材</span><strong>{spec.paper}</strong></label>
      <label><span>交付日期</span><strong>按客户需求确认</strong></label>
      <label><span>计价员</span><strong>当前核价员</strong></label>
    </div>

    <div className="estimate-sheet-toolbar">
      <span>可从工艺库下拉添加，也可以新增本单品质 / 工艺</span>
      <div>
        <select value={customCategory} onChange={event => setCustomCategory(event.target.value as CategoryKey)} aria-label="自定义工艺归类">
          {categoryDefinitions.map(category => <option value={category.key} key={category.key}>{category.title}</option>)}
        </select>
        <input value={customName} onChange={event => setCustomName(event.target.value)} placeholder="新增品质 / 工艺名称" aria-label="新增品质或工艺名称" />
        <button type="button" className="estimate-sheet-add" onClick={addCustomProcess}>＋新增工艺</button>
      </div>
    </div>

    <SheetSection title="A 用纸" total={paperTotal}>
      <div className="estimate-table-head"><span>材料 / 品牌</span><span>计价方式</span><span>用量</span><span>单价</span><span>金额</span></div>
      {recipe.papers.map((paper, index) => {
        const row = result.papers[index];
        return <div className="estimate-table-row" key={paper.id}>
          <select value={paper.material.code} onChange={event => { const selected = db.materials.find(item => item.code === event.target.value); if (selected) patchPaper(index, { material: { ...selected, pinned: true } }); }} aria-label="选择材料">
            {db.materials.filter(item => item.enabled).map(item => <option value={item.code} key={item.code}>{item.name}</option>)}
            {!db.materials.some(item => item.code === paper.material.code) && <option value={paper.material.code}>{paper.material.name}</option>}
          </select>
          <span>{paper.material.unit} · {paper.material.gsm}g</span>
          <span>{quantity(row?.units)} {paper.material.unit}</span>
          <input type="number" value={paper.material.price ?? ''} placeholder="待核价" onChange={event => patchPaper(index, { material: { ...paper.material, price: event.target.value === '' ? null : Number(event.target.value), pinned: true } })} aria-label="材料单价" />
          <strong>{amount(row?.material)}</strong>
        </div>;
      })}
    </SheetSection>

    <SheetSection title="B 制版" total={plateTotal}>
      <div className="estimate-table-head"><span>版类别</span><span>版数</span><span>数量</span><span>单价</span><span>金额</span></div>
      {recipe.papers.map((paper, index) => <div className="estimate-table-row" key={`plate-${paper.id}`}><span>CTP 制版 · {paper.name}</span><span>{paper.plateCount} 版</span><span>{paper.plateCount}</span><span>{amount(paper.platePrice)}</span><strong>{amount(result.papers[index]?.plate)}</strong></div>)}
      <div className="estimate-table-note">平面设计 / 排版费用可在“新增工艺”中加入本单核价。</div>
    </SheetSection>

    <SheetSection title="C 印刷机选用" total={printTotal}>
      <div className="estimate-table-head"><span>印刷方式</span><span>印量</span><span>正 / 反 / 专色</span><span>贴数</span><span>金额</span></div>
      {recipe.papers.map((paper, index) => <div className="estimate-table-row" key={`print-${paper.id}`}><span>{paper.press}</span><span>{quantity(paper.run ?? result.papers[index]?.net)} 张</span><span>{paper.front} / {paper.back} / {paper.special}</span><span>{paper.impressions}</span><strong>{amount(result.papers[index]?.print)}</strong></div>)}
    </SheetSection>

    {categoryDefinitions.map(category => <SheetSection key={category.key} title={category.title} total={operationsFor(category).reduce((sum, op) => sum + (operationResults.get(op.id)?.amount ?? 0), 0) + (category.key === 'binding-material' ? partTotal : 0)}>
      <div className="estimate-table-head"><span>品质 / 工艺</span><span>计价方式</span><span>数量</span><span>单价</span><span>金额</span></div>
      {category.key === 'binding-material' && recipe.parts.map((part, index) => <div className="estimate-table-row" key={part.id}><span>{part.name || '装订部件'} · {part.material || '自定义材料'}</span><span>每套</span><span>{quantity(part.count)}</span><input type="number" value={part.price ?? ''} placeholder="待核价" onChange={event => setRecipe({ ...recipe, parts: recipe.parts.map((item, i) => i === index ? { ...item, price: event.target.value === '' ? null : Number(event.target.value) } : item) })} aria-label="部件单价" /><strong>{amount(result.parts[index])}</strong></div>)}
      {operationsFor(category).map(op => <OperationLine key={op.id} operationItem={op} result={operationResults.get(op.id)} processes={db.processes.filter(item => item.enabled && (category.matches as readonly string[]).includes(item.group))} onChange={patch => patchOperation(op.id, patch)} />)}
      <div className="estimate-section-footer"><select value={selectedProcess[category.key]} onChange={event => setSelectedProcess(previous => ({ ...previous, [category.key]: event.target.value }))} aria-label={`${category.title}工艺库`}><option value="">从工艺库添加品质 / 工艺</option>{db.processes.filter(item => item.enabled && (category.matches as readonly string[]).includes(item.group)).map(item => <option key={item.code} value={item.code}>{item.name} · {item.price == null ? '待核价' : money(item.price)}</option>)}</select><button type="button" onClick={() => addCatalogProcess(category)}>添加到本组</button></div>
    </SheetSection>)}

    <div className="estimate-sheet-summary"><div><span>材料小计</span><strong>{amount(paperTotal + partTotal)}</strong></div><div><span>制版小计</span><strong>{amount(plateTotal)}</strong></div><div><span>印刷小计</span><strong>{amount(printTotal)}</strong></div><div><span>装订 / 手工 / 运输</span><strong>{amount(operationTotal)}</strong></div><div><span>可变成本</span><strong>{amount(result.cost)}</strong></div><div><span>折扣</span><strong>¥0.00</strong></div><div className="summary-total"><span>报价总额</span><strong>{amount(quoteTotal)}</strong><small>单价 {amount(result.unitPrice)} / 份 · 利润 / 成本比例 {profitRate.toFixed(1)}%</small></div></div>
  </section>;
}

function SheetSection({ title, total, children }: { title: string; total: number; children: ReactNode }) {
  return <section className="estimate-sheet-section"><div className="estimate-section-title"><strong>{title}</strong><span>小计 <b>{amount(total)}</b></span></div>{children}</section>;
}

function OperationLine({ operationItem, result, processes, onChange }: { operationItem: Operation; result?: Estimate['operations'][number]; processes: Array<{ code: string; name: string; price: number | null }>; onChange: (patch: Partial<Operation>) => void }) {
  return <div className="estimate-table-row"><select value={operationItem.code} onChange={event => { const selected = processes.find(item => item.code === event.target.value); onChange(selected ? { ...selected, count: operationItem.count, id: operationItem.id, pinned: true } : { code: event.target.value }); }} aria-label="选择品质或工艺"><option value="">自定义工艺</option>{processes.map(item => <option value={item.code} key={item.code}>{item.name}</option>)}</select><span>{operationItem.basis}</span><input type="number" min="0" value={operationItem.count} onChange={event => onChange({ count: Number(event.target.value) })} aria-label="工艺数量" /><input type="number" min="0" value={operationItem.price ?? ''} placeholder="待核价" onChange={event => onChange({ price: event.target.value === '' ? null : Number(event.target.value) })} aria-label="工艺单价" /><strong>{operationItem.price == null ? '待核价' : amount(result?.amount)}</strong></div>;
}
