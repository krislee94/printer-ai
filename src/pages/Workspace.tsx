import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import ChatPanel from '../components/ChatPanel';
import DesignPreview from '../components/DesignPreview';
import ProductPreview from '../components/ProductPreview';
import Modal from '../components/Modal';
import SpecCard from '../components/SpecCard';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import { quantityText } from '../components/Fields';
import Icon from '../components/Icon';
import { useStore } from '../store';
import { completeSpec, composeReply, generateDesigns, parseRequirement } from '../services/ai';
import { PRODUCTS } from '../services/catalog';
import { validQty } from '../services/pricing';
import { uid } from '../services/utils';
import { usePortal } from '../quotation/session';
import { InquiryRows } from './Inquiries';
import type { ChatMessage, DesignVariant, PrintSpec } from '../types';
import type { PublicTemplate, RequestInfo } from '../quotation/model';

const sample: DesignVariant = {
  id: 'teabox', name: '山岚茶集 · 包装样盒', description: '纸盒示意', layout: 'modern',
  palette: { bg: '#faf4de', primary: '#12564d', accent: '#d29456', text: '#134b43' },
  spec: { product: 'box', size: '240×180×65mm', quantity: 500, paper: '350g 白卡纸',
    brandName: '山岚茶集', slogan: '云雾高山茶', finishes: ['覆哑膜'], notes: [] },
  version: 1, createdAt: 0,
};
const tiles = [
  { key: 'coupon', brand: '云上书店', theme: '中国红', variant: 0 },
  { key: 'sticker', brand: '青禾', theme: '自然绿', variant: 2 },
  { key: 'box', brand: '山岚茶集', theme: '高级黑金', variant: 1 },
  { key: 'badge', brand: '星程', theme: '科技蓝', variant: 0 },
];

export default function Workspace() {
  const { state: { project: p }, dispatch } = useStore();
  const { templates, inquiries } = usePortal();
  const [start, setStart] = useState<StartRequest>();
  const [more, setMore] = useState(false);
  const [preview, setPreview] = useState<DesignVariant>();
  const panel = useRef<HTMLElement>(null);
  const current = p.designs.find(d => d.id === p.selectedDesignId);
  const currentDesigns = p.designs.filter(d => d.version === p.version);
  const currentInquiry = inquiries.find(q => q.id === p.inquiryId);
  const ready = !p.messages.length && !p.designs.length;
  // 详情页、营业员或另一个窗口可能已经改量。保留历史稿，当前稿跟随最新需求。
  useEffect(() => {
    if (!currentInquiry || p.inquiryVersion === currentInquiry.version) return;
    const next = currentInquiry.request.spec;
    if (next.product !== p.spec.product) return;
    dispatch({ type: 'patchProject', patch: {
      inquiryVersion: currentInquiry.version,
      spec: next,
      designs: p.designs.map(d => d.version === p.version ? { ...d, spec: next } : d),
    } });
  }, [currentInquiry, dispatch, p.inquiryVersion, p.spec.product, p.designs, p.version]);
  const recent = [...inquiries].sort((a,b) => b.updated - a.updated).slice(0,3);
  const featured = useMemo(() => tiles.flatMap(tile => {
    const tpl = templates.find(t => t.id === 'T-' + tile.key);
    return tpl ? [{ tpl, d: generateDesigns({ ...tpl.spec, brandName: tile.brand, colorTheme: tile.theme }, 1)[tile.variant] }] : [];
  }), [templates]);

  const showPanel = () => {
    if (window.matchMedia('(max-width: 820px)').matches) panel.current?.scrollIntoView({ block: 'start' });
  };
  const push = (m: Omit<ChatMessage,'id'|'time'>) => dispatch({ type:'addMessage', msg:{ ...m, id:uid('M'), time:Date.now() } });
  const runDesign = (spec: PrintSpec, answer: string, replies: string[]) => {
    const version = p.version + 1;
    const designs = generateDesigns(spec, version);
    const linkId = p.spec.product === spec.product ? p.inquiryId : undefined;
    dispatch({ type:'patchProject', patch:{ spec, version, designs:[...p.designs, ...designs],
      selectedDesignId: designs[0].id, inquiryId: linkId, inquiryVersion:linkId ? p.inquiryVersion : undefined, step:1, quote:undefined } });
    push({ role:'assistant', content:answer, designIds:designs.map(d => d.id), quickReplies:replies });
    return designs[0];
  };
  const select = (d: DesignVariant) => {
    if (d.version === p.version) {
      dispatch({ type:'patchProject', patch:{ selectedDesignId:d.id } });
    } else {
      // 采用历史外观时保留本次的数量、材质、尺寸与工艺，不退回旧规格。
      if (d.spec.product !== p.spec.product) { setPreview(d); return; }
      const spec = { ...p.spec, colorTheme:d.spec.colorTheme, style:d.spec.style, brandName:d.spec.brandName, slogan:d.spec.slogan };
      const version = p.version + 1;
      const copies = p.designs.filter(x => x.version === d.version).map(x => ({...x, spec, version, id:uid('D'), createdAt:Date.now()}));
      const selected = copies.find(x => x.layout === d.layout)!;
      dispatch({type:'patchProject',patch:{spec, version, designs:[...p.designs,...copies],selectedDesignId:selected.id}});
      push({role:'assistant',content:'已复用旧版外观，保留本次印量与制作规格。',designIds:copies.map(x=>x.id)});
    }
    setPreview(undefined);
    showPanel();
  };
  const openReview = (design: DesignVariant, message?: string) => {
    const revise = currentInquiry && currentInquiry.request.spec.product === design.spec.product && currentInquiry.status !== '已登记' ? currentInquiry : undefined;
    const prior = p.messages.filter(m => m.role === 'user').map(m => m.content);
    const summary = [...prior, ...(message ? [message] : [])].join('\n').slice(-4000);
    setStart({ design, spec:design.spec, revise, message: revise ? (message || prior[prior.length-1] || '按当前规格重核').slice(-500) : summary });
  };
  const send = (text: string) => {
    push({role:'user',content:text});
    const r = parseRequirement(text, p.spec);
    const c = r.spec.product ? completeSpec(r.spec) : null;
    if (c && !validQty(c.spec.quantity ?? 0)) {
      push({role:'assistant',content:'请给我一个有效的整数印量，例如 500 张。没有更改原需求。'});
      return;
    }
    const reply = composeReply(r, c);
    if (!c) {
      dispatch({type:'patchProject',patch:{spec:r.spec}});
      push({role:'assistant', content:'请补充产品名称，例如兑换券、包装盒、徽章或标签。也可以选择模板直接询价。',quickReplies:['兑换券','包装盒','徽章套装','不干胶标签']});
      return;
    }
    if (r.intent === 'quote') {
      const design = !current || r.changes.length
        ? runDesign(c.spec, '已按新需求更新。请核对 ' + quantityText(c.spec) + '、' + c.spec.size + ' 和工艺，再提交询价。', [])
        : current;
      if (!r.changes.length && current) push({role:'assistant',content:reply.text});
      openReview(design, text);
    } else if (reply.generate || /换一批|重新生成|其他方案|再来/.test(text)) {
      runDesign(c.spec, reply.text, reply.quickReplies);
    } else push({role:'assistant',content:reply.text,quickReplies:reply.quickReplies});
  };
  const choose = (t:PublicTemplate) => { setMore(false);setStart({templateId:t.id,spec:t.spec}); };
  const reset = () => dispatch({type:'resetProject'});
  const done = (id: string, info: RequestInfo) => {
    if (!info.design) { reset();return; }
    dispatch({type:'patchProject',patch:{inquiryId:id, inquiryVersion:(start?.revise?.version ?? 0)+1, spec:info.spec, designs:p.designs.map(d => d.version === p.version ? {...d,spec:info.spec} : d)}});
    push({role:'assistant',content:'已提交 ' + id + '，共 ' + quantityText(info.spec) + '。如需重报，请告诉我本单要改的内容。'});
  };
  return <div className={'workspace' + (ready ? ' fresh' : '')}>
    {!ready && <header className="work-heading">
      <div><h1>{p.spec.product ? PRODUCTS[p.spec.product].name + '询价' : '需求沟通'}</h1>
        {currentInquiry && <Link className="text-link" to={'/inquiries/' + currentInquiry.id}>{currentInquiry.id} · V{currentInquiry.version} · {currentInquiry.status}</Link>}</div>
      <button className="btn" onClick={reset}><Icon name="add"/>新建需求</button>
    </header>}
    <div className="ws-body">
      <ChatPanel messages={p.messages} designs={p.designs} selectedId={p.selectedDesignId} onSend={send} onSelectDesign={id => {
        const design = p.designs.find(d=>d.id===id);if(design) select(design);
      }} onShowPreview={current ? showPanel : undefined}
        onUpload={() => setStart({withFile:true, spec:current?.spec, design: current, message:p.messages.filter(m=>m.role==='user').map(m=>m.content).join('\n').slice(-4000)})}>
        {ready && <div className="template-start">
          <div className="line-head"><h2>按模板询价</h2><button className="text-link" onClick={() => setMore(true)}>全部模板 <Icon name="arrow" size={15}/></button></div>
          <div className="visual-tiles">{featured.map(({tpl,d}) => <button key={tpl.id} onClick={() => choose(tpl)}>
            <span><DesignPreview design={d}/></span><strong>{tpl.name}</strong>
          </button>)}</div>
        </div>}
      </ChatPanel>
      <section className="workspace-panel" aria-label="效果与规格" ref={panel}>
        {!current ? <div className="sample-stage">
          <div className="line-head"><div><h2>包装效果预览</h2><p>拖动样盒，查看不同角度</p></div>
            <button className="utility" onClick={() => setPreview(sample)} aria-label="放大包装示例"><Icon name="expand"/></button></div>
          <ProductPreview design={sample}/>
          <div className="sample-action"><div><b>山岚茶集 · 茶叶礼盒</b><span>350g 白卡纸 · 覆哑膜</span></div>
            <button className="btn" onClick={() => send('做 500 个包装盒，品牌「山岚茶集」，尺寸 240×180×65mm，350g 白卡纸，覆哑膜，绿色简约风')}>试用此示例</button>
          </div>
          {!ready && <button className="btn block ghost" onClick={() => setMore(true)}>选择产品模板</button>}
        </div> : <div className="design-board">
          <div className="card proof-card">
            <div className="line-head"><div><h2>印刷效果</h2><p className="muted">第 {current.version} 版 · {current.name}</p></div>
              <button className="btn ghost sm" onClick={() => setPreview(current)}><Icon name="expand" size={16}/>放大</button></div>
            <ProductPreview design={current}/>
            <div className="design-grid" aria-label="选择效果方案">{currentDesigns.map(d =>
              <button key={d.id} className={'design-choice' + (current.id===d.id ? ' sel' : '')} aria-pressed={current.id === d.id} title={d.description} onClick={() => select(d)}>
                <span className="choice-thumb"><DesignPreview design={d}/></span>{d.name.split(' · ')[1]}
              </button>)}</div>
            <div className="board-actions">
              <button className="btn" onClick={() => send('换一批方案')}>换一批</button>
              <button className="btn primary" onClick={() => openReview(current)}>{currentInquiry && currentInquiry.status !== '已登记' ? '调整本单并重核' : '核对并询价'}<Icon name="arrow"/></button>
            </div>
          </div>
          <SpecCard spec={p.spec} onApply={spec => {
            push({role:'user',content:'修改规格为 ' + quantityText(spec) + ' · ' + spec.size + ' · ' + spec.paper});
            runDesign(completeSpec(spec).spec,'已按新规格生成三款效果。',['给我报价','换一批方案']);
          }}/>
        </div>}
      </section>
    </div>
    {ready && <section className="recent card">
      <div className="line-head"><h2>最近询价</h2><Link className="text-link" to="/inquiries">查看全部 <Icon name="arrow" size={15}/></Link></div>
      {recent.length ? <InquiryRows list={recent}/> : <p className="empty-sm">提交后可在这里跟进报价。</p>}
    </section>}
    {more && <Modal title="选择产品模板" onClose={() => setMore(false)} wide>
      <div className="template-choices">{templates.map(t => <button key={t.id} onClick={() => choose(t)}>
        <b>{t.name}</b><span>{t.spec.size} · {quantityText(t.spec)}</span></button>)}</div>
    </Modal>}
    {preview && <Modal title={preview.name + ' · 效果参考'} onClose={() => setPreview(undefined)} wide>
      <ProductPreview design={preview} expanded/>
      <div className="preview-meta"><span>{preview.spec.size} · {preview.spec.paper}</span>
        {preview !== sample && preview.spec.product === p.spec.product && <button className="btn primary" onClick={() => select(preview)}>选用此外观</button>}</div>
    </Modal>}
    {start && <CustomerForm start={start} onClose={() => setStart(undefined)} onDone={done}/>}
  </div>;
}
