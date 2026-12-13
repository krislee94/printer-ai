import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ChatPanel from '../components/ChatPanel';
import DesignPreview from '../components/DesignPreview';
import ProductPreview from '../components/ProductPreview';
import Modal from '../components/Modal';
import QuotePanel from '../components/QuotePanel';
import SpecCard from '../components/SpecCard';
import Stepper from '../components/Stepper';
import CustomerForm from '../components/CustomerForm';
import { useStore } from '../store';
import { completeSpec, composeReply, generateDesigns, parseRequirement } from '../services/ai';
import { PRODUCTS } from '../services/catalog';
import { calcQuote } from '../services/pricing';
import { createOrder } from '../services/production';
import { sleep, uid } from '../services/utils';
import type { ChatMessage, Customer, DesignVariant, PrintSpec } from '../types';

const STARTERS = [
  { title: '商务名片', text: '设计 1000 张名片，公司叫「星河科技」，蓝色科技风，加烫金和覆哑膜' },
  { title: '包装礼盒', text: '做 500 个包装盒，品牌名「山岚茶集」，尺寸 240×180×65mm，黑金风，加烫金和覆哑膜' },
  { title: '环保手提袋', text: '印 3000 个牛皮纸手提袋，品牌名“青禾茶舍”，自然绿色，简约风' },
  { title: '促销宣传单', text: '印 5000 张宣传单，店名叫「辣妹子火锅」，活力橙，标语：鲜辣到底 · 开业 8 折' },
  { title: '企业画册', text: '做 500 本企业画册，公司“远航集团”，商务风，深蓝色，覆亮膜' },
  { title: '产品标签', text: '印 1 万张不干胶标签，品牌“甜心烘焙”，粉色可爱风' },
];

// The sample explains the packaging preview before any customer data is entered.
const BOX_SAMPLE: DesignVariant = {
  id: 'package-sample',
  name: '包装礼盒示例',
  description: '暖白纸面与棕色套印',
  layout: 'modern',
  palette: { bg: '#f4e1bd', primary: '#633522', accent: '#bb7743', text: '#332821' },
  spec: {
    product: 'box', size: '240×180×65mm', quantity: 500,
    paper: '350g 白卡纸', brandName: '山岚茶集', slogan: '山野茶香 · 四季相伴',
    finishes: ['覆哑膜'], notes: [],
  },
  version: 0,
  createdAt: 0,
};

export default function Workspace() {
  const { state, dispatch } = useStore();
  const p = state.project;
  const nav = useNavigate();
  const [typing, setTyping] = useState(false);
  const [preview, setPreview] = useState<string>();
  const [ordering, setOrdering] = useState(false);
  const specRef = useRef(p.spec);
  specRef.current = p.spec;

  const currentDesigns = useMemo(() => p.designs.filter((d) => d.version === p.version), [p.designs, p.version]);
  const selected = p.designs.find((d) => d.id === p.selectedDesignId);
  const previewDesign = p.designs.find((d) => d.id === preview);
  const current = selected ?? currentDesigns[0];
  const product = p.spec.product ? PRODUCTS[p.spec.product] : null;
  const panelRef = useRef<HTMLElement>(null);
  const brand = p.spec.brandName?.trim();
  const title = product
    ? [brand !== '您的品牌' ? brand : null, product.name].filter(Boolean).join(' ')
    : 'AI 印刷工作台';

  const showPanelOnMobile = () => {
    if (window.matchMedia('(max-width: 760px)').matches) {
      panelRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  };

  const selectDesign = (id: string) => {
    if (!p.designs.some((design) => design.id === id)) return;
    dispatch({ type: 'patchProject', patch: { selectedDesignId: id, step: 1 } });
  };

  const push = (m: Omit<ChatMessage, 'id' | 'time'>) =>
    dispatch({ type: 'addMessage', msg: { ...m, id: uid('M'), time: Date.now() } });

  // 首次进入：欢迎语
  const welcomed = useRef(false);
  useEffect(() => {
    if (p.messages.length === 0 && !welcomed.current) {
      welcomed.current = true;
      const r = composeReply({ spec: p.spec, changes: [], intent: 'chat' }, null);
      push({ role: 'assistant', content: r.text, quickReplies: r.quickReplies });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.messages.length]);

  const runDesign = (spec: PrintSpec, reply: string, quickReplies: string[]) => {
    const version = p.version + 1;
    const designs = generateDesigns(spec, version);
    dispatch({
      type: 'patchProject',
      patch: { spec, designs: [...p.designs, ...designs], version, selectedDesignId: designs[0].id, step: 1, quote: undefined },
    });
    push({ role: 'assistant', content: reply, designIds: designs.map((d) => d.id), quickReplies });
  };

  const toQuote = (designId?: string) => {
    const id = designId ?? p.selectedDesignId ?? currentDesigns[0]?.id;
    const d = p.designs.find((x) => x.id === id);
    if (!d) return;
    const quote = calcQuote(d.spec, d.id, p.quote?.rush ?? false);
    dispatch({ type: 'patchProject', patch: { selectedDesignId: d.id, quote, step: 2 } });
    requestAnimationFrame(showPanelOnMobile);
  };

  const pending = useRef(false);
  const send = async (text: string) => {
    if (pending.current) return;
    pending.current = true;
    push({ role: 'user', content: text });
    setTyping(true);
    await sleep(700 + Math.random() * 600);
    const r = parseRequirement(text, specRef.current);
    const completed = r.spec.product ? completeSpec(r.spec) : null;

    if (/换一批|重新生成|其他方案|再来/.test(text) && r.changes.length === 0 && completed) {
      runDesign(completed.spec, '已更新方案。可以在效果面板比较版式和配色。', ['换一批方案', '给我报价']);
    } else {
      const reply = composeReply(r, completed);
      if (r.intent === 'quote') {
        toQuote();
        push({ role: 'assistant', content: reply.text });
      } else if (reply.generate && completed) {
        runDesign(completed.spec, reply.text, reply.quickReplies);
      } else {
        push({ role: 'assistant', content: reply.text, quickReplies: reply.quickReplies });
      }
    }
    pending.current = false;
    setTyping(false);
  };

  const applySpec = (spec: PrintSpec) => {
    const c = completeSpec(spec);
    push({ role: 'user', content: '（通过规格面板修改了需求）' });
    runDesign(c.spec, '已按修改后的规格重新生成三套方案。', ['给我报价', '换一批方案']);
  };

  const confirmOrder = (customer: Customer) => {
    if (!p.quote || !selected) return;
    const order = createOrder(p.quote, selected, customer);
    dispatch({ type: 'addOrder', order });
    dispatch({
      type: 'notify',
      notice: {
        id: uid('N'),
        orderId: order.id,
        title: `订单 ${order.id} 已投产`,
        content: `尊敬的${customer.name}，您的订单已确认并进入生产排期，预计 ${p.quote.leadDays} 个工作日完成生产，我们将实时通知您进度。`,
        channel: '短信',
        time: Date.now(),
        read: false,
      },
    });
    push({ role: 'assistant', content: `下单成功。订单号 ${order.id} 已进入生产排期。\n已生成演示短信通知，收件号码为 ${customer.phone}，您可以随时在「订单与追踪」中查看从印前、印刷、质检到物流的全链路进度。` });
    dispatch({ type: 'patchProject', patch: { step: 3 } });
    setOrdering(false);
    nav(`/orders/${order.id}`);
  };

  const reset = () => {
    welcomed.current = false;
    dispatch({ type: 'resetProject' });
  };

  return (
    <div className="workspace">
      <header className="workspace-head">
        <div>
          <p className="workspace-context">{product ? '我的项目 / ' + product.name : '中商联合 / 工作台'}</p>
          <h1>{title}</h1>
          <p className="workspace-sub">{p.step === 3 ? '已投产，可查看订单进度。' : p.step === 2 ? '核对报价、印量和交期。' : '和顾问沟通需求，确认效果后即可报价。'}</p>
        </div>
        <button type="button" className="btn ghost" onClick={reset} disabled={typing}>＋ 新建需求</button>
      </header>
      <div className="ws-body">
        <ChatPanel
          messages={p.messages}
          designs={p.designs}
          typing={typing}
          selectedId={p.selectedDesignId}
          onSend={send}
          onSelectDesign={(id) => { selectDesign(id); showPanelOnMobile(); }}
          onShowPreview={product && current ? showPanelOnMobile : undefined}
        />

        <section ref={panelRef} className="panel workspace-panel" aria-label="印刷方案与报价">
          {p.step === 0 || !p.spec.product ? (
            <div className="card welcome">
              <div className="board-head">
                <div><h2>包装效果预览</h2><p>拖动样盒查看各面，或选一个示例开始。</p></div>
                <span className="status">示例</span>
              </div>
              <ProductPreview design={BOX_SAMPLE} />
              <div className="starter-grid">
                {STARTERS.map((starter) => (
                  <button key={starter.title} className="starter" type="button" disabled={typing} onClick={() => send(starter.text)}>
                    {starter.title}
                  </button>
                ))}
              </div>
            </div>
          ) : p.step === 2 && p.quote && selected ? (
            <QuotePanel
              quote={p.quote}
              design={selected}
              onChangeQty={(q) => {
                const spec = { ...selected.spec, quantity: q };
                dispatch({ type: 'patchProject', patch: { quote: calcQuote(spec, selected.id, p.quote!.rush) } });
              }}
              onToggleRush={() =>
                dispatch({ type: 'patchProject', patch: { quote: calcQuote(p.quote!.spec, selected.id, !p.quote!.rush) } })
              }
              onBack={() => dispatch({ type: 'patchProject', patch: { step: 1 } })}
              onConfirm={() => setOrdering(true)}
            />
          ) : (
            <div className="design-board">
              <div className="card proof-card">
                <div className="board-head">
                  <div>
                    <h2>印刷效果</h2>
                    <p>{current ? '第 ' + current.version + ' 版 · ' + current.name : '请选择效果方案'}</p>
                  </div>
                  {current && <button className="btn ghost sm" onClick={() => setPreview(current.id)}>查看大图</button>}
                </div>
                {current && <ProductPreview design={current} />}
                <div className="design-grid" aria-label="选择效果方案">
                  {currentDesigns.map((design) => (
                    <button
                      key={design.id}
                      type="button"
                      className={'design-choice' + (current?.id === design.id ? ' sel' : '')}
                      aria-pressed={current?.id === design.id}
                      title={design.description}
                      onClick={() => selectDesign(design.id)}
                    >
                      <span className="choice-thumb"><DesignPreview design={design} /></span>
                      <span>{design.name.split(' · ').slice(-1)[0]}</span>
                    </button>
                  ))}
                </div>
                <div className="board-actions">
                  <button className="btn ghost" disabled={typing} onClick={() => send('换一批方案')}>换一批</button>
                  <button className="btn primary" disabled={!current} onClick={() => toQuote(current?.id)}>确认方案并报价</button>
                </div>
                <p className="proof-note">数码样稿，色彩和工艺以实物打样为准。</p>
                {p.step === 3 && <button className="btn ghost" onClick={() => nav('/orders')}>查看订单</button>}
              </div>

              <SpecCard spec={p.spec} onApply={applySpec} />

              {p.version > 1 && (
                <div className="card history">
                  <div className="card-title">历史版本 <small>可预览并选用</small></div>
                  <div className="history-row">
                    {p.designs.filter((d) => d.version !== p.version).slice(-9).reverse().map((d) => (
                      <button key={d.id} className="mini-design" onClick={() => setPreview(d.id)} title={`v${d.version} ${d.name}`}>
                        <DesignPreview design={d} />
                        <span>v{d.version} · {d.name.split(' · ')[0]}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
      <Stepper step={p.step} />

      {previewDesign && (
        <Modal title={`${previewDesign.name}（v${previewDesign.version}）`} onClose={() => setPreview(undefined)} wide>
          <ProductPreview design={previewDesign} expanded />
          <div className="preview-meta">
            <div className="spec-tags">
              <span>{PRODUCTS[previewDesign.spec.product!].name}</span>
              <span>{previewDesign.spec.size}</span>
              <span>{previewDesign.spec.paper}</span>
              <span>{previewDesign.spec.colorTheme}</span>
              <span>{previewDesign.spec.style}</span>
              {previewDesign.spec.finishes.map((f) => <span key={f}>{f}</span>)}
            </div>
            <div className="row-gap">
              <button className="btn ghost" onClick={() => { selectDesign(previewDesign.id); setPreview(undefined); }}>选用此方案</button>
              <button className="btn primary" onClick={() => { setPreview(undefined); toQuote(previewDesign.id); }}>选用并报价 →</button>
            </div>
          </div>
        </Modal>
      )}

      {ordering && p.quote && (
        <Modal title="确认下单 · 填写收货信息" onClose={() => setOrdering(false)}>
          <CustomerForm total={p.quote.total} onSubmit={confirmOrder} />
        </Modal>
      )}
    </div>
  );
}
