import { createContext, useContext, useEffect, useReducer, type ReactNode } from 'react';
import type { ChatMessage, DesignVariant, Notice, Order, PrintSpec, Quote } from './types';
import { advanceOrder, FACTORY_LOCATION, moveLogistics } from './services/production';
import { STAGES } from './services/catalog';

export interface Project {
  messages: ChatMessage[];
  spec: PrintSpec;
  designs: DesignVariant[];
  version: number;
  selectedDesignId?: string;
  inquiryId?: string;
  inquiryVersion?: number;
  quote?: Quote;
  /** 旧报价仅为本地历史兼容。新询价由报价服务管理。 */
  step: number;
}

export interface State {
  project: Project;
  orders: Order[];
  notices: Notice[];
}

export const emptyProject = (): Project => ({
  messages: [],
  spec: { finishes: [], notes: [] },
  designs: [],
  version: 0,
  step: 0,
});

type Action =
  | { type: 'addMessage'; msg: ChatMessage }
  | { type: 'patchProject'; patch: Partial<Project> }
  | { type: 'resetProject' }
  | { type: 'addOrder'; order: Order }
  | { type: 'updateOrder'; order: Order }
  | { type: 'advance'; id: string }
  | { type: 'toggleAuto'; id: string }
  | { type: 'tick' }
  | { type: 'notify'; notice: Notice }
  | { type: 'readAll' };

function applyAdvance(state: State, o: Order): { order: Order; notice?: Notice } {
  const shippingIdx = STAGES.findIndex((s) => s.key === 'shipping');
  if (o.stageIndex === shippingIdx && o.logistics && o.logistics.current < o.logistics.route.length - 2) {
    return { order: moveLogistics(o) };
  }
  void state;
  return advanceOrder(o);
}

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case 'addMessage':
      return { ...state, project: { ...state.project, messages: [...state.project.messages, a.msg] } };
    case 'patchProject':
      return { ...state, project: { ...state.project, ...a.patch } };
    case 'resetProject':
      return { ...state, project: emptyProject() };
    case 'addOrder':
      return { ...state, orders: [a.order, ...state.orders] };
    case 'updateOrder':
      return { ...state, orders: state.orders.map((o) => (o.id === a.order.id ? a.order : o)) };
    case 'toggleAuto':
      return { ...state, orders: state.orders.map((o) => (o.id === a.id ? { ...o, autoAdvance: !o.autoAdvance } : o)) };
    case 'advance':
    case 'tick': {
      if (a.type === 'tick' && !state.orders.some(o => o.autoAdvance && o.stageIndex < STAGES.length - 1)) return state;
      const notices: Notice[] = [];
      const orders = state.orders.map((o) => {
        const target = a.type === 'advance' ? o.id === a.id : o.autoAdvance;
        if (!target || o.stageIndex >= STAGES.length - 1) return o;
        const r = applyAdvance(state, o);
        if (r.notice) notices.push(r.notice);
        return r.order;
      });
      return { ...state, orders, notices: [...notices, ...state.notices] };
    }
    case 'notify':
      return { ...state, notices: [a.notice, ...state.notices] };
    case 'readAll':
      return { ...state, notices: state.notices.map((n) => ({ ...n, read: true })) };
  }
}

const KEY = 'print-ai-state-v2';

function load(): State {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem('print-ai-state-v1');
    if (raw) {
      const saved = JSON.parse(raw) as State;
      // Migrate the factory label in orders saved before the rename.
      for (const order of saved.orders) {
        for (const event of order.events) {
          if (event.stage !== 'delivered' && event.location === '印智云 · 东莞智能工厂') {
            event.location = FACTORY_LOCATION;
          }
        }
      }
      // 旧版报价与投产文案只留在 v1 中，避免被误认为本轮有效报价。
      if (!localStorage.getItem(KEY)) {
        saved.project = { ...saved.project, messages: [], quote: undefined, step: saved.project.spec.product ? 1 : 0 };
      }
      return saved;
    }
  } catch {
    console.warn('本地草稿无法读取，历史记录仍保留。');
  }
  return { project: emptyProject(), orders: [], notices: [] };
}

const Ctx = createContext<{ state: State; dispatch: React.Dispatch<Action> } | null>(null);

/** 演示用：每 N 毫秒自动推进一次生产状态 */
export const TICK_MS = 8000;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, load);

  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { console.warn('本地存储空间不足，当前草稿暂未保存。'); }
  }, [state]);

  useEffect(() => {
    const t = setInterval(() => dispatch({ type: 'tick' }), TICK_MS);
    return () => clearInterval(t);
  }, []);

  return <Ctx.Provider value={{ state, dispatch }}>{children}</Ctx.Provider>;
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore must be used within StoreProvider');
  return c;
}
