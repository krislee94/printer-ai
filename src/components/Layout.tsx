import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useStore } from '../store';
import { fmtTime } from '../services/utils';
import Modal from './Modal';

export default function Layout({ children }: { children: ReactNode }) {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const unread = state.notices.filter((notice) => !notice.read).length;

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="logo" aria-label="中商联合工作台">
          <span className="logo-mark" aria-hidden="true"><i /><i /><i /></span>
          <b>中商联合</b>
          <small>AI 印刷顾问</small>
        </NavLink>
        <nav className="top-nav" aria-label="主导航">
          <NavLink to="/" end>工作台</NavLink>
          <NavLink to="/orders">订单与追踪</NavLink>
        </nav>
        <div className="topbar-right">
          <span className="demo-label"><i /> 演示模式</span>
          <button type="button" className="icon-btn notice-trigger" onClick={() => setOpen(true)} aria-label={unread ? '消息通知，' + unread + ' 条未读' : '消息通知'}>
            <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9M10 21h4" />
            </svg>
            {unread > 0 && <span className="badge">{unread > 99 ? '99+' : unread}</span>}
          </button>
        </div>
      </header>
      <main className="content">{children}</main>
      {open && (
        <Modal title="消息通知" onClose={() => setOpen(false)}>
          {unread > 0 && <div className="notice-head"><button className="btn ghost sm" onClick={() => dispatch({ type: 'readAll' })}>全部标为已读</button></div>}
          <div className="notice-list">
            {state.notices.length === 0 && <p className="empty-sm">订单投产及物流更新会出现在这里。</p>}
            {state.notices.slice(0, 30).map((notice) => {
              const content = (
                <>
                  <strong>{notice.title}</strong>
                  <span className="notice-content">{notice.channel} · {notice.content}</span>
                  <small>{fmtTime(notice.time)}</small>
                </>
              );
              const classes = 'notice' + (notice.read ? '' : ' unread');
              return notice.orderId
                ? <NavLink key={notice.id} to={'/orders/' + notice.orderId} className={classes} onClick={() => setOpen(false)}>{content}</NavLink>
                : <div key={notice.id} className={classes}>{content}</div>;
            })}
          </div>
        </Modal>
      )}
    </div>
  );
}
