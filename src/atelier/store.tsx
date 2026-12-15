import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { PublicInquiry } from '../quotation/model';

export const PRODUCTION_STAGES = [
  '印前打样',
  'CTP 制版',
  '海德堡胶印',
  '烫金后道',
  '全检包装',
  '物流发货',
] as const;

export interface ProductionOrder {
  id: string;
  inquiryId?: string;
  product: string;
  client: string;
  qtyText: string;
  machine: string;
  due: string;
  img: string;
  stageIndex: number;
  trackingNo: string;
  highlight?: boolean;
  logs: string[];
}

export interface AIRule {
  id: string;
  title: string;
  desc: string;
  enabled: boolean;
}

export interface CRMCustomer {
  id: string;
  name: string;
  contact: string;
  ltv: string;
  orders: number;
  score: number;
  pref: string;
  reminder: string;
}

export interface CrossNotif {
  text: string;
  tone: 'ok' | 'alert' | 'gold';
  to: string;
}

interface AtelierData {
  orders: ProductionOrder[];
  selectedTrackOrderId: string;
  aiRules: AIRule[];
  customers: CRMCustomer[];
  notif: CrossNotif;
  adminBadgeRole: 'pricer' | 'sales' | 'admin';
}

const STORAGE_KEY = 'print-ai-atelier-v1';

const DEFAULT_ORDERS: ProductionOrder[] = [
  {
    id: 'PO-2026-0410',
    product: '山岚茶集 · 云雾春茶礼盒样单',
    client: '山岚茶集',
    qtyText: '500 套',
    machine: '海德堡 CD102 五色机',
    due: '12月19日',
    img: '/assets/tea-box-hero.jpg',
    stageIndex: 3,
    trackingNo: '',
    logs: [
      '12-13 10:20 · 印前数码打样 D50 校色签字确认',
      '12-14 08:45 · CTP 激光制版完成（CMYK + 专色 5467C）',
      '12-14 15:10 · 海德堡 CD102 胶印下机，色差 ΔE=0.88',
      '12-15 09:30 · 已转入全自动烫金模切机 #2 进行烫哑金',
    ],
  },
  {
    id: 'PO-2026-0411',
    product: '云上书店 · 年度典藏兑换券',
    client: '云上书店',
    qtyText: '10,000 张',
    machine: '小森 LS40 四色机',
    due: '12月17日',
    img: '/assets/voucher-stickers.jpg',
    stageIndex: 4,
    trackingNo: 'SF1489204418',
    logs: [
      '12-11 14:00 · 5 拼大度开纸发排并完成印前确认',
      '12-12 11:30 · 胶印及烫金红黑双面完工',
      '12-14 16:40 · 全检抽样合格率 99.6%，正在封装入箱',
    ],
  },
  {
    id: 'PO-2026-0412',
    product: '青禾植萃 · 有机茶油不干胶标签',
    client: '青禾自然植萃品牌',
    qtyText: '20,000 枚',
    machine: '柔版卷筒不干胶线',
    due: '12月20日',
    img: '/assets/voucher-stickers.jpg',
    stageIndex: 2,
    trackingNo: '',
    logs: [
      '12-13 09:15 · 异形模切刀版审核通过',
      '12-14 13:20 · 树脂版上机校位完毕',
      '12-15 10:05 · 柔版卷筒线正在高速印制（进度 64%）',
    ],
  },
  {
    id: 'PO-2026-0413',
    product: '星程文创 · 科技蓝徽章礼卡套装',
    client: '星程原创文创工作室',
    qtyText: '2,000 套',
    machine: '海德堡 CD102 五色机',
    due: '12月22日',
    img: '/assets/competitor-box-ref.jpg',
    stageIndex: 1,
    trackingNo: '',
    logs: [
      '12-14 17:10 · 客户签收数码打样并确认局部 UV 位置',
      '12-15 08:50 · 正在执行 CTP 激光晒版',
    ],
  },
];

const DEFAULT_RULES: AIRule[] = [
  {
    id: 'r1',
    title: '优先推荐 5 拼开度降本优化',
    desc: '当盒型展平尺寸接近全开纸边际时，自动提示微调盒高升级 5 拼并展示省钱额',
    enabled: true,
  },
  {
    id: 'r2',
    title: '毛利率低于 15% 强制标红预警',
    desc: '营业员调价导致毛利低于红线时，核价抽屉自动拦截提示并给出建议底价',
    enabled: true,
  },
  {
    id: 'r3',
    title: '自动比对近 90 天历史相似单成本',
    desc: '核价台账中自动拉取同盒型、同克重历史工单做单位成本基准校验',
    enabled: true,
  },
  {
    id: 'r4',
    title: '对客报价单强制隔离内部成本字段',
    desc: '客户端仅可见总价、单价、税率与交期，严格隐藏用纸进价、加价率与内部印号',
    enabled: true,
  },
  {
    id: 'r5',
    title: '竞品照片上传自动输出工艺拆解卡',
    desc: '识别盒型结构、表面纹理与烫金区域，并支持一键套用至暗房画布',
    enabled: true,
  },
];

const DEFAULT_CUSTOMERS: CRMCustomer[] = [
  {
    id: 'C1',
    name: '山岚茶集科技有限公司',
    contact: '林致远 · 品牌包装负责人',
    ltv: '¥286,400',
    orders: 7,
    score: 94,
    pref: '精品茶礼盒 · 特种纸烫哑金/击凸',
    reminder: '客户正在暗房工作台对比 1,000 套 5 拼降本方案，建议核价发布后 30 分钟内跟进寄送纸样。',
  },
  {
    id: 'C2',
    name: '云上书店文化发展有限公司',
    contact: '陈书瑶 · 文创采购总监',
    ltv: '¥164,800',
    orders: 11,
    score: 88,
    pref: '年度兑换券 · 藏书票 · 艺术纸手提袋',
    reminder: '典藏兑换券即将进入物流发货，可同步推荐春节礼袋联单享拼版优惠。',
  },
  {
    id: 'C3',
    name: '青禾自然植萃品牌',
    contact: '周明轩 · 供应链经理',
    ltv: '¥112,500',
    orders: 9,
    score: 82,
    pref: '卷筒不干胶标签 · 环保牛卡彩盒',
    reminder: '高频复购客户，预计下周补单 30,000 枚茶油新口味标签。',
  },
  {
    id: 'C4',
    name: '星程原创文创工作室',
    contact: '沈星河 · 主理人',
    ltv: '¥94,200',
    orders: 5,
    score: 76,
    pref: '文创徽章套装 · 专色局部UV礼卡',
    reminder: '徽章套装外发电镀已核价，可安排营业员跟进大货确认。',
  },
];

function defaultData(): AtelierData {
  return {
    orders: DEFAULT_ORDERS,
    selectedTrackOrderId: DEFAULT_ORDERS[0].id,
    aiRules: DEFAULT_RULES,
    customers: DEFAULT_CUSTOMERS,
    notif: { text: '双端同步就绪 · 暗房在线', tone: 'ok', to: '/admin/costing' },
    adminBadgeRole: 'admin',
  };
}

function loadAtelier(): AtelierData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AtelierData>;
      return {
        orders: Array.isArray(parsed.orders) && parsed.orders.length ? parsed.orders : DEFAULT_ORDERS,
        selectedTrackOrderId: parsed.selectedTrackOrderId || DEFAULT_ORDERS[0].id,
        aiRules: Array.isArray(parsed.aiRules) && parsed.aiRules.length ? parsed.aiRules : DEFAULT_RULES,
        customers: Array.isArray(parsed.customers) && parsed.customers.length ? parsed.customers : DEFAULT_CUSTOMERS,
        notif: parsed.notif || { text: '双端同步就绪 · 暗房在线', tone: 'ok', to: '/admin/costing' },
        adminBadgeRole: parsed.adminBadgeRole || 'admin',
      };
    }
  } catch {
    // ignore storage errors
  }
  return defaultData();
}

export function imageForProduct(product?: string): string {
  if (product === 'box') return '/assets/tea-box-hero.jpg';
  if (product === 'badge') return '/assets/competitor-box-ref.jpg';
  return '/assets/voucher-stickers.jpg';
}

interface AtelierContextValue {
  data: AtelierData;
  setSelectedTrackOrderId: (id: string) => void;
  advanceOrderStage: (orderId: string) => ProductionOrder | null;
  spawnOrderFromInquiry: (q: PublicInquiry) => ProductionOrder;
  toggleAIRule: (id: string) => void;
  setNotif: (notif: CrossNotif) => void;
  setAdminBadgeRole: (r: 'pricer' | 'sales' | 'admin') => void;
  isRuleEnabled: (id: string) => boolean;
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

function nowStamp() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function AtelierProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AtelierData>(loadAtelier);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota errors
    }
  }, [data]);

  // Listen for cross-tab storage updates so port 5188 & 5189 or multiple tabs stay synced
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        setData(loadAtelier());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setSelectedTrackOrderId = (id: string) =>
    setData(prev => ({ ...prev, selectedTrackOrderId: id }));

  const setNotif = (notif: CrossNotif) =>
    setData(prev => ({ ...prev, notif }));

  const setAdminBadgeRole = (adminBadgeRole: 'pricer' | 'sales' | 'admin') =>
    setData(prev => ({ ...prev, adminBadgeRole }));

  const toggleAIRule = (id: string) =>
    setData(prev => ({
      ...prev,
      aiRules: prev.aiRules.map(r => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    }));

  const isRuleEnabled = (id: string) => data.aiRules.find(r => r.id === id)?.enabled ?? true;

  const advanceOrderStage = (orderId: string): ProductionOrder | null => {
    let updated: ProductionOrder | null = null;
    setData(prev => {
      const orders = prev.orders.map(o => {
        if (o.id !== orderId || o.stageIndex >= PRODUCTION_STAGES.length - 1) return o;
        const nextStage = o.stageIndex + 1;
        const stageName = PRODUCTION_STAGES[nextStage];
        const trackingNo =
          nextStage === PRODUCTION_STAGES.length - 1 && !o.trackingNo
            ? 'SF' + String(Math.floor(1489000000 + Math.random() * 8999999))
            : o.trackingNo;
        const logLine =
          nextStage === PRODUCTION_STAGES.length - 1
            ? `${nowStamp()} · 已交付顺丰重货发运（单号 ${trackingNo}）`
            : `${nowStamp()} · 车间推进至「${stageName}」，质检参数正常`;
        updated = {
          ...o,
          stageIndex: nextStage,
          trackingNo,
          logs: [...o.logs, logLine],
        };
        return updated;
      });
      return {
        ...prev,
        orders,
        notif: updated
          ? {
              text: `${(updated as ProductionOrder).id} 已推进至「${PRODUCTION_STAGES[(updated as ProductionOrder).stageIndex]}」`,
              tone: 'gold',
              to: '/?stage=track',
            }
          : prev.notif,
      };
    });
    return updated;
  };

  const spawnOrderFromInquiry = (q: PublicInquiry): ProductionOrder => {
    const existing = data.orders.find(o => o.inquiryId === q.id);
    if (existing) {
      setSelectedTrackOrderId(existing.id);
      return existing;
    }
    const seq = 414 + data.orders.length;
    const newOrder: ProductionOrder = {
      id: `PO-2026-0${seq}`,
      inquiryId: q.id,
      product: q.request.name,
      client: q.request.customer,
      qtyText: `${(q.offer?.quantity ?? q.request.spec.quantity ?? 1000).toLocaleString()} 件`,
      machine: q.request.spec.product === 'sticker' ? '柔版卷筒不干胶线' : '海德堡 CD102 五色机',
      due: `${q.offer?.leadDays ?? 9} 工作日内`,
      img: imageForProduct(q.request.spec.product),
      stageIndex: 0,
      trackingNo: '',
      highlight: true,
      logs: [
        `${nowStamp()} · 客户已在线签收报价单 ${q.offer?.id ?? q.id}，自动生成生产工单`,
        `${nowStamp()} · 已排入印前打样队列，等待 D50 校色签样`,
      ],
    };
    setData(prev => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      selectedTrackOrderId: newOrder.id,
      notif: {
        text: `新工单 ${newOrder.id} 已排产 · 点此推进工序`,
        tone: 'gold',
        to: '/admin/production',
      },
    }));
    return newOrder;
  };

  return (
    <AtelierContext.Provider
      value={{
        data,
        setSelectedTrackOrderId,
        advanceOrderStage,
        spawnOrderFromInquiry,
        toggleAIRule,
        setNotif,
        setAdminBadgeRole,
        isRuleEnabled,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
}

export function useAtelier() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error('useAtelier must be used inside AtelierProvider');
  return ctx;
}
