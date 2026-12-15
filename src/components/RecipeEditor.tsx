import { useState, type ReactNode } from 'react';
import { bases, groups, paperUnits, presses, shapes, type Operation, type PaperLine, type Part, type Recipe } from '../quotation/model';
import { newPaper, newMaterial, newPart, newProcess, operation } from '../quotation/recipe';
import { useOffice } from '../quotation/session';
import { money } from '../services/utils';
import type { Estimate } from '../services/pricing';
import { Field, Input, Num, Select } from './Fields';
import Icon from './Icon';
import Imposition from './Imposition';

type LineResult = Estimate['papers'][number];
const fmt = (n: number, digits = 3) => n.toLocaleString('zh-CN',{maximumFractionDigits:digits});
function EditBlock({ title, total, children, open = false, note, warn = false }: {
  title: string; total?: number; children: ReactNode; open?: boolean; note?: string; warn?: boolean;
}) {
  return <details className="edit-block" open={open}>
    <summary><Icon name="down" size={17}/><strong>{title}</strong>{note && <span className={warn ? 'danger-text' : 'muted'}>{note}</span>}
      {total !== undefined && <b>{money(total)}</b>}</summary>
    <div className="block-body">{children}</div>
  </details>;
}

function PaperEditor({ line, result, onChange, remove }: {
  line: PaperLine; result: LineResult; onChange: (p:PaperLine) => void; remove: () => void;
}) {
  const { db } = useOffice();
  const m = line.material;
  const set = (patch: Partial<PaperLine>) => onChange({...line, ...patch});
  const patchMat = (patch: Partial<typeof m>) => set({material:{...m,...patch,pinned:true}});
  const { layout, net, sheets, nup, kg, units, material, print, plate } = result;
  const unit = m.unit === '面积' ? 'm²' : m.unit === '单张' ? '张' : 'kg';
  const [tab, setTab] = useState('拼版用纸');
  return <div className="paper-editor">
    <div className="form-grid paper-start">
      <Input label="用纸部位" value={line.name} onChange={name=>set({name})}/>
      <Field label="选用材料">
        <select aria-label="选用材料" value={m.code} onChange={e => {
          const mat = db.materials.find(item => item.code === e.target.value);
          set({ material: mat ? {...mat} : newMaterial() });
          if (!mat) setTab('纸价参数');
        }}>
          <option value="">手填材料</option>
          {!db.materials.some(x => x.enabled && x.code === m.code) && m.code && <option value={m.code}>{m.name}（历史）</option>}
          {db.materials.filter(x => x.enabled).map(item => <option value={item.code} key={item.code}>{item.name}</option>)}
        </select>
      </Field>
      <Num label="上机开度" min={1} max={32} step={1} value={line.opening} onChange={opening => set({opening})}/>
      <Num label="联数 / PP" min={1} step={1} value={line.pp} onChange={pp => set({pp})}/>
    </div>
    <div className="paper-tabs">
      <div className="segmented">{['拼版用纸','纸价参数','印前印刷'].map(name =>
        <button key={name} type="button" aria-pressed={tab===name} onClick={() => setTab(name)}>{name}</button>)}</div>
      <button className="danger-link" onClick={remove}>移除用纸</button>
    </div>
    {tab === '拼版用纸' && <>
      <div className="layout-controls">
        <Imposition paper={line} result={result}/>
        <div className="stack tight">
          <div className="form-grid three">
            <Num label="拼数" value={line.auto ? nup : line.nup} disabled={line.auto} step={1} min={1} onChange={nup => set({ nup })}/>
            <Num label="印刷申放" value={line.printWaste} step={1} onChange={printWaste => set({printWaste})}/>
            <Num label="装订申放" value={line.bindWaste} step={1} onChange={bindWaste => set({bindWaste})}/>
          </div>
          <div className="line-head compact">
            <label className="switch-row"><input type="checkbox" checked={line.auto} onChange={e => set({ auto:e.target.checked, nup:line.auto ? Math.max(1,nup) : line.nup })}/>自动拼数</label>
            <span className="muted">网格最多 {fmt(layout.max)} 拼</span>
          </div>
          <div className="stat-strip">
            <div>正数<b>{fmt(net)} 张</b></div>
            <div>含申放<b>{fmt(sheets)} 张</b></div>
            <div>耗纸重量<b>{fmt(kg)} kg</b></div>
          </div>
        </div>
      </div>
      <details className="sub-editor"><summary>展开 {fmt(layout.w)} × {fmt(layout.h)} mm　·　出血 {line.bleed} mm　·　咬口 {line.gripper} mm</summary>
        <div className="form-grid four">
          <Num label="展开宽 mm" nullable value={line.flatWidth} placeholder="随成品估算" onChange={flatWidth => set({flatWidth})}/>
          <Num label="展开高 mm" nullable value={line.flatHeight} placeholder="随成品估算" onChange={flatHeight => set({flatHeight})}/>
          <Num label="单边出血 mm" value={line.bleed} onChange={bleed => set({bleed})}/>
          <Num label="咬口 mm" value={line.gripper} onChange={gripper => set({gripper})}/>
        </div>
        <p className="fine-print">展开宽和高须同时填写，留空时按成品规格估算。示意图仅按矩形横排或竖排，异形套拼、纸纹和刀版仍需核对。</p>
      </details>
    </>}
    {tab === '纸价参数' && <>
      <div className="form-grid four">
        <Input label="材料名称" value={m.name} onChange={name=>patchMat({name})}/>
        <Select label="纸张计价" value={m.unit} options={paperUnits} onChange={unit => patchMat({unit})}/>
        <Num label="原纸长 mm" value={m.length} onChange={length => patchMat({length})}/>
        <Num label="原纸宽 mm" value={m.width} onChange={width => patchMat({width})}/>
        <Num label="克重 g/m²" value={m.gsm} onChange={gsm => patchMat({gsm})}/>
        <Num label={'采购价（元/' + unit + '）'} nullable value={m.price} placeholder="待核价" onChange={price => patchMat({price})}/>
        <Num label="安全系数" value={m.factor} onChange={factor => patchMat({factor})}/>
        <div className="field"><span>核算单价</span><strong>{m.price ? fmt(m.price * m.factor,5) : '待核价'}</strong></div>
      </div>
      <p className="fine-print">{m.unit === '面积' ? '按资料 A04 的面积口径，用原纸长宽乘含申放张数，不除以上机开度。' : '正数按印量 × 联数 ÷ 拼数向上取整，申放相加后再除以上机开度。'}</p>
    </>}
    {tab === '印前印刷' && <>
      <div className="form-grid four">
        <Select label="印刷机型" value={line.press} options={presses} onChange={press => {
          const digital = press === '数码印刷', none = press === '不印刷';
          set({press, plateCount: digital || none ? 0 : line.front + line.back + line.special,
            pressPrice: digital ? 100 : press === '卷筒柔版' ? 40 : none ? null : 33});
        }}/>
        <Num label="用版数" value={line.plateCount} step={1} onChange={plateCount => set({plateCount})}/>
        <Num label="每版单价" value={line.platePrice} nullable onChange={platePrice => set({platePrice})}/>
        {line.press !== '不印刷' && <>
          <Num label="印刷数量" value={line.run} nullable placeholder={'跟随正数 ' + net} step={1} onChange={run => set({run})}/>
          <Num label="正面色数" value={line.front} step={1} onChange={front => set({front})}/>
          <Num label="反面色数" value={line.back} step={1} onChange={back => set({back})}/>
          <Num label="专色总数" value={line.special} step={1} onChange={special => set({special})}/>
          <Num label="贴数" value={line.impressions} min={1} step={1} onChange={impressions => set({impressions})}/>
          <Num label="千张工价" value={line.pressPrice} nullable placeholder="待核价" onChange={pressPrice => set({pressPrice})}/>
          <Num label="工价系数" value={line.pressFactor} onChange={pressFactor => set({pressFactor})}/>
        </>}
      </div>
      <p className="fine-print">{({
        平张胶印:'每千张进位，至少 3 千张。正反色数加双倍专色，再乘贴数、工价与系数。',
        卷筒柔版:'按千张进位，最低 8 千张。', 数码印刷:'按实际千张数计费，最低 300 元。',
        'UV 印刷':'按千张折算，最低按各色每贴 180 元。', 不印刷:'只计材料与已填写的制版费。',
      })[line.press]}</p>
    </>}
    <div className="amount-strip">
      <span>{fmt(units)} {unit} × {m.price ? fmt(m.price * m.factor,5) : '待核价'}</span>
      <span>纸价 <b>{money(material)}</b></span><span>制版 <b>{money(plate)}</b></span><span>印刷 <b>{money(print)}</b></span>
    </div>
    {!!result.issues.length && <p className="danger-text">{result.issues.join('，')}</p>}
  </div>;
}

function OperationRow({ op, result, onChange, remove }: {
  op: Operation; result: Estimate['operations'][number]; onChange: (v:Operation) => void; remove: () => void;
}) {
  const set = (patch: Partial<Operation>) => onChange({...op,...patch,pinned:true});
  const external = op.group === '外发';
  const [more,setMore] = useState(!op.code || external);
  return <div className={'operation' + (!op.price ? ' unpriced' : '')}>
    <div className="op-main">
      <button className="op-name" onClick={() => setMore(!more)} aria-expanded={more}>
        <span>{op.name || '新工艺'} <Icon name="down" size={14}/></span>
        <small>{op.group}{op.vendor ? ' · ' + op.vendor : ''}</small>
      </button>
      <Select label="计价方式" value={op.basis} options={bases} onChange={basis=>set({basis})}/>
      <Num label={op.basis === '手填数量' ? '数量' : '用量倍数'} value={op.count} onChange={count=>set({count})}/>
      <Num label="单价（元）" value={op.price} nullable placeholder="待核价" onChange={price=>set({price})}/>
      <div className="op-total"><small>计量 {fmt(result.units)}</small><strong>{op.price ? money(result.amount) : '待核价'}</strong></div>
      <button className="remove-row" title="移除本项" aria-label={'移除' + op.name} onClick={remove}>×</button>
    </div>
    {more && <div className="form-grid four op-details">
      <Input label="工艺名称" value={op.name} onChange={name => set({name})} max={50}/>
      <Select label="费用分类" value={op.group} options={groups} onChange={group => set({group})}/>
      <Num label="最低收费" value={op.minimum} onChange={minimum=>set({minimum})}/>
      <Num label="开机费" value={op.setup} onChange={setup=>set({setup})}/>
      <Num label="计价系数" value={op.factor} onChange={factor=>set({factor})}/>
      {external && <Input label="外发加工商" value={op.vendor} placeholder="填写加工商" onChange={vendor=>set({vendor})}/>}
    </div>}
  </div>;
}

export default function RecipeEditor({recipe:r, setRecipe, result, mode='inquiry'}: {
  recipe: Recipe; setRecipe:(recipe:Recipe)=>void; result:Estimate; mode?:'inquiry'|'template';
}) {
  const {db} = useOffice();
  const set = (patch: Partial<Recipe>) => setRecipe({...r,...patch});
  const part = (p:Part, patch:Partial<Part>) => set({parts:r.parts.map(x=>x.id===p.id ? {...p,...patch}:x)});
  const operationsAmount = result.operations.reduce((total,o) => total+o.amount,0);
  const paperAmount = result.papers.reduce((total,p) => total + p.plate + p.print + p.material,0);
  const addOp = (external:boolean) => set({operations:[...r.operations,
    operation({...newProcess(),group:external ? '外发':'装订加工'})]});
  return <div className="recipe stack tight">
    <EditBlock title="用纸与印刷" total={paperAmount} note={r.papers.length + ' 种用纸'} open>
      {r.papers.map((p,i) => <PaperEditor key={p.id} line={p} result={result.papers[i]}
        onChange={next => set({papers:r.papers.map(x=> x.id===p.id ? next : x)})}
        remove={() => set({papers:r.papers.filter(x=>x.id!==p.id)})}/>)}
      <button className="text-link" onClick={() => set({ papers:[...r.papers, {...newPaper(db.materials.find(m=>m.enabled) ?? newMaterial()), name:'用纸 ' + (r.papers.length+1)}]})}>
        <Icon name="add" size={15}/>增加用纸</button>
    </EditBlock>
    <EditBlock title="形状、重量与部件" note={r.shape + ' · ' + r.parts.length + ' 项部件'} total={result.costs.部件} open={!!r.parts.length}>
      <div className="form-grid three">
        <Select label="成品形状" value={r.shape} options={shapes} onChange={shape => set({shape})}/>
        <Num label="成品单重 g" value={r.weight} onChange={weight=>set({weight})}/>
        <div className="field"><span>计运重量</span><strong>{fmt(result.weightKg)} kg</strong></div>
      </div>
      <p className="fine-print">成品单重填 0 时按部件克重合计。纸盒等印刷件可在上方单独核算。</p>
      {r.parts.map((p,i) => <div className="part-item stack tight" key={p.id}>
        <div className="line-head"><h3>{p.name || '新增部件'} · {p.price ? money(result.parts[i]) : '待核价'}</h3>
          <button className="danger-link" onClick={() => set({parts:r.parts.filter(x=>x.id!==p.id)})}>移除部件</button></div>
        <div className="form-grid four">
          <Input label="部件名称" value={p.name} onChange={name=>part(p,{name})}/>
          <Input label="材质" value={p.material} onChange={material=>part(p,{material})}/>
          <Input label="形状" value={p.shape} onChange={shape=>part(p,{shape})}/>
          <Input label="尺寸" value={p.size} onChange={size=>part(p,{size})}/>
          <Num label="单重 g" value={p.grams} onChange={grams=>part(p,{grams})}/>
          <Num label="每套用量" step={1} value={p.count} onChange={count=>part(p,{count})}/>
          <Num label="部件单价" value={p.price} nullable placeholder="待核价" onChange={price=>part(p,{price})}/>
          <Input label="供应商（选填）" value={p.vendor} onChange={vendor=>part(p,{vendor})}/>
        </div>
      </div>)}
      <button className="text-link" onClick={() => set({parts:[...r.parts,newPart()]})}><Icon name="add" size={15}/>添加部件</button>
    </EditBlock>
    <EditBlock title="工艺、外发与运输" note={r.operations.length + ' 项' + (r.operations.some(o=>!o.price) ? ' · 待补价' : '')}
      warn={r.operations.some(o=>!o.price)} total={operationsAmount} open>
      <div className="inline-fields add-ops">
        <select aria-label="从工艺库添加" value="" onChange={e => {
          const selected = db.processes.find(p=>p.code===e.target.value);
          if (selected) set({operations:[...r.operations,operation(selected)]});
        }}>
          <option value="">从工艺库添加…</option>
          {groups.map(group => <optgroup key={group} label={group}>
            {db.processes.filter(p=>p.enabled&&p.group===group).map(p=><option key={p.code} value={p.code}>{p.name} · {p.price ?? '待核价'}</option>)}
          </optgroup>)}
        </select>
        <button className="btn sm" onClick={() => addOp(false)}>自定义工艺</button>
        <button className="btn sm" onClick={() => addOp(true)}>增加外发</button>
      </div>
      <div>{r.operations.map((op,i) => <OperationRow op={op} key={op.id} result={result.operations[i]}
        onChange={next=>set({operations:r.operations.map(x=>x.id===op.id ? next : x)})}
        remove={()=>set({operations:r.operations.filter(x=>x.id!==op.id)})}/>)}</div>
      <p className="fine-print">点工艺名可改最低收费、开机费和系数。金额取最低收费与计量 × 单价 × 系数 ＋ 开机费中的较大值。</p>
    </EditBlock>
    <EditBlock title="报价条件" note={'加价 ' + r.markup + '% · 税率 ' + r.tax + '% · 有效 ' + r.days + ' 天'} open={mode==='template'}>
      <div className="form-grid four">
        <Num label="成本加价率 %" value={r.markup} max={500} onChange={markup=>set({markup})}/>
        <Num label="税率 %" value={r.tax} max={100} onChange={tax=>set({tax})}/>
        <Num label="有效天数" value={r.days} step={1} min={1} onChange={days=>set({days})}/>
        <Num label="定稿后交期（天）" value={r.leadDays} step={1} min={1} onChange={leadDays=>set({leadDays})}/>
        <Input label="对客交付条件" wide max={500} value={r.terms} onChange={terms=>set({terms})}/>
      </div>
    </EditBlock>
  </div>;
}
