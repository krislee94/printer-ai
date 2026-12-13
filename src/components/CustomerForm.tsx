import { useState } from 'react';
import type { Customer } from '../types';
import { money } from '../services/utils';

export default function CustomerForm({ total, onSubmit }: { total: number; onSubmit: (c: Customer) => void }) {
  const [c, setC] = useState<Customer>({ name: '张先生', phone: '13800008888', company: '', address: '广东省深圳市南山区科技园南区 8 栋' });
  const [agree, setAgree] = useState(true);
  const ok = c.name && /^1\d{10}$/.test(c.phone) && c.address && agree;
  return (
    <div className="form">
      <label>联系人 *<input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
      <label>手机号 *<input value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></label>
      <label>公司（选填）<input value={c.company} onChange={(e) => setC({ ...c, company: e.target.value })} /></label>
      <label>收货地址 *<textarea value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} /></label>
      <label className="check">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        我已确认设计稿与报价，同意《印刷加工服务协议》。
      </label>
      <p className="muted">演示订单的生产通知会显示在消息中心。</p>
      <button className="btn primary lg block" disabled={!ok} onClick={() => onSubmit(c)}>
        确认下单 · {money(total)}
      </button>
    </div>
  );
}
