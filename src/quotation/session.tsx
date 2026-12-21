import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Action, Database, Portal, Result, Role } from './model';

type Staff = Exclude<Role, 'customer'>;
type Office = { db: Database; role: Staff; switchRole: (r: Staff) => void };
const PortalContext = createContext<Portal | null>(null);
const OfficeContext = createContext<Office | null>(null);
const Flash = createContext<(s: string) => void>(() => {});
// 新单保存后，先同步客户页与在用的后台数据，避免跳转时短暂出现“找不到询价”。
const readers = new Set<() => Promise<void>>();
export const refresh = () => Promise.all([...readers].map(read => read()));

async function request<T>(target: string, role: Role, body?: Action): Promise<T> {
  const response = await fetch('./api/' + target, {
    method: body ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'X-Demo-Role': role, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json) throw new Error(json?.error ?? '本机报价服务没有响应，请重新启动后重试。');
  return json;
}

function useSnapshot<T extends { revision: number }>(target: string, role: Role) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true, order = 0;
    const load = async () => {
      const seq = ++order;
      try {
        const next = await request<T>(target, role);
        if (!active || seq !== order) return;
        setData(old => old?.revision === next.revision && target === 'staff' ? old : next);
        setError('');
      } catch {
        if (active && seq === order) setError('暂时无法连接本机报价服务。请检查启动窗口，再刷新页面。');
      }
    };
    const tick = () => { if (!document.hidden) void load(); };
    void load();
    const interval = window.setInterval(tick, 2500);
    window.addEventListener('focus', tick);
    readers.add(load);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
      readers.delete(load);
    };
  }, [target, role]);
  return { data, error };
}

function ServiceMessage({ error }: { error: string }) {
  return <div role={error ? 'alert' : 'status'} className={error ? 'service-error' : 'loading'}>
    {error || '正在读取询价单…'} {error && <button className="btn sm" onClick={refresh}>重新连接</button>}
  </div>;
}

export function PortalProvider({ children }: { children: ReactNode }) {
  const { data, error } = useSnapshot<Portal>('portal', 'customer');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 3600);
    return () => window.clearTimeout(timer);
  }, [message]);
  if (!data) return <ServiceMessage error={error} />;
  return <Flash.Provider value={setMessage}>
    <PortalContext.Provider value={data}>
      {error && <ServiceMessage error={error} />}
      {children}
      {message && <div role="status" className="toast">{message}</div>}
    </PortalContext.Provider>
  </Flash.Provider>;
}

export function OfficeProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Staff>(() => {
    const chosen = sessionStorage.getItem('printer-demo-role');
    return chosen === 'sales' || chosen === 'admin' ? chosen : 'pricer';
  });
  const { data, error } = useSnapshot<Database>('staff', role);
  if (!data) return <ServiceMessage error={error} />;
  const switchRole = (next: Staff) => {
    setRole(next);
    sessionStorage.setItem('printer-demo-role', next);
  };
  return <OfficeContext.Provider value={{ db: data, role, switchRole }}>
    {error && <ServiceMessage error={error} />}{children}
  </OfficeContext.Provider>;
}

export function usePortal() { return useContext(PortalContext)!; }
export function useOffice() { return useContext(OfficeContext)!; }
export function useFlash() { return useContext(Flash); }

export function usePost() {
  const office = useContext(OfficeContext);
  const flash = useFlash();
  const waiting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const post = async (action: Action, message: string) => {
    if (waiting.current) return;
    waiting.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await request<Result>('action', office?.role || 'customer', action);
      await refresh();
      if (message) flash(message);
      return result;
    } catch (e) {
      setError(e instanceof TypeError ? '连接中断，请刷新核对保存状态后再重试。' : (e as Error).message);
      void refresh();
    } finally {
      waiting.current = false;
      setBusy(false);
    }
  };
  return { busy, error, setError, post };
}
