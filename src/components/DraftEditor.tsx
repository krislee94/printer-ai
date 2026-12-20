import { useState } from 'react';
import { usePortal } from '../quotation/session';
import { validQty } from '../services/pricing';
import { fromTemplate, type Draft } from '../atelier/draft';
import { BasicSpec } from './CustomerForm';
import { Field, Input } from './Fields';
import Modal from './Modal';

export default function DraftEditor({value,onSave,close}:{
  value:Draft; onSave:(draft:Draft)=>void; close:()=>void;
}) {
  const {templates,stockNames}=usePortal();
  const [current,setCurrent]=useState(value);
  const [custom,setCustom]=useState('');
  const {spec,customer,name,templateId}=current;
  const valid=!!(name.trim() && customer.trim() && validQty(spec.quantity ?? 0) && spec.size?.trim() && spec.paper?.trim()
    && !custom.trim() && templates.some(t=>t.id===templateId && t.product===spec.product));
  return <Modal title="编辑打样规格" onClose={close} wide>
    <form className="stack" onSubmit={e=>{
      e.preventDefault();
      if (valid) onSave({...current, name:name.trim(),customer:customer.trim(),
        spec:{...spec,brandName:customer.trim(),paper:spec.paper!.trim(),size:spec.size!.trim()}});
    }}>
      <div className="form-grid three">
        <Field label="产品模板">
          <select aria-label="产品模板" value={templateId} onChange={e=>{
            const next=templates.find(t=>t.id===e.target.value);
            if (next) {setCurrent(fromTemplate(next,customer));setCustom('');}
          }}>
            {!templates.some(t=>t.id===templateId) && <option value="">请选择可用模板</option>}
            {templates.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </Field>
        <Input label="客户称呼" value={customer} max={80} onChange={customer=>setCurrent({...current,customer})}/>
        <Input label="印品项目" value={name} max={100} onChange={name=>setCurrent({...current,name})}/>
      </div>
      <BasicSpec spec={spec} materials={stockNames} onChange={spec=>setCurrent({...current,spec})}
        custom={custom} setCustom={setCustom} withAttributes/>
      <p className="fine-print">切换模板将载入该模板的规格与工艺。更新后先试算，已提交的询价保持原样。</p>
      <div className="actions end">
        <button type="button" className="btn" onClick={close}>取消</button>
        <button type="submit" className="btn primary" disabled={!valid}>更新规格并试算</button>
      </div>
    </form>
  </Modal>;
}
