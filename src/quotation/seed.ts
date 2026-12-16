import { PRODUCTS } from '../services/catalog';
import { generateDesigns } from '../services/ai';
import type { ProductType } from '../types';
import type { Catalog, Database, Material, Process, Recipe, RequestInfo, Template } from './model';
import { defaultSpec, newMaterial, newPaper, newPart, newProcess, operation } from './recipe';
import { transition } from './workflow';

function material(code: string, name: string, gsm: number, price: number, extra: Partial<Material> = {}): Material {
  return { ...newMaterial(), code, name, gsm, price, factor: 1.07, source: '内置样例', ...extra };
}
function process(code: string, name: string, price: number | null, extra: Partial<Process> = {}): Process {
  return { ...newProcess(), code, name, price, source: '内置样例', ...extra };
}
export function exampleCatalog(): Catalog {
  const materials: Material[] = [
    material('M001', '140g 哑铜纸', 140, 7.2),
    material('M002', '铜版不干胶', 170, 2, { unit: '面积', length: 200, width: 254, factor: 1.08 }),
    material('M003', '350g 白卡纸', 350, 5.9),
    material('M004', '300g 铜版纸', 300, 6.1),
    material('M005', '200g 白卡纸', 200, 5.7, { length: 889, width: 1194 }),
    material('M006', '200g 铜版纸', 200, 6.4),
    material('M007', '157g 铜版纸', 157, 6.7),
    material('M008', '牛皮纸', 180, 5.8, { length: 889, width: 1194 }),
    material('M009', '珠光特种纸', 200, 3, { unit: '单张', length: 889, width: 1194 }),
    material('M010', '哑粉纸', 200, 7.4),
    material('M011', 'PVC 透明材质', 220, 6.2, { unit: '面积' }),
    material('M012', '250g 铜版纸', 250, 6.6),
    // 同纸种的两种原纸幅面，单张示例价可在资料库维护。
    material('M013', '350g 森林绿细纹特种纸', 350, 14.6, { unit: '单张', length: 889, width: 1194, factor: 1 }),
    material('M014', '350g 森林绿细纹特种纸（正度）', 350, 11.8, { unit: '单张', factor: 1 }),
  ];
  const processes: Process[] = [
    process('G001', '烫金', 0.06, { setup: 300, minimum: 500 }),
    process('G002', '烫银', 0.06, { setup: 300 }),
    process('G003', '覆哑膜', 0.03, { minimum: 200 }),
    process('G004', '覆亮膜', 0.03, { minimum: 200 }),
    process('G005', '局部UV', 0.05, { setup: 200, minimum: 300 }),
    process('G006', '击凸/压纹', 0.05, { setup: 260 }),
    process('G007', '异形模切', 0.03, { setup: 180, minimum: 200 }),
    process('G008', '分切', 0.06, { basis: '每正张', minimum: 300 }),
    process('G009', '手工装配', 0.35, { group: '手工', minimum: 100 }),
    process('G010', '打包塑包', 0.3, { group: '手工', basis: '手填数量', minimum: 10 }),
    process('G011', '外发电镀', null, { group: '外发', minimum: 300 }),
    process('G012', '市内分送', 50, { group: '运输', basis: '每批' }),
    process('G013', '搬运', 0.3, { group: '运输', basis: '每公斤', minimum: 10 }),
    process('G014', '印前排版', 100, { group: '印前', basis: '每批' }),
    process('G015', '骑马钉', 0.15, { minimum: 100 }),
    process('G016', '糊盒', 0.12, { minimum: 180 }),
    process('G017', '穿绳', 0.25, { group: '手工', minimum: 100 }),
    process('G018', '装订辅料', 0.03, { group: '装订材料' }),
    process('G019', '平张丝网', 0.25, { basis: '每正张' }),
    process('G020', '打码', 0.02, { minimum: 300 }),
  ];
  const templates: Template[] = Object.values(PRODUCTS).map(meta => {
    const key = meta.key;
    const spec = defaultSpec(key);
    const paper = newPaper(materials.find(m => m.name === spec.paper) ?? materials[6]);
    const op = (name: string) => operation(processes.find(p => p.name === name)!);
    const r: Recipe = {
      template: meta.name, shape: '矩形', weight: meta.weight,
      papers: [paper], parts: [], operations: [op('市内分送')], markup: 18, tax: 13,
      override: null, days: 7, leadDays: 7, terms: '含市内一次配送，交期自定稿后起算。', memo: '',
    };
    switch (key) {
      case 'coupon':
        Object.assign(paper, { name: '券面哑铜纸', auto: false, nup: 4, opening: 4, printWaste: 400, bindWaste: 100, plateCount: 8, back: 4, special: 2, impressions: 2 });
        r.operations.unshift(op('分切'), op('打码'));
        break;
      case 'badge':
        r.shape = '组合件';
        Object.assign(paper, { name: '配套纸盒', flatWidth: 230, flatHeight: 145 });
        r.parts = [
          { ...newPart(), name: '金属徽章', material: '锌合金', size: 'Φ58mm', shape: '圆形', grams: 20, price: 1.65 },
          { ...newPart(), name: '塑料壳', material: '透明 ABS', size: '65×65×12mm', grams: 9, price: 0.86 },
        ];
        r.operations.unshift(op('外发电镀'), op('手工装配'), op('糊盒'));
        break;
      case 'box':
        r.shape = '盒型';
        r.operations.unshift(op('糊盒'));
        break;
      case 'bag':
        r.shape = '袋型';
        r.operations.unshift(op('穿绳'));
        break;
      case 'sticker':
        r.shape = '圆形';
        r.operations.unshift(op('异形模切'));
        break;
      case 'brochure':
        spec.size = '210×285mm';
        spec.paper = materials[6].name;
        Object.assign(paper, { name: '内页 16P', pp: 8, back: 4, plateCount: 8 });
        r.papers.push({ ...newPaper(materials[11]), name: '封面 4P', pp: 2, back: 4, plateCount: 8 });
        r.operations.unshift(op('骑马钉'));
        break;
      case 'custom':
        paper.material = { ...newMaterial(), name: '待确认' };
        break;
    }
    return { id: 'T-' + key, name: meta.name, product: key, spec, recipe: r, enabled: true };
  });
  return { materials, processes, templates };
}

/** 首次运行创建合成样单。走正式状态转换，样例不绕开核价、确认或发布。 */
export function initialDatabase(now = Date.now()): Database {
  const store: Database = { ...exampleCatalog(), schema: 1, revision: 0, catalogRevision: 1, seq: 0, changes: [], inquiries: [] };
  function sample(product: ProductType, brand: string, message: string, age: number, phase: number, finishes: string[] = []) {
    const template = store.templates.find(t => t.product === product)!;
    const time = now - age * 60000;
    const spec = { ...template.spec, finishes, brandName: brand, style: '简约', colorTheme: product === 'box' ? '自然绿' : '科技蓝' };
    const req: RequestInfo = {
      spec, templateId: template.id, name: template.name, customer: brand, contact: '',
      po: 'PO-' + String(801 + store.seq), due: '', description: message, origin: '示例询价',
      design: generateDesigns(spec, 1)[1],
    };
    transition(store, 'customer', { kind: 'create', request: req }, time);
    const item = store.inquiries[0];
    item.sample = true;
    const stamp = () => ({ id: item.id, revision: item.revision });
    if (phase >= 1) transition(store, 'pricer', { ...stamp(), kind: 'price', recipe: item.recipe, printNo: '' }, time + 1000);
    if (phase >= 2) transition(store, 'sales', { ...stamp(), kind: 'confirm' }, time + 2000);
    if (phase >= 3) transition(store, 'sales', { ...stamp(), kind: 'publish' }, time + 3000);
    if (phase >= 4) transition(store, 'customer', { ...stamp(), kind: 'accept', offerId: item.offer?.id }, time + 4000);
  }
  sample('sticker', '南园果铺', '圆形封口贴，按上次的颜色做。', 480, 4);
  sample('box', '山岚茶集', '春茶礼盒，需要哑膜烫金，先确认外观和报价。', 170, 3, ['覆哑膜', '烫金']);
  sample('packCard', '白露文创', '包装卡 3000 张，正面烫金，分一批送。', 60, 1, ['烫金']);
  sample('badge', '青禾展览', '徽章配透明塑料壳和纸盒，金属件需要电镀，单独核实外发费用。', 28, 0);
  sample('coupon', '云上书店', '兑换券 10000 张，150×60 mm，140g 哑铜纸，双面印，分切打码。', 10, 0);
  return store;
}
