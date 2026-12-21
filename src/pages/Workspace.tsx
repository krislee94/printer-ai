import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useFlash, usePortal, usePost } from '../quotation/session';
import { generateDesigns } from '../services/ai';
import { money, uid, fmtTime } from '../services/utils';
import { PRODUCTS } from '../services/catalog';
import { validQty } from '../services/pricing';
import { orderImageSrc, PRODUCTION_STAGES, useAtelier } from '../atelier/store';
import { applyPicture, chatDraft, readPicture, sampleDraft, tierQuantities, toggleFinish, type Draft, type Picture } from '../atelier/draft';
import { useTrial } from '../atelier/useTrial';
import { finishText } from '../quotation/spec';
import { quantityText } from '../components/Fields';
import DarkroomDieline from '../components/DarkroomDieline';
import CustomerForm, { fileBase64, type StartRequest } from '../components/CustomerForm';
import Modal from '../components/Modal';
import ProductPreview from '../components/ProductPreview';
import DraftEditor from '../components/DraftEditor';
import DraftInspector, { ReviewInspector } from '../components/DraftInspector';
import { AcceptOffer } from '../components/QuotePanel';
import { isPackaging } from '../components/PackagingArtwork';
import type { PrintSpec } from '../types';

type StageTab = 'darkroom' | 'dieline' | 'quote' | 'track';
type IntentKey = 'design' | 'photo' | 'quote' | 'consult';

const CRAFT_OPTIONS = [
  { key:'foil', label:'烫金', specName:'烫金', badge:'烫哑金光效' },
  { key:'uv', label:'局部UV', specName:'局部UV', badge:'局部 UV 高光' },
  { key:'emboss', label:'击凸压纹', specName:'击凸/压纹', badge:'击凸压纹' },
  { key:'matte', label:'覆哑膜', specName:'覆哑膜', badge:'哑膜漫反射' },
];

type Message = {
  id:string; sender:'ai'|'user'; time:string; text:string;
  quickReplies?:string[]; preview?:boolean; inquiryId?:string;
};
const message=(text:string,options:Partial<Message>={}):Message=>({
  id:uid('msg'),sender:'ai',time:fmtTime(Date.now(),false),text,...options,
});
const describe=(s:PrintSpec)=>[quantityText(s),s.size,s.paper,finishText(s,'素面'),s.requestedNup?s.requestedNup+' 拼':''].filter(Boolean).join(' · ');

export default function Workspace() {
  const [params] = useSearchParams();
  const { inquiries } = usePortal();
  const { workspace } = useAtelier();
  const stage = params.get('stage');
  const sourceId = stage === 'quote' || stage === 'track' ? null : params.get('id');
  const source = inquiries.find(q => q.id === sourceId);
  const [loadedId, setLoadedId] = useState('');

  // 仅在进入指定单据时复制规格，避免服务轮询覆盖正在编辑的打样稿。
  useLayoutEffect(() => {
    if (!source && loadedId) setLoadedId('');
    if (!source || loadedId === source.id) return;
    const { spec, templateId, customer, name, design } = source.request;
    workspace.setDraft({ spec: { ...spec, brandName: spec.brandName || customer }, templateId, customer, name });
    workspace.setVariant(design?.layout === 'modern' ? 1 : design?.layout === 'bold' ? 2 : 0);
    workspace.setPicture(undefined);
    workspace.setInquiryId(source.id);
    setLoadedId(source.id);
  }, [source, loadedId, workspace]);

  if (sourceId !== null && !source) return <div className="empty card">
    <p>未找到这张询价单，无法载入打样规格。</p>
    <Link className="btn primary" to="/inquiries">查看我的询价</Link>
  </div>;
  if (source && source.id !== loadedId) return null;
  return <Studio/>;
}

function Studio() {
  const [params,setParams]=useSearchParams();
  const navigate=useNavigate();
  const portal=usePortal();
  const flash=useFlash();
  const {busy,post,error,setError}=usePost();
  const {data:atelier,workspace,setSelectedTrackOrderId,setNotif,isRuleEnabled}=useAtelier();
  const {savedDraft,setDraft,variant,setVariant,picture,setPicture,inquiryId,setInquiryId}=workspace;
  const [initial]=useState(()=>sampleDraft(portal));
  const draft=savedDraft || initial;
  const {spec,name:productName,templateId}=draft;
  const productType=spec.product!,qty=spec.quantity!,boxSize=spec.size!,unit=PRODUCTS[productType].unit;
  const [intent,setIntent]=useState<IntentKey>('design');
  const [inputText,setInputText]=useState('');
  const [advancedModal,setAdvancedModal]=useState<StartRequest>();
  const [comparing,setComparing]=useState(false);
  const [editing,setEditing]=useState(false);
  const [acceptId,setAcceptId]=useState('');
  const [previous,setPrevious]=useState<PrintSpec>();
  const [reading,setReading]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [showDesign,setShowDesign]=useState(!!inquiryId);
  const [messages,setMessages]=useState<Message[]>(()=>[
    message('我想定制「'+productName+'」，请帮我核对规格和报价。',{sender:'user'}),
    message('已载入'+(inquiryId ? inquiryId+' 的打样稿' : savedDraft ? '上次的打样规格' : '示例')+'。'+describe(spec)+'。可以直接告诉我想改的数量、尺寸和工艺。',{preview:true}),
  ]);
  const chatEndRef=useRef<HTMLDivElement>(null);
  const fileInputRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const stream=chatEndRef.current?.parentElement;
    if (stream) stream.scrollTop=stream.scrollHeight;
  },[messages.length,picture]);
  const rawStage=params.get('stage') as StageTab;
  const stageTab=['darkroom','dieline','quote','track'].includes(rawStage)?rawStage:'darkroom';
  const targetId=params.get('id') ?? inquiryId;
  const activeInquiry=portal.inquiries.find(q=>q.id===targetId);
  const pendingConfirmCount=portal.inquiries.filter(q=>q.status==='待您确认').length;
  const track=atelier.orders.find(o=>o.inquiryId===activeInquiry?.id && !!o.inquiryId && o.version===activeInquiry?.version);
  const orderId=params.get('order') || atelier.selectedTrackOrderId;
  // 从某张询价进入进度时只显示该单当前版本，避免回落到前一单或示例工单。
  const trackingInquiry=stageTab==='track' && params.has('id');
  const activeOrder=trackingInquiry ? track : orderId?atelier.orders.find(o=>o.id===orderId):atelier.orders[0];
  const orderInquiry=trackingInquiry ? activeInquiry : stageTab==='track' && activeOrder?.inquiryId
    ? portal.inquiries.find(q=>q.id===activeOrder.inquiryId && q.version===activeOrder.version) : undefined;
  const reviewedInquiry=stageTab==='track'?orderInquiry:activeInquiry;
  const selectQuote=(id:string)=>{
    setParams({stage:'quote',id},{replace:true});
  };
  const selectOrder=(order:string)=>{
    setSelectedTrackOrderId(order);
    setParams({stage:'track',order},{replace:true});
  };
  const switchStage=(stage:StageTab)=>{
    if (stage===stageTab) return;
    if ((stage==='darkroom' || stage==='dieline') && reviewedInquiry && reviewedInquiry.id!==inquiryId) {
      return setParams({stage, id:reviewedInquiry.id},{replace:true});
    }
    if (stage==='quote' && reviewedInquiry) return selectQuote(reviewedInquiry.id);
    if (stage==='quote' && stageTab==='track') return navigate('/inquiries');
    if (stage==='track' && (stageTab==='quote' || targetId)) {
      if (track) return selectOrder(track.id);
      if (targetId || activeInquiry) return setParams({stage, id:targetId || activeInquiry!.id},{replace:true});
    }
    setParams(stage==='darkroom'?{}:{stage},{replace:true});
  };

  const designs=useMemo(()=>generateDesigns(spec,1),[spec]);
  const design=designs[variant];
  const canShowPhoto=productType==='box' || productType==='coupon';
  const liveDesign=showDesign || !canShowPhoto;
  const tiers=tierQuantities(spec);
  const submissionSpec={...spec,quantityOptions:tiers};
  const {trial,trialError,retryTrial}=useTrial({templateId,spec:submissionSpec},portal.catalogRevision,isRuleEnabled('r1'));
  const plan=trial?.current;
  const suggestion=trial?.suggestion;
  const paperDisplay=plan?.paper || spec.paper;
  const heroImageSrc=productType==='box'?'./assets/tea-box-hero.jpg':'./assets/voucher-stickers.jpg';
  const heroFrameClass=['dk-hero-frame',...CRAFT_OPTIONS.filter(c=>spec.finishes.includes(c.specName)).map(c=>'craft-'+c.key)].join(' ');
  const add=(...items:Message[])=>setMessages(old=>[...old,...items].slice(-60));
  const update=(next:Draft)=>{
    setError('');setPrevious(undefined);
    if (next.spec.product!==productType) {
      setVariant(0);setPicture(undefined);setShowDesign(false);
      setInquiryId('');
      setParams({}, {replace:true});
    }
    setDraft(next);
  };
  const setSpec=(spec:PrintSpec)=>update({...draft,spec});
  const switchSample=()=>{
    const next=sampleDraft(portal,productType==='box'?'coupon':'box');
    update(next);
    add(message('切换至「'+next.name+'」。'+describe(next.spec)+'。',{preview:true}));
  };
  const applyPlan=()=>{
    if (!suggestion || !isRuleEnabled('r1')) return;
    setPrevious(spec);
    setDraft({...draft,spec:{...spec,...suggestion.patch}});
    add(message('已采纳「'+suggestion.label+'」，同一印量下含税参考价节省 '+money(suggestion.saved)+'。'));
    flash('已按选定方案重新试算');
  };
  const openDesign=()=>{setShowDesign(true);switchStage('darkroom');};
  const handleIntentClick=(next:IntentKey)=>{
    setIntent(next);
    if (next==='photo') {
      add(message('可选择本机 JPG、PNG 作参考图，或先体验示例。只有提交询价时才会把所选原图保存在本机报价服务。'));
      fileInputRef.current?.click();
    } else if (next==='quote') switchStage('quote');
    else if (next==='consult') add(message('可以比较不同印量、调整工艺，或查看当前拼版是否还有降本空间。',{quickReplies:['换成3000'+unit+'报价','去掉UV','查看2D刀版图','怎么降本？']}));
    else openDesign();
  };

  const addPicture=async (file?:File)=>{
    if (uploading || reading) return;
    if (!file && !isRuleEnabled('r5')) {add(message('工艺建议已关闭，仍可上传本机参考图随单核对。'));return;}
    setUploading(true);
    try {
      const next:Picture=file? await readPicture(file,isRuleEnabled('r5')) : {
        preview:'./assets/competitor-box-ref.jpg',theme:'高级黑金',color:'',finishes:['烫金','击凸/压纹','覆哑膜'],
      };
      setPicture(next);
      setIntent('photo');
      switchStage('darkroom');
      if (file && !isRuleEnabled('r5')) add(message('已附上图片。当前已关闭取色建议，将由报价员核对。'));
    } catch (e) { add(message(e instanceof Error && e.name==='Error'?e.message:'图片无法读取，请换一张 JPG 或 PNG。')); }
    finally {setUploading(false);}
  };
  const applyDetectedCrafts=()=>{
    if (!picture || !isRuleEnabled('r5')) return;
    setSpec(applyPicture(spec,picture));
    setVariant(0);openDesign();
    add(message('已套用'+picture.theme+'配色与'+picture.finishes.join('、')+'。可在下方调整工艺，颜色和材质以实物打样为准。'));
  };

  const handleChatSend=(overrideText?:string)=>{
    const text=(overrideText || inputText).trim();
    if (!text || uploading || reading) return;
    setInputText('');
    add(message(text,{sender:'user'}));
    if (/查看.*(刀版|刀线)|2d刀版/i.test(text)) return switchStage('dieline');
    if (/正式报价单|我的询价|查报价进度/.test(text)) return switchStage('quote');
    if (/查.*(物流|生产进度)|^生产进度/.test(text)) return switchStage('track');
    if (/3d|三维|立体|看效果|看设计|方案[abc]/i.test(text)) {
      const key=text.match(/方案\s*([abc])/i)?.[1].toUpperCase();
      if (key) setVariant('ABC'.indexOf(key));
      openDesign();
      add(message(isPackaging(design)?'已打开立体预览。拖动旋转，也可以切换 A、B、C 三套方案。':'这类印品可切换三套平面效果。',{preview:true}));
      return;
    }
    if (/^(采纳|采用|接受)(降本|推荐|优化)(方案|建议)?[。！!]?$/.test(text)) {
      if (suggestion) { applyPlan();switchStage('darkroom'); }
      else add(message('暂无可直接采纳的方案，请先核对当前规格。'));
      return;
    }
    const {draft:next,switched,changes}=chatDraft(draft,text,portal);
    const n=next.spec.requestedNup;
    if (!validQty(next.spec.quantity || 0) || (next.spec.quantityOptions?.length || 0)>6) {
      add(message('请指定 1 至 1 亿的整数印量，一次最多比较 6 档。当前规格已保留。'));
      return;
    }
    if (n!==undefined && !validQty(n)) {add(message('拼数必须为正整数，已保留原方案。'));return;}
    if (n && plan?.max && n>plan.max && next.spec.size===boxSize && next.spec.paper===spec.paper && !switched) {
      add(message('这份规格最多 '+plan.max+' 拼，无法按 '+n+' 拼核价。已保留原方案。'));
      return;
    }
    if (changes.length || switched) {
      update(next);
      if (!switched && (next.spec.colorTheme!==spec.colorTheme || next.spec.brandName!==spec.brandName)) setShowDesign(true);
      switchStage('darkroom');
      add(message('已更新「'+next.name+'」。'+describe(next.spec)+'。'+(switched?'已按新品类重置样片规格。':'')+'按右侧最新试算结果核对后即可提交。',{preview:true}));
    } else if (/降本|省钱|省一点|拼版|几拼|\d+\s*拼|优化/.test(text)) {
      switchStage('darkroom');
      add(message(!plan?'请等本次试算完成。':suggestion
        ? '目前 '+plan.nup+' 拼。'+suggestion.label+'，同印量预计节省 '+money(suggestion.saved)+'，可在右侧采纳。'
        : '当前'+(plan.nup?plan.nup+' 拼':'需人工核价')+'。'+(plan.max?'理论上限 '+plan.max+' 拼。':'')+'暂无可自动采纳的更低报价。'));
    } else if (/交期|几天|多长时间|报价|多少钱|价格/.test(text)) {
      switchStage('darkroom');
      add(message(!plan?'正在试算，请查看右侧结果。':plan.total===null?'这份规格需要人工核价。':describe(spec)+'，含税参考价 '+money(plan.total)+'，预计定稿后 '+plan.leadDays+' 天。正式金额以发布版本为准。'));
    } else {
      add(message('我可以按印量、材质、尺寸和工艺试算。也可以打开「编辑规格」逐项核对。',{quickReplies:['改成1500'+unit,'开启局部UV','查看2D刀版图']}));
    }
  };

  const submitted=(id:string, submittedDraft:Draft = draft)=>{
    setNotif({text:id+' 已送核价',tone:'gold',to:'/?stage=quote&id='+id});
    const { spec, templateId, customer, name } = submittedDraft;
    setDraft({ spec, templateId, customer, name });
    if (spec.product !== productType) setVariant(0);
    setInquiryId(id);
    selectQuote(id);
    setPicture(undefined);
    add(message('已提交询价 '+id+'。可在正式报价单中查看当前进度。',{inquiryId:id}));
  };
  const handleQuickSubmitInquiry=async()=>{
    if (busy || reading || uploading || !trial || (spec.requestedNup && spec.requestedNup>trial.current.max)) return;
    setReading(true);
    const file=picture?.file;
    try {
      const fileData=file?await fileBase64(file):undefined;
      const response=await post({
        kind:'create',reference:trial.reference,fileData,
        request:{templateId,spec:submissionSpec,design,name:productName,customer:draft.customer,
          contact:'',po:'',due:'',origin:'暗房询价',description:describe(spec)+'。'+design.name+'，请核对规格与工艺。',
          file:file?{id:'',name:file.name,size:file.size}:undefined},
      },'已提交正式核价');
      if (response?.id) submitted(response.id);
      else retryTrial();
    } catch (e) {setError((e as Error).message);}
    finally {setReading(false);}
  };
  const pictureCard=picture && <div className="dk-msg ai">
    <div className="dk-ref-card">
      <img src={picture.preview} alt="本次参考图"/>
      <div className="dk-ref-card-body">
        <div className="dk-ins-head"><span>{picture.file?.name || '参考图示例'}</span><button type="button" className="text-link" onClick={()=>setPicture(undefined)}>移除</button></div>
        {isRuleEnabled('r5') && picture.theme ? <>
          <div className="dk-detect-tags">
            {picture.color && <span className="dk-detect-tag" style={{borderColor:picture.color}}>{picture.color}</span>}
            {[picture.theme,...picture.finishes].map(t=><span key={t} className="dk-detect-tag">{t}</span>)}
          </div>
          <span className="dk-subtle">{picture.file?'本机取色，工艺建议待确认。原图随询价提交。':'示例搭配，仅应用配色与工艺。'}</span>
          <button type="button" className="dk-btn-gold outline" onClick={applyDetectedCrafts}>套用建议至暗房画布</button>
        </> : <span className="dk-subtle">已附上原图，提交询价后可由报价员核对。</span>}
      </div>
    </div>
  </div>;
  return (
    <div className="dk-studio">
      {/* LEFT COLUMN (26%): AI PRINT DIRECTOR DRAWER */}
      <aside className="dk-col-chat" aria-label="AI 印艺总监对话">
        <div className="dk-panel-head">
          <div className="dk-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--dk-vermilion)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
            </svg>
            AI 印艺总监
          </div>
          <span className="dk-panel-badge">本机规则辅助</span>
        </div>

        <div className="dk-intent-bar">
          {(
            [
              ['design', '设计'],
              ['photo', '以图询价'],
              ['quote', '报价'],
              ['consult', '咨询'],
            ] as [IntentKey, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={'dk-intent-pill' + (intent === k ? ' active' : '')}
              onClick={() => handleIntentClick(k)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dk-chat-stream">
          {messages.map(m => (
            <div key={m.id} className={'dk-msg ' + m.sender}>
              <div className="dk-msg-meta">
                {m.sender === 'user' ? '您' : 'PrintAI 印艺总监'} · {m.time}
              </div>
              <div className="dk-msg-bubble">
                <div>{m.text}</div>
                {m.preview && <button type="button" className="text-link dk-preview-link" onClick={openDesign}>
                  {isPackaging(design)?'查看当前 3D 效果':'查看当前设计效果'} ↗
                </button>}
                {m.inquiryId && <Link className="text-link dk-preview-link" to={'/inquiries/'+m.inquiryId}>查看本单与效果稿 ↗</Link>}
                {m.quickReplies && (
                  <div className="dk-quick-replies">
                    {m.quickReplies.map(qr => (
                      <button key={qr} type="button" className="dk-quick-btn" onClick={() => handleChatSend(qr)}>
                        {qr}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {pictureCard}
          {messages.length===2 && !picture && stageTab==='darkroom' && plan && <div className="dk-msg ai">
            <div className="dk-msg-meta">PrintAI 印艺总监 · 当前试算</div>
            <div className="dk-msg-bubble">
              {suggestion ? <p>按 {quantityText(spec)} 比较，{suggestion.label}，含税可省 <strong>{money(suggestion.saved)}</strong>。采纳前请核对右侧规格。</p>
                : <p>{plan.total===null?'此单需要报价员核对。':'目前按'+plan.nup+'拼试算。可对比不同印量或修改材质。'}</p>}
              <div className="dk-quick-replies">
                <button type="button" className="dk-quick-btn" onClick={()=>switchStage('dieline')}>看拼版</button>
                <button type="button" className="dk-quick-btn" onClick={()=>setEditing(true)}>修改规格</button>
                <button type="button" className="dk-quick-btn" onClick={()=>setComparing(true)}>比较印量</button>
              </div>
            </div>
          </div>}
          <div ref={chatEndRef} />
        </div>

        <div className="dk-chat-composer">
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,image/png,image/jpeg"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) {
                void addPicture(f);
              }
              e.target.value = '';
            }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
            <button type="button" className="dk-upload-btn" disabled={uploading} onClick={() => void addPicture()}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="9" cy="9" r="2" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
              体验参考图示例
            </button>
            <button
              type="button"
              className="dk-btn-secondary"
              style={{ padding: '7px 10px', fontSize: 12 }}
              title="从本机选取实物照片"
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? '读取中…' : '上传本地图'}
            </button>
          </div>

          <form
            className="dk-input-row"
            onSubmit={e => {
              e.preventDefault();
              handleChatSend();
            }}
          >
            <input
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              placeholder="描述盒型、工艺或询问降本方案…"
              aria-label="向 AI 印艺总监提问"
            />
            <button type="submit" className="dk-send-btn" aria-label="发送消息">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </form>
        </div>
      </aside>

      {/* CENTER STAGE (50%): HERO DARKROOM VIEWING STAGE */}
      <section className="dk-col-stage" aria-label="暗房看色主舞台">
        <div className="dk-stage-top">
          <div className="dk-stage-pills" role="group" aria-label="工作台视图">
            <button type="button" className={'dk-stage-pill' + (stageTab === 'darkroom' ? ' active' : '')} onClick={() => switchStage('darkroom')}>
              暗房实样
            </button>
            <button type="button" className={'dk-stage-pill' + (stageTab === 'dieline' ? ' active' : '')} onClick={() => switchStage('dieline')}>
              2D 刀版图
            </button>
            <button type="button" className={'dk-stage-pill' + (stageTab === 'quote' ? ' active' : '')} onClick={() => switchStage('quote')}>
              正式报价单
              {pendingConfirmCount > 0 && <span className="dk-pill-count">{pendingConfirmCount}</span>}
            </button>
            <button type="button" className={'dk-stage-pill' + (stageTab === 'track' ? ' active' : '')} onClick={() => switchStage('track')}>
              生产进度
            </button>
          </div>
          <div className="dk-d50-badge">
            <span className="dk-d50-lamp" />
            屏幕模拟 · 以打样为准
          </div>
        </div>

        {/* STAGE TAB 1: DARKROOM REAL SAMPLE */}
        {stageTab === 'darkroom' && (
          <>
            <div className="dk-darkroom-canvas">
              <div className="dk-showcase-head">
                <div>
                  <h1 className="dk-showcase-title">{productName}</h1>
                  <div className="dk-showcase-sub">
                    <span>{PRODUCTS[productType].name} · {liveDesign?'设计预览':'参考样片'}</span>
                    <span className="dk-mono">{boxSize.replace(/×/g, ' × ')}</span>
                    <span>{paperDisplay}</span>
                  </div>
                </div>
                <div className="dk-showcase-actions">
                  {canShowPhoto && <button type="button" className="dk-btn-secondary" onClick={()=>setShowDesign(!showDesign)}>
                    {showDesign?'返回样片':isPackaging(design)?'3D 预览':'设计预览'}
                  </button>}
                  <button
                    type="button"
                    className="dk-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={switchSample}
                  >
                    切换样片：{productType === 'box' ? '兑换券' : '茶礼盒'}
                  </button>
                </div>
              </div>

              {liveDesign ? <div className="dk-live-design">
                <div className="dk-variants" role="group" aria-label="设计方案">
                  {designs.map((option,i)=><button type="button" key={option.id} aria-pressed={i===variant}
                    className={'dk-stage-pill'+(i===variant?' active':'')} onClick={()=>setVariant(i)}>{option.name}</button>)}
                </div>
                <ProductPreview design={design}/>
              </div> : <div className={heroFrameClass}>
                <img className="dk-hero-img" src={heroImageSrc} alt={productName+' · 工艺参考样片'}/>
                <div className="dk-sheen-layer dk-sheen-foil" />
                <div className="dk-sheen-layer dk-sheen-uv" />
                <div className="dk-sheen-layer dk-sheen-emboss" />
                <span className="dk-cal-tick dk-cal-tl" />
                <span className="dk-cal-tick dk-cal-tr" />
                <span className="dk-cal-tick dk-cal-bl" />
                <span className="dk-cal-tick dk-cal-br" />
                <div className="dk-frame-badges">
                  {CRAFT_OPTIONS.filter(c=>spec.finishes.includes(c.specName)).map(c => (
                    <span key={c.key} className={'dk-frame-chip' + (c.key === 'foil' ? ' gold' : '')}>
                      {c.badge}
                    </span>
                  ))}
                </div>
              </div>}
            </div>

            {/* Bottom Floating Glass Control Dock */}
            <div className="dk-control-dock">
              <div className="dk-dock-row">
                <span className="dk-dock-label">表面工艺</span>
                <div className="dk-craft-toggles">
                  {CRAFT_OPTIONS.map(c => (
                    <button
                      key={c.key}
                      type="button"
                      className={'dk-craft-toggle' + (spec.finishes.includes(c.specName) ? ' active' : '')}
                      aria-pressed={spec.finishes.includes(c.specName)}
                      onClick={() => setSpec(toggleFinish(spec,c.specName))}
                    >
                      <span className="dk-craft-dot" />
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="dk-dock-row">
                <button type="button" className="dk-dock-label dk-tier-link" onClick={()=>setComparing(true)} aria-label="查看阶梯含税总价">阶梯印量 ↗</button>
                <div className="dk-qty-pills">
                  {tiers.map(n=>{
                    const tier=trial?.tiers.find(t=>t.quantity===n);
                    return <button key={n} type="button" aria-pressed={qty===n}
                      className={'dk-qty-pill'+(qty===n?' active':'')} onClick={()=>setSpec({...spec,quantity:n})}>
                      <span className="dk-mono" style={{fontWeight:600}}>{n.toLocaleString('zh-CN')} {unit}</span>
                      <span className="dk-mono dk-qty-price">{!tier?trialError?'待重试':'试算中':tier.unitPrice===null?'待核价':'¥'+tier.unitPrice.toFixed(4)+'/'+unit}</span>
                    </button>;
                  })}
                  <button type="button" className="dk-qty-pill dk-custom-qty" onClick={()=>setEditing(true)} aria-label="自定义印量及规格">自定</button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* STAGE TAB 2: 2D DIELINE */}
        {stageTab === 'dieline' && (
          <div className="dk-stage-scroll">
            <DarkroomDieline spec={spec} plan={plan} />
          </div>
        )}

        {/* STAGE TAB 3: REAL FORMAL QUOTES FROM PORTAL API */}
        {stageTab === 'quote' && (
          <div className="dk-stage-scroll">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div className="dk-order-strip">
                {portal.inquiries.slice().sort((a,b)=>Number(b.id===activeInquiry?.id)-Number(a.id===activeInquiry?.id)).map(q => (
                  <button
                    key={q.id}
                    type="button"
                    className={'dk-order-tab' + (activeInquiry?.id === q.id ? ' active' : '')}
                    onClick={() => selectQuote(q.id)}
                  >
                    {q.sample?'示例 · ':''}{q.id} · {q.request.name.slice(0, 8)}
                  </button>
                ))}
              </div>
              <Link to="/inquiries" className="dk-btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}>
                全部询价台账 ({portal.inquiries.length})
              </Link>
            </div>

            {activeInquiry ? (
              <div className="dk-quote-paper">
                <div className="dk-quote-head">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span className="dk-serif" style={{ fontSize: 22, fontWeight: 700 }}>中华印刷 · {activeInquiry.offer?'正式报价单':activeInquiry.status==='已过期'?'已过期报价':'询价回执'}</span>
                      <span
                        className={
                          'dk-chip ' +
                          (activeInquiry.status === '待核价'
                            ? 'pricing'
                            : activeInquiry.status === '待您确认'
                              ? 'published'
                              : activeInquiry.status === '已过期'
                                ? 'expired'
                                : 'accepted')
                        }
                      >
                        {activeInquiry.status}
                      </span>
                    </div>
                    <div style={{ marginTop: 6, fontSize: 13, color: 'var(--dk-text-2)' }}>
                      询价单号 <span className="dk-mono" style={{ color: 'var(--dk-text-1)' }}>{activeInquiry.id}</span> · V{activeInquiry.version} · 客户：{activeInquiry.request.customer}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
                      {activeInquiry.offer ? `含税正式总价（税率 ${activeInquiry.offer.tax}%）` : activeInquiry.status==='已过期'?'请申请重新核价':'报价员精算核价中'}
                    </div>
                    <div className="dk-quote-total dk-tnum">
                      {activeInquiry.offer ? money(activeInquiry.offer.total) : activeInquiry.status==='已过期'?'已过期':'待发布'}
                    </div>
                    {activeInquiry.offer && (
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-2)', marginTop: 2 }}>
                        换算单价 ¥{activeInquiry.offer.unitPrice.toFixed(4)} / {PRODUCTS[activeInquiry.request.spec.product!].unit}
                      </div>
                    )}
                  </div>
                </div>

                <div className="dk-flow-stepper">
                  <div className="dk-flow-step done">客户提交询价</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待核价' ? 'current' : 'done')}>报价员核成本</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待核价' ? '' : activeInquiry.status === '待您确认' ? 'done' : 'done')}>营业员审批发布</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待您确认' ? 'current' : activeInquiry.status === '已接受' || activeInquiry.status === '已登记' ? 'done' : '')}>客户接受报价</div>
                </div>

                <div className="dk-spec-grid-3">
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">印品项目</div>
                    <div className="dk-spec-cell-v">{activeInquiry.request.name}</div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">订购数量与尺寸</div>
                    <div className="dk-spec-cell-v dk-mono">
                      {quantityText(activeInquiry.request.spec)} · {activeInquiry.request.spec.size}
                    </div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">主要用纸</div>
                    <div className="dk-spec-cell-v">{activeInquiry.offer?.paper || activeInquiry.request.spec.paper}</div>
                  </div>
                  <div className="dk-spec-cell" style={{ gridColumn: 'span 2' }}>
                    <div className="dk-spec-cell-k">表面工艺与制作要求</div>
                    <div className="dk-spec-cell-v">
                      {finishText(activeInquiry.request.spec,'按确认规格')}
                    </div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">预计交期</div>
                    <div className="dk-spec-cell-v">
                      {activeInquiry.offer ? `${activeInquiry.offer.leadDays} 天` : activeInquiry.request.due || '核价后确认'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--dk-border-subtle)' }}>
                  <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
                    正式金额以本版报价单为准，交期从定稿后起算。
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link to={'/inquiries/' + activeInquiry.id} className="dk-btn-secondary">
                      详情与打印
                    </Link>
                    {activeInquiry.status === '待核价' && !portal.customerOnly && (
                      <button
                        type="button"
                        className="dk-btn-gold"
                        onClick={() => navigate(`/admin/costing?id=${activeInquiry.id}`)}
                      >
                        前往管理后台核价
                      </button>
                    )}
                    {activeInquiry.status === '待您确认' && (
                      <button
                        type="button"
                        className="dk-btn-success"
                        disabled={busy || !activeInquiry.offer}
                        onClick={() => setAcceptId(activeInquiry.offer!.id)}
                      >
                        确认接受报价
                      </button>
                    )}
                    {track && (
                      <button type="button" className="dk-btn-primary" onClick={() => switchStage('track')}>
                        查看模拟生产进度
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="dk-quote-paper">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 600 }}>{targetId?'未找到对应询价':portal.inquiries.length?'请选择上方的询价单':'尚未提交本次正式核价'}</div>
                    <div style={{ color: 'var(--dk-text-2)', marginTop: 4 }}>
                      可在全部询价中查看已有记录，或返回暗房打样。
                    </div>
                  </div>
                  <button type="button" className="dk-btn-primary" onClick={()=>switchStage('darkroom')}>
                    返回暗房
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STAGE TAB 4: LIVE PRODUCTION & LOGISTICS TRACKING */}
        {stageTab==='track' && !activeOrder && <div className="dk-stage-scroll">
          <div className="dk-tracker-card">
            <h3>{trackingInquiry && activeInquiry ? '本单还没有模拟工单' : '模拟工单已撤回或不存在'}</h3>
            {trackingInquiry && activeInquiry && <p>{activeInquiry.id} · V{activeInquiry.version}，接受报价时可选择模拟生产。</p>}
            {orderInquiry && <button type="button" className="dk-btn-secondary" onClick={()=>selectQuote(orderInquiry.id)}>返回本单报价</button>}
          </div>
          {atelier.orders.length>0 && <><p>查看其他模拟工单</p><div className="dk-order-strip">
            {atelier.orders.map(o=><button key={o.id} className="dk-order-tab" onClick={()=>selectOrder(o.id)}>{o.product}</button>)}
          </div></>}
        </div>}
        {stageTab === 'track' && activeOrder && (
          <div className="dk-stage-scroll">
            <div className="dk-order-strip">
              {atelier.orders.map(o => (
                <button
                  key={o.id}
                  type="button"
                  className={'dk-order-tab' + (o.id === activeOrder.id ? ' active' : '')}
                  onClick={() => selectOrder(o.id)}
                >
                  {o.id.replace('PO-2026-', 'PO-')} · {o.product.split('·')[0].trim()}
                </button>
              ))}
            </div>

            <div className="dk-tracker-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <img
                    src={orderImageSrc(activeOrder.img)}
                    alt={activeOrder.product}
                    style={{ width: 74, height: 56, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--dk-border-default)' }}
                  />
                  <div>
                    <div className="dk-serif" style={{ fontSize: 20, fontWeight: 700 }}>{activeOrder.product}</div>
                    <div style={{ fontSize: 13, color: 'var(--dk-text-2)', marginTop: 2 }}>
                      模拟工单 <span className="dk-mono">{activeOrder.id}</span> · {activeOrder.qtyText} · 预计交付{' '}
                      <span className="dk-mono" style={{ color: 'var(--dk-gold-bright)' }}>{activeOrder.due}</span>
                    </div>
                  </div>
                </div>
                {!portal.customerOnly && (
                  <button type="button" className="dk-btn-secondary" onClick={() => navigate('/admin/production')}>
                    去管理后台推进工序
                  </button>
                )}
              </div>

              <div className="dk-track-grid">
                {PRODUCTION_STAGES.map((st, idx) => {
                  const done = idx < activeOrder.stageIndex;
                  const current = idx === activeOrder.stageIndex;
                  return (
                    <div key={st} className={'dk-stage-node' + (done ? ' done' : current ? ' current' : '')}>
                      <div className="dk-stage-dot">
                        {done ? (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        ) : (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="4" />
                          </svg>
                        )}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{st}</div>
                      <div style={{ fontSize: 11, color: done ? 'var(--dk-success)' : current ? 'var(--dk-vermilion)' : 'var(--dk-text-3)' }}>
                        {done ? '已完成' : current ? '当前工序' : '待排程'}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">当前承印机台与车间状态</div>
                  <div className="dk-spec-cell-v">{activeOrder.machine} · {PRODUCTION_STAGES[activeOrder.stageIndex]}</div>
                </div>
                <div className="dk-spec-cell">
                  <div className="dk-spec-cell-k">物流单号与签收状态</div>
                  <div className="dk-spec-cell-v dk-mono">
                    {activeOrder.trackingNo ? `模拟物流 ${activeOrder.trackingNo}` : '模拟发货后生成演示运单'}
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--dk-text-2)', marginBottom: 8 }}>模拟车间与物流轨迹 · 未接入生产系统</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {activeOrder.logs
                    .slice()
                    .reverse()
                    .map((log, i) => (
                      <div
                        key={i}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 10,
                          background: 'var(--dk-well)',
                          border: '1px solid var(--dk-border-subtle)',
                          fontSize: 13,
                          color: 'var(--dk-text-2)',
                        }}
                      >
                        {log}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* RIGHT COLUMN (24%): LIVE SPEC & AI COST-SAVER INSPECTOR */}
      <aside className="dk-col-inspector" aria-label="实时规格与降本估算">
        <div className="dk-panel-head">
          <div className="dk-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--dk-info)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
            {stageTab==='quote'?'报价与交付':stageTab==='track'?'关联询价':'实时规格与降本估算'}
          </div>
        </div>

        {stageTab==='quote' || stageTab==='track' ?
          <ReviewInspector q={reviewedInquiry} onReturn={()=>switchStage('darkroom')}
            onAccept={()=>setAcceptId(reviewedInquiry?.offer?.id || '')}/> :
          <DraftInspector draft={draft} trial={trial} trialError={trialError} retryTrial={retryTrial}
            edit={()=>setEditing(true)} restore={()=>setSpec({...spec,requestedNup:undefined})}
            apply={applyPlan} canSuggest={isRuleEnabled('r1')} revert={previous?()=>setSpec(previous):undefined}
            advanced={()=>setAdvancedModal({...draft,spec:submissionSpec,design,initialFile:picture?.file,withFile:true})}
            submit={handleQuickSubmitInquiry} error={error} busy={busy || reading || uploading}/>}
      </aside>

      {comparing && <Modal title="阶梯印量对比" onClose={()=>setComparing(false)}>
        <div className="stack">
          <p>{productName} · {spec.size} · {paperDisplay}</p>
          <p className="dk-subtle">按当前工艺与拼法分别试算。选择一档作为本次主报价数量。</p>
          {!trial ? <p>{trialError || '正在试算…'}</p> : <div className="dk-tier-list">
            <div><span>印量</span><span>换算单价</span><span>含税总额</span></div>
            {trial.tiers.map(t=><button key={t.quantity} type="button" aria-pressed={qty===t.quantity}
              onClick={()=>{setSpec({...spec,quantity:t.quantity});setComparing(false);}}>
              <span>{t.quantity.toLocaleString()} {unit}</span>
              <span>{t.unitPrice===null?'—':'¥'+t.unitPrice.toFixed(4)}</span>
              <strong>{t.total===null?'待核价':money(t.total)}</strong>
            </button>)}
          </div>}
        </div>
      </Modal>}
      {advancedModal && <CustomerForm start={advancedModal} onDone={submitted} onClose={()=>setAdvancedModal(undefined)}/>}
      {editing && <DraftEditor value={draft} onSave={next=>{
        update(next);setEditing(false); if (next.spec.brandName!==spec.brandName) setShowDesign(true);
        add(message('打样规格已更新。'+describe(next.spec)+'。',{preview:true}));
      }} close={()=>setEditing(false)}/>}
      {reviewedInquiry?.offer && acceptId===reviewedInquiry.offer.id && <AcceptOffer q={reviewedInquiry}
        onClose={()=>setAcceptId('')} onDone={simulate=>{
          if (simulate) selectOrder(acceptId.replace('BJ-','PO-'));
        }}/>}
    </div>
  );
}
