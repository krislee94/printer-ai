import { lazy, Suspense } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import Workspace from './pages/Workspace';
import Inquiries, { InquiryDetail, PreviewPage } from './pages/Inquiries';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import ProductConsole from './pages/ProductConsole';
import { OfficeProvider, PortalProvider, usePortal } from './quotation/session';

const Office = lazy(() => import('./pages/Office'));

function Screens() {
  const portal = usePortal();
  const { pathname } = useLocation();
  if (pathname === '/' || pathname === '/product') return <ProductConsole />;
  if (pathname.startsWith('/admin') && !portal.customerOnly) {
    return <OfficeProvider><Layout>
      <Suspense fallback={<div className="loading" role="status">正在打开报价后台…</div>}><Office /></Suspense>
    </Layout></OfficeProvider>;
  }
  return <Layout>
    <Routes>
      <Route path="/workspace" element={<Workspace />} />
      <Route path="/inquiries" element={<Inquiries />} />
      <Route path="/inquiries/:id" element={<InquiryDetail />} />
      <Route path="/preview/:id" element={<PreviewPage />} />
      <Route path="/orders" element={<Orders />} />
      <Route path="/orders/:id" element={<OrderDetail />} />
      <Route path="*" element={<div className="empty card"><p>没有找到此页面</p><Link className="btn primary" to="/">返回询价</Link></div>} />
    </Routes>
  </Layout>;
}

export default function App() {
  return <PortalProvider><Screens /></PortalProvider>;
}
