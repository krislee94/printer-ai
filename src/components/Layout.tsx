import { useEffect, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useOffice, usePortal } from '../quotation/session';
import { useStore } from '../store';
import Icon from './Icon';

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const office = useOffice();
  const portal = usePortal();
  const { state } = useStore();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = (office ? '报价后台' : '印刷询价') + ' · 中华印刷';
  }, [pathname, !!office]);
  const count = portal.inquiries.filter(q => q.status === '待您确认').length;
  return <div className={'app' + (office ? ' office' : '')}>
    <header className="topbar">
      <NavLink to={office ? '/admin' : '/'} className="logo" aria-label="中华印刷首页">
        <span className="brand-seal" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
            <path d="M3 8 17 1l14 7-14 7z" fill="#0b756e" />
            <path d="m3 15 5-2.5L17 17l9-4.5 5 2.5-14 7z" fill="#239f93"/>
            <path d="m3 22 5-2.5L17 24l9-4.5 5 2.5-14 7z" fill="#d48236"/>
          </svg>
        </span>
        <b>中华印刷</b><small>{office ? '报价后台' : '在线询价'}</small>
      </NavLink>
      <nav className="top-nav" aria-label="主导航">
        {office ? <>
          <NavLink to="/admin" end className={({isActive}) => isActive || pathname.startsWith('/admin/quote/') ? 'active' : ''}>报价台账</NavLink>
          <NavLink to="/admin/templates">产品模板</NavLink>
          <NavLink to="/admin/data">基础资料</NavLink>
        </> : <>
          <NavLink end to="/">产品询价</NavLink>
          <NavLink to="/inquiries">我的询价{count > 0 && <span className="counter">{count}</span>}</NavLink>
          {state.orders.length > 0 && <NavLink to="/orders">历史订单</NavLink>}
        </>}
      </nav>
      <div className="topbar-right">
        <span className="demo-label"><i />本机演示</span>
        {office ? <>
          <div className="segmented role-switch" role="group" aria-label="演示岗位">
            <button aria-pressed={office.role === 'pricer'} onClick={() => office.switchRole('pricer')}>报价员</button>
            <button aria-pressed={office.role === 'sales'} onClick={() => office.switchRole('sales')}>营业员</button>
          </div>
          <NavLink className="utility" to="/"><Icon name="user"/>客户视角</NavLink>
        </> : !portal.customerOnly &&
          <NavLink className="utility" to="/admin"><Icon name="work" />报价后台</NavLink>}
      </div>
    </header>
    <main className="content">{children}</main>
    <footer className="app-footer">
      <span>中华印刷 · 本机演示</span>
      <span>{office ? '价格与岗位均为演示数据，ERP 未连接' : '效果为示意图，报价以人工确认后发布的版本为准'}</span>
      {office && portal.customerUrl && <a className="text-link" href={portal.customerUrl} target="_blank" rel="noreferrer">打开客户专用窗口</a>}
      {!office && !portal.customerOnly && !state.orders.length && <NavLink to="/orders">历史订单演示</NavLink>}
    </footer>
  </div>;
}
