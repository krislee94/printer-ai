import type { ReactNode } from 'react';
import { useState } from 'react';
import type { Inquiry, Recipe } from '../quotation/model';
import { costLabels, estimate, validQty, type Estimate } from '../services/pricing';
import { comparisonCSV, downloadCSV } from '../quotation/export';
import { comparedRecipe } from '../quotation/recipe';
import { useOffice } from '../quotation/session';
import { money } from '../services/utils';
import type { PrintSpec } from '../types';
import { Field, Input, Num, quantityText } from './Fields';
import { PRODUCTS } from '../services/catalog';

export function Summary({ result, recipe, spec, setRecipe, children }: {
  result: Estimate; recipe: Recipe; spec: PrintSpec; setRecipe?: (recipe: Recipe)=>void; children?: ReactNode;
}) {
  const missing = !!result.issues.length;
  return <div className="cost-summary card panel-pad stack">
    <div className="line-head"><h2>核价汇总</h2><span className="sample-mark">内部试算</span></div>
    <div className="cost-lines">
      {costLabels.filter(k=>result.costs[k] || ['纸张','印前','印刷'].includes(k)).map(k =>
        <div key={k}><span>{k}</span><b>{money(result.costs[k])}</b></div>)}
      <div className="cost-total"><strong>{missing ? '已计成本小计' : '成本合计'}</strong><b>{money(result.cost)}</b></div>
    </div>
    {setRecipe && <details className="sub-editor change-amount" open={recipe.override !== null}>
      <summary>手工改价与核价说明</summary>
      <div className="stack tight">
        <Num nullable label="手工报出总额（含税）" value={recipe.override} placeholder={money(result.suggested)}
          onChange={override=>setRecipe({...recipe, override})}/>
        <Field label="内部依据（改价必填）">
          <textarea value={recipe.memo} maxLength={1000} rows={2} onChange={e=>setRecipe({...recipe,memo:e.target.value})} />
        </Field>
      </div>
    </details>}
    {missing ? <div className="warning" role="status">
      <strong>待补 {result.issues.length} 项，暂不能确认</strong>
      <ul>{result.issues.map((x,i)=><li key={i}>{x}</li>)}</ul>
    </div> : <div className="summary-price">
      <span>{recipe.override === null ? '建议报出总额' : '手工报出总额'} · 税率 {recipe.tax}%</span>
      <strong>{money(result.total)}</strong>
      <p>¥{result.unitPrice.toFixed(4)} / {PRODUCTS[spec.product!].unit}　·　{quantityText(spec)}</p>
      <p>税前差额 {money(result.profit)}</p>
      {recipe.override !== null && <small>系统建议 {money(result.suggested)}</small>}
    </div>}
    {children}
  </div>;
}

export function Breakdown({ result, recipe:r }: { result: Estimate; recipe: Recipe }) {
  return <div className="card panel-pad stack">
    <div className="line-head"><h2>核价依据</h2><small className="muted">本版已保存</small></div>
    <div className="calc-table">
      {r.papers.map((p,i) => {
        const row = result.papers[i];
        return <div key={p.id}>
          <span><b>{p.name} · {p.material.name}</b>
            <small>{p.material.length} × {p.material.width} mm · {p.material.gsm} g/m² · {p.opening} 开 · {row.nup} 拼</small>
            <small>正数 {row.net} ＋ 印刷 {p.printWaste} ＋ 装订 {p.bindWaste} ＝ {row.sheets} 张 · {row.kg.toFixed(3)} kg</small>
            <small>{p.material.unit}计价 · {+row.units.toFixed(4)} × {p.material.price} × {p.material.factor} ＝ {money(row.material)}</small>
            <small>制版 {p.plateCount} × {p.platePrice} ＝ {money(row.plate)} · {p.press} {row.run} 张 · {money(row.print)}</small>
          </span><b>{money(row.material+row.print+row.plate)}</b>
        </div>;
      })}
      {r.parts.map((part,i)=><div key={part.id}>
        <span><b>{part.name} · {part.material}</b><small>{part.shape} {part.size} · 每套 {part.count} 件 · 单价 {part.price} 元</small></span><b>{money(result.parts[i])}</b>
      </div>)}
      {r.operations.map((op,i)=><div key={op.id}>
        <span><b>{op.name}</b> · {op.group}{op.vendor && ' · ' + op.vendor}
          <small>{op.basis} · {+result.operations[i].units.toFixed(4)} × {op.price} × {op.factor} ＋ {op.setup}　最低 {op.minimum} 元</small></span>
        <b>{op.price ? money(result.operations[i].amount) : '待核价'}</b>
      </div>)}
    </div>
    <p>加价率 {r.markup}% · 税率 {r.tax}% · 有效 {r.days} 天 · 定稿后 {r.leadDays} 天</p>
    <p className="muted">{r.terms}</p>
    {r.memo && <p className="soft-note">内部依据 · {r.memo}</p>}
  </div>;
}

export function Comparison({ q, recipe, draft, onSelect }: { q: Inquiry; recipe: Recipe; draft: boolean; onSelect?: (spec: PrintSpec)=>void }) {
  const {db} = useOffice();
  const spec = q.request.spec;
  const n = spec.quantity!;
  const [amounts,setAmounts] = useState((spec.quantityOptions?.length ? spec.quantityOptions : [Math.max(1,Math.floor(n/2)),n,Math.min(100000000,n*2)]).join('，'));
  const [unitView,setUnitView] = useState(false);
  const [other,setOther] = useState<string[]>(['']);
  const raw = amounts.trim().split(/[,，、\s]+/);
  const values = [...new Set(raw.map(Number))];
  const invalid = values.length > 6 || !values.every(validQty) || raw.some(s => !/^\d+$/.test(s));
  const first = recipe.papers[0]?.material;
  const materials = other.flatMap(code => db.materials.filter(x=>x.enabled && x.code===code && code!==first?.code));
  const sheets = invalid ? [] : [undefined,...materials].map(m => {
    const paper = m?.name || first?.name || '部件核价';
    const basis = comparedRecipe(recipe,m);
    const rows = values.map(quantity => {
      const next = {...spec, quantity, paper:m?.name || first?.name || spec.paper};
      return { quantity, paper, next, result:estimate(next,basis), same: n === quantity && !m };
    });
    return {id: m?.code || 'base', paper, rows};
  });
  return <div className="card panel-pad stack">
    <div className="line-head"><h2>多方案试价</h2><span className="sample-mark">仅内部可见</span></div>
    <div className="form-grid two">
      <Input label="印量（最多 6 档，用逗号分隔）" value={amounts} onChange={setAmounts}/>
      {first && other.map((code,i)=><Field key={i} label={i ? '对比纸张 ' + (i+1) : '对比纸张（可选）'}>
        <select aria-label={i ? '对比纸张 ' + (i+1) : '对比纸张（可选）'} value={code} onChange={e => {
          const updated = other.map((v,index)=>index===i ? e.target.value : v).filter(Boolean);
          setOther(updated.length ? updated : ['']);
        }}>
          <option value="">{other.length===1 ? '仅按 ' + first.name + ' 试算' : '移除此对比纸张'}</option>
          {db.materials.filter(m=>m.enabled && m.code!==first.code && (!other.includes(m.code)||m.code===code))
            .map(m=><option key={m.code} value={m.code}>{m.name}</option>)}
        </select>
      </Field>)}
    </div>
    {first && other.every(Boolean) && other.length<4 &&
      <button className="text-link" onClick={()=>setOther([...other,''])}>＋ 再选一种纸张</button>}
    {invalid ? <p className="warning">请输入 1–6 档正整数印量，例如 5000，10000，20000。</p> : <>
      {sheets.length > 1 && <div className="trial-grid">
        <div className="line-head">
          <h3>横向比价</h3>
          <div className="segmented">
            <button aria-pressed={!unitView} onClick={()=>setUnitView(false)}>含税总额</button>
            <button aria-pressed={unitView} onClick={()=>setUnitView(true)}>含税单价</button>
          </div>
        </div>
        <div className="trial-scroll" role="region" tabIndex={0} aria-label="不同用纸与印量的含税试价">
          <table className="trial-table">
            <thead><tr><th scope="col">印量</th>{sheets.map(sheet=><th scope="col" key={sheet.id}>{sheet.paper}</th>)}</tr></thead>
            <tbody>
              {values.map((qty,i)=><tr key={qty}>
                <th scope="row">{qty.toLocaleString('zh-CN')}</th>
                {sheets.map(sheet=>{
                  const {result:s,same,next}=sheet.rows[i];
                  const amount=unitView ? '¥' + s.unitPrice.toFixed(4) : money(s.total);
                  return <td key={sheet.id} className={same ? 'present' : ''}>
                    {s.issues.length ? <span className="danger-text" title={s.issues.join('，')}>待补价</span>
                      : !same && onSelect ? <button aria-label={'采用' + sheet.paper + '、' + quantityText(next) + '、' + amount}
                        onClick={()=>onSelect(next)}>{amount}</button> : amount}
                  </td>;
                })}
              </tr>)}
            </tbody>
          </table>
        </div>
        {onSelect && <small className="fine-print">浅绿色为本单规格。点其他金额可核对并采用该方案。</small>}
      </div>}
      {sheets.map(sheet => <div key={sheet.id}>
        <h3>{sheet.paper}</h3>
        <div className="compare-table">
          <div className="compare-row"><span>印量</span><span>正数</span><span>成本合计</span><span>建议总额</span><span>含税单价</span><span/></div>
          {sheet.rows.map(({quantity,next,same,result:s}) => {
            return <div key={quantity} className={'compare-row' + (same ? ' chosen' : '')}>
              <span>{quantity.toLocaleString()}</span><span>{s.net.toLocaleString()}</span>
              <span>{money(s.cost)}</span><strong>{s.issues.length ? '待补价' : money(s.total)}</strong>
              <span>{s.issues.length ? '—' : s.unitPrice.toFixed(4)}</span>
              <span>{same ? '本单' : onSelect && !s.issues.length && <button className="text-link" onClick={()=>onSelect(next)}>采用</button>}</span>
            </div>;
          })}
        </div>
      </div>)}
      <button className="text-link" onClick={()=>downloadCSV(q.id + '-V' + q.version + '-内部多方案试价',
        comparisonCSV(q,sheets.flatMap(s=>s.rows),draft))}>导出试价对比 CSV</button>
    </>}
    <p className="fine-print">保持当前工艺和申放，按各档数量重算印工。手填数量保持不变，手工总额不参与比较。采用方案会生成新版本并送回核价。</p>
    {!onSelect && <p className="soft-note">试算结果仅供对比。要采用方案，请先保存草稿或退回核价。</p>}
  </div>;
}
