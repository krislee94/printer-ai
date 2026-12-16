import type { PrintMode, RequestedShape } from './quotation/spec';

/** 产品品类 */
export type ProductType =
  | 'businessCard'
  | 'flyer'
  | 'poster'
  | 'brochure'
  | 'box'
  | 'bag'
  | 'sticker'
  | 'coupon'
  | 'badge'
  | 'packCard'
  | 'custom';

/** 结构化的印刷需求（由 AI 从自然语言中抽取） */
export interface PrintSpec {
  product?: ProductType;
  quantity?: number;
  quantityOptions?: number[];
  /** 客户明确选用的拼数。未选时按模板或自动排版。 */
  requestedNup?: number;
  printMode?: PrintMode;
  excludedFinishes?: string[];
  shape?: RequestedShape;
  pieceWeight?: number;
  size?: string;
  paper?: string;
  finishes: string[];
  colorTheme?: string;
  style?: string;
  brandName?: string;
  slogan?: string;
  notes: string[];
}

export interface Palette {
  bg: string;
  primary: string;
  accent: string;
  text: string;
}

export type LayoutKind = 'classic' | 'modern' | 'bold';

/** AI 生成的设计方案 */
export interface DesignVariant {
  id: string;
  name: string;
  description: string;
  layout: LayoutKind;
  palette: Palette;
  spec: PrintSpec;
  version: number;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  time: number;
  designIds?: string[];
  quickReplies?: string[];
  action?: 'toQuote';
}

export interface QuoteItem {
  label: string;
  amount: number;
  note?: string;
}

export interface Quote {
  id: string;
  designId: string;
  spec: PrintSpec;
  rush: boolean;
  items: QuoteItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  unitPrice: number;
  leadDays: number;
  createdAt: number;
  validUntil: number;
}

/** 全链路阶段 */
export type StageKey =
  | 'confirmed'
  | 'prepress'
  | 'plate'
  | 'printing'
  | 'postpress'
  | 'qc'
  | 'packing'
  | 'shipping'
  | 'delivered';

export interface OrderEvent {
  stage: StageKey;
  time: number;
  title: string;
  detail: string;
  operator?: string;
  location?: string;
}

export interface Customer {
  name: string;
  phone: string;
  company?: string;
  address: string;
}

export interface Logistics {
  carrier: string;
  trackingNo: string;
  route: string[];
  current: number;
  events: { time: number; text: string }[];
}

export interface Order {
  id: string;
  createdAt: number;
  quote: Quote;
  design: DesignVariant;
  customer: Customer;
  stageIndex: number;
  events: OrderEvent[];
  logistics?: Logistics;
  autoAdvance: boolean;
  /** 生产指标（模拟 MES 数据） */
  production: {
    machine: string;
    printed: number;
    defectRate: number;
  };
}

export interface Notice {
  id: string;
  orderId?: string;
  title: string;
  content: string;
  channel: '站内信' | '短信' | '微信' | '邮件';
  time: number;
  read: boolean;
}
