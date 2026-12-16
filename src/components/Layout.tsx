import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useFlash, useOffice, usePortal } from '../quotation/session';
import { useAtelier } from '../atelier/store';

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const office = useOffice();
  const portal = usePortal();
  const flash = useFlash();
  const { data: atelier } = useAtelier();

  const isAdmin = pathname.startsWith('/admin') && !portal.customerOnly;
  const isFlushWorkspace = pathname === '/' || pathname === '/admin' || /^\/admin\/(costing|production|crm|kb)$/.test(pathname);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = (isAdmin ? '管理后台 · 印厂中枢' : '暗房工作台') + ' · 中华印刷 PrintAI';
  }, [pathname, isAdmin]);

  const inquiryId=pathname.match(/^\/(?:admin\/quote|inquiries)\/([^/]+)/)?.[1] || new URLSearchParams(search).get('id');
  const customerPath=inquiryId && isAdmin ? '/?stage=quote&id='+encodeURIComponent(inquiryId) : '/';
  const costingPath=inquiryId ? '/admin/costing?id='+encodeURIComponent(inquiryId) : '/admin/costing';
  const activeRole = isAdmin ? office?.role : 'client';

  const handleRoleClick = (target: 'client' | 'pricer' | 'sales' | 'admin') => {
    if (target === 'client') {
      navigate(customerPath);
      flash('已切换至「客户」暗房工作台视角');
      return;
    }
    if (office) office.switchRole(target);
    else sessionStorage.setItem('printer-demo-role',target);
    if (target === 'admin') navigate('/admin');
    else if (pathname !== '/admin/costing' && !pathname.startsWith('/admin/quote/')) navigate(costingPath);
    const labels = { pricer: '报价员', sales: '营业员', admin: '管理员' };
    flash(`已切换模拟岗位为「${labels[target]}」`);
  };

  const pendingClientConfirm = portal.inquiries.filter(q => q.status === '待您确认').length;
  const pendingAdminPricing = office ? office.db.inquiries.filter(q => q.stage === 'pricing' || q.stage === 'sales' || q.stage === 'ready').length : 0;

  const notifText =
    isAdmin && pendingAdminPricing > 0
      ? `有 ${pendingAdminPricing} 笔询价待核价/发布`
      : !isAdmin && pendingClientConfirm > 0
        ? `有 ${pendingClientConfirm} 份正式报价单待您确认`
        : atelier.notif.text;
  const notifTone =
    (isAdmin && pendingAdminPricing > 0) || (!isAdmin && pendingClientConfirm > 0)
      ? 'alert'
      : atelier.notif.tone;
  const notifTarget =
    isAdmin && pendingAdminPricing > 0
      ? '/admin/costing'
      : !isAdmin && pendingClientConfirm > 0
        ? '/?stage=quote'
        : portal.customerOnly && atelier.notif.to.startsWith('/admin') ? '/inquiries' : atelier.notif.to;

  return (
    <div className={'dk-app' + (isAdmin ? ' office' : '')}>
      <header className="dk-topbar">
        <Link to={isAdmin ? '/admin' : '/'} className="dk-brand" aria-label="中华印刷 PrintAI 首页">
          <span className="dk-seal-mark" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#FFF" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="4" width="16" height="16" rx="2.5" />
              <path d="M9 8v8M15 8v8M9 12h6" />
            </svg>
          </span>
          <span className="dk-brand-title">
            <span className="dk-brand-name">中华印刷</span>
            <span className="dk-brand-sep" />
            <span className="dk-brand-sub">PrintAI</span>
            <span className="dk-demo-pill">本机演示</span>
          </span>
        </Link>

        {!portal.customerOnly ? (
          <nav className="dk-mode-switch" aria-label="双端视角切换">
            <NavLink to={customerPath} end className={() => 'dk-mode-btn' + (!isAdmin ? ' active' : '')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="14" rx="2" />
                <path d="M8 20h8M12 18v2" />
              </svg>
              客户端<span className="dk-hide-sm"> · 暗房工作台</span>
            </NavLink>
            <NavLink to="/admin" className={() => 'dk-mode-btn' + (isAdmin ? ' active' : '')}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 19h16M4 15l4-4 4 3 8-8" />
              </svg>
              管理后台<span className="dk-hide-sm"> · 印厂中枢</span>
            </NavLink>
          </nav>
        ) : (
          <nav className="dk-mode-switch" aria-label="客户导航">
            <NavLink to="/" end className={({ isActive }) => 'dk-mode-btn' + (isActive ? ' active' : '')}>暗房工作台</NavLink>
            <NavLink to="/inquiries" className={({ isActive }) => 'dk-mode-btn' + (isActive ? ' active' : '')}>
              我的询价{pendingClientConfirm > 0 ? ` (${pendingClientConfirm})` : ''}
            </NavLink>
          </nav>
        )}

        <div className="dk-topbar-right">
          {!portal.customerOnly && (
            <div className="dk-role-group" role="group" aria-label="模拟岗位切换">
              <button type="button" className={'dk-role-btn' + (activeRole === 'client' ? ' active' : '')} onClick={() => handleRoleClick('client')}>客户</button>
              <button type="button" className={'dk-role-btn' + (activeRole === 'pricer' ? ' active' : '')} onClick={() => handleRoleClick('pricer')}>报价员</button>
              <button type="button" className={'dk-role-btn' + (activeRole === 'sales' ? ' active' : '')} onClick={() => handleRoleClick('sales')}>营业员</button>
              <button type="button" className={'dk-role-btn' + (activeRole === 'admin' ? ' active' : '')} onClick={() => handleRoleClick('admin')}>管理员</button>
            </div>
          )}

          <Link to={notifTarget} className={'dk-notif-pill ' + notifTone} title={notifText}>
            <span className="dk-notif-dot" />
            <span className="dk-notif-text">{notifText}</span>
          </Link>
        </div>
      </header>

      <main className={'content' + (isFlushWorkspace ? ' flush' : '')}>{children}</main>

      {!isFlushWorkspace && (
        <footer className="app-footer">
          <span>中华印刷 · PrintAI 暗房工作台</span>
          <span>{isAdmin ? '价格与岗位均为本机演示数据，支持真实核价与发布流转' : '参考价供选型对比，正式报价以核价发布版本为准'}</span>
          {isAdmin && portal.customerUrl && (
            <a className="text-link" href={portal.customerUrl} target="_blank" rel="noreferrer">打开客户专用窗口</a>
          )}
        </footer>
      )}
    </div>
  );
}
