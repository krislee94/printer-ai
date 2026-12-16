import type { Database, Inquiry } from '../quotation/model';
import { requireValue as check } from '../quotation/data';
import { PRODUCTS } from '../services/catalog';
import { fmtTime } from '../services/utils';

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
  version?: number;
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
    trackingNo: '',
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

export const DEFAULT_RULES: AIRule[] = [
  {
    id: 'r1',
    title: '按实际拼版和纸张规格推荐降本',
    desc: '只展示通过拼版上限检查、且含税总额更低的方案',
    enabled: true,
  },
  {
    id: 'r2',
    title: '毛利率低于 15% 强制标红预警',
    desc: '快捷审单与完整复核均提示低毛利，是否发布由营业员确认',
    enabled: true,
  },
  {
    id: 'r3',
    title: '自动比对近 90 天历史相似单成本',
    desc: '按同品类、同纸张、相近印量比较已发布单据的单位成本',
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
    title: '参考图取色与工艺建议',
    desc: '在本机提取主色，给出可试用的工艺组合，实际材质须核实',
    enabled: true,
  },
];

export function imageForProduct(product?: string): string {
  if (product === 'box') return '/assets/tea-box-hero.jpg';
  if (product === 'badge') return '/assets/competitor-box-ref.jpg';
  return '/assets/voucher-stickers.jpg';
}


export interface Simulation {
  queue: ProductionOrder[];
  settings: Record<string, boolean>;
}

export function simulation(db:Database):Simulation {
  return db.simulation ?? { queue:structuredClone(DEFAULT_ORDERS), settings:{} };
}

export function trackAcceptance(db:Database, q:Inquiry, now:number) {
  const sim = simulation(db);
  const {spec, name, customer} = q.request;
  const id = q.offer!.id.replace('BJ-', 'PO-');
  sim.queue.unshift({
    id, inquiryId:q.id, version:q.version, product:name, client:customer,
    qtyText:spec.quantity!.toLocaleString('zh-CN') + ' ' + PRODUCTS[spec.product!].unit,
    machine:spec.product === 'sticker' ? '柔版卷筒线' : '平张印刷线',
    due:'定稿后 ' + q.offer!.leadDays + ' 天', img:imageForProduct(spec.product),
    stageIndex:0, trackingNo:'', highlight:true,
    logs:[fmtTime(now) + ' · 客户接受 ' + q.offer!.id + '，进入模拟打样队列，待营业核对'],
  });
  db.simulation=sim;
}

export function cancelSimulation(db:Database, q:Inquiry) {
  if (db.simulation) db.simulation.queue=db.simulation.queue.filter(o=>o.inquiryId!==q.id || o.version!==q.version);
}

export function advanceStage(db:Database,id:string,stage:number,now:number) {
  const sim = simulation(db);
  const order=sim.queue.find(o=>o.id===id);
  check(order && order.stageIndex===stage,'工序已变化或模拟单已撤回，请刷新');
  check(stage<PRODUCTION_STAGES.length-1,'已经是最后一道工序');
  if (order.inquiryId) {
    const q=db.inquiries.find(q=>q.id===order.inquiryId);
    check(q && q.version===order.version && q.stage==='recorded','请先由营业员核对并登记客户回复');
  }
  order.stageIndex++;
  if (order.stageIndex===PRODUCTION_STAGES.length-1) order.trackingNo='DEMO-'+order.id;
  order.logs.push(fmtTime(now) + ' · 模拟推进至' + PRODUCTION_STAGES[order.stageIndex]);
  db.simulation=sim;
}
