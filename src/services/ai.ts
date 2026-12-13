/**
 * AI 智能客服（本地模拟版）
 * ---------------------------------------------------------------
 * 真实项目中：
 *  - parseRequirement  → 调用 LLM（function calling / JSON schema）抽取结构化需求
 *  - generateDesigns   → 调用文生图 / 模板引擎服务生成设计稿
 * 这里用规则引擎模拟，接口签名与真实服务保持一致，方便替换。
 */
import type { DesignVariant, LayoutKind, PrintSpec, ProductType } from '../types';
import { COLORS, FINISHES, PAPERS, PRODUCTS, STYLES } from './catalog';
import { uid } from './utils';

export interface ParseResult {
  spec: PrintSpec;
  changes: string[];
  intent: 'design' | 'modify' | 'quote' | 'chat';
}

const cnNum: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

function parseQuantity(text: string): number | undefined {
  const m =
    text.match(/(\d+(?:\.\d+)?)\s*(万|千|k|K)?\s*(张|份|个|本|套|盒|只|pcs)/) ||
    text.match(/(?:数量|印|做|改为|改成)\s*(\d+(?:\.\d+)?)\s*(万|千|k|K)?/);
  if (m) {
    let n = parseFloat(m[1]);
    if (m[2] === '万') n *= 10000;
    if (m[2] === '千' || m[2] === 'k' || m[2] === 'K') n *= 1000;
    if (n >= 10) return Math.round(n);
  }
  const c = text.match(/([一二两三四五六七八九十])\s*(万|千)/);
  if (c) return cnNum[c[1]] * (c[2] === '万' ? 10000 : 1000);
  return undefined;
}

export function parseRequirement(text: string, prev: PrintSpec): ParseResult {
  const t = text.toLowerCase();
  const spec: PrintSpec = { ...prev, finishes: [...prev.finishes], notes: [...prev.notes] };
  const changes: string[] = [];

  if (/报价|多少钱|价格|费用|下单/.test(text) && prev.product) {
    return { spec, changes, intent: 'quote' };
  }

  // 品类：切换品类视为新需求，重新解析
  const product = Object.values(PRODUCTS).find((p) => p.keywords.some((k) => text.includes(k)));
  if (product && prev.product && product.key !== prev.product) {
    const r = parseRequirement(text, { finishes: [], notes: [] });
    return { ...r, intent: 'design' };
  }
  if (product && spec.product !== product.key) {
    spec.product = product.key;
    changes.push(`品类：${product.name}`);
  }

  // 数量
  const q = parseQuantity(text);
  if (q && q !== spec.quantity) {
    spec.quantity = q;
    changes.push(`数量：${q.toLocaleString()}`);
  }

  // 尺寸
  const size = text.normalize("NFKC").match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[x×*]\s*(\d+(?:\.\d+)?))?\s*(mm|cm|毫米|厘米)?/i);
  if (size) {
    const u = /^(?:cm|厘米)$/i.test(size[4] ?? '') ? 'cm' : 'mm';
    spec.size = `${size[1]}×${size[2]}${size[3] ? '×' + size[3] : ''}${u}`;
    changes.push(`尺寸：${spec.size}`);
  } else {
    const a = text.match(/\b(A[3-6])\b/i);
    if (a) {
      spec.size = a[1].toUpperCase();
      changes.push(`尺寸：${spec.size}`);
    }
  }

  // 纸张
  for (const p of PAPERS) {
    if (p.keywords.some((k) => t.includes(k.toLowerCase()))) {
      spec.paper = p.name;
      changes.push(`材质：${p.name}`);
      break;
    }
  }

  // 工艺（支持"去掉/不要"）
  for (const f of FINISHES) {
    const kw = f.keywords.find((k) => t.includes(k.toLowerCase()));
    if (!kw) continue;
    const remove = new RegExp(`(去掉|不要|取消|删除|无需|不需要)[^，。,.]*${kw}`, 'i').test(t);
    if (remove && spec.finishes.includes(f.name)) {
      spec.finishes = spec.finishes.filter((x) => x !== f.name);
      changes.push(`移除工艺：${f.name}`);
    } else if (!remove && !spec.finishes.includes(f.name)) {
      if (f.name === '覆哑膜') spec.finishes = spec.finishes.filter((x) => x !== '覆亮膜');
      if (f.name === '覆亮膜') spec.finishes = spec.finishes.filter((x) => x !== '覆哑膜');
      spec.finishes.push(f.name);
      changes.push(`添加工艺：${f.name}`);
    }
  }

  // 品牌名：引号 / 「叫xx」/「品牌xx」
  const brand =
    text.match(/[“"「『](.{1,16}?)[”"」』]/) ||
    text.match(/(?:公司|品牌|店名|店铺|名字|名称)(?:叫|是|为|：|:)\s*([\u4e00-\u9fa5A-Za-z0-9·&]{1,16})/) ||
    text.match(/(?:叫做|叫)\s*([\u4e00-\u9fa5A-Za-z0-9·&]{2,12})/);
  if (brand && brand[1] && brand[1] !== spec.brandName) {
    spec.brandName = brand[1].replace(/[的，。,.]$/, '');
    changes.push(`品牌：${spec.brandName}`);
  }

  // 颜色：先去掉品牌名与工艺词，避免「烫金」「御茶坊」误判；优先匹配纯色词
  const colorText = text
    .replace(spec.brandName ?? '\u0000', '')
    .replace(/烫金|烫银|金箔/g, '');
  const color =
    COLORS.find((c) => colorText.includes(c.keywords[0])) ??
    COLORS.find((c) => c.keywords.slice(1).some((k) => colorText.includes(k)));
  if (color && spec.colorTheme !== color.name) {
    spec.colorTheme = color.name;
    changes.push(`主色调：${color.name}`);
  }

  // 风格
  for (const s of STYLES) {
    if (colorText.includes(s)) {
      if (spec.style !== s) {
        spec.style = s;
        changes.push(`风格：${s}`);
      }
      break;
    }
  }

  // 标语
  const slogan = text.match(/(?:标语|口号|slogan|广告语|文案)(?:是|为|：|:)?\s*[“"「]?([^”"」，。]{2,24})/i);
  if (slogan) {
    spec.slogan = slogan[1];
    changes.push(`标语：${spec.slogan}`);
  }

  const modifyHint = /换|改|调整|再|更|加|去掉|不要|修改/.test(text);
  const intent: ParseResult['intent'] = changes.length
    ? prev.product && modifyHint
      ? 'modify'
      : 'design'
    : /重新|再来|换一批|其他方案/.test(text) && prev.product
      ? 'modify'
      : 'chat';

  return { spec, changes, intent };
}

/** 填充缺省值，返回被自动补全的字段说明 */
export function completeSpec(spec: PrintSpec): { spec: PrintSpec; defaults: string[] } {
  if (!spec.product) return { spec, defaults: [] };
  const meta = PRODUCTS[spec.product];
  const s = { ...spec };
  const defaults: string[] = [];
  if (!s.quantity) { s.quantity = meta.defaultQty; defaults.push(`数量 ${meta.defaultQty}${meta.unit}`); }
  if (!s.size) { s.size = meta.defaultSize; defaults.push(`尺寸 ${meta.defaultSize}`); }
  if (!s.paper) { s.paper = meta.defaultPaper; defaults.push(`材质 ${meta.defaultPaper}`); }
  if (!s.colorTheme) { s.colorTheme = '科技蓝'; defaults.push('主色调 科技蓝'); }
  if (!s.style) { s.style = '简约'; defaults.push('风格 简约'); }
  if (!s.brandName) { s.brandName = '您的品牌'; defaults.push('品牌名（占位）'); }
  return { spec: s, defaults };
}

const LAYOUTS: { layout: LayoutKind; name: string; desc: string }[] = [
  { layout: 'classic', name: '经典居中', desc: '对称构图，信息层级清晰，适合正式商务场景' },
  { layout: 'modern', name: '现代留白', desc: '左对齐网格 + 色块，克制留白，突出品牌调性' },
  { layout: 'bold', name: '视觉冲击', desc: '大面积几何图形与撞色，吸睛度高，适合营销推广' },
];

export function generateDesigns(spec: PrintSpec, version: number): DesignVariant[] {
  const color = COLORS.find((c) => c.name === spec.colorTheme) ?? COLORS[1];
  return LAYOUTS.map((l, i) => {
    // 每个方案微调配色，制造差异
    const palette =
      i === 2
        ? { bg: color.palette.primary, primary: color.palette.bg, accent: color.palette.accent, text: color.palette.bg }
        : { ...color.palette };
    return {
      id: uid('D'),
      name: `方案 ${String.fromCharCode(65 + i)} · ${l.name}`,
      description: l.desc,
      layout: l.layout,
      palette,
      spec: { ...spec },
      version,
      createdAt: Date.now(),
    };
  });
}

export function productName(p?: ProductType) {
  return p ? PRODUCTS[p].name : '未确定';
}

/** 生成客服回复文本 */
export function composeReply(
  r: ParseResult,
  completed: { spec: PrintSpec; defaults: string[] } | null,
): { text: string; quickReplies: string[]; generate: boolean } {
  if (r.intent === 'quote') {
    return {
      text: '报价已生成。可在报价面板查看费用、调整数量或选择加急。',
      quickReplies: [],
      generate: false,
    };
  }
  if (!r.spec.product) {
    return {
      text:
        '你好，想印什么？告诉我品类、数量、品牌和喜欢的风格。纸张、尺寸和工艺可以之后再定。\n\n例如「做 500 个茶叶礼盒，米白色，哑膜加烫金」。',
      quickReplies: ['设计 500 张商务名片', '做 1000 个高端礼盒，黑金风格', '印 5000 张餐饮宣传单，活力橙'],
      generate: false,
    };
  }
  if (r.intent === 'chat') {
    return {
      text: '可以继续调配色、工艺和印量，比如「换成红色」「加局部 UV」或「数量改为 3000」。',
      quickReplies: ['换一批方案', '换成黑金高端风', '给我报价'],
      generate: false,
    };
  }
  const s = completed!.spec;
  const meta = PRODUCTS[s.product!];
  const lines = [
    r.intent === 'modify' ? '已按你的要求更新效果稿。' : '已生成三套印刷效果稿。',
    '',
    `当前规格为 ${meta.name} · ${s.quantity?.toLocaleString()}${meta.unit} · ${s.size} · ${s.paper}${s.finishes.length ? ' · ' + s.finishes.join('/') : ''}`,
  ];
  if (completed!.defaults.length) lines.push(`采用推荐值的规格有 ${completed!.defaults.join('、')}`);
  lines.push('选定一款后即可报价。');
  return {
    text: lines.join('\n'),
    quickReplies: ['换一批方案', '加烫金工艺', '换成特种纸', '给我报价'],
    generate: true,
  };
}
