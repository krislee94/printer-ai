import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useFlash, usePortal, usePost } from '../quotation/session';
import { generateDesigns, parseRequirement } from '../services/ai';
import { money } from '../services/utils';
import { PRODUCTION_STAGES, useAtelier } from '../atelier/store';
import DarkroomDieline from '../components/DarkroomDieline';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import type { PrintSpec, ProductType } from '../types';
import type { PublicInquiry } from '../quotation/model';

type StageTab = 'darkroom' | 'dieline' | 'quote' | 'track';
type IntentKey = 'design' | 'photo' | 'quote' | 'consult';

interface CraftOption {
  key: 'foil' | 'uv' | 'emboss' | 'matte';
  label: string;
  specName: string;
  badge: string;
  delta: number;
}

const CRAFT_OPTIONS: CraftOption[] = [
  { key: 'foil', label: '烫哑金', specName: '烫金', badge: '烫哑金光效开启', delta: 1.6 },
  { key: 'uv', label: '局部UV', specName: '局部UV', badge: '局部 UV 高光', delta: 0.95 },
  { key: 'emboss', label: '击凸压纹', specName: '击凸/压纹', badge: '多阶击凸压纹', delta: 1.1 },
  { key: 'matte', label: '覆哑膜', specName: '覆哑膜', badge: '触感哑膜漫反射', delta: 0.65 },
];

interface DarkroomChatMsg {
  id: string;
  sender: 'user' | 'ai';
  time: string;
  text: string;
  image?: string;
  detectedTags?: string[];
  canApply?: boolean;
  quickReplies?: string[];
}

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function computeTierPrice(qty: number, crafts: Record<CraftOption['key'], boolean>, optimized: boolean) {
  const baseByQty: Record<number, number> = { 500: 15.9, 1000: 12.15, 3000: 8.25 };
  const base = baseByQty[qty] ?? (qty < 800 ? 15.9 : qty < 2000 ? 12.15 : 8.25);
  const craftAdd = CRAFT_OPTIONS.reduce((sum, c) => (crafts[c.key] ? sum + c.delta : sum), 0);
  const rawUnit = base + craftAdd;
  const unit = optimized ? Number((rawUnit * 0.852).toFixed(2)) : Number(rawUnit.toFixed(2));
  const low = Number((unit * 0.92).toFixed(2));
  const high = Number((unit * 1.08).toFixed(2));
  const savings = Math.round(rawUnit * qty * 0.148);
  return { unit, low, high, totalLow: Math.round(low * qty), totalHigh: Math.round(high * qty), savings };
}

const INITIAL_MESSAGES: DarkroomChatMsg[] = [
  {
    id: 'm1',
    sender: 'user',
    time: '11:28',
    text: '我们需要定制一批「山岚茶集 · 云雾高山茶」双罐抽屉礼盒，尺寸 240×180×65mm，首单 1,000 套，想要森林绿特种纸配哑金线条和山峦击凸质感。',
  },
  {
    id: 'm2',
    sender: 'ai',
    time: '11:28',
    text: '已为您在右侧 D50 暗房加载「山岚茶集」实样渲染，默认匹配 350g 森林绿细纹特种纸 + 烫哑金 + 击凸压纹 + 覆哑膜。您可以在下方悬浮控制坞实时开关工艺，或直接切换 500 / 1,000 / 3,000 套阶梯印量。',
  },
  {
    id: 'm3',
    sender: 'ai',
    time: '11:29',
    text: '同时检测到降本机会：将盒高由 65mm 微调至 63mm，大度全开纸可由 4 拼升为 5 拼，1,000 套可直省 ¥2,480（单套降本 14.8%），可在右侧卡片一键采纳。',
  },
];

export default function Workspace() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const portal = usePortal();
  const flash = useFlash();
  const { post, busy } = usePost();
  const { data: atelier, setSelectedTrackOrderId, spawnOrderFromInquiry, setNotif, isRuleEnabled } = useAtelier();

  const initialStage = (searchParams.get('stage') as StageTab) || 'darkroom';
  const [stageTab, setStageTab] = useState<StageTab>(
    ['darkroom', 'dieline', 'quote', 'track'].includes(initialStage) ? initialStage : 'darkroom',
  );
  const [intent, setIntent] = useState<IntentKey>('design');
  const [qty, setQty] = useState<number>(1000);
  const [optimized, setOptimized] = useState<boolean>(false);
  const [productName, setProductName] = useState<string>('山岚茶集 · 云雾高山茶礼盒');
  const [productType, setProductType] = useState<ProductType>('box');
  const [paperName, setPaperName] = useState<string>('350g 白卡纸');
  const [paperDisplay, setPaperDisplay] = useState<string>('350g 森林绿细纹特种纸');
  const [crafts, setCrafts] = useState<Record<CraftOption['key'], boolean>>({
    foil: true,
    uv: false,
    emboss: true,
    matte: true,
  });
  const [messages, setMessages] = useState<DarkroomChatMsg[]>(INITIAL_MESSAGES);
  const [inputText, setInputText] = useState('');
  const [activeInquiryId, setActiveInquiryId] = useState<string | null>(null);
  const [advancedModal, setAdvancedModal] = useState<StartRequest | undefined>();

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const paramStage = searchParams.get('stage') as StageTab | null;
    if (paramStage && ['darkroom', 'dieline', 'quote', 'track'].includes(paramStage)) {
      setStageTab(paramStage);
    }
  }, [searchParams]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const switchStage = (next: StageTab) => {
    setStageTab(next);
    if (next === 'darkroom') {
      setSearchParams({}, { replace: true });
    } else {
      setSearchParams({ stage: next }, { replace: true });
    }
  };

  const pricing = useMemo(() => computeTierPrice(qty, crafts, optimized), [qty, crafts, optimized]);
  const tier500 = useMemo(() => computeTierPrice(500, crafts, optimized), [crafts, optimized]);
  const tier1000 = useMemo(() => computeTierPrice(1000, crafts, optimized), [crafts, optimized]);
  const tier3000 = useMemo(() => computeTierPrice(3000, crafts, optimized), [crafts, optimized]);

  const activeFinishes = useMemo(
    () => CRAFT_OPTIONS.filter(c => crafts[c.key]).map(c => c.specName),
    [crafts],
  );
  const activeCraftLabels = useMemo(
    () => CRAFT_OPTIONS.filter(c => crafts[c.key]).map(c => c.label),
    [crafts],
  );

  const boxSize = optimized ? '240×180×63mm' : '240×180×65mm';
  const showFiveUpRule = isRuleEnabled('r1');
  const photoRuleEnabled = isRuleEnabled('r5');

  const pendingConfirmCount = portal.inquiries.filter(q => q.status === '待您确认').length;
  const activeInquiry: PublicInquiry | undefined = useMemo(() => {
    if (activeInquiryId) {
      return portal.inquiries.find(q => q.id === activeInquiryId);
    }
    return portal.inquiries.find(q => q.status === '待您确认') || portal.inquiries[0];
  }, [activeInquiryId, portal.inquiries]);

  const activeOrder = useMemo(
    () => atelier.orders.find(o => o.id === atelier.selectedTrackOrderId) || atelier.orders[0],
    [atelier.orders, atelier.selectedTrackOrderId],
  );

  const toggleCraft = (key: CraftOption['key']) => {
    setCrafts(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleIntentClick = (next: IntentKey) => {
    setIntent(next);
    if (next === 'photo') {
      triggerCompetitorDemo();
    } else if (next === 'quote') {
      switchStage('quote');
    } else if (next === 'consult') {
      setMessages(prev => [
        ...prev,
        {
          id: 'ai-' + Date.now(),
          sender: 'ai',
          time: nowHHMM(),
          text: '您可以直接问我纸张克重替代、拼版开度省钱、烫金/击凸工艺搭配或交期安排。例如输入「换成 3000 套怎么降本」或「哑膜和触感膜区别」。',
          quickReplies: ['换成 3000 套报价', '开启局部 UV 对比', '查看 2D 刀版图'],
        },
      ]);
    } else {
      switchStage('darkroom');
    }
  };

  const triggerCompetitorDemo = (customImageUrl?: string) => {
    const imgSrc = customImageUrl || '/assets/competitor-box-ref.jpg';
    const ts = nowHHMM();
    setMessages(prev => [
      ...prev,
      {
        id: 'u-photo-' + Date.now(),
        sender: 'user',
        time: ts,
        text: '这是客户发来的竞品参考样盒实拍，帮我识别盒型、纸张与工艺并按我们尺寸估价。',
        image: imgSrc,
      },
      {
        id: 'a-photo-' + (Date.now() + 1),
        sender: 'ai',
        time: ts,
        text: photoRuleEnabled
          ? '已完成竞品实物多模态工艺拆解（置信度 96%）：识别为硬质翻盖礼盒、350g 细布纹特种纸覆哑膜，封面采用金属红铜/哑金电化铝烫印与 0.8mm 多阶击凸。点击下方按钮可直接套用到暗房画布重算参考价。'
          : '已接收竞品样盒参考图（当前后台已关闭自动拆解规则，已为您记录至询价附件）。',
        detectedTags: photoRuleEnabled
          ? ['350g 布纹特种纸', '烫哑金/红铜金', '多阶击凸压纹', '触感覆哑膜']
          : undefined,
        canApply: photoRuleEnabled,
      },
    ]);
    flash('AI 视觉引擎已识别竞品工艺结构');
  };

  const applyDetectedCrafts = () => {
    setCrafts({ foil: true, uv: false, emboss: true, matte: true });
    setPaperDisplay('350g 布纹特种纸（竞品对标）');
    switchStage('darkroom');
    flash('已将识别工艺套用至暗房画布并刷新阶梯参考价');
  };

  const handleChatSend = (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text) return;
    setInputText('');
    const ts = nowHHMM();

    const parsed = parseRequirement(text, {
      product: productType,
      quantity: qty,
      size: boxSize,
      paper: paperName,
      finishes: activeFinishes,
      notes: [],
    });

    let aiReply = '';
    if (/3000|3,000|三千/.test(text)) {
      setQty(3000);
      const p3 = computeTierPrice(3000, crafts, optimized);
      aiReply = `已将印量切换至 3,000 套：参考单价降至 ¥${p3.low}–¥${p3.high}/套（约 ¥${p3.totalLow.toLocaleString()}–¥${p3.totalHigh.toLocaleString()}）。大印量平张胶印摊薄版费显著，如需锁定正式价可直接点击右侧「提交正式核价」。`;
    } else if (/500|五百/.test(text)) {
      setQty(500);
      const p5 = computeTierPrice(500, crafts, optimized);
      aiReply = `已切换为 500 套首批试单：参考单价 ¥${p5.low}–¥${p5.high}/套。建议搭配 5 拼开度节省首版大纸损耗。`;
    } else if (/UV|uv|亮光/.test(text)) {
      setCrafts(prev => ({ ...prev, uv: true }));
      switchStage('darkroom');
      aiReply = '已在暗房开启「局部 UV」高光图层（单套工艺增加 ¥0.95），可在中央画布直接观察山峦线条的哑亮对比光效。';
    } else if (/刀版|展开|尺寸|出血/.test(text)) {
      switchStage('dieline');
      aiReply = `已为您切换至 2D 刀版展开图（成品 ${boxSize}，含 3.0mm 标准出血与压痕折线），支持单独开关模切线、折线与烫金定位层。`;
    } else if (/5拼|降本|省钱|优化/.test(text)) {
      setOptimized(true);
      aiReply = '已为您采纳「5 拼开度降本方案」：盒高微调 2mm（65→63mm），纸张利用率由 74.2% 提升至 91.4%，单套直降 14.8%，右侧估算单价已同步刷新。';
    } else if (/兑换券|书店/.test(text)) {
      setProductType('coupon');
      setProductName('云上书店 · 年度典藏兑换券');
      setPaperName('140g 哑铜纸');
      setPaperDisplay('140g 哑铜纸（专色+烫金）');
      switchStage('darkroom');
      aiReply = '已为您切换暗房样片至「云上书店 · 年度典藏兑换券」，默认配置 140g 哑铜纸与红黑烫金方案。';
    } else if (parsed.changes.length > 0) {
      if (parsed.spec.quantity) setQty(parsed.spec.quantity);
      if (parsed.spec.paper) {
        setPaperName(parsed.spec.paper);
        setPaperDisplay(parsed.spec.paper);
      }
      aiReply = `已从您的描述中识别并同步：${parsed.changes.join('、')}。右侧实时规格与阶梯参考价已同步更新，满意后点击「提交正式核价」即可流转至中华印刷报价员精算。`;
    } else {
      aiReply = `收到需求：「${text}」。当前方案为「${productName}」（${boxSize} · ${qty.toLocaleString()} 套 · ${activeCraftLabels.join(' + ') || '基础素面'}），预估参考单价 ¥${pricing.low}–¥${pricing.high}/套。您可继续微调工艺，或一键提交正式核价。`;
    }

    setMessages(prev => [
      ...prev,
      { id: 'u-' + Date.now(), sender: 'user', time: ts, text },
      { id: 'a-' + (Date.now() + 1), sender: 'ai', time: ts, text: aiReply },
    ]);
  };

  const handleQuickSubmitInquiry = async () => {
    const tpl =
      portal.templates.find(t => t.product === productType) ||
      portal.templates.find(t => t.id === 'T-box') ||
      portal.templates[0];
    if (!tpl) {
      flash('当前暂无可用产品模板，请先在后台启用模板');
      return;
    }
    const spec: PrintSpec = {
      product: tpl.product,
      quantity: qty,
      quantityOptions: [500, 1000, 3000],
      size: boxSize,
      paper: paperName,
      finishes: activeFinishes.length ? activeFinishes : ['覆哑膜'],
      brandName: productName.split('·')[0].trim(),
      colorTheme: '森林绿',
      style: '暗房定制',
      notes: [],
    };
    const design = generateDesigns(spec, 1)[1];
    const result = await post(
      {
        kind: 'create',
        request: {
          spec,
          templateId: tpl.id,
          name: `${productName}${optimized ? '（5拼降本版）' : ''}`,
          customer: '山岚茶集科技有限公司',
          contact: '林致远 · 138-0000-8812',
          po: `PO-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 8999))}`,
          due: '9 个工作日内',
          description: `暗房工作台提交：${boxSize}，${paperDisplay}，${activeCraftLabels.join('、') || '无特殊工艺'}，${optimized ? '已采纳 AI 5拼降本方案（省 14.8%）' : '标准 4 拼开度'}`,
          origin: '暗房 AI 工作台',
          design,
        },
      },
      '正式核价需求已送达中华印刷后台台账',
    );
    if (result?.id) {
      setActiveInquiryId(result.id);
      switchStage('quote');
      setNotif({
        text: `新询价 ${result.id} 待报价员核价`,
        tone: 'alert',
        to: '/admin/costing',
      });
    }
  };

  const handleAcceptPublishedQuote = async (q: PublicInquiry) => {
    if (!q.offer) return;
    const res = await post(
      { kind: 'accept', id: q.id, revision: q.revision, offerId: q.offer.id, note: '客户在暗房工作台在线签收确认' },
      '正式报价单已签收确认，并同步生成生产排产工单',
    );
    if (res) {
      spawnOrderFromInquiry(q);
      switchStage('track');
    }
  };

  const heroImageSrc = productType === 'box' ? '/assets/tea-box-hero.jpg' : '/assets/voucher-stickers.jpg';

  const heroFrameClass = [
    'dk-hero-frame',
    crafts.foil ? 'craft-foil' : '',
    crafts.uv ? 'craft-uv' : '',
    crafts.emboss ? 'craft-emboss' : '',
    crafts.matte ? 'craft-matte' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="dk-studio">
      {/* LEFT COLUMN (26%): AI PRINT DIRECTOR DRAWER */}
      <aside className="dk-col-chat" aria-label="AI 印艺总监对话">
        <div className="dk-panel-head">
          <div className="dk-panel-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#E11D48" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
            </svg>
            AI 印艺总监
          </div>
          <span className="dk-panel-badge">D50 校色就绪</span>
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
                {m.sender === 'user' ? '山岚茶集 · 品牌采购' : 'PrintAI 印艺总监'} · {m.time}
              </div>
              <div className="dk-msg-bubble">
                <div>{m.text}</div>
                {m.image && (
                  <div className="dk-ref-card">
                    <img src={m.image} alt="竞品参考样盒" />
                  </div>
                )}
                {m.detectedTags && (
                  <div className="dk-ref-card" style={{ marginTop: 8 }}>
                    <div className="dk-ref-card-body">
                      <div className="dk-detect-tags">
                        {m.detectedTags.map(t => (
                          <span key={t} className="dk-detect-tag">{t}</span>
                        ))}
                      </div>
                      {m.canApply && (
                        <button type="button" className="dk-btn-gold outline" style={{ width: '100%', padding: '6px 10px' }} onClick={applyDetectedCrafts}>
                          套用竞品工艺至暗房画布
                        </button>
                      )}
                    </div>
                  </div>
                )}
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
          <div ref={chatEndRef} />
        </div>

        <div className="dk-chat-composer">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) {
                triggerCompetitorDemo(URL.createObjectURL(f));
              }
              e.target.value = '';
            }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
            <button type="button" className="dk-upload-btn" onClick={() => triggerCompetitorDemo()}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="9" cy="9" r="2" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
              上传竞品照片识工艺
            </button>
            <button
              type="button"
              className="dk-btn-secondary"
              style={{ padding: '7px 10px', fontSize: 12 }}
              title="从本机选取实物照片"
              onClick={() => fileInputRef.current?.click()}
            >
              本地图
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
          <div className="dk-stage-pills" role="tablist">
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
            D50 · 5000K · ΔE &lt; 1.2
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
                    <span>{productType === 'box' ? '抽屉式双罐精品礼盒' : '烫金特种印品'}</span>
                    <span className="dk-mono">{boxSize.replace(/×/g, ' × ')}</span>
                    <span>{paperDisplay}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="dk-btn-secondary"
                    style={{ padding: '5px 10px', fontSize: 12 }}
                    onClick={() => {
                      if (productType === 'box') {
                        setProductType('coupon');
                        setProductName('云上书店 · 年度典藏兑换券');
                        setPaperName('140g 哑铜纸');
                        setPaperDisplay('140g 哑铜纸 · 烫哑金');
                      } else {
                        setProductType('box');
                        setProductName('山岚茶集 · 云雾高山茶礼盒');
                        setPaperName('350g 白卡纸');
                        setPaperDisplay('350g 森林绿细纹特种纸');
                      }
                    }}
                  >
                    切换样片：{productType === 'box' ? '兑换券' : '茶礼盒'}
                  </button>
                </div>
              </div>

              <div className={heroFrameClass}>
                <img className="dk-hero-img" src={heroImageSrc} alt={productName} />
                <div className="dk-sheen-layer dk-sheen-foil" />
                <div className="dk-sheen-layer dk-sheen-uv" />
                <div className="dk-sheen-layer dk-sheen-emboss" />
                <span className="dk-cal-tick dk-cal-tl" />
                <span className="dk-cal-tick dk-cal-tr" />
                <span className="dk-cal-tick dk-cal-bl" />
                <span className="dk-cal-tick dk-cal-br" />
                <div className="dk-frame-badges">
                  {CRAFT_OPTIONS.filter(c => crafts[c.key]).map(c => (
                    <span key={c.key} className={'dk-frame-chip' + (c.key === 'foil' ? ' gold' : '')}>
                      {c.badge}
                    </span>
                  ))}
                </div>
              </div>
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
                      className={'dk-craft-toggle' + (crafts[c.key] ? ' active' : '')}
                      onClick={() => toggleCraft(c.key)}
                    >
                      <span className="dk-craft-dot" />
                      <span>{c.label}</span>
                      <span className="dk-mono" style={{ fontSize: 12, opacity: 0.85 }}>+¥{c.delta.toFixed(2)}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="dk-dock-row">
                <span className="dk-dock-label">阶梯印量</span>
                <div className="dk-qty-pills">
                  {[
                    { n: 500, p: tier500.unit },
                    { n: 1000, p: tier1000.unit },
                    { n: 3000, p: tier3000.unit },
                  ].map(tier => (
                    <button
                      key={tier.n}
                      type="button"
                      className={'dk-qty-pill' + (qty === tier.n ? ' active' : '')}
                      onClick={() => setQty(tier.n)}
                    >
                      <span className="dk-mono" style={{ fontWeight: 600 }}>{tier.n.toLocaleString()} 套</span>
                      <span className="dk-mono dk-qty-price">¥{tier.p.toFixed(2)}/套</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* STAGE TAB 2: 2D DIELINE */}
        {stageTab === 'dieline' && (
          <div className="dk-stage-scroll">
            <DarkroomDieline size={boxSize} optimized={optimized} />
          </div>
        )}

        {/* STAGE TAB 3: REAL FORMAL QUOTES FROM PORTAL API */}
        {stageTab === 'quote' && (
          <div className="dk-stage-scroll">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
              <div className="dk-order-strip">
                {portal.inquiries.slice(0, 5).map(q => (
                  <button
                    key={q.id}
                    type="button"
                    className={'dk-order-tab' + (activeInquiry?.id === q.id ? ' active' : '')}
                    onClick={() => setActiveInquiryId(q.id)}
                  >
                    {q.id} · {q.request.name.slice(0, 8)}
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
                      <span className="dk-serif" style={{ fontSize: 22, fontWeight: 700 }}>中华印刷 · 正式报价单</span>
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
                      {activeInquiry.offer ? `含税正式总价（税率 ${activeInquiry.offer.tax}%）` : '报价员精算核价中'}
                    </div>
                    <div className="dk-quote-total dk-tnum">
                      {activeInquiry.offer ? money(activeInquiry.offer.total) : '待发布'}
                    </div>
                    {activeInquiry.offer && (
                      <div className="dk-mono" style={{ fontSize: 12, color: 'var(--dk-text-2)', marginTop: 2 }}>
                        换算单价 ¥{activeInquiry.offer.unitPrice.toFixed(2)} / 件
                      </div>
                    )}
                  </div>
                </div>

                <div className="dk-flow-stepper">
                  <div className="dk-flow-step done">客户提交询价</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待核价' ? 'current' : 'done')}>报价员核成本</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待核价' ? '' : activeInquiry.status === '待您确认' ? 'done' : 'done')}>营业员审批发布</div>
                  <div className={'dk-flow-step ' + (activeInquiry.status === '待您确认' ? 'current' : activeInquiry.status === '已接受' || activeInquiry.status === '已登记' ? 'done' : '')}>客户确认下单</div>
                </div>

                <div className="dk-spec-grid-3">
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">印品项目</div>
                    <div className="dk-spec-cell-v">{activeInquiry.request.name}</div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">订购数量与尺寸</div>
                    <div className="dk-spec-cell-v dk-mono">
                      {(activeInquiry.offer?.quantity ?? activeInquiry.request.spec.quantity ?? 0).toLocaleString()} 件 · {activeInquiry.request.spec.size}
                    </div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">主要用纸</div>
                    <div className="dk-spec-cell-v">{activeInquiry.offer?.paper || activeInquiry.request.spec.paper}</div>
                  </div>
                  <div className="dk-spec-cell" style={{ gridColumn: 'span 2' }}>
                    <div className="dk-spec-cell-k">表面工艺与制作要求</div>
                    <div className="dk-spec-cell-v">
                      {activeInquiry.request.spec.finishes.join('、') || '按模板标准工艺'}
                    </div>
                  </div>
                  <div className="dk-spec-cell">
                    <div className="dk-spec-cell-k">承诺交期</div>
                    <div className="dk-spec-cell-v">
                      {activeInquiry.offer ? `${activeInquiry.offer.leadDays} 个工作日` : activeInquiry.request.due || '核价后确认'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--dk-border-subtle)' }}>
                  <div style={{ fontSize: 12, color: 'var(--dk-text-3)' }}>
                    严格遵循对客透明报价规范：仅展示对客含税价、规格与交期，隐藏内部成本、采购价与加价依据。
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
                        disabled={busy}
                        onClick={() => handleAcceptPublishedQuote(activeInquiry)}
                      >
                        确认下单并排产
                      </button>
                    )}
                    {(activeInquiry.status === '已接受' || activeInquiry.status === '已登记') && (
                      <button type="button" className="dk-btn-primary" onClick={() => switchStage('track')}>
                        查看生产进度
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="dk-quote-paper">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 600 }}>尚未提交本次正式核价</div>
                    <div style={{ color: 'var(--dk-text-2)', marginTop: 4 }}>
                      请在暗房确认工艺与印量后点击右侧「提交正式核价」，后台报价员核准后将在此生成正式报价单。
                    </div>
                  </div>
                  <button type="button" className="dk-btn-primary" disabled={busy} onClick={handleQuickSubmitInquiry}>
                    立即提交正式核价
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* STAGE TAB 4: LIVE PRODUCTION & LOGISTICS TRACKING */}
        {stageTab === 'track' && activeOrder && (
          <div className="dk-stage-scroll">
            <div className="dk-order-strip">
              {atelier.orders.map(o => (
                <button
                  key={o.id}
                  type="button"
                  className={'dk-order-tab' + (o.id === activeOrder.id ? ' active' : '')}
                  onClick={() => setSelectedTrackOrderId(o.id)}
                >
                  {o.id.replace('PO-2026-', 'PO-')} · {o.product.split('·')[0].trim()}
                </button>
              ))}
            </div>

            <div className="dk-tracker-card">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <img
                    src={activeOrder.img}
                    alt={activeOrder.product}
                    style={{ width: 74, height: 56, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--dk-border-default)' }}
                  />
                  <div>
                    <div className="dk-serif" style={{ fontSize: 20, fontWeight: 700 }}>{activeOrder.product}</div>
                    <div style={{ fontSize: 13, color: 'var(--dk-text-2)', marginTop: 2 }}>
                      工单 <span className="dk-mono">{activeOrder.id}</span> · {activeOrder.qtyText} · 预计交付{' '}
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
                      <div style={{ fontSize: 11, color: done ? '#6EE7B7' : current ? '#FDA4AF' : 'var(--dk-text-3)' }}>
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
                    {activeOrder.trackingNo ? `顺丰重货 ${activeOrder.trackingNo}` : '质检封装完成后自动回传运单'}
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--dk-text-2)', marginBottom: 8 }}>实时车间与物流轨迹</div>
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
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#D4A853" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
            实时规格与降本估算
          </div>
        </div>

        <div className="dk-inspector-scroll">
          {/* Structured Specs */}
          <div className="dk-ins-card">
            <div className="dk-ins-head">
              <span>当前打样规格</span>
              <span className="dk-mono" style={{ fontSize: 12, color: optimized ? '#6EE7B7' : 'var(--dk-gold-bright)' }}>
                {optimized ? '5 拼优化' : '4 拼开度'}
              </span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">成品尺寸</span>
              <span className="dk-spec-v dk-mono">{boxSize}</span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">材质用纸</span>
              <span className="dk-spec-v">{paperDisplay}</span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">印色方案</span>
              <span className="dk-spec-v">四色 + 1 专色</span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">已选工艺</span>
              <span className="dk-spec-v">{activeCraftLabels.join('、') || '素面基础'}</span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">印量档位</span>
              <span className="dk-spec-v dk-mono">{qty.toLocaleString()} 套</span>
            </div>
          </div>

          {/* AI Reference Range */}
          <div className="dk-ins-card">
            <div className="dk-ins-head">
              <span>AI 阶梯参考价</span>
              <span style={{ fontSize: 12, color: 'var(--dk-text-3)', fontWeight: 400 }}>含税 13%</span>
            </div>
            <div className="dk-price-hero dk-tnum">
              ¥{pricing.low.toFixed(2)} – ¥{pricing.high.toFixed(2)}
              <span style={{ fontSize: 13, color: 'var(--dk-text-2)', fontFamily: 'var(--dk-font-sans)', fontWeight: 400 }}> /套</span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">预估总价区间</span>
              <span className="dk-spec-v dk-mono">
                ¥{pricing.totalLow.toLocaleString()}–¥{pricing.totalHigh.toLocaleString()}
              </span>
            </div>
            <div className="dk-spec-kv">
              <span className="dk-spec-k">预计交期</span>
              <span className="dk-spec-v">9–11 个工作日</span>
            </div>
          </div>

          {/* AI Imposition Cost-Saver */}
          {showFiveUpRule && (
            <div className="dk-ins-card gold-glow">
              <div className="dk-ins-head">
                <span style={{ color: 'var(--dk-gold-bright)' }}>AI 拼版降本建议</span>
                <span className="dk-chip ready" style={{ padding: '2px 8px' }}>省 14.8%</span>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--dk-text-2)', lineHeight: 1.5 }}>
                盒高微调 2mm（65→63mm）即可从大度 4 拼升至 5 拼，正数大张减少 20%，不损视觉比例。
              </div>

              <div>
                {optimized ? (
                  <svg viewBox="0 0 240 62" width="100%" height="58" aria-label="5拼紧排示意">
                    <rect x="2" y="2" width="236" height="58" rx="4" fill="#18161E" stroke="rgba(23,201,100,0.45)" strokeWidth="1" />
                    <rect x="8" y="8" width="42" height="46" rx="2" fill="rgba(23,201,100,0.22)" stroke="#17C964" strokeWidth="1" />
                    <rect x="54" y="8" width="42" height="46" rx="2" fill="rgba(23,201,100,0.22)" stroke="#17C964" strokeWidth="1" />
                    <rect x="100" y="8" width="42" height="46" rx="2" fill="rgba(23,201,100,0.22)" stroke="#17C964" strokeWidth="1" />
                    <rect x="146" y="8" width="42" height="46" rx="2" fill="rgba(23,201,100,0.22)" stroke="#17C964" strokeWidth="1" />
                    <rect x="192" y="8" width="40" height="46" rx="2" fill="rgba(23,201,100,0.22)" stroke="#17C964" strokeWidth="1" />
                    <rect x="28" y="20" width="184" height="22" rx="11" fill="rgba(12,11,14,0.88)" stroke="rgba(23,201,100,0.4)" strokeWidth="1" />
                    <text x="120" y="35" textAnchor="middle" fill="#D1FAE5" fontSize="11.5" fontFamily="monospace">
                      5 拼紧排 · 纸张利用率 91.4%
                    </text>
                  </svg>
                ) : (
                  <svg viewBox="0 0 240 62" width="100%" height="58" aria-label="4拼示意">
                    <rect x="2" y="2" width="236" height="58" rx="4" fill="#18161E" stroke="rgba(212,168,83,0.35)" strokeWidth="1" />
                    <rect x="8" y="8" width="43" height="46" rx="2" fill="rgba(212,168,83,0.18)" stroke="#D4A853" strokeWidth="1" />
                    <rect x="55" y="8" width="43" height="46" rx="2" fill="rgba(212,168,83,0.18)" stroke="#D4A853" strokeWidth="1" />
                    <rect x="102" y="8" width="43" height="46" rx="2" fill="rgba(212,168,83,0.18)" stroke="#D4A853" strokeWidth="1" />
                    <rect x="149" y="8" width="43" height="46" rx="2" fill="rgba(212,168,83,0.18)" stroke="#D4A853" strokeWidth="1" />
                    <rect x="196" y="8" width="36" height="46" rx="2" fill="rgba(225,29,72,0.18)" stroke="#E11D48" strokeDasharray="3 2" strokeWidth="1" />
                    <text x="214" y="35" textAnchor="middle" fill="#FDA4AF" fontSize="11">余料</text>
                    <rect x="24" y="20" width="152" height="22" rx="11" fill="rgba(12,11,14,0.88)" stroke="rgba(212,168,83,0.45)" strokeWidth="1" />
                    <text x="100" y="35" textAnchor="middle" fill="#FBE9C0" fontSize="11.5" fontFamily="monospace">
                      4 拼 · 利用率 74.2%
                    </text>
                  </svg>
                )}
              </div>

              <button
                type="button"
                className={'dk-btn-gold' + (optimized ? ' outline' : '')}
                style={{ width: '100%' }}
                onClick={() => {
                  setOptimized(v => !v);
                  flash(!optimized ? `已采纳 5 拼降本方案，预计节省 ¥${pricing.savings.toLocaleString()}` : '已还原标准 4 拼开度');
                }}
              >
                {optimized ? '已采纳 5 拼优化 · 点击还原' : `采纳降本 · 省 ¥${pricing.savings.toLocaleString()}`}
              </button>
            </div>
          )}
        </div>

        <div className="dk-inspector-foot">
          <button type="button" className="dk-btn-primary" style={{ width: '100%' }} disabled={busy} onClick={handleQuickSubmitInquiry}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <line x1="12" y1="18" x2="12" y2="12" />
              <line x1="9" y1="15" x2="15" y2="15" />
            </svg>
            {busy ? '正在提交核价…' : '提交正式核价'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: 'var(--dk-text-3)' }}>
            <span>直达报价员 AI 核价台账</span>
            <button
              type="button"
              style={{ color: 'var(--dk-gold-bright)', fontSize: 11.5 }}
              onClick={() =>
                setAdvancedModal({
                  spec: {
                    product: productType,
                    quantity: qty,
                    size: boxSize,
                    paper: paperName,
                    finishes: activeFinishes,
                    notes: [],
                  },
                })
              }
            >
              高级附件询价单
            </button>
          </div>
        </div>
      </aside>

      {advancedModal && <CustomerForm start={advancedModal} onClose={() => setAdvancedModal(undefined)} />}
    </div>
  );
}
