import { useState } from 'react';
import type { PrintSpec } from '../types';
import type { Recipe } from '../quotation/model';
import { templateCopy } from '../quotation/recipe';
import { useOffice, usePost } from '../quotation/session';
import { ErrorNote, Input } from './Fields';
import Modal from './Modal';

export default function TemplateSave({ spec, recipe, close }: {spec:PrintSpec; recipe:Recipe; close:()=>void}) {
  const [name, setName] = useState(recipe.template + ' · 副本');
  const { db } = useOffice();
  const { post, error, busy } = usePost();
  return <Modal title="将本单另存为模板" onClose={close}>
    <form className="stack" onSubmit={async e => {
      e.preventDefault();
      if (await post({ kind:'template', template:templateCopy(name.trim(),spec,recipe), catalogRevision:db.catalogRevision },'已另存为新模板')) close();
    }}>
      <Input label="模板名称" value={name} onChange={setName} max={40}/>
      <p className="muted">保留产品规格和核价配置。客户名称、原话、附件、手工改价及内部说明不会写入模板。名称与默认规格对客户可见。</p>
      <ErrorNote message={error}/>
      <div className="actions end"><button className="btn" type="button" onClick={close}>取消</button>
        <button disabled={!name.trim() || busy} className="btn primary">保存新模板</button></div>
    </form>
  </Modal>;
}
