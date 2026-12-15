import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ChatMessage, DesignVariant } from '../types';
import DesignPreview from './DesignPreview';
import { isPackaging } from './PackagingArtwork';
import { fmtTime } from '../services/utils';
import Icon from './Icon';

interface Props {
  messages: ChatMessage[];
  designs: DesignVariant[];
  selectedId?: string;
  onSend: (text: string) => void;
  onSelectDesign: (id: string) => void;
  onShowPreview?: () => void;
  onUpload: () => void;
  children?: ReactNode;
}

export default function ChatPanel({ messages, designs, selectedId, onSend, onSelectDesign, onShowPreview, onUpload, children }: Props) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const start = !messages.length && !designs.length;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length]);
  const submit = () => {
    if (!text.trim()) return;
    onSend(text.trim());
    setText('');
  };
  const last = messages[messages.length - 1];
  return <section className={start ? 'start-chat' : 'chat card'} aria-labelledby="chat-title">
    {start ? <div className="start-head">
      <h1 id="chat-title">这次想印什么？</h1>
      <p>告诉我产品、数量和工艺，或直接上传采购单和稿件。</p>
    </div> : <>
      <div className="chat-head">
        <div className="bot-avatar"><Icon name="chat" size={20}/></div>
        <div><h2 id="chat-title">印刷顾问</h2><p>本地规则识别 · 可修改数量、尺寸和工艺</p></div>
        {onShowPreview && <button type="button" className="btn ghost sm chat-preview-link" onClick={onShowPreview}>查看方案</button>}
      </div>
      <div className="chat-list" ref={listRef} role="log" aria-label="印刷顾问对话" tabIndex={0}>
        {messages.map(message => <article key={message.id} className={'msg ' + message.role}>
          <div className="bubble-wrap">
            <div className="msg-time">{message.role === 'user' ? '你' : '印刷顾问'} · {fmtTime(message.time, false)}</div>
            <div className="bubble">{message.content}</div>
            {message.designIds && <div className="msg-designs">
              {message.designIds.map(id => {
                const design = designs.find(d => d.id === id);
                if (!design) return null;
                const three = isPackaging(design);
                return <div className="link-proof" key={id}>
                  <button type="button" className={'mini-design' + (selectedId === id ? ' sel' : '')}
                    aria-pressed={selectedId === id} onClick={() => onSelectDesign(id)}>
                    <DesignPreview design={design} /><span>{design.name.split(' · ')[0]}</span>
                  </button>
                  <Link className="text-link" aria-label={design.name + (three ? ' 查看 3D 效果' : ' 查看大图')}
                    to={'/preview/' + id}><Icon name={three ? 'box' : 'expand'} size={14}/>{three ? '查看 3D' : '查看大图'}</Link>
                </div>;
              })}
            </div>}
          </div>
        </article>)}
      </div>
      {last?.role === 'assistant' && !!last.quickReplies?.length && <div className="quick" aria-label="快捷回复">
        {last.quickReplies.map(reply => <button type="button" key={reply} onClick={() => onSend(reply)}>{reply}</button>)}
      </div>}
    </>}
    <form className="composer" onSubmit={event => {event.preventDefault();submit();}}>
      <textarea aria-label="输入印刷需求" value={text} rows={start ? 3 : 2} maxLength={1200}
        placeholder={start ? '例如，印 1 万张兑换券，150 × 60 mm，双面印刷，需要打码。' : '例如，改成 1000 个，去掉烫金，重新报价'}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault();submit(); }
        }}/>
      <div className="composer-tools">
        <button type="button" className="utility" onClick={onUpload}><Icon name="upload"/>上传文件</button>
        {start && <Link className="utility" to="/inquiries?repeat=1"><Icon name="history"/>按旧单再印</Link>}
        <button className="btn primary" type="submit" aria-label="发送需求" disabled={!text.trim()}>
          {start ? '整理需求' : '发送'}<Icon name="send"/>
        </button>
      </div>
    </form>
    {children}
  </section>;
}
