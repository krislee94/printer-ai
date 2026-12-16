import { useState } from 'react';
import { estimate } from '../services/pricing';
import { money } from '../services/utils';
import type { Inquiry, SalesPrice } from '../quotation/model';
import { sellingRecipe } from '../quotation/workflow';
import { marginPct } from '../atelier/insights';
import { useOffice, usePost } from '../quotation/session';
import { ErrorNote, Field, Num, quantityText } from './Fields';
import Modal from './Modal';

export default function SalesReview({ inquiry, close }: { inquiry: Inquiry; close: () => void }) {
  const {db}=useOffice();
  const [q] = useState(inquiry);
  const { busy, post, error } = usePost();
  const [manual,setManual] = useState(q.recipe.override !== null);
  const [markup,setMarkup] = useState(q.recipe.markup);
  const [amount,setAmount] = useState(q.recipe.override);
  const [reason,setReason] = useState('');
  const stale = q.revision !== inquiry.revision;
  const spec = q.request.spec;
  const current = estimate(spec,q.recipe);
  const selling: SalesPrice = {markup:manual ? q.recipe.markup : markup, override:manual ? amount : null, reason};
  const result = estimate(spec,sellingRecipe(q.recipe,selling));
  const changed = selling.markup !== q.recipe.markup || selling.override !== q.recipe.override;
  const incomplete = !!result.issues.length || (manual && !amount);
  return <Modal title="营业调整报出价" onClose={close}>
    <form className="stack" onSubmit={async e=>{
      e.preventDefault();
      if (stale || incomplete || !changed || !reason.trim()) return;
      const action = {kind:'confirm', id:q.id, revision:q.revision, selling, expectedTotal:result.total} as const;
      if (await post(action,'营业员已确认调整金额，等待发布')) close();
    }}>
      <div className="stack tight">
        <strong>{q.request.name} · {quantityText(spec)} · V{q.version}</strong>
        <p>已核成本 {money(current.cost)}　税率 {q.recipe.tax}%</p>
        <p className="muted">原拟报总额 {money(current.total)}。修改规格或成本明细请退回核价。</p>
      </div>
      <div className="segmented">
        <button type="button" aria-pressed={!manual} onClick={()=>setManual(false)}>按成本加价</button>
        <button type="button" aria-pressed={manual} onClick={()=>setManual(true)}>手工报出总额</button>
      </div>
      {manual ? <Num nullable label="调整后含税总额" value={amount} placeholder={money(current.total)} onChange={setAmount}/>
        : <Num label="营业加价率 %" min={0} max={500} value={markup} onChange={setMarkup}/>}
      {!incomplete && <div className="summary-price">
        <span>调整后含税总额</span><strong>{money(result.total)}</strong>
        <p>较原拟报 {result.total > current.total ? '+' : ''}{money(result.total-current.total)}　税前差额 {money(result.profit)}</p>
      </div>}
      {!incomplete && db.simulation?.settings.r2!==false && marginPct(result.cost,result.total,q.recipe.tax)<15 && <p className="warning">调整后毛利率低于 15%，请复核。</p>}
      <Field label="营业改价依据（仅内部可见）">
        <textarea rows={2} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="填写改价原因或核准依据"/>
      </Field>
      <ErrorNote message={stale ? '本单已更新，请关闭后重新核对。' : error || result.issues.join('，')}/>
      <div className="actions end">
        <button type="button" className="btn" onClick={close}>取消</button>
        <button className="btn primary" disabled={stale || busy || incomplete || !changed || !reason.trim()}>确认改价并复核</button>
      </div>
    </form>
  </Modal>;
}
