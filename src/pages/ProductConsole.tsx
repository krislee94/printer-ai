import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePortal, usePost } from '../quotation/session';
import CustomerForm, { type StartRequest } from '../components/CustomerForm';
import Icon from '../components/Icon';

type Message = {
  id: number;
  role: 'assistant' | 'customer' | 'system';
  text?: string;
  time: string;
  kind?: 'requirements' | 'quote' | 'file';
};

type DetailTab = 'summary' | 'quote' | 'files';

const initialMessages: Message[] = [
  {
    id: 1,
    role: 'assistant',
    text: '你好，我是印刷报价助手。告诉我产品名称、尺寸、数量、纸张 / 工艺和交期，我会帮你整理资料并生成估价单。',
    time: '09:41',
  },
  {
    id: 2,
    role: 'assistant',
    text: '先补充下面这些信息，支持直接粘贴需求，也可以上传报价单、设计稿或样品照片。',
    time: '09:41',
    kind: 'requirements',
  },
  {
    id: 3,
    role: 'customer',
    text: '兑换券，10000 份，成品 150×60mm。铜版纸，不干胶覆膜，6 月 28 日前交付。',
    time: '09:42',
  },
  {
    id: 4,
    role: 'assistant',
    text: '收到，我已识别为订单 25/02300。还缺少收货地址和是否需要设计排版，其他信息可以先进入核价。',
    time: '09:42',
  },
  {
    id: 5,
    role: 'assistant',
    text: '资料收集进度 4/6',
    time: '09:43',
    kind: 'requirements',
  },
  {
    id: 6,
    role: 'assistant',
    text: '根据示例估价单已生成一版报价草稿，金额会在资料补齐后再次校验。',
    time: '09:44',
    kind: 'quote',
  },
];

const conversations = [
  { name: '报价助手', subtitle: '报价草稿已生成', avatar: '报', tone: 'green', unread: 2 },
  { name: '业务顾问 · 林晓', subtitle: '可以帮你确认交期', avatar: '林', tone: 'blue', unread: 0 },
  { name: '印前预检', subtitle: '等待上传设计稿', avatar: '检', tone: 'orange', unread: 0 },
];

const quoteRows = [
  ['纸张与材料', '¥2,490.00'],
  ['制版', '¥622.24'],
  ['印刷', '¥2,996.00'],
  ['装订加工', '¥650.00'],
  ['手工与运输', '¥141.00'],
];

export default function ProductConsole() {
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState('');
  const [detailTab, setDetailTab] = useState<DetailTab>('summary');
  const [toast, setToast] = useState('');
  const [quoteConfirmed, setQuoteConfirmed] = useState(false);
  const [requestStart, setRequestStart] = useState<StartRequest>();
  const [params] = useSearchParams();
  const { inquiries } = usePortal();
  const { post, busy } = usePost();
  const activeInquiry = inquiries.find(item => item.id === params.get('id')) ?? inquiries[0];

  const showToast = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(''), 2400);
  };

  const addMessage = (text: string, role: Message['role'] = 'customer') => {
    setMessages(items => [...items, { id: Date.now(), text, role, time: '刚刚' }]);
  };

  const sendMessage = (value = draft) => {
    const text = value.trim();
    if (!text) return;
    addMessage(text);
    setDraft('');
    window.setTimeout(() => {
      setMessages(items => [...items, {
        id: Date.now() + 1,
        role: 'assistant',
        text: '已记录。我会把这条信息同步到报价单，资料齐全后再提醒你确认。',
        time: '刚刚',
      }]);
    }, 350);
  };

  const handleQuickReply = (text: string) => {
    addMessage(text);
    if (text.includes('\u8865\u5145')) {
      setRequestStart(activeInquiry ? { source: activeInquiry, withFile: true } : { withFile: true });
      return;
    }
    if (text.includes('\u4e0a\u6b21') && activeInquiry) {
      setRequestStart({ source: activeInquiry });
      return;
    }
    window.setTimeout(() => {
      setMessages(items => [...items, {
        id: Date.now() + 1,
        role: 'assistant',
        text: '??????????????????????????????',
        time: '??',
      }]);
    }, 300);
  };

  const confirmQuote = async () => {
    if (activeInquiry?.offer) {
      const accepted = await post({
        kind: 'accept',
        id: activeInquiry.id,
        revision: activeInquiry.revision,
        offerId: activeInquiry.offer.id,
        expectedTotal: activeInquiry.offer.total,
      }, '???????????????');
      if (!accepted) return;
    }
    setQuoteConfirmed(true);
    setDetailTab('quote');
    addMessage('?????????????????');
    showToast(activeInquiry?.offer ? '???????' : '?????????????????');
  };

  const uploadFile = () => {
    setRequestStart(activeInquiry ? { source: activeInquiry, withFile: true } : { withFile: true });
  };

  return (
    <div className="quotation-prototype">
      <div className="wecom-shell">
        <header className="wecom-topbar">
          <div className="wecom-brand"><span className="brand-mark">印</span><div><strong>印刷报价助手</strong><small>客户服务工作台</small></div></div>
          <div className="topbar-status"><i />服务在线</div>
          <div className="topbar-actions"><Link to="/admin">打开报价后台</Link><button aria-label="更多操作" onClick={() => showToast('更多操作已收起')}>•••</button></div>
        </header>

        <div className="wecom-body">
          <aside className="wecom-rail" aria-label="主导航">
            <button className="rail-avatar" aria-label="我的账号">客</button>
            <div className="rail-menu">
              <button className="rail-button active" aria-label="会话"><Icon name="chat" size={19} /><b>2</b></button>
              <button className="rail-button" aria-label="联系人" onClick={() => showToast('联系人列表已在演示版隐藏')}><Icon name="user" size={19} /></button>
              <button className="rail-button" aria-label="文件" onClick={() => setDetailTab('files')}><Icon name="file" size={19} /></button>
            </div>
            <button className="rail-button rail-bottom" aria-label="设置" onClick={() => showToast('当前为原型演示')}><span>⚙</span></button>
          </aside>

          <aside className="conversation-panel">
            <div className="conversation-heading"><div><h1>消息</h1><p>企业微信会话</p></div><button onClick={() => showToast('新会话入口已预留')} aria-label="新建会话"><Icon name="add" size={17} /></button></div>
            <label className="search-field"><Icon name="search" size={15} /><input placeholder="搜索会话" /></label>
            <div className="conversation-tabs"><button className="active">全部 <b>3</b></button><button>未读 <b>2</b></button></div>
            <div className="conversation-list">
              {conversations.map((conversation, index) => <button key={conversation.name} className={`conversation-row ${index === 0 ? 'selected' : ''}`} onClick={() => index !== 0 && showToast(`已切换到 ${conversation.name}`)}>
                <span className={`conversation-avatar ${conversation.tone}`}>{conversation.avatar}</span>
                <span className="conversation-copy"><strong>{conversation.name}</strong><small>{conversation.subtitle}</small></span>
                <span className="conversation-meta"><small>{index === 0 ? '09:44' : '昨天'}</small>{conversation.unread > 0 && <b>{conversation.unread}</b>}</span>
              </button>)}
            </div>
            <div className="conversation-tip"><span>✦</span><p>把需求发给报价助手，资料和报价会自动归档。</p></div>
          </aside>

          <main className="chat-panel">
            <header className="chat-header"><div className="assistant-avatar">报</div><div><strong>报价助手</strong><span><i />正在服务 · 自动整理需求</span></div><div className="chat-header-actions"><span className="customer-label">山岚茶集</span><button aria-label="聊天设置" onClick={() => showToast('会话设置已打开')}><Icon name="down" size={17} /></button></div></header>
            <div className="chat-scroll" aria-live="polite">
              <div className="chat-day">今天 09:41</div>
              {messages.map(message => <MessageBubble key={message.id} message={message} onViewQuote={() => setDetailTab('quote')} />)}
            </div>
            <div className="quick-actions"><button onClick={() => handleQuickReply('补充资料')}>补充资料</button><button onClick={() => handleQuickReply('按上次规格再算一版')}>按上次规格再算一版</button><button onClick={() => setDetailTab('quote')}>查看报价单</button></div>
            <div className="composer"><div className="composer-toolbar"><button onClick={uploadFile} aria-label="上传文件"><Icon name="file" size={17} /></button><button onClick={() => showToast('语音功能已预留')} aria-label="语音">◉</button><span>Enter 发送，Shift + Enter 换行</span></div><textarea value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="输入产品、数量、工艺或交期" rows={2} /><div className="composer-footer"><span>消息将同步到企业微信会话</span><button className="send-button" disabled={!draft.trim()} onClick={() => sendMessage()}><Icon name="send" size={15} />发送</button></div></div>
          </main>

          <aside className="detail-panel">
            <div className="detail-tabs"><button className={detailTab === 'summary' ? 'active' : ''} onClick={() => setDetailTab('summary')}>订单摘要</button><button className={detailTab === 'quote' ? 'active' : ''} onClick={() => setDetailTab('quote')}>估价单</button><button className={detailTab === 'files' ? 'active' : ''} onClick={() => setDetailTab('files')}>文件</button></div>
            {detailTab === 'summary' && <SummaryPanel onConfirm={confirmQuote} onReview={() => setRequestStart(activeInquiry ? { source: activeInquiry } : { withFile: true })} quoteConfirmed={quoteConfirmed} busy={busy} />}
            {detailTab === 'quote' && <QuotePanel onConfirm={confirmQuote} quoteConfirmed={quoteConfirmed} busy={busy} />}
            {detailTab === 'files' && <FilesPanel onUpload={uploadFile} />}
          </aside>
        </div>
      </div>
      {requestStart && <CustomerForm start={requestStart} onClose={() => setRequestStart(undefined)} />}
      {toast && <div className="prototype-toast" role="status">{toast}</div>}
    </div>
  );
}

function MessageBubble({ message, onViewQuote }: { message: Message; onViewQuote: () => void }) {
  if (message.role === 'system') return <div className="system-message">{message.text}</div>;
  return <div className={`message-row ${message.role}`}>
    {message.role === 'assistant' && <span className="message-avatar">报</span>}
    <div className="message-stack"><span className="message-author">{message.role === 'assistant' ? '报价助手' : '我'}</span><div className={`message-bubble ${message.kind || ''}`}>{message.text}{message.kind === 'file' && <div className="file-card"><Icon name="file" size={18} /><span><strong>{message.text}</strong><small>Excel · 已上传</small></span></div>}{message.kind === 'requirements' && message.text?.includes('进度') && <div className="progress-card"><div><span>产品信息</span><b>已完成</b></div><div><span>数量与尺寸</span><b>已完成</b></div><div><span>纸张与工艺</span><b>已完成</b></div><div><span>交期 / 地址</span><em>待补充</em></div><div className="progress-bar"><i /></div><small>还差 2 项资料即可提交核价</small></div>}{message.kind === 'quote' && <div className="quote-card"><div className="quote-card-head"><span>报价单 · 25/02300</span><b>草稿</b></div><strong className="quote-price">¥6,900.00</strong><span className="quote-subline">约 ¥0.69 / 份 · 有效期 7 天</span><div className="quote-specs"><span>10000 份</span><span>150×60mm</span><span>铜版纸 · 覆膜</span></div><button onClick={onViewQuote}>查看明细 <Icon name="arrow" size={14} /></button></div>}</div><time>{message.time}</time></div>
  </div>;
}

function SummaryPanel({ onConfirm, onReview, quoteConfirmed, busy }: { onConfirm: () => void; onReview: () => void; quoteConfirmed: boolean; busy: boolean }) {
  return <div className="detail-content"><section className="customer-card"><div className="customer-avatar">山</div><div><strong>山岚茶集</strong><small>杭州山岚茶业有限公司</small></div><span className="online-badge">在线</span></section><section className="detail-section"><div className="section-title"><strong>资料收集</strong><span>4 / 6</span></div><div className="mini-progress"><i /></div><dl className="summary-list"><div><dt>订单号</dt><dd>25/02300</dd></div><div><dt>产品</dt><dd>兑换券</dd></div><div><dt>数量</dt><dd>10,000 份</dd></div><div><dt>规格</dt><dd>150 × 60 mm</dd></div><div><dt>工艺</dt><dd>铜版纸 · 覆膜</dd></div><div><dt>交期</dt><dd>6 月 28 日前</dd></div></dl></section><section className="detail-section"><div className="section-title"><strong>待补充</strong><span className="warning-text">2 项</span></div><button className="missing-field" onClick={() => onReview()}><span>＋</span><div><b>收货地址</b><small>影响运输费用</small></div><Icon name="arrow" size={14} /></button><button className="missing-field" onClick={() => onReview()}><span>＋</span><div><b>是否需要设计</b><small>可由印前预检协助</small></div><Icon name="arrow" size={14} /></button></section><section className="review-card"><span>估价草稿</span><strong>¥6,900.00</strong><small>含税预估 · 资料补齐后复核</small><button className="primary-small" disabled={busy} onClick={onConfirm}>{quoteConfirmed ? '已提交审核' : '确认需求并发起审核'}</button></section></div>;
}

function QuotePanel({ onConfirm, quoteConfirmed, busy }: { onConfirm: () => void; quoteConfirmed: boolean; busy: boolean }) {
  return <div className="detail-content"><div className="quote-panel-title"><div><span className="eyebrow">估价单</span><strong>25/02300</strong></div><span className="draft-badge">{quoteConfirmed ? '待审核' : '草稿'}</span></div><div className="quote-total"><small>含税预估总价</small><strong>¥6,900.00</strong><span>单价约 ¥0.69 / 份</span></div><div className="quote-lines">{quoteRows.map(([label, amount]) => <div key={label}><span>{label}</span><b>{amount}</b></div>)}</div><div className="quote-note">示例估算，附件原表部分公式异常，正式报价前会由核价员复核。</div><button className="primary-small" disabled={busy} onClick={onConfirm}>{quoteConfirmed ? '已提交审核' : '确认报价并发起审核'}</button><button className="outline-small" onClick={() => window.print()}><Icon name="download" size={14} />下载估价单</button></div>;
}

function FilesPanel({ onUpload }: { onUpload: () => void }) {
  return <div className="detail-content"><div className="files-heading"><strong>会话文件</strong><button onClick={onUpload}><Icon name="upload" size={14} />上传</button></div><div className="file-list"><div className="file-row"><span className="file-type xlsx">表</span><div><strong>估价单示例.xlsx</strong><small>已解析 · 42 KB</small></div><Icon name="check" size={14} /></div><div className="file-row"><span className="file-type docx">文</span><div><strong>收集资料.docx</strong><small>业务流程 · 2.6 MB</small></div><Icon name="check" size={14} /></div></div><div className="upload-drop" onClick={onUpload}><Icon name="upload" size={18} /><span>点击上传需求表、设计稿或样品</span><small>支持 xlsx、docx、pdf、jpg</small></div></div>;
}
