import { Fragment, type ReactNode } from 'react';
import { bases, roles, type Catalog, type Group, type Inquiry, type Operation, type PaperLine, type Process, type Recipe } from '../quotation/model';
import { newMaterial, newPaper, newProcess, operation } from '../quotation/recipe';
import { dimensions, round, type Estimate } from '../services/pricing';
import { fmtDate, money } from '../services/utils';
import { Num, quantityText } from './Fields';
import '../styles/estimate-sheet.css';

type Props = {
  inquiry: Inquiry;
  catalog: Catalog;
  printNo: string;
  recipe: Recipe;
  result: Estimate;
  setRecipe?: (recipe: Recipe) => void;
  setPrintNo?: (value: string) => void;
  onNewMaterial?: () => void;
};

const number = (n: number) => n.toLocaleString('zh-CN', { maximumFractionDigits: 5 });
const positive = (n: number | null) => n !== null && n > 0 && Number.isFinite(n);
const unitPrice = (n: number) => '¥' + n.toFixed(4);
const percent = (n: number, base: number) => base > 0 ? (n / base * 100).toFixed(2) + '%' : '—';
const platePending = (p: PaperLine) => p.plateCount !== 0 && (!positive(p.plateCount) || !positive(p.platePrice));
const printPending = (p: PaperLine) => p.press !== '不印刷' && (!positive(p.pressPrice) || !positive(p.pressFactor));
const operationPending = (op: Operation, units: number) =>
  !positive(op.price) || !positive(op.factor) || !positive(units) || !op.name.trim() || (op.group === '外发' && !op.vendor.trim());

function OperationCostInput({ label, value, step = 'any', onChange }: {
  label: string; value: number; step?: number | 'any'; onChange: (value: number) => void;
}) {
  return <label className="estimate-cost-input">
    <span>{label}</span>
    <input aria-label={label} type="number" min="0" step={step} value={value}
      onChange={event => onChange(Number(event.target.value))}/>
  </label>;
}

// 与台账共用同一组小计。印前、印刷已分别包含用纸产生的版费和印工。
export function estimateSections(recipe: Recipe, result: Estimate) {
  const { costs } = result;
  const pending = new Set(recipe.operations.filter((op, i) => operationPending(op, result.operations[i].units)).map(op => op.group));
  return [
    { code: 'A', title: '纸张', amount: costs.纸张, pending: recipe.papers.some(p => !positive(p.material.price)) },
    { code: 'B', title: '印前', amount: costs.印前, pending: pending.has('印前') || recipe.papers.some(platePending) },
    { code: 'C', title: '印刷', amount: costs.印刷, pending: pending.has('印刷') || recipe.papers.some(printPending) },
    { code: 'D', group: '装订材料', title: '装订材料费', amount: round(costs.部件 + costs.装订材料), pending: pending.has('装订材料') || recipe.parts.some(p => !positive(p.price)) },
    { code: 'E', group: '装订加工', title: '装订加工费', amount: costs.装订加工, pending: pending.has('装订加工') },
    { code: 'F', group: '手工', title: '手工费', amount: costs.手工, pending: pending.has('手工') },
    { code: 'G', group: '外发', title: '外发', amount: costs.外发, pending: pending.has('外发') },
    { code: 'H', group: '运输', title: '运输', amount: costs.运输, pending: pending.has('运输') },
  ] as const;
}

type SectionInfo = ReturnType<typeof estimateSections>[number];
const totalLabels = { A: '纸价', B: '制版费用', C: '印刷费用', D: '装订材料费', E: '装订加工费', F: '手工费', G: '外发费', H: '运输费' };
const Pending = () => <span className="estimate-pending">待核价</span>;

function Section({ info, columns, widths, rows, actions }: {
  info: SectionInfo; columns: string[]; widths: number[]; rows: ReactNode[]; actions: ReactNode;
}) {
  const { code, title, amount, pending } = info;
  return <table className="estimate-sheet-table" aria-label={'(' + code + ') ' + title}>
    <colgroup><col className="estimate-code"/>{widths.map((width, i) => <col key={i} style={{width: width + '%'}}/>)}</colgroup>
    <thead><tr><th>({code})</th>{columns.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={i}>
      {i === 0 && <th className="estimate-title" scope="rowgroup" rowSpan={rows.length}>{title}</th>}
      {row}
    </tr>)}</tbody>
    <tfoot><tr>
      <td colSpan={columns.length - 1}><div className="estimate-section-actions">{actions}</div></td>
      <th colSpan={2}>{totalLabels[code]}合计　{pending ? <Pending/> : money(amount)}</th>
    </tr></tfoot>
  </table>;
}

function Blank({ count = 4 }: { count?: number }) {
  return <>{Array.from({ length: count }, (_, i) => <td key={i}/>)}</>;
}

function SheetHeader({ inquiry, recipe, printNo, setPrintNo }: Props) {
  const { request, offer } = inquiry;
  const [length, width, height] = /直径|[φϕ⌀ø]/i.test(request.spec.size ?? '') ? [] : dimensions(request.spec.size);
  const review = inquiry.events.find(e => e.version === inquiry.version && e.action === '核价确认');
  const binding = recipe.operations.filter(op => op.group === '装订加工' && /装订|骑马钉|胶装|锁线|线装|骑订/.test(op.name));
  return <>
    <div className="estimate-sheet-head">
      <span>{inquiry.id} · V{inquiry.version}</span>
      <h2>报价表</h2>
      <span>报价日期　{offer ? fmtDate(offer.publishedAt) : '未发布'}</span>
    </div>
    <table className="estimate-meta" aria-label="订单信息"><tbody>
      <tr>
        <th colSpan={2}>印单号</th><td colSpan={2}>{setPrintNo
          ? <input aria-label="内部印号（选填）" value={printNo} maxLength={60} placeholder="待登记" onChange={e => setPrintNo(e.target.value)}/>
          : printNo || '待登记'}</td>
        <th colSpan={2}>订单规格</th>
        <td colSpan={6} title={request.spec.size}>{length && width
          ? <>长(L) <b>{length}</b>　宽(W) <b>{width}</b>　高(H) <b>{height ?? '—'}</b> mm</>
          : request.spec.size}</td>
        <th colSpan={2}>计价员</th><td colSpan={2}>{review ? roles[review.role] : '待核价'}</td>
      </tr>
      <tr>
        <th colSpan={2}>订单名称</th><td colSpan={2}>{request.name}</td>
        <th colSpan={2}>订单数量</th><td colSpan={2}><b>{quantityText(request.spec)}</b></td>
        <th colSpan={2}>装订方式</th><td colSpan={2}>{binding.map(op => op.name).join('、') || '—'}</td>
        <th colSpan={2}>客户名称</th><td colSpan={2}>{request.customer}</td>
      </tr>
      <tr><th colSpan={2}>订单PP数/联数</th>
        <td colSpan={14}>{recipe.papers.map(p => p.name + ' · ' + p.pp + ' 联').join('　　　') || '—'}</td>
      </tr>
    </tbody></table>
  </>;
}

function OperationCells({ item, line, choices, edit, remove }: {
  item: Operation; line: Estimate['operations'][number]; choices: Process[];
  edit?: (patch: Partial<Operation>) => void; remove: () => void;
}) {
  const { code, name, basis, price, count, vendor, group } = item;
  const manual = basis === '手填数量' || basis === '每批';
  const extra = [
    item.factor !== 1 ? '系数 ' + item.factor : '',
    item.setup ? '开机 ' + item.setup : '',
    item.minimum ? '保底 ' + item.minimum : '',
  ].filter(Boolean).join(' · ');
  return <>
    <td colSpan={group === '印刷' ? 5 : 1}>
      {edit ? <>
        <div className="estimate-op-name">
          {code ? <select aria-label={'选择品质或工艺 · ' + name} title={name} value={code} onChange={e => {
            const next = choices.find(p => p.code === e.target.value);
            edit(next ?? { ...newProcess(), group, basis: '手填数量' });
          }}>
            <option value={code}>{name}</option>
            {choices.filter(p => p.code !== code).map(p => <option key={p.code} value={p.code}>{p.name}</option>)}
            <option value="">自定义工艺</option>
          </select> : <input value={name} aria-label="自定义工艺名称" maxLength={50} placeholder="品质 / 工艺" onChange={e => edit({ name: e.target.value })}/>}
          <button type="button" className="estimate-remove" aria-label={'移除' + (name || '未命名工艺')} onClick={remove}>×</button>
        </div>
        <select className="estimate-basis" aria-label={'计价方式 · ' + name} value={basis} onChange={e => edit({ basis: e.target.value as Operation['basis'] })}>
          {bases.map(b => <option key={b}>{b}</option>)}
        </select>
        <div className="estimate-operation-costs" title="工艺成本 = max(最低收费，计量 × 单价 × 系数 + 开机费)">
          <OperationCostInput label={'最低收费 · ' + name} value={item.minimum} onChange={minimum => edit({ minimum })}/>
          <OperationCostInput label={'开机费 · ' + name} value={item.setup} onChange={setup => edit({ setup })}/>
          <OperationCostInput label={'计价系数 · ' + name} value={item.factor} step={0.01} onChange={factor => edit({ factor })}/>
        </div>
        {group === '外发' && <input aria-label={'外发加工商 · ' + name} placeholder="填写加工商" value={vendor} maxLength={100}
          aria-invalid={!vendor.trim()} onChange={e => edit({ vendor: e.target.value })}/>}
      </> : <>{name || '未命名'}<small>{basis}{vendor && ' · ' + vendor}</small>
        <small>最低 {money(item.minimum)} · 开机 {money(item.setup)} · 系数 {item.factor}</small>
      </>}
    </td>
    <td>{edit ? <Num label={'工艺单价 · ' + name} nullable value={price} placeholder="待核价" onChange={price => edit({ price })}/>
      : price ?? '—'}</td>
    <td>
      {(!edit || !manual) && number(line.units)}
      {edit && <div className="estimate-count">
        {!manual && <span title="用量倍数">×</span>}
        <Num label={(manual ? '工艺数量' : '用量倍数') + ' · ' + name} value={count} onChange={count => edit({ count })}/>
      </div>}
    </td>
    <td className="estimate-amount">{operationPending(item, line.units) ? <Pending/> : money(line.amount)}
      {extra && <small>{extra}</small>}
    </td>
  </>;
}

const processHeaders = ['工艺', '单价', '数量', '总价'];
const processWidths = [12, 5.5, 6, 8.5];

export default function EstimateSheetEditor(props: Props) {
  const { recipe, result, catalog, setRecipe, inquiry, onNewMaterial } = props;
  const [paper, plate, print, ...after] = estimateSections(recipe, result);
  const papers = recipe.papers.map((item, index) => ({ item, line: result.papers[index], index }));
  const materials = catalog.materials.filter(m => m.enabled);
  const changePaper = (index: number, patch: Partial<PaperLine>) => setRecipe?.({
    ...recipe, papers: recipe.papers.map((p, i) => i === index ? { ...p, ...patch } : p),
  });
  const operationRows = (group: Group) => {
    const choices = catalog.processes.filter(p => p.enabled && p.group === group);
    const add = (p: Process) => setRecipe?.({ ...recipe, operations: [...recipe.operations, operation(p)] });
    const actions = setRecipe && <>
      {choices.length > 0 && <select value="" aria-label={group + '工艺库'} onChange={e => {
        const selected = choices.find(p => p.code === e.target.value);
        if (selected) add(selected);
      }}>
        <option value="" disabled>＋ 从工艺库添加</option>
        {choices.map(p => <option key={p.code} value={p.code}>{p.name} · {p.price ?? '待核价'} / {p.basis}</option>)}
      </select>}
      <button type="button" aria-label={'新增' + group + '工艺成本'} onClick={() =>
        add({ ...newProcess(), group, basis: '手填数量', pinned: true })}>＋ 新增工艺成本</button>
    </>;
    const cells = recipe.operations.flatMap((op, index) => op.group === group
      ? [<OperationCells key={op.id} item={op} line={result.operations[index]} choices={choices}
        edit={setRecipe && (patch => setRecipe({ ...recipe, operations: recipe.operations.map(item =>
          item.id === op.id ? { ...item, ...patch, pinned: true } : item) }))}
        remove={() => setRecipe?.({ ...recipe, operations: recipe.operations.filter(item => item.id !== op.id) })}/>]
      : []);
    return { actions, cells };
  };

  const paperRows = papers.map(({ item: p, index, line }) => {
    const m = p.material;
    const set = (patch: Partial<PaperLine>) => changePaper(index, patch);
    return <Fragment key={p.id}>
      <td>{m.unit}</td>
      <td>{setRecipe ? <><Num label={'拼数 · ' + p.name} min={1} step={1} value={line.nup} onChange={nup => set({ auto: false, nup })}/>
        <button type="button" className="estimate-auto" aria-pressed={p.auto} title="切换自动拼数"
          onClick={() => set({ auto: !p.auto, nup: line.nup })}>{p.auto ? '自动' : '手动'}</button></> : line.nup}</td>
      <td>{setRecipe ? <select aria-label={'选择材料 · ' + p.name} title={m.name} value={m.code} onChange={e => {
        const material = materials.find(item => item.code === e.target.value);
        if (material) set({ material: { ...material, pinned: true } });
      }}>
        <option value={m.code}>{m.name || '待选材料'}</option>
        {materials.filter(item => item.code !== m.code).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
      </select> : m.name}
        <small>{p.name} {setRecipe && <button type="button" className="estimate-remove" aria-label={'移除用纸 · ' + p.name}
          onClick={() => setRecipe({ ...recipe, papers: recipe.papers.filter(item => item.id !== p.id) })}>×</button>}</small>
      </td>
      <td>{m.length} × {m.width}</td><td>{m.gsm}g</td><td>{number(line.net)}</td>
      <td>{setRecipe ? <Num label={'印刷申放 · ' + p.name} value={p.printWaste} step={1} onChange={printWaste => set({ printWaste })}/> : p.printWaste}</td>
      <td>{setRecipe ? <Num label={'装订申放 · ' + p.name} value={p.bindWaste} step={1} onChange={bindWaste => set({ bindWaste })}/> : p.bindWaste}</td>
      <td>{p.plateCount}</td>
      <td>{setRecipe ? <Num label={'上机开度 · ' + p.name} value={p.opening} step={1} min={1} max={32} onChange={opening => set({ opening })}/> : p.opening}</td>
      <td>{line.kg.toFixed(3)}{m.unit !== '公斤' && <small>{number(line.units)} {m.unit === '面积' ? 'm²' : '张'}</small>}</td>
      <td>{setRecipe ? <Num label={m.unit + '采购价 · ' + p.name} nullable value={m.price} placeholder="待核价"
        onChange={price => set({ material: { ...m, price, pinned: true } })}/> : m.price ?? '—'}
        {m.factor !== 1 && <small title="采购价 × 安全系数">× {m.factor}{m.price ? ' = ' + number(m.factor * m.price) : ''}</small>}</td>
      <td className="estimate-amount">{positive(m.price) ? money(line.material) : <Pending/>}</td>
    </Fragment>;
  });

  const prepress = operationRows('印前');
  const plateRows = Array.from({ length: Math.max(1, papers.length, prepress.cells.length) }, (_, i) => {
    const p = papers[i]?.item;
    return <Fragment key={i}>
      {p ? <>
        <td>{p.name}</td>
        <td>{setRecipe ? <Num label={'每版单价 · ' + p.name} nullable value={p.platePrice} placeholder="待核价"
          onChange={platePrice => changePaper(i, { platePrice })}/> : p.platePrice ?? '—'}</td>
        <td>{setRecipe ? <Num label={'用版数 · ' + p.name} step={1} value={p.plateCount}
          onChange={plateCount => changePaper(i, { plateCount })}/> : p.plateCount}</td>
        <td className="estimate-amount">{platePending(p) ? <Pending/> : money(papers[i].line.plate)}</td>
      </> : <Blank/>}
      {prepress.cells[i] ?? <Blank/>}
    </Fragment>;
  });

  const pressOps = operationRows('印刷');
  const normal = papers.filter(({ item }) => item.press !== '数码印刷');
  const digital = papers.filter(({ item }) => item.press === '数码印刷');
  const impressionCells = ({ item: p, line, index }: typeof papers[number], isDigital: boolean) => {
    const set = (patch: Partial<PaperLine>) => changePaper(index, patch);
    const edit = setRecipe && p.press !== '不印刷';
    return <>
      {!isDigital && <td>{p.press}</td>}
      <td>{p.name}</td>
      <td>{edit ? <Num label={'印刷数量 · ' + p.name} nullable value={p.run} placeholder={String(line.net)} step={1} min={1}
        onChange={run => set({ run })}/> : p.press === '不印刷' ? '—' : number(line.run)}</td>
      {!isDigital && <>
        <td>{p.front} / {p.back}</td><td>{p.special}</td>
        <td>{edit ? <Num label={'贴数 · ' + p.name} step={1} min={1} value={p.impressions} onChange={impressions => set({ impressions })}/> : p.impressions}</td>
      </>}
      <td>{edit ? <Num label={'千张工价 · ' + p.name} nullable value={p.pressPrice} placeholder="待核价"
        onChange={pressPrice => set({ pressPrice })}/> : p.pressPrice ?? '—'}
        {p.pressFactor !== 1 && <small>× {p.pressFactor}</small>}</td>
      <td className="estimate-amount">{printPending(p) ? <Pending/> : money(line.print)}</td>
    </>;
  };
  const printRows = Array.from({ length: Math.max(1, normal.length, digital.length) }, (_, i) => <Fragment key={i}>
    {normal[i] ? impressionCells(normal[i], false) : <Blank count={8}/>}
    {digital[i] ? impressionCells(digital[i], true) : <Blank/>}
  </Fragment>);
  if (pressOps.cells.length) {
    printRows.push(<Fragment key="op-header">
      <th colSpan={5}>印刷工艺</th><th>单价</th><th>数量</th><th>总价</th><Blank/>
    </Fragment>);
    pressOps.cells.forEach(cell => printRows.push(<Fragment key={cell.key}>{cell}<Blank/></Fragment>));
  }

  const partCells = recipe.parts.map((part, index) => <Fragment key={part.id}>
    <td>{part.name}<small>{part.material}</small></td>
    <td>{setRecipe ? <Num nullable label={'部件单价 · ' + part.name} value={part.price} placeholder="待核价" onChange={price =>
      setRecipe({ ...recipe, parts: recipe.parts.map((p, i) => i === index ? { ...p, price } : p) })}/> : part.price ?? '—'}</td>
    <td>{number(part.count * (inquiry.request.spec.quantity ?? 0))}<small>每套 {part.count}</small></td>
    <td className="estimate-amount">{positive(part.price) ? money(result.parts[index]) : <Pending/>}</td>
  </Fragment>);

  const priceUnit = papers.every(({ item }) => item.material.unit === '公斤') ? '公斤价' : '采购单价';
  const source = [...new Set(papers.map(({ item }) => item.material.source))].join('、');
  return <section className="estimate-sheet" aria-label="内部估价单">
    <div className="estimate-sheet-note">
      <span>{setRecipe ? '浅绿色单元格可编辑，工艺成本 = max(最低收费，计量 × 单价 × 系数 + 开机费)。' : '当前版本只读'}</span>
      <span>金额单位　元</span>
    </div>
    <div className="estimate-sheet-scroll" role="region" aria-label="报价表明细，可横向滚动" tabIndex={0}>
      <div className="estimate-sheet-paper">
        <SheetHeader {...props}/>
        <Section info={paper}
          columns={['计价', '拼数', '品牌名称', '用纸规格', '克重', '正数', '印刷申放', '装订申放', '用版数（颜色）', '上机开度', '公斤数', priceUnit, '总价']}
          widths={[5, 5, 14, 9.5, 5, 7, 6, 6, 7, 6, 8, 8, 9.5]}
          rows={paperRows.length ? paperRows : [<td colSpan={13}>未使用纸张</td>]}
          actions={<>
            {setRecipe && <button type="button" onClick={() => setRecipe({ ...recipe, papers: [...recipe.papers,
              { ...newPaper(materials[0] ?? newMaterial()), name: '用纸 ' + (papers.length + 1) }] })}>＋ 增加用纸</button>}
            {setRecipe && onNewMaterial && <button type="button" onClick={onNewMaterial}>＋ 新增材料并计入本单</button>}
            <span>纸张来源备注　{source || '—'}</span>
          </>}/>
        <Section info={plate} columns={['CTP制版', '单价', '数量', '总价', '平面设计/排版', '单价', '数量', '总价']}
          widths={[17, 10, 9, 12, 17, 10, 9, 12]} rows={plateRows} actions={prepress.actions}/>
        <Section info={print} columns={['印刷机选用', '类别', '数量', '正反正常色', '正反专色', '贴数', '单价', '总价', '数码印刷', '数量', '单价', '总价']}
          widths={[10, 11, 7, 7, 6, 5, 7, 10, 10, 7, 7, 9]}
          rows={printRows} actions={<>{pressOps.actions}<span>机型按千张计价，数量留空跟随正数。</span></>}/>
        {after.map(section => {
          const { actions, cells } = operationRows(section.group);
          const all = section.code === 'D' ? [...partCells, ...cells] : cells;
          return <Section key={section.code} info={section} rows={threeAcross(all)}
            columns={[...processHeaders, ...processHeaders, ...processHeaders]}
            widths={[...processWidths, ...processWidths, ...processWidths]} actions={actions}/>;
        })}
        <SheetSummary result={result} quantity={inquiry.request.spec.quantity ?? 0}/>
        <div className="estimate-signatures">{['营业代表', '核价人', '营业经理', '总经理'].map(role => <span key={role}>{role}</span>)}</div>
      </div>
    </div>
    <p className="estimate-footnote">金额按当前明细试算，请复核纸价与装订材料费。实报含税，税前差额见核价汇总。</p>
  </section>;
}

function threeAcross(cells: ReactNode[]) {
  return Array.from({ length: Math.max(1, Math.ceil(cells.length / 3)) }, (_, i) => <Fragment key={i}>
    {[0, 1, 2].map(n => <Fragment key={n}>{cells[i * 3 + n] ?? <Blank/>}</Fragment>)}
  </Fragment>);
}

function SheetSummary({ result, quantity }: { result: Estimate; quantity: number }) {
  // 原表第 64–67 行。总价是 A–H 成本，实报出总额才是含税报出价。
  const { costs, cost, total } = result;
  const supplies = round(costs.纸张 + costs.部件 + costs.装订材料);
  const plates = round(result.papers.reduce((sum, p) => sum + p.plate, 0));
  const binding = round(costs.装订加工 + costs.手工 + costs.外发);
  const material = round(supplies + plates);
  const variable = round(costs.印前 - plates + costs.印刷 + costs.装订加工 + costs.手工);
  const each = (amount: number) => quantity > 0 ? unitPrice(amount / quantity) : '—';
  const ratios = [supplies, plates, costs.印刷, binding, costs.运输].map(value => percent(value, cost));
  const rows = [
    [['纸张及辅料单价', '制版费', '印刷单价', '装订单价', '运输', '总价'],
      [each(supplies), money(plates), each(costs.印刷), each(binding), each(costs.运输), money(cost)]],
    [['纸张辅料占总价', '版占总价', '印刷占总价', '装订占总价', '运输占总价', '单价'], [...ratios, each(cost)]],
    [['材料成本总额', '可变成本总额', '可变成本折扣', '折扣金额', '可变成本折后总额', '实际报出单价'],
      [money(material), money(variable), '未设置', '—', money(variable), each(total)]],
    [['利率', '比正常工价盈亏金额', '折后总额', '折扣单价', '可变成本比例', '实报出总额'],
      [percent(total - cost, total), money(total - cost), money(total), each(total), percent(total - cost, variable), money(total)]],
  ];
  return <table className="estimate-summary-table" aria-label="报价汇总">
    <caption>
      <span>增值率　{result.issues.length ? '—' : percent(total - material - costs.外发 - costs.运输, total)}</span>
      <span>总价为 A–H 成本合计，实报出总额含税。</span>
    </caption>
    <tbody>
    {rows.map(([labels, values]) => <tr key={labels[0]}>
      {labels.map((label, i) => <Fragment key={label}>
        <th>{label}</th><td>{result.issues.length ? (i === 5 ? <Pending/> : '—') : values[i]}</td>
      </Fragment>)}
    </tr>)}
  </tbody></table>;
}
