import type { DesignVariant, PrintSpec, ProductType } from '../types';

import type { Simulation } from '../atelier/simulation';
export type Role = 'customer' | 'pricer' | 'sales' | 'admin';
export const roles = { customer: '客户', pricer: '报价员', sales: '营业员', admin: '管理员' } as const;
export type Stage = 'pricing' | 'sales' | 'ready' | 'published' | 'accepted' | 'recorded';
export const stages = {
  pricing: '待核价', sales: '待营业确认', ready: '待发布',
  published: '已发布', accepted: '客户已接受', recorded: '已登记',
} as const;
export const paperUnits = ['公斤', '面积', '单张'] as const;
export const presses = ['平张胶印', '卷筒柔版', 'UV 印刷', '数码印刷', '不印刷'] as const;
export const bases = ['每件', '每正张', '每千张', '每批', '每公斤', '每平方米', '手填数量'] as const;
export const groups = ['印前', '印刷', '装订材料', '装订加工', '手工', '外发', '运输'] as const;
export const shapes = ['矩形', '圆形', '异形', '盒型', '袋型', '组合件'] as const;
export type Group = typeof groups[number];
export type Source = '内置样例' | '手工' | 'CSV' | 'ERP 文件' | 'ERP 模拟';
export interface Entry {
  code: string;
  name: string;
  price: number | null;
  factor: number;
  enabled: boolean;
  source: Source;
  pinned?: boolean;
}
export interface Material extends Entry {
  unit: typeof paperUnits[number];
  length: number;
  width: number;
  gsm: number;
}
export interface Process extends Entry {
  group: Group;
  basis: typeof bases[number];
  setup: number;
  minimum: number;
  vendor: string;
}
export interface PaperLine {
  id: string;
  name: string;
  material: Material;
  pp: number;
  opening: number;
  auto: boolean;
  nup: number;
  printWaste: number;
  bindWaste: number;
  bleed: number;
  gripper: number;
  flatWidth: number | null;
  flatHeight: number | null;
  press: typeof presses[number];
  plateCount: number;
  platePrice: number | null;
  front: number;
  back: number;
  special: number;
  impressions: number;
  pressPrice: number | null;
  pressFactor: number;
  run: number | null;
}
export interface Part {
  id: string;
  name: string;
  material: string;
  shape: string;
  size: string;
  grams: number;
  count: number;
  price: number | null;
  vendor: string;
}
export interface Operation extends Process {
  id: string;
  count: number;
}
export interface Recipe {
  template: string;
  shape: string;
  weight: number;
  papers: PaperLine[];
  parts: Part[];
  operations: Operation[];
  markup: number;
  tax: number;
  override: number | null;
  days: number;
  leadDays: number;
  terms: string;
  memo: string;
}
export interface Template {
  id: string;
  name: string;
  product: ProductType;
  spec: PrintSpec;
  recipe: Recipe;
  enabled: boolean;
}
export type PublicTemplate = Pick<Template, 'id' | 'name' | 'product' | 'spec'>;
export type Catalog = { materials: Material[]; processes: Process[]; templates: Template[] };
export interface Attachment { id: string; name: string; size: number }
export interface RequestInfo {
  spec: PrintSpec;
  templateId: string;
  name: string;
  customer: string;
  contact: string;
  po: string;
  due: string;
  description: string;
  origin: string;
  sourceId?: string;
  design?: DesignVariant;
  file?: Attachment;
}
export interface ReferencePrice {
  catalogRevision: number;
  total: number | null;
  nup: number | null;
}
export interface Offer {
  paper: string;
  id: string;
  version: number;
  quantity: number;
  total: number;
  unitPrice: number;
  tax: number;
  leadDays: number;
  terms: string;
  publishedAt: number;
  expires: number;
}
export interface Activity {
  time: number;
  role: Role;
  version: number;
  action: string;
  note: string;
}
export interface Archived {
  version: number;
  request: RequestInfo;
  recipe: Recipe;
  offer?: Offer;
  reason: string;
  total: number;
  cost: number;
}
export interface Inquiry {
  id: string;
  version: number;
  revision: number;
  created: number;
  updated: number;
  stage: Stage;
  request: RequestInfo;
  recipe: Recipe;
  offer?: Offer;
  reference?: ReferencePrice;
  events: Activity[];
  history: Archived[];
  feedback?: string;
  printNo: string;
  sample?: boolean;
}
export interface PublicInquiry {
  id: string;
  version: number;
  revision: number;
  created: number;
  updated: number;
  status: '待核价' | '待您确认' | '已接受' | '已登记' | '已过期';
  request: RequestInfo;
  offer?: Offer;
  feedback?: string;
  sample?: boolean;
}
export interface Database extends Catalog {
  schema: 1;
  simulation?: Simulation;
  reminders?: string[];
  seq: number;
  revision: number;
  catalogRevision: number;
  inquiries: Inquiry[];
  changes: { time: number; source: Source; text: string }[];
}
export interface Portal {
  revision: number;
  templates: PublicTemplate[];
  inquiries: PublicInquiry[];
  catalogRevision: number;
  stockNames: string[];
  simulation: Simulation;
  customerOnly: boolean;
  customerUrl?: string;
}
export interface SalesPrice { markup: number; override: number | null; reason: string }
type Stamp = { id: string; revision: number };
export type Action =
  | { kind:'advance'; orderId:string; stageIndex:number }
  | { kind:'rule'; rule:string; enabled:boolean; revision:number }
  | { kind:'remind'; customer:string; enabled:boolean; revision:number }
  | { kind: 'create'; request: RequestInfo; reference?: ReferencePrice; fileData?: string }
  | (Stamp & { kind: 'edit' | 'price'; recipe: Recipe; printNo: string })
  | (Stamp & { kind: 'confirm'; expectedTotal?: number; note?: string; selling?: SalesPrice })
  | (Stamp & { kind: 'publish' | 'return' | 'reopen' | 'accept' | 'record' | 'offline'; note?: string; offerId?: string; expectedTotal?: number; simulate?: boolean })
  | (Stamp & { kind: 'revise'; spec: PrintSpec; note: string; design?: DesignVariant; fromTrial?: boolean })
  | { kind: 'catalog'; materials: Material[]; processes: Process[]; source: Source; catalogRevision: number }
  | { kind: 'template'; template: Template; catalogRevision: number };
export interface Result { id?: string; revision: number }
