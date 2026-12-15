import type { Palette, ProductType, StageKey } from '../types';

export interface ProductMeta {
  key: ProductType;
  name: string;
  unit: string;
  keywords: string[];
  defaultQty: number;
  defaultSize: string;
  defaultPaper: string;
  /** 宽高比（用于效果图渲染） */
  ratio: number;
  /** 单件重量 g，估算运费 */
  weight: number;
}

export const PRODUCTS: Record<ProductType, ProductMeta> = {
  coupon: { key: 'coupon', name: '兑换券', unit: '张', keywords: ['兑换券', '优惠券', '礼品券', '代金券', '提货券', '票券', '礼券'], defaultQty: 10000, defaultSize: '150×60mm', defaultPaper: '140g 哑铜纸', ratio: 2.5, weight: 1.26 },
  badge: { key: 'badge', name: '徽章套装', unit: '套', keywords: ['徽章', '胸章', '纪念章', '胸针', '金属章'], defaultQty: 1000, defaultSize: 'Φ58mm', defaultPaper: '350g 白卡纸', ratio: 1, weight: 0 },
  packCard: { key: 'packCard', name: '包装卡', unit: '张', keywords: ['包装卡', '吊牌', '背卡', '插卡'], defaultQty: 3000, defaultSize: '180×90mm', defaultPaper: '300g 铜版纸', ratio: 2, weight: 4.86 },
  businessCard: { key: 'businessCard', name: '名片', unit: '张', keywords: ['名片', '卡片'], defaultQty: 500, defaultSize: '90×54mm', defaultPaper: '300g 铜版纸', ratio: 90 / 54, weight: 1.5 },
  flyer: { key: 'flyer', name: '宣传单', unit: '张', keywords: ['宣传单', '传单', '单页', 'DM', '折页'], defaultQty: 2000, defaultSize: '210×285mm', defaultPaper: '157g 铜版纸', ratio: 210 / 285, weight: 10 },
  poster: { key: 'poster', name: '海报', unit: '张', keywords: ['海报', '招贴', '展板', '易拉宝'], defaultQty: 100, defaultSize: '420×570mm', defaultPaper: '200g 铜版纸', ratio: 420 / 570, weight: 48 },
  brochure: { key: 'brochure', name: '画册', unit: '本', keywords: ['画册', '手册', '宣传册', '样本', '杂志', '书'], defaultQty: 500, defaultSize: '210×285mm', defaultPaper: '157g 铜版纸', ratio: 210 / 285, weight: 180 },
  box: { key: 'box', name: '包装盒', unit: '个', keywords: ['包装盒', '盒子', '礼盒', '彩盒', '包装', '纸盒'], defaultQty: 1000, defaultSize: '200×150×80mm', defaultPaper: '350g 白卡纸', ratio: 1.2, weight: 90 },
  bag: { key: 'bag', name: '手提袋', unit: '个', keywords: ['手提袋', '纸袋', '袋子', '购物袋', '包装袋'], defaultQty: 1000, defaultSize: '250×320×100mm', defaultPaper: '200g 白卡纸', ratio: 0.85, weight: 60 },
  custom: { key: 'custom', name: '其他定制品', unit: '件', keywords: ['其他定制', '定制品', '非标产品'], defaultQty: 1000, defaultSize: '100×100mm', defaultPaper: '待确认', ratio: 1, weight: 0 },
  sticker: { key: 'sticker', name: '不干胶标签', unit: '张', keywords: ['不干胶', '标签', '贴纸', '瓶贴', '封口贴'], defaultQty: 3000, defaultSize: 'Φ50mm 圆形', defaultPaper: '铜版不干胶', ratio: 1, weight: 0.8 },
};

export const PAPERS: { name: string; keywords: string[] }[] = [
  { name: '140g 哑铜纸', keywords: ['哑铜', '140g', '140克'] },
  { name: '200g 白卡纸', keywords: ['200g白卡', '200克白卡'] },
  { name: '牛皮纸', keywords: ['牛皮'] },
  { name: '珠光特种纸', keywords: ['特种', '珠光', '艺术纸', '触感'] },
  { name: 'PVC 透明材质', keywords: ['pvc', '透明'] },
  { name: '哑粉纸', keywords: ['哑粉', '哑光纸'] },
  { name: '350g 白卡纸', keywords: ['白卡', '350g', '350克'] },
  { name: '300g 铜版纸', keywords: ['300g', '300克'] },
  { name: '200g 铜版纸', keywords: ['200g', '200克'] },
  { name: '157g 铜版纸', keywords: ['157g', '157克', '铜版'] },
  { name: '铜版不干胶', keywords: ['不干胶材料'] },
];

export interface FinishMeta {
  name: string;
  keywords: string[];
}

export const FINISHES: FinishMeta[] = [
  { name: '烫金', keywords: ['烫金', '金箔', '烫印'] },
  { name: '烫银', keywords: ['烫银'] },
  { name: '覆哑膜', keywords: ['哑膜', '覆膜', '磨砂'] },
  { name: '覆亮膜', keywords: ['亮膜', '光膜'] },
  { name: '局部UV', keywords: ['uv', '局部光油'] },
  { name: '击凸/压纹', keywords: ['击凸', '压纹', '凹凸', '浮雕'] },
  { name: '异形模切', keywords: ['模切', '异形', '圆角'] },
];

export const COLORS: { name: string; keywords: string[]; palette: Palette }[] = [
  { name: '中国红', keywords: ['红', '喜庆', '春节', '新年'], palette: { bg: '#fff7f2', primary: '#c8102e', accent: '#d4a017', text: '#3b0a0a' } },
  { name: '科技蓝', keywords: ['蓝', '科技', '互联网'], palette: { bg: '#f3f7ff', primary: '#1d4ed8', accent: '#06b6d4', text: '#0f172a' } },
  { name: '自然绿', keywords: ['绿', '环保', '自然', '茶', '有机'], palette: { bg: '#f4faf4', primary: '#2f7d32', accent: '#a3c644', text: '#13321a' } },
  { name: '高级黑金', keywords: ['黑', '高端', '奢华', '高级', '金'], palette: { bg: '#141414', primary: '#e8c27a', accent: '#b8893b', text: '#f5f0e6' } },
  { name: '活力橙', keywords: ['橙', '活力', '餐饮', '美食'], palette: { bg: '#fff8ef', primary: '#ea580c', accent: '#facc15', text: '#3a1a05' } },
  { name: '浪漫紫', keywords: ['紫', '浪漫', '美妆', '女性'], palette: { bg: '#faf5ff', primary: '#7c3aed', accent: '#f472b6', text: '#2e1065' } },
  { name: '温柔粉', keywords: ['粉', '甜', '母婴', '烘焙'], palette: { bg: '#fff5f7', primary: '#db2777', accent: '#fbcfe8', text: '#4a0d24' } },
  { name: '简约灰', keywords: ['灰', '素', '极简', '黑白'], palette: { bg: '#fafafa', primary: '#262626', accent: '#a3a3a3', text: '#171717' } },
];

export const STYLES = ['简约', '商务', '国潮', '科技', '可爱', '复古', '奢华', '文艺'];

export interface StageMeta {
  key: StageKey;
  name: string;
  desc: string;
  icon: string;
  group: '投产' | '生产' | '运输';
}

export const STAGES: StageMeta[] = [
  { key: 'confirmed', name: '订单确认', desc: '客户确认报价，订单生效', icon: '✅', group: '投产' },
  { key: 'prepress', name: '印前处理', desc: '拼版、出血检查、色彩管理', icon: '🖥️', group: '投产' },
  { key: 'plate', name: 'CTP 制版', desc: 'CMYK 四色晒版', icon: '🧾', group: '生产' },
  { key: 'printing', name: '上机印刷', desc: '海德堡四色胶印', icon: '🖨️', group: '生产' },
  { key: 'postpress', name: '印后工艺', desc: '覆膜 / 烫金 / 模切 / 装订', icon: '✂️', group: '生产' },
  { key: 'qc', name: '质检', desc: '色差、套准、外观全检', icon: '🔍', group: '生产' },
  { key: 'packing', name: '包装入库', desc: '打包、贴标、出库', icon: '📦', group: '生产' },
  { key: 'shipping', name: '运输中', desc: '物流配送中', icon: '🚚', group: '运输' },
  { key: 'delivered', name: '已签收', desc: '客户签收，订单完成', icon: '🏁', group: '运输' },
];

export const MACHINES = ['海德堡 XL106-4', '小森 LS-40', '罗兰 R706', '高宝 RA106'];
export const OPERATORS = ['王师傅', '李工', '张班长', '陈技师', '刘质检'];
