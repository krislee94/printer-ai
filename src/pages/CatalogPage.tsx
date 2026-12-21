import { useRef, useState } from 'react';
import { bases, groups, paperUnits, type Material, type Process, type Source } from '../quotation/model';
import { newMaterial, newProcess } from '../quotation/recipe';
import { useOffice, usePost } from '../quotation/session';
import { csvExample, erpExample, readCSV, validateEntry } from '../quotation/data';
import { ErrorNote, Field, Input, Num, SectionHead, Select, Status } from '../components/Fields';
import { fmtTime } from '../services/utils';
import Icon from '../components/Icon';
import Modal from '../components/Modal';

type Rows = {materials: Material[]; processes: Process[]};
type SourceMode = 'CSV'|'ERP 文件'|'ERP 模拟';
type Period = { catalogRevision:number };

export function CatalogEdit({ initial, creating, close, onSaved }: {
  initial:Material|Process; creating:boolean; close:()=>void; onSaved?: (item:Material|Process) => void;
}) {
  const {db}=useOffice();
  const {post,setError,busy,error}=usePost();
  const [base] = useState(db.catalogRevision);
  const [draft,setDraft] = useState(initial);
  const patch=(change:Partial<Material> | Partial<Process>)=>setDraft({...draft,...change});
  const isMat='unit' in draft;
  const save=async()=>{
    try {
      validateEntry(draft,isMat?'material':'process');
      const original=isMat?db.materials:db.processes;
      if (creating && original.some(x=>x.code===draft.code.toUpperCase())) throw Error('编码已存在，请编辑原条目或修改编码。');
      const rows:Rows='unit' in draft ? {materials:[draft],processes:[]} : {materials:[],processes:[draft]};
      if (await post({kind:'catalog',source:'手工',catalogRevision:base,...rows},'基础资料已保存')) {
        onSaved?.(draft);
        close();
      }
    } catch (e) { setError((e as Error).message); }
  };
  return <Modal title={(creating?'新增':'编辑')+(isMat?'材料':'工艺')} onClose={close} wide>
    <form className="stack" onSubmit={e=>{e.preventDefault();save();}}>
      <div className="form-grid two">
        <Field label="编码"><input aria-label="编码" placeholder={isMat?'例如 M101':'例如 G101'} disabled={!creating} value={draft.code} maxLength={40}
          onChange={e=>patch({code:e.target.value.trim().toUpperCase()})}/></Field>
        <Input label={isMat?'材料名称':'工艺名称'} value={draft.name} onChange={name=>patch({name})} max={50}/>
        {'unit' in draft ? <>
          <Select label="计价方式" options={paperUnits} value={draft.unit} onChange={unit=>patch({unit})}/>
          <Num label="克重 g/m²" value={draft.gsm} onChange={gsm=>patch({gsm})}/>
          <Num label="长度 mm" value={draft.length} onChange={length=>patch({length})}/>
          <Num label="宽度 mm" value={draft.width} onChange={width=>patch({width})}/>
        </> : <>
          <Select label="工艺分类" value={draft.group} options={groups} onChange={group=>patch({group})}/>
          <Select label="计价方式" value={draft.basis} options={bases} onChange={basis=>patch({basis})}/>
          <Num label="开机费" value={draft.setup} onChange={setup=>patch({setup})}/>
          <Num label="最低收费" value={draft.minimum} onChange={minimum=>patch({minimum})}/>
          {draft.group==='外发' && <Input label="加工商" value={draft.vendor} onChange={vendor=>patch({vendor})} wide max={100}/>}
        </>}
        <Num label="单价（元）" value={draft.price} nullable placeholder="留空即待核价" onChange={price=>patch({price})}/>
        <Num label="安全系数" value={draft.factor} onChange={factor=>patch({factor})}/>
      </div>
      <label className="switch-row"><input type="checkbox" checked={draft.enabled} onChange={e=>patch({enabled:e.target.checked})}/>允许在新询价中选用</label>
      <p className="fine-print">无价项可以入库，核价确认前须补齐。修改只影响后续选用，不会自动改写已有询价。</p>
      <ErrorNote message={error}/>
      <div className="actions end"><button type="button" className="btn" onClick={close}>取消</button>
        <button className="btn primary" disabled={busy}>保存{isMat?'材料':'工艺'}</button></div>
    </form>
  </Modal>;
}

function ImportData({ initialMaterial, mode, close }: {initialMaterial:boolean;mode:SourceMode;close:()=>void}) {
  const {db}=useOffice();
  const {post,busy,error,setError}=usePost();
  const [base] = useState<Period>({catalogRevision:db.catalogRevision});
  const [material,setMaterial]=useState(initialMaterial);
  const [source,setSource]=useState(mode);
  const [rows,setRows]=useState<Rows|undefined>(()=>mode==='ERP 模拟'?erpExample():undefined);
  const [reading,setReading]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  const clear=()=>{
    setError('');setRows(undefined);
    if(input.current) input.current.value='';
  };
  const loadFile=async(file?:File)=>{
    clear();
    if (!file) return;
    setReading(true);
    try {
      if (!/\.csv$/i.test(file.name) || file.size>1024*1024) throw new Error('请选择不超过 1 MB 的 UTF-8 CSV。');
      setRows(readCSV(await file.text(),material,source));
    } catch(e){setError((e as Error).message);}
    finally {setReading(false);}
  };
  const demo=source==='ERP 模拟';
  const list = rows ? [...rows.materials, ...rows.processes] : [];
  const original = (row:Material|Process) => ('unit' in row ? db.materials : db.processes).find(x=>x.code===row.code);
  const existing = list.filter(x=>original(x)).length;
  const commit=async()=>{
    if (!rows) return;
    if (await post({kind:'catalog',...rows,source,...base}, source+'已写入 '+list.length+' 条本机资料')) close();
  };
  return <Modal title={mode==='CSV'?'导入基础资料':'ERP 数据同步'} onClose={close} wide>
    <div className="stack">
      {mode!=='CSV' && <>
        <div className="segmented">
          <button aria-pressed={demo} disabled={reading} onClick={()=>{clear();setSource('ERP 模拟');setRows(erpExample());}}>模拟同步</button>
          <button aria-pressed={!demo} disabled={reading} onClick={()=>{clear();setSource('ERP 文件');}}>导入 ERP 导出文件</button>
        </div>
        <p className="soft-note">{demo ? '当前展示 2 条固定样例，可写入本机目录。未连接 ERP，不会对外读写。' : '请将 ERP 导出的数据按模板整理为 UTF-8 CSV。本机只读取所选文件。'}</p>
      </>}
      {!demo && <>
        <div className="inline-fields">
          <select aria-label="导入类别" disabled={reading} value={material?'材料':'工艺'} onChange={e=>{clear();setMaterial(e.target.value==='材料');}}>
            <option>材料</option><option>工艺</option>
          </select>
          <a className="text-link" href={'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csvExample(material))}
            download={(material?'材料':'工艺')+'导入模板.csv'}>下载 CSV 模板</a>
        </div>
        <Field label="选择 CSV 文件（UTF-8，最多 500 行）">
          <input ref={input} type="file" accept=".csv" disabled={reading} onChange={e=>loadFile(e.target.files?.[0])}/>
        </Field>
        <p className="fine-print">{material ? '计价方式可填公斤、面积、单张。' : '工艺分类可填' + groups.join('、') + '。计价方式可填' + bases.join('、') + '。'}单价留空时标记待核价。任一行不合格，整批不会写入。</p>
      </>}
      {reading && <p role="status">正在校验…</p>}
      {rows && <>
        <h3>导入预览 · 新增 {list.length-existing} 条，更新 {existing} 条</h3>
        <div className="import-preview">{list.map(row=><div key={('unit' in row?'M':'G')+row.code}>
          <span>{row.code}</span><strong>{row.name}</strong>
          <span>{'unit' in row?row.unit:row.group + ' · ' + row.basis}</span>
          <span>{original(row) && (original(row)?.price ?? '待核价') + ' → '}{row.price ?? '待核价'}</span>
          <b>{original(row)?'更新':'新增'}</b>
        </div>)}</div>
        <p className={existing?'warning':'fine-print'}>相同编码会更新并启用该条资料。已有核价记录保持不变。</p>
      </>}
      <ErrorNote message={error}/>
      <div className="actions end"><button className="btn" onClick={close}>取消</button>
        <button className="btn primary" onClick={commit} disabled={!rows || busy || reading}>{demo?'写入模拟数据':'确认导入'}</button></div>
    </div>
  </Modal>;
}

export default function CatalogPage() {
  const {db}=useOffice();
  const {busy,error,post}=usePost();
  const [tab,setTab]=useState('材料库');
  const [search,setSearch]=useState('');
  const [mode,setMode]=useState<SourceMode>();
  const [edit,setEdit]=useState<{item:Material|Process;creating:boolean}>();
  const mat=tab==='材料库';
  const rows:(Material|Process)[]=mat?db.materials:db.processes;
  const choose=(k:string)=>{setSearch('');setTab(k);};
  const list=rows.filter(row=>[row.code,row.name,row.source,'group' in row ? row.group+' '+row.vendor : row.unit].join(' ').toLowerCase().includes(search.toLowerCase().trim()));
  const toggle = (row:Material|Process) => {
    const source:Source = '手工';
    const payload:Rows='unit' in row ? {materials:[{...row,enabled:!row.enabled}],processes:[]} : {materials:[],processes:[{...row,enabled:!row.enabled}]};
    return post({kind:'catalog',...payload,source,catalogRevision:db.catalogRevision},row.enabled?'条目已停用':'条目已启用');
  };
  return <div className="page stack">
    <SectionHead title="基础资料" text="维护纸张和工艺的计价依据。ERP 未连接，可导入导出文件或演示模拟同步。">
      <div className="actions">
        <button className="btn" onClick={()=>setMode('ERP 模拟')}><Icon name="refresh"/>ERP 同步</button>
        <button className="btn" onClick={()=>setMode('CSV')}><Icon name="upload"/>导入 CSV</button>
        {tab!=='更新记录' && <button className="btn primary" onClick={()=>setEdit({item:mat?newMaterial():newProcess(),creating:true})}><Icon name="add"/>新增{mat?'材料':'工艺'}</button>}
      </div>
    </SectionHead>
    <ErrorNote message={error}/>
    <section className="card">
      <div className="table-tools">
        <div className="text-tabs">{['材料库','工艺库','更新记录'].map(k=>
          <button key={k} aria-pressed={k===tab} onClick={()=>choose(k)}>{k}<small>{k==='材料库'?db.materials.length:k==='工艺库'?db.processes.length:db.changes.length}</small></button>)}</div>
        {tab!=='更新记录' && <label className="search-box"><Icon name="search"/><input aria-label="搜索基础资料" placeholder="编码、名称或来源" type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>}
      </div>
      {tab==='更新记录' ? <div className="panel-pad"><ol className="audit">{db.changes.map((change,i)=>
        <li key={i}><small>{fmtTime(change.time)}</small><div><b>{change.source}</b>　{change.text}</div></li>)}</ol>
        {!db.changes.length && <p className="empty-sm">尚无维护记录。录入、导入和模板变更都会在此留痕。</p>}</div> : <>
        <div className="catalog-grid desk-thead"><span>{mat?'材料':'工艺'}</span><span>{mat?'规格 / 克重':'费用分类'}</span><span>计价 / 单价</span>
          <span>{mat?'安全系数':'开机费 / 最低收费'}</span><span>来源</span><span>状态</span><span>操作</span></div>
        {list.map(row=><div className="catalog-grid data-row" key={row.code}>
          <div><b>{row.name}</b><small>{row.code}</small></div>
          <div>{'unit' in row ? <>{row.length} × {row.width} mm<small>{row.gsm} g/m²</small></> : <>{row.group}<small>{row.vendor}</small></>}</div>
          <div>{'unit' in row?row.unit:row.basis} · {row.price ? '¥'+row.price : <b className="danger-text">待核价</b>}</div>
          <div>{'unit' in row?'× '+row.factor:row.setup+' / '+row.minimum+' 元'}</div>
          <div>{row.source}</div>
          <div><Status>{row.enabled?'启用':'停用'}</Status></div>
          <div className="actions"><button className="text-link" onClick={()=>setEdit({item:row,creating:false})}>编辑</button>
            <button className="text-link" disabled={busy} onClick={()=>toggle(row)}>{row.enabled?'停用':'启用'}</button></div>
        </div>)}
        {!list.length && <p className="empty">没有匹配的资料。</p>}
      </>}
    </section>
    {mode && <ImportData mode={mode} initialMaterial={mat} close={()=>setMode(undefined)}/>}
    {edit && <CatalogEdit initial={edit.item} creating={edit.creating} close={()=>setEdit(undefined)}/>}
  </div>;
}
