import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Workspace from './pages/Workspace';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Workspace />} />
        <Route path="/orders" element={<Orders />} />
        <Route path="/orders/:id" element={<OrderDetail />} />
      </Routes>
    </Layout>
  );
}
