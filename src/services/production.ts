/**
 * 生产 & 物流追踪（模拟 MES / TMS 推送）
 * 真实项目可通过 WebSocket / SSE 订阅工单状态变化。
 */
import type { Customer, DesignVariant, Notice, Order, OrderEvent, Quote } from '../types';
import { MACHINES, OPERATORS, PRODUCTS, STAGES } from './catalog';
import { pick, uid } from './utils';

export const FACTORY_LOCATION = '中商联合 · 东莞智能工厂';

const CARRIERS = ['顺丰速运', '德邦快运', '京东物流'];

export function createOrder(quote: Quote, design: DesignVariant, customer: Customer): Order {
  const now = Date.now();
  return {
    id: 'PO' + new Date().toISOString().slice(2, 10).replace(/-/g, '') + Math.floor(Math.random() * 9000 + 1000),
    createdAt: now,
    quote,
    design,
    customer,
    stageIndex: 0,
    autoAdvance: true,
    events: [
      {
        stage: 'confirmed',
        time: now,
        title: '订单已确认',
        detail: `客户 ${customer.name} 确认报价 ¥${quote.total.toFixed(2)}，系统已自动生成生产工单。`,
        operator: 'AI 客服',
      },
    ],
    production: { machine: pick(MACHINES), printed: 0, defectRate: 0 },
  };
}

function cityOf(address: string) {
  const m = address.replace(/^.*?(省|自治区)/, '').match(/([\u4e00-\u9fa5]{2,4}?市)/);
  return m ? m[1] : '目的地';
}

/** 推进到下一阶段，返回新订单与需要通知客户的消息 */
export function advanceOrder(order: Order): { order: Order; notice?: Notice } {
  if (order.stageIndex >= STAGES.length - 1) return { order };
  const next = order.stageIndex + 1;
  const stage = STAGES[next];
  const qty = order.quote.spec.quantity ?? 0;
  const unit = PRODUCTS[order.quote.spec.product!].unit;
  const now = Date.now();
  const o: Order = { ...order, stageIndex: next, events: [...order.events], production: { ...order.production } };
  let detail = stage.desc;
  let location = FACTORY_LOCATION;

  switch (stage.key) {
    case 'prepress':
      detail = '文件预检通过：出血 3mm、分辨率 300dpi、色彩模式 CMYK，已完成自动拼版。';
      break;
    case 'plate':
      detail = `CTP 输出 CMYK 四色印版，网线 175lpi。`;
      break;
    case 'printing':
      o.production.printed = qty;
      o.production.defectRate = +(Math.random() * 0.6 + 0.1).toFixed(2);
      detail = `机台 ${o.production.machine} 开印，印速 12000 张/时，已完成 ${qty.toLocaleString()}${unit}（含放数）。`;
      break;
    case 'postpress':
      detail = order.quote.spec.finishes.length
        ? `正在进行：${order.quote.spec.finishes.join('、')}。`
        : '裁切、成品整理。';
      break;
    case 'qc':
      detail = `抽检合格率 ${(100 - o.production.defectRate).toFixed(2)}%，色差 ΔE < 2.0，质检通过。`;
      break;
    case 'packing':
      detail = `已打包 ${Math.max(1, Math.ceil(qty / 1000))} 箱，贴防潮标识，准备出库。`;
      break;
    case 'shipping': {
      const city = cityOf(order.customer.address);
      const carrier = pick(CARRIERS);
      o.logistics = {
        carrier,
        trackingNo: (carrier === '顺丰速运' ? 'SF' : carrier === '德邦快运' ? 'DPK' : 'JD') + Math.floor(Math.random() * 1e12),
        route: ['东莞智能工厂', '东莞转运中心', '广州枢纽', `${city}分拨中心`, `${city}派送点`],
        current: 1,
        events: [
          { time: now, text: `【东莞】${carrier} 已揽收` },
          { time: now + 1000, text: '【东莞转运中心】已发出，下一站 广州枢纽' },
        ],
      };
      detail = `${carrier} 已揽收，运单号 ${o.logistics.trackingNo}`;
      location = '东莞转运中心';
      break;
    }
    case 'delivered':
      if (o.logistics) {
        o.logistics = {
          ...o.logistics,
          current: o.logistics.route.length - 1,
          events: [...o.logistics.events, { time: now, text: `【${o.logistics.route[o.logistics.route.length - 1]}】已签收，签收人：${order.customer.name}` }],
        };
      }
      detail = `货物已送达 ${order.customer.address}，签收人 ${order.customer.name}。`;
      location = order.customer.address;
      o.autoAdvance = false;
      break;
  }

  const ev: OrderEvent = { stage: stage.key, time: now, title: stage.name, detail, operator: pick(OPERATORS), location };
  o.events.push(ev);

  const notifyStages = ['prepress', 'printing', 'qc', 'shipping', 'delivered'];
  const notice: Notice | undefined = notifyStages.includes(stage.key)
    ? {
        id: uid('N'),
        orderId: o.id,
        title: `订单 ${o.id} · ${stage.name}`,
        content: detail,
        channel: stage.key === 'shipping' || stage.key === 'delivered' ? '短信' : '微信',
        time: now,
        read: false,
      }
    : undefined;

  return { order: o, notice };
}

/** 运输中时，模拟物流节点前进 */
export function moveLogistics(order: Order): Order {
  const l = order.logistics;
  if (!l || l.current >= l.route.length - 2) return order;
  const cur = l.current + 1;
  return {
    ...order,
    logistics: {
      ...l,
      current: cur,
      events: [...l.events, { time: Date.now(), text: `【${l.route[cur]}】已到达，下一站 ${l.route[cur + 1]}` }],
    },
  };
}
