import { useMemo, useState, type ReactNode } from 'react';
import { groups, type Operation, type Process, type Recipe } from '../quotation/model';
import { newProcess, operation } from '../quotation/recipe';
import { useOffice } from '../quotation/session';
import { money } from '../services/utils';
import type { Estimate } from '../services/pricing';
import type { PrintSpec } from '../types';

/** 估价单示例中的 A-H 顺序需要保持稳定，核价员会按这张表逐项核对。 */
const categoryDefinitions = [
  { key: 'binding-material', title: 'D 装订材料费', group: groups[2] },
  { key: 'binding', title: 'E 装订加工费', group: groups[3] },
  { key: 'handwork', title: 'F 手工费', group: groups[4] },
  { key: 'outsourcing', title: 'G 外发', group: groups[5] },
  { key: 'transport', title: 'H 运输', group: groups[6] },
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
const dimension = (value: number | undefined) => value ? value.toLocaleString('zh-CN') : '—';

export default function EstimateSheetEditor({ customer, orderNo, printNo, spec, recipe, result, setRecipe }: Props) {
  const { db } = useOffice();
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<CategoryKey>('binding');
  const [selectedProcess, setSelectedProcess] = useState<Record<CategoryKey, string>>({
    'binding-material': '', binding: '', handwork: '', outsourcing: '', transport: '',
  });

  const operationResults = useMemo(() => new Map(recipe.operations.map((op, index) => [op.id, result.operations[index]])), [recipe.operations, result.operations]);
  const paperTotal = result.papers.reduce((sum, row) => sum + row.material, 0);
  const plateTotal = result.papers.reduce((sum, row) => sum + row.plate, 0);
  const printTotal = result.papers.reduce((sum, row) => sum + row.print, 0);
  const prepressTotal = plateTotal + result.costs[groups[0]];
  const quoteTotal = recipe.override ?? result.total;
  const profitRate = quoteTotal > 0 ? ((quoteTotal - result.cost) / quoteTotal) * 100 : 0;
  const paperCost = result.costs['纸张'];
  const partCost = result.costs['部件'];
  const transportCost = result.costs[groups[6]];
  const bindingCost = result.costs[groups[2]] + result.costs[groups[3]] + result.costs[groups[4]] + result.costs[groups[5]];

  const patchPaper = (index: number, patch: Partial<Recipe['papers'][number]>) => {
    setRecipe({ ...recipe, papers: recipe.papers.map((paper, i) => i === index ? { ...paper, ...patch } : paper) });
  };
  const patchOperation = (id: string, patch: Partial<Operation>) => {
    setRecipe({ ...recipe, operations: recipe.operations.map(op => op.id === id ? { ...op, ...patch, pinned: true } : op) });
  };
  const operationsFor = (category: typeof categoryDefinitions[number]) => recipe.operations.filter(item => item.group === category.group);
  const processesFor = (category: typeof categoryDefinitions[number]) => db.processes.filter(item => item.enabled && item.group === category.group);
  const addCatalogProcess = (category: typeof categoryDefinitions[number]) => {
    const process = db.processes.find(item => item.enabled && item.code === selectedProcess[category.key]);
    if (!process) return;
    setRecipe({ ...recipe, operations: [...recipe.operations, operation({ ...process })] });
    setSelectedProcess(previous => ({ ...previous, [category.key]: '' }));
  };
  const addCustomProcess = () => {
    const name = customName.trim();
    if (!name) return;
    const category = categoryDefinitions.find(item => item.key === customCategory) ?? categoryDefinitions[1];
    const process = { ...newProcess(), name, group: category.group, price: 0, pinned: true };
    setRecipe({ ...recipe, operations: [...recipe.operations, operation(process)] });
    setCustomName('');
  };

  return <section className="estimate-sheet" aria-label="估价单样式核价明细">
    <div className="estimate-sheet-head">
      <div><span className="estimate-sheet-eyebrow">核价员工作表 · 对照估价单示例</span><h2>报价表</h2></div>
      <div className="estimate-sheet-actions"><span className="estimate-sheet-status">内部核价草稿</span><span className="estimate-sheet-no">报价日期 {new Date().toLocaleDateString('zh-CN')}</span></div>
    </div>
    <div className="estimate-sheet-meta quote-meta-grid">
      <label><span>印单号</span><strong>{printNo || orderNo || '待登记'}</strong></label><label><span>订单名称</span><strong>{spec.product === 'coupon' ? '兑换券' : (spec.product ?? '定制印刷品')}</strong></label><label><span>客户名称</span><strong>{customer || '待填写'}</strong></label><label><span>计价员</span><strong>当前核价员</strong></label>
      <label><span>订单规格</span><strong>{spec.size || '待确认'}</strong></label><label><span>订单数量</span><strong>{quantity(spec.quantity)} 份</strong></label><label><span>装订方式</span><strong>{recipe.shape || '待确认'}</strong></label><label><span>订单 PP 数 / 联数</span><strong>{recipe.papers.map(paper => `${paper.name || '纸张'} ${paper.pp || '—'}PP`).join(' · ') || '待填写'}</strong></label>
    </div>
    <div className="estimate-sheet-toolbar"><span>可直接在估价单表格内修改单价、数量，也可从工艺库下拉添加品质 / 工艺。</span><div><select value={customCategory} onChange={event => setCustomCategory(event.target.value as CategoryKey)} aria-label="自定义工艺归类">{categoryDefinitions.map(category => <option value={category.key} key={category.key}>{category.title}</option>)}</select><input value={customName} onChange={event => setCustomName(event.target.value)} placeholder="新增品质 / 工艺名称" aria-label="新增品质或工艺名称" /><button type="button" className="estimate-sheet-add" onClick={addCustomProcess}>＋新增工艺</button></div></div>

    <SheetSection title="A 纸张" total={paperTotal} className="estimate-paper-section"><div className="estimate-sheet-scroll"><table className="estimate-sheet-table estimate-paper-grid"><thead><tr><th>拼数</th><th>品牌名称</th><th>用纸规格</th><th>克重</th><th>正数</th><th>印刷申放</th><th>装订申放</th><th>用版数（颜色）</th><th>上机开度</th><th>公斤数</th><th>公斤价</th><th>总价</th></tr></thead><tbody>{recipe.papers.map((paper, index) => { const row = result.papers[index]; return <tr key={paper.id}><td>{row?.nup ?? paper.nup ?? '—'}</td><td><select value={paper.material.code} onChange={event => { const selected = db.materials.find(item => item.code === event.target.value); if (selected) patchPaper(index, { material: { ...selected, pinned: true } }); }} aria-label="选择材料">{db.materials.filter(item => item.enabled).map(item => <option value={item.code} key={item.code}>{item.name}</option>)}{!db.materials.some(item => item.code === paper.material.code) && <option value={paper.material.code}>{paper.material.name}</option>}</select></td><td>{dimension(paper.material.length)} × {dimension(paper.material.width)}</td><td>{paper.material.gsm}g</td><td>{quantity(row?.net)}</td><td>{paper.printWaste || 0}</td><td>{paper.bindWaste || 0}</td><td>{paper.plateCount}（{paper.front}/{paper.back}/{paper.special}）</td><td>{paper.opening || '—'}</td><td>{row?.kg?.toFixed(2) ?? '—'}</td><td><input type="number" value={paper.material.price ?? ''} placeholder="待核价" onChange={event => patchPaper(index, { material: { ...paper.material, price: event.target.value === '' ? null : Number(event.target.value), pinned: true } })} aria-label="公斤价" /></td><td className="money-cell">{amount(row?.material)}</td></tr>; })}</tbody><tfoot><tr><th colSpan={11}>纸价合计</th><th className="money-cell">{amount(paperTotal)}</th></tr></tfoot></table></div></SheetSection>

    <SheetSection title="B 印前" total={prepressTotal}><div className="estimate-sheet-scroll"><table className="estimate-sheet-table estimate-four-grid"><thead><tr><th>CTP制版</th><th>单价</th><th>数量</th><th>总价</th><th>平面设计 / 排版</th><th>单价</th><th>数量</th><th>总价</th></tr></thead><tbody>{recipe.papers.map((paper, index) => <tr key={`plate-${paper.id}`}><td>CTP制版 · {paper.name || `纸张${index + 1}`}</td><td>{amount(paper.platePrice)}</td><td>{paper.plateCount}</td><td className="money-cell">{amount(result.papers[index]?.plate)}</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>)}{recipe.operations.filter(item => item.group === groups[0]).map(item => <tr key={`prepress-${item.id}`}><td>—</td><td>—</td><td>—</td><td>—</td><td>{item.name}</td><td>{amount(item.price)}</td><td>{item.count}</td><td className="money-cell">{amount(operationResults.get(item.id)?.amount)}</td></tr>)}</tbody><tfoot><tr><th colSpan={7}>制版费合计</th><th className="money-cell">{amount(prepressTotal)}</th></tr></tfoot></table></div></SheetSection>

    <SheetSection title="C 印刷" total={printTotal}><div className="estimate-sheet-scroll"><table className="estimate-sheet-table estimate-print-grid"><thead><tr><th>印刷机选用</th><th>类别</th><th>数量</th><th>正反正常色</th><th>正反专色</th><th>贴数</th><th>单价</th><th>总价</th><th>数码印刷</th><th>数量</th><th>单价</th><th>总价</th></tr></thead><tbody>{recipe.papers.map((paper, index) => <tr key={`print-${paper.id}`}><td>{paper.press}</td><td>{paper.name || '常规印刷'}</td><td>{quantity(paper.run ?? result.papers[index]?.net)}</td><td>{paper.front} / {paper.back}</td><td>{paper.special}</td><td>{paper.impressions}</td><td>{amount(paper.pressPrice)}</td><td className="money-cell">{amount(result.papers[index]?.print)}</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>)}</tbody><tfoot><tr><th colSpan={11}>印刷费合计</th><th className="money-cell">{amount(printTotal)}</th></tr></tfoot></table></div></SheetSection>

    {categoryDefinitions.map(category => <ProcessSection key={category.key} category={category} recipe={recipe} result={result} operationResults={operationResults} operations={operationsFor(category)} processes={processesFor(category)} selected={selectedProcess[category.key]} onSelect={value => setSelectedProcess(previous => ({ ...previous, [category.key]: value }))} onAdd={() => addCatalogProcess(category)} onChange={patchOperation} setRecipe={setRecipe} />)}

    <div className="estimate-sheet-summary quote-sheet-summary"><div className="summary-label">纸张及辅料单价<strong>{amount(paperCost + partCost)}</strong><small>纸张 {amount(paperCost)} · 辅料 {amount(partCost)}</small></div><div className="summary-label">制版费<strong>{amount(prepressTotal)}</strong></div><div className="summary-label">印刷单价<strong>{amount(printTotal)}</strong></div><div className="summary-label">装订单价<strong>{amount(bindingCost)}</strong></div><div className="summary-label">运输<strong>{amount(transportCost)}</strong></div><div className="summary-label">总价<strong>{amount(quoteTotal)}</strong></div><div className="summary-metrics"><span>纸张辅料占总价 {quoteTotal ? ((paperCost + partCost) / quoteTotal * 100).toFixed(1) : '0.0'}%</span><span>版占总价 {quoteTotal ? (prepressTotal / quoteTotal * 100).toFixed(1) : '0.0'}%</span><span>印刷占总价 {quoteTotal ? (printTotal / quoteTotal * 100).toFixed(1) : '0.0'}%</span><span>装订占总价 {quoteTotal ? (bindingCost / quoteTotal * 100).toFixed(1) : '0.0'}%</span><span>运输占总价 {quoteTotal ? (transportCost / quoteTotal * 100).toFixed(1) : '0.0'}%</span><span>单价 {amount(result.unitPrice)}</span></div><div className="summary-cost-lines"><span>材料成本总额 <b>{amount(paperCost + partCost)}</b></span><span>可变成本总额 <b>{amount(result.cost)}</b></span><span>可变成本折扣 <b>0.00%</b></span><span>折扣金额 <b>¥0.00</b></span><span>可变成本折后总额 <b>{amount(result.cost)}</b></span><span>实际报出单价 <b>{amount(result.unitPrice)}</b></span></div><div className="summary-final"><span>利率 {profitRate.toFixed(1)}%</span><span>比正常工价盈亏金额 {amount(result.profit)}</span><span>折后总额 {amount(quoteTotal)}</span><span>折扣单价 {amount(result.unitPrice)}</span><span>可变成本比例 {quoteTotal ? (result.cost / quoteTotal * 100).toFixed(1) : '0.0'}%</span><strong>实报出总额 {amount(quoteTotal)}</strong></div></div>
    <div className="estimate-sheet-footer-sign"><span>营业代表：________________</span><span>核价人：________________</span><span>营业经理：________________</span><span>总经理：________________</span></div><div className="estimate-sheet-warning">示例表中存在 #NAME? / #REF! 公式异常，此处按当前系统试算结果展示，提交前请人工复核。</div>
  </section>;
}

function SheetSection({ title, total, className = '', children }: { title: string; total: number; className?: string; children: ReactNode }) { return <section className={`estimate-sheet-section ${className}`}><div className="estimate-section-title"><strong>{title}</strong><span>小计 <b>{amount(total)}</b></span></div>{children}</section>; }

function ProcessSection({ category, recipe, result, operationResults, operations, processes, selected, onSelect, onAdd, onChange, setRecipe }: { category: typeof categoryDefinitions[number]; recipe: Recipe; result: Estimate; operationResults: Map<string, Estimate['operations'][number] | undefined>; operations: Operation[]; processes: Process[]; selected: string; onSelect: (value: string) => void; onAdd: () => void; onChange: (id: string, patch: Partial<Operation>) => void; setRecipe: (recipe: Recipe) => void; }) {
  const partRows = category.key === 'binding-material' ? recipe.parts : [];
  const total = partRows.reduce((sum, _part, index) => sum + (result.parts[index] ?? 0), 0) + operations.reduce((sum, op) => sum + (operationResults.get(op.id)?.amount ?? 0), 0);
  return <SheetSection title={category.title} total={total}><div className="estimate-sheet-scroll"><table className="estimate-sheet-table estimate-four-grid"><thead><tr><th>工艺</th><th>单价</th><th>数量</th><th>总价</th></tr></thead><tbody>{partRows.map((part, index) => <tr key={part.id}><td>{part.name || '装订部件'} · {part.material || '自定义材料'}</td><td><input type="number" value={part.price ?? ''} placeholder="待核价" onChange={event => setRecipe({ ...recipe, parts: recipe.parts.map((item, i) => i === index ? { ...item, price: event.target.value === '' ? null : Number(event.target.value) } : item) })} aria-label="材料单价" /></td><td>{quantity(part.count)}</td><td className="money-cell">{amount(result.parts[index])}</td></tr>)}{!partRows.length && !operations.length && <tr><td colSpan={4} className="estimate-empty-row">暂无明细，使用下方选择器添加</td></tr>}{operations.map(op => <OperationRow key={op.id} operationItem={op} result={operationResults.get(op.id)} processes={processes} onChange={patch => onChange(op.id, patch)} />)}</tbody></table></div><div className="estimate-section-footer"><select value={selected} onChange={event => onSelect(event.target.value)} aria-label={`${category.title}工艺库`}><option value="">从工艺库添加品质 / 工艺</option>{processes.map(item => <option key={item.code} value={item.code}>{item.name} · {item.price == null ? '待核价' : money(item.price)}</option>)}</select><button type="button" onClick={onAdd}>添加到本组</button></div></SheetSection>;
}

function OperationRow({ operationItem, result, processes, onChange }: { operationItem: Operation; result?: Estimate['operations'][number]; processes: Process[]; onChange: (patch: Partial<Operation>) => void; }) { return <tr><td><select value={operationItem.code} onChange={event => { const selected = processes.find(item => item.code === event.target.value); onChange(selected ? { ...selected, count: operationItem.count, id: operationItem.id, pinned: true } : { code: event.target.value }); }} aria-label="选择品质或工艺"><option value="">自定义工艺</option>{processes.map(item => <option value={item.code} key={item.code}>{item.name}</option>)}</select></td><td><input type="number" min="0" value={operationItem.price ?? ''} placeholder="待核价" onChange={event => onChange({ price: event.target.value === '' ? null : Number(event.target.value) })} aria-label="工艺单价" /></td><td><input type="number" min="0" value={operationItem.count} onChange={event => onChange({ count: Number(event.target.value) })} aria-label="工艺数量" /><small className="basis-note">{operationItem.basis}</small></td><td className="money-cell">{operationItem.price == null ? '待核价' : amount(result?.amount)}</td></tr>; }