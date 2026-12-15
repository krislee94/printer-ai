import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ProductType, PrintSpec } from '../types';
import { estimate } from '../services/pricing';
import { PRODUCTS } from '../services/catalog';
import { uid } from '../services/utils';
import { useOffice, usePost } from '../quotation/session';
import type { Recipe, Template } from '../quotation/model';
import { adaptRecipe, refreshRates } from '../quotation/recipe';
import RecipeEditor from '../components/RecipeEditor';
import { Summary } from '../components/EstimateSummary';
import { ErrorNote, Field, Input, quantityText, SectionHead, Status } from '../components/Fields';
import CustomerForm, { BasicSpec, type StartRequest } from '../components/CustomerForm';
import Icon from '../components/Icon';

function TemplateEdit({ seed, creating, close }: { seed:Template; creating:boolean; close:()=>void }) {
  const {db} = useOffice();
  const {post,busy,error,setError} = usePost();
  const [base] = useState(db.catalogRevision);
  const [custom,setCustom] = useState('');
  const [draft, setDraft] = useState<Template>(()=>structuredClone(seed));
  const set = (patch:Partial<Template>) => setDraft(prev=>({...prev,...patch}));
  const setSpec = (spec:PrintSpec) => set({spec,recipe:adaptRecipe(draft.recipe,draft.spec,spec,db)});
  const setRecipe = (recipe:Recipe) => set({recipe,spec:{...draft.spec, paper:recipe.papers[0]?.material.name || draft.spec.paper}});
  const result = estimate(draft.spec,draft.recipe);
  const save = async () => {
    if (!draft.name.trim()) return setError('请输入模板名称。');
    if (!draft.spec.size?.trim() || !draft.spec.paper?.trim()) return setError('请填写规格与材质。');
    if (await post({kind:'template',template:draft,catalogRevision:base},'已保存产品模板，现有询价保持不变')) close();
  };
  const switchType = (product:ProductType) => {
    const t=db.templates.find(i=>i.id==='T-'+product);
    setCustom('');
    if (t) set({spec:structuredClone(t.spec),product,recipe:refreshRates(t.recipe,db,true)});
  };
  return <div className="page stack">
    <SectionHead title={creating ? '新建产品模板':'编辑产品模板'} text="选择品类带入默认配置，按需增删。保存后仅影响新询价或再次套用模板的单据。">
      <button className="btn" onClick={close}>取消编辑</button>
    </SectionHead>
    <div className="editor-grid">
      <div className="editor-main stack">
        <section className="card panel-pad stack">
          <div className="form-grid two">
            <Input label="模板名称" value={draft.name} max={40} onChange={name=>set({name})}/>
            <Field label="基础品类">
              <select aria-label="基础品类" disabled={!creating} value={draft.product} onChange={e=>switchType(e.target.value as ProductType)}>
                {Object.values(PRODUCTS).map(p=><option key={p.key} value={p.key}>{p.name}</option>)}
              </select>
            </Field>
          </div>
          <BasicSpec custom={custom} setCustom={setCustom} spec={draft.spec} onChange={setSpec} materials={db.materials.filter(m=>m.enabled).map(m=>m.name)}/>
          <label className="switch-row"><input type="checkbox" checked={draft.enabled} onChange={e=>set({enabled:e.target.checked})}/>启用，允许客户选择此模板</label>
        </section>
        <RecipeEditor recipe={draft.recipe} result={result} setRecipe={setRecipe} mode="template"/>
      </div>
      <aside className="editor-aside">
        <Summary result={result} spec={draft.spec} recipe={draft.recipe}>
          <p className="fine-print">可保留待询价的材料与工艺。实际报价前必须补齐价格。模板中手填的单价会保留。</p>
          <ErrorNote message={error}/>
          <button className="btn primary" disabled={busy || !!custom.trim()} onClick={save}>保存模板</button>
        </Summary>
      </aside>
    </div>
  </div>;
}

export default function Templates() {
  const {db}=useOffice();
  const {post,error,busy}=usePost();
  const [edit,setEdit]=useState<{template:Template;creating:boolean}>();
  const [start,setStart]=useState<StartRequest>();
  const [search,setSearch]=useState('');
  const nav=useNavigate();
  const make=(source:Template,blank=false)=>{
    const t=structuredClone(source);
    t.id=uid('T');
    t.name=blank?'':source.name+' · 副本';
    t.recipe=refreshRates(t.recipe,db,true);
    t.enabled=true;
    setEdit({template:t,creating:true});
    window.scrollTo(0,0);
  };
  const list = db.templates.filter(t=>[t.name,t.spec.size,t.spec.paper,PRODUCTS[t.product].name].join(' ').includes(search.trim()));
  if (edit) return <TemplateEdit seed={edit.template} creating={edit.creating} close={()=>{setEdit(undefined);window.scrollTo(0,0);}}/>;
  return <div className="page stack">
    <SectionHead title="产品模板" text="保存常用的材料、拼法和工序，套用后可以只修改本次询价。">
      <button className="btn primary" onClick={()=>make(db.templates.find(t=>t.id==='T-coupon')||db.templates[0],true)}><Icon name="add"/>新建模板</button>
    </SectionHead>
    <ErrorNote message={error}/>
    <div className="card">
      <div className="table-tools">
        <b>全部模板　{db.templates.length}</b>
        <label className="search-box"><Icon name="search"/><input type="search" aria-label="搜索模板" placeholder="名称、规格或材质" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      </div>
      <div className="template-grid desk-thead"><span>模板名称</span><span>常用规格</span><span>用纸与部件</span><span>工艺配置</span><span>状态</span><span>操作</span></div>
      {list.map(t=><div className="template-grid data-row" key={t.id}>
        <div><b>{t.name}</b><small>{PRODUCTS[t.product].name}</small></div>
        <div>{quantityText(t.spec)}<small>{t.spec.size}</small></div>
        <div>{t.spec.paper}<small>{t.recipe.papers.length} 项用纸 · {t.recipe.parts.length} 项部件</small></div>
        <div>{t.recipe.operations.map(o=>o.name).join('、') || '无附加工序'}</div>
        <div><Status>{t.enabled?'启用':'停用'}</Status></div>
        <div className="actions compact">
          {t.enabled && <button className="text-link" onClick={()=>setStart({templateId:t.id,spec:t.spec})}>套用</button>}
          <button className="text-link" onClick={()=>{setEdit({template:t,creating:false});window.scrollTo(0,0);}}>编辑</button>
          <button className="text-link" onClick={()=>make(t)}>复制</button>
          <button className="text-link" disabled={busy} onClick={()=>post({kind:'template',template:{...t,enabled:!t.enabled},catalogRevision:db.catalogRevision},t.enabled?'模板已停用':'模板已启用')}>{t.enabled?'停用':'启用'}</button>
        </div>
      </div>)}
      {!list.length && <p className="empty">没有匹配的模板</p>}
    </div>
    <div className="actions"><button className="text-link" onClick={()=>nav('/admin/data')}>维护材料与工艺库</button></div>
    {start && <CustomerForm start={start} onClose={()=>setStart(undefined)}/>}
  </div>;
}
