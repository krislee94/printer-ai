import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { canRevise, completeSpec, draftFromInquiry, selectedInquiry, updateChatDraft, type ChatDraft } from '../quotation/conversation';
import type { PublicInquiry } from '../quotation/model';
import { usePortal } from '../quotation/session';
import { fmtDate, fmtTime } from '../services/utils';
import { quantityText } from '../components/Fields';
import ChatDetails, { DraftCard, InquiryCard, type DetailTab } from '../components/ChatDetails';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import Icon from '../components/Icon';

type Message = { text: string; reply: string; time: number };
type Thread = { draft?: ChatDraft; input: string; messages: Message[] };
const empty: Thread = { input: '', messages: [] };
const threadId = (q?: PublicInquiry) => q ? q.id + '/' + q.version : 'new';
const stamp = (time: number) => fmtDate(time) === fmtDate(Date.now()) ? fmtTime(time, false) : fmtDate(time).slice(5);

function Bubble({ time, mine, children }: { time?: number; mine?: boolean; children: ReactNode }) {
  return <div className={'pc-message' + (mine ? ' mine' : '')}>
    {!mine && <span className="pc-bot"><Icon name="chat" size={17}/></span>}
    <div><small>{mine ? '我' : '报价助手'}{time && <time> {fmtTime(time, false)}</time>}</small>
      <div className="pc-bubble">{children}</div>
    </div>
  </div>;
}

function orderMessage(q: PublicInquiry) {
  switch (q.status) {
    case '待您确认': return '您的正式报价已发布，请核对金额、交期和交付条件。';
    case '已接受': return '已收到您的确认，正在等待营业员核对。';
    case '已登记': return '营业员已核对登记，生产安排将另行确认。';
    case '已过期': return '本版报价已过期，可以申请重新核价。';
    default: return '询价已提交，报价员正在核对规格和费用。';
  }
}

export default function ProductConsole() {
  const { inquiries, templates, customerOnly } = usePortal();
  const [params, setParams] = useSearchParams();
  const [threads, setThreads] = useState<Record<string, Thread>>({});
  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [form, setForm] = useState<StartRequest>();
  const searchInput = useRef<HTMLInputElement>(null);
  const stream = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const q = selectedInquiry(inquiries, params);
  const key = threadId(q);
  const thread = threads[key] ?? empty;
  const { input, messages, draft } = thread;
  const missing = !q && params.has('id') && params.get('new') !== '1';
  const stage = params.get('stage');
  const tab = stage === 'quote' || stage === 'files' ? stage : 'summary';
  const pane = stage === 'list' ? 'list' : stage === 'summary' || stage === 'files' || stage === 'quote' ? 'detail' : 'chat';
  const pending = inquiries.filter(item => item.status === '待您确认');
  const filtered = (pendingOnly ? pending : inquiries).filter(({ id, request: r }) =>
    [id, r.customer, r.name, r.po, r.spec.paper, r.spec.size].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const workspace = q ? '/workspace?stage=darkroom&id=' + encodeURIComponent(q.id) : '/workspace';
  const reviseDraft = canRevise(q, draft);
  const note = messages.map(message => message.text).join('\n');

  // Pin the initial selection so polling cannot move an open conversation to another order.
  useEffect(() => {
    if (params.has('id') || params.get('new') === '1') return;
    const next = new URLSearchParams(params);
    if (q) next.set('id', q.id);
    else next.set('new', '1');
    setParams(next, { replace: true });
  }, [params, q, setParams]);
  useEffect(() => {
    document.title = (q?.request.name || '印刷报价助手') + ' · 中华印刷 PrintAI';
  }, [q?.request.name]);
  useEffect(() => {
    const node = stream.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [key, messages.length, q?.status, pane]);

  function update(patch: Partial<Thread>) {
    setThreads(all => ({ ...all, [key]: { ...(all[key] ?? empty), ...patch } }));
  }
  function select(id?: string) {
    if (!id) { setSearch(''); setPendingOnly(false); }
    setParams(id ? { id } : { new: '1' });
    setForm(undefined);
  }
  function show(next?: DetailTab | 'list') {
    const target = new URLSearchParams(params);
    if (next) target.set('stage', next);
    else target.delete('stage');
    setParams(target, { replace: true });
  }
  function send() {
    const text = input.trim();
    if (!text || missing) return;
    const base = draft || (q ? draftFromInquiry(q) : undefined);
    const parsed = updateChatDraft(base, text, templates);
    const product = parsed.draft.spec.product;
    if (!parsed.changes.length && !draft && q && /^(查看)?(正式)?报价(单)?[？?]?$/.test(text)) {
      update({ input: '' });
      show('quote');
      return;
    }
    const reply = !product ? '请再告诉我产品名称，例如兑换券、包装盒或画册。' :
      !parsed.draft.templateId ? '当前没有对应的产品模板，请在询价单里选择可用模板。' :
      q && !canRevise(q, parsed.draft) ? '将按新询价整理，原单保持不变。' :
      parsed.changes.length ? '已整理到草稿，' + parsed.changes.join('，') + '。' :
      '已记入草稿的补充说明。请核对后提交给报价员。';
    update({ input: '', draft: parsed.draft, messages: [...messages, { text, reply, time: Date.now() }] });
    show();
    composer.current?.focus();
  }
  function revise() {
    if (!q) return;
    setForm({
      revise: q, spec: reviseDraft ? draft?.spec : undefined,
      message: (reviseDraft && note) || (q.status === '已过期' ? '请按当前规格重新核价。' : ''),
    });
  }
  function review(withFile = false) {
    if (!withFile && reviseDraft) return revise();
    const source = draft ?? (q ? draftFromInquiry(q) : undefined);
    setForm({ withFile, message: note, ...source });
  }
  function done(id: string) {
    if (!form?.source) {
      setThreads(all => {
        const next = { ...all };
        delete next[key];
        return next;
      });
    }
    setPendingOnly(false);
    setSearch('');
    select(id);
  }

  return <div className="pc-app">
    <div className="wecom-shell">
      <header className="pc-top">
        <span className="pc-logo">印</span><strong>印刷报价助手</strong>
        <span className="pc-mode">本机演示</span>
        <nav>
          <Link to={workspace}><Icon name="box" size={16}/>打样工作台</Link>
          {!customerOnly && <Link to={q ? '/admin/costing?id=' + encodeURIComponent(q.id) : '/admin'}><Icon name="work" size={16}/>管理后台</Link>}
        </nav>
      </header>
      <div className={'pc-body pc-show-' + (missing && pane !== 'list' ? 'chat' : pane)}>
        <nav className="pc-rail" aria-label="客户导航">
          <button onClick={() => { show('list'); searchInput.current?.focus(); }} className={tab !== 'files' ? 'active' : ''} aria-label="询价会话" title="询价会话"><Icon name="chat" size={21}/></button>
          <Link to="/inquiries" aria-label="我的询价" title="我的询价"><Icon name="history" size={21}/></Link>
          <button onClick={() => show('files')} className={tab === 'files' ? 'active' : ''} disabled={missing} aria-label="会话文件" title="会话文件"><Icon name="file" size={21}/></button>
          <Link to={q ? '/workspace?stage=track&id=' + encodeURIComponent(q.id) : '/workspace?stage=track'} aria-label="生产进度" title="生产进度"><Icon name="box" size={21}/></Link>
        </nav>
        <aside className="pc-list" aria-label="询价会话">
          <div className="pc-between">
            <button className="pc-list-toggle" aria-label="返回聊天" onClick={() => show()}><Icon name="back"/></button>
            <h1>消息</h1>
            <button type="button" className="pc-new" aria-label="新建询价" title="新建询价" onClick={() => select()}><Icon name="add" size={19}/></button>
          </div>
          <label className="pc-search"><Icon name="search" size={16}/>
            <input ref={searchInput} type="search" aria-label="搜索会话" placeholder="搜索客户、产品或单号" value={search} onChange={event => setSearch(event.target.value)}/>
          </label>
          <div className="pc-tabs">
            <button aria-pressed={!pendingOnly} onClick={() => setPendingOnly(false)}>全部 {inquiries.length}</button>
            <button aria-pressed={pendingOnly} onClick={() => setPendingOnly(true)}>待确认 {pending.length}</button>
          </div>
          <div className="pc-list-scroll">
            {!pendingOnly && !search && (key === 'new' && !missing || threads.new?.draft) &&
              <button className="pc-row" aria-current={!q && !missing} onClick={() => select()}>
                <span className="pc-initial"><Icon name="edit" size={17}/></span>
                <span><b>新询价</b><small>{threads.new?.draft?.name || '未提交'}</small></span>
              </button>}
            {filtered.map(item => <button className="pc-row" key={item.id} title={item.request.name + ' · ' + item.id} aria-current={q?.id === item.id} onClick={() => select(item.id)}>
              <span className="pc-initial">{item.request.customer.slice(0, 1)}</span>
              <span>
                <span className="pc-between"><b>{item.request.name}</b><time>{stamp(item.updated)}</time></span>
                <span className="pc-between"><small>{item.request.customer}</small>
                  <em className={item.status === '待您确认' ? 'pending' : ''}>{threads[threadId(item)]?.draft ? '草稿' : item.status}</em>
                </span>
              </span>
            </button>)}
            {!filtered.length && (search || pendingOnly) && <div className="pc-blank">
              <p>{search ? '未找到匹配的询价' : '暂无待确认报价'}</p>
              <button className="text-link" onClick={() => {setPendingOnly(false); setSearch('');}}>显示全部</button>
            </div>}
          </div>
          <Link className="pc-history" to="/inquiries"><Icon name="history" size={15}/>我的询价<Icon name="arrow" size={14}/></Link>
        </aside>

        {missing ? <main className="pc-blank" role="alert">
          <h2>找不到这张询价单</h2><p>请从会话列表重新选择。</p>
          <button className="pc-primary" onClick={() => select(inquiries[0]?.id)}>返回会话</button>
        </main> : <>
          <main className="pc-chat">
            <header className="pc-chat-head">
              <button className="pc-list-toggle" aria-label="会话列表" onClick={() => show('list')}><Icon name="back"/></button>
              <div><h2>{q?.request.name || '新询价'}</h2><p>{q ? q.request.customer + ' · ' + q.id : '告诉我您的印刷需求'}</p></div>
              {q?.sample && <span className="sample-mark">示例</span>}
              <button className="pc-details-toggle" onClick={() => show('summary')}>详情<Icon name="arrow" size={14}/></button>
              {q && <button className="pc-new" aria-label="新建询价会话" title="新建询价会话" onClick={() => select()}><Icon name="add"/></button>}
            </header>
            <div className="pc-stream" ref={stream} role="log" aria-label="聊天消息">
              {q ? <>
                <div className="pc-day">{fmtDate(q.created)}</div>
                <Bubble mine time={q.created}>{q.request.description || q.request.name + ' · ' + quantityText(q.request.spec)}</Bubble>
                {q.request.file && <button className="pc-chat-file" onClick={() => show('files')}><Icon name="file" size={15}/>{q.request.file.name}</button>}
                {fmtDate(q.updated) !== fmtDate(q.created) && <div className="pc-day">{fmtDate(q.updated)}</div>}
                {q.feedback && <div className="pc-day">最新回复 · {q.feedback}</div>}
                <Bubble time={q.updated}>{orderMessage(q)}<InquiryCard inquiry={q} onOpen={() => show('quote')}/></Bubble>
              </> : <Bubble>您好，请告诉我想印什么、数量和尺寸，我会整理一份可修改的询价草稿。
                <div className="pc-example">例如，兑换券 1 万张，150×60 mm，140g 哑铜纸，双面印刷。</div>
                {!draft?.spec.product && templates.length > 0 && <div className="pc-actions pc-start" aria-label="按模板询价">
                  {templates.slice(0, 5).map(t => <button key={t.id} onClick={() => setForm({
                    templateId: t.id, name: t.name, customer: draft?.customer,
                    spec: completeSpec(t.spec, draft?.spec), message: note,
                  })}>{t.name}</button>)}
                </div>}
              </Bubble>}
              {messages.map((message, index) => <div key={index}>
                <Bubble mine time={message.time}>{message.text}</Bubble>
                <Bubble time={message.time}>{message.reply}
                  {draft?.spec.product && index === messages.length - 1 &&
                    <DraftCard draft={draft} revise={reviseDraft} onReview={() => review()}/>}
                </Bubble>
              </div>)}
            </div>
            <div className="pc-actions">
              <button onClick={() => review()}>{draft ? '核对草稿' : reviseDraft ? '补充资料' : '填写询价单'}</button>
              {q && <button onClick={() => setForm({ source: q })}>按原单再印</button>}
              {q && <button onClick={() => show('quote')}>{q.offer ? '查看报价单' : '查看进度'}</button>}
              {draft && <button onClick={() => update({ draft: undefined, messages: [] })}>清空草稿</button>}
            </div>
            <div className="pc-compose">
              <div className="pc-between">
                <button onClick={() => review(true)}><Icon name="upload" size={16}/>{q ? '带附件新建询价' : '上传文件询价'}</button>
                <span>Enter 发送，Shift + Enter 换行</span>
              </div>
              <textarea ref={composer} value={input} rows={2} maxLength={4000} aria-label="输入印刷需求"
                placeholder={q ? '例如，改成 2 万张，再加一道烫金' : '输入产品、数量、尺寸、材质或工艺'}
                onChange={event => update({ input: event.target.value })}
                onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                    event.preventDefault();
                    send();
                  }
                }}/>
              <div className="pc-between"><span>核对并提交后，报价员才会收到需求</span>
                <button className="pc-primary" disabled={!input.trim()} onClick={send}>发送<Icon name="send" size={15}/></button>
              </div>
            </div>
          </main>
          <ChatDetails key={key} inquiry={q} draft={draft} tab={tab} open={show} close={() => show()}
            review={() => review()} revise={revise} upload={() => review(true)}/>
        </>}
      </div>
    </div>
    {form && <CustomerForm start={form} onDone={done} onClose={() => setForm(undefined)}/>}
  </div>;
}
