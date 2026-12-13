import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, DesignVariant } from '../types';
import DesignPreview from './DesignPreview';
import { fmtTime } from '../services/utils';

interface Props {
  messages: ChatMessage[];
  designs: DesignVariant[];
  typing: boolean;
  selectedId?: string;
  onSend: (text: string) => void;
  onSelectDesign: (id: string) => void;
  onShowPreview?: () => void;
}

export default function ChatPanel({ messages, designs, typing, selectedId, onSend, onSelectDesign, onShowPreview }: Props) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages.length, typing]);

  const submit = () => {
    const value = text.trim();
    if (!value || typing) return;
    onSend(value);
    setText('');
  };

  const last = messages[messages.length - 1];

  return (
    <section className="chat card" aria-labelledby="chat-title">
      <div className="chat-head">
        <div className="bot-avatar" aria-hidden="true">✳</div>
        <div>
          <h2 id="chat-title">AI 印刷顾问</h2>
          <p>沟通需求与修改方案</p>
        </div>
        {onShowPreview && <button type="button" className="btn ghost sm chat-preview-link" onClick={onShowPreview}>查看方案</button>}
      </div>

      <div className="chat-list" ref={listRef} role="log" aria-label="印刷顾问对话" tabIndex={0}>
        {messages.map((message) => (
          <article key={message.id} className={'msg ' + message.role}>
            <div className="bubble-wrap">
              <div className="msg-time">{message.role === 'user' ? '你' : '中商联合顾问'} · {fmtTime(message.time, false)}</div>
              <div className="bubble">{message.content}</div>
              {message.designIds && (
                <div className="msg-designs">
                  {message.designIds.map((id) => {
                    const design = designs.find((item) => item.id === id);
                    if (!design) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        className={'mini-design' + (selectedId === id ? ' sel' : '')}
                        aria-pressed={selectedId === id}
                        onClick={() => onSelectDesign(id)}
                      >
                        <DesignPreview design={design} />
                        <span>{design.name.split(' · ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </article>
        ))}
        {typing && <p className="typing" role="status">正在处理印刷需求…</p>}
      </div>

      {last?.role === 'assistant' && !!last.quickReplies?.length && !typing && (
        <div className="quick" aria-label="快捷回复">
          {last.quickReplies.map((reply) => (
            <button type="button" key={reply} onClick={() => onSend(reply)}>{reply}</button>
          ))}
        </div>
      )}

      <form className="composer" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <div className="composer-row">
          <textarea
            aria-label="输入印刷需求"
            value={text}
            rows={2}
            placeholder="描述你的需求，例如 500 个茶叶礼盒，哑膜加烫金"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
          />
          <button className="btn primary send-btn" type="submit" aria-label="发送需求" disabled={!text.trim() || typing}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        </div>
        <p className="composer-note">Enter 发送，Shift + Enter 换行</p>
      </form>
    </section>
  );
}
