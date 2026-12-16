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
import { attributesText, changeFinish, printAttributes, withoutPieceWeight } from '../quotation/spec';

export interface ParseResult {
  spec: PrintSpec;
  changes: string[];
  intent: 'design' | 'modify' | 'quote' | 'chat';
}

const cnNum: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };

const normalizeNumbers = (s: string) => s.normalize('NFKC')
  .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  .replace(/(\d+|[一二两三四五六七八九十])万(\d|[一二两三四五六七八九])千/g,
    (_, w, k) => String((cnNum[w] ?? Number(w)) * 10000 + (cnNum[k] ?? Number(k)) * 1000));
const quantityValue = (n: string, factor?: string) => (cnNum[n] ?? Number(n)) *
  (factor === '万' ? 10000 : factor === '百' ? 100 : factor ? 1000 : 1);

// 盒高、盒深等在对话中常省略单位，先屏蔽这些字段，避免混入单档和多档印量。
const quantityTextOnly = (text:string) => normalizeNumbers(text)
  .replace(/(?:盒高|盒深|高度|深度|直径|单重|克重|用纸克重|尺寸)\s*(?:从\s*\d+(?:\.\d+)?\s*(?:mm|cm|厘米|毫米|g|克)?)?\s*(?:调整为|改到|改为|改成|调到|调为|为|:)?\s*\d+(?:\.\d+)?(?:\s*[×x*]\s*\d+(?:\.\d+)?){0,2}\s*(?:mm|cm|厘米|毫米|g|克)?/ig,'_');

export function quantityOptions(text: string) {
  const t = quantityTextOnly(text)
    .replace(/\d+(?:\.\d+)?(?:\s*[×x*]\s*\d+(?:\.\d+)?){1,2}(?:cm|mm|毫米|厘米)?/ig,'_')
    .replace(/\d+(?:\.\d+)?\s*(?:g|克|cm|mm|毫米|厘米|年|月|日|天|拼|开|色|元|联)/ig,'_')
    .replace(/(?:直径|[Φφ⌀Ø])\s*\d+(?:\.\d+)?/ig,'_');
  const list = t.match(/(?:\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*[万千百k]?\s*(?:张|份|个|本|套|盒|只|枚|件|册|pcs)?(?:\s*(?:、|,|和|或|以及|与|\/)\s*(?:\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*[万千百k]?\s*(?:张|份|个|本|套|盒|只|枚|件|册|pcs)?)+/i);
  if (!list || !/张|份|个|本|套|盒|只|枚|件|册|pcs|万|千/i.test(list[0]) && !/分档|多档|各报|分别报|阶梯/.test(t)) return [];
  const units = list[0].match(/张|份|个|本|套|盒|只|枚|件|册|pcs/gi);
  if (units && new Set(units).size > 1) return [];
  const matches = [...list[0].matchAll(/(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*([万千百k])?/ig)];
  const values = matches.map(m=>quantityValue(m[1],m[2]));
  // Do not turn sizes, dates or the sub-parts in a kit into print quantities.
  return values.every(n=>n>=10) && !/[×*]|[0-9]x[0-9]/i.test(list[0]) ? [...new Set(values)] : [];
}

export function parseQuantity(text: string): number | undefined {
  const value = quantityTextOnly(text)
    .replace(/(?:单价|总价|价格|预算|金额|报价金额|运费|货款|货期|交期|交货日|交货时间)\s*(?:改为|改成|调为|改到|为|到|是|:)?\s*[￥¥]?\d+(?:\.\d+)?\s*(?:万|千|百)?\s*(?:元|块)?/g, '_')
    .replace(/\d+(?:\.\d+)?\s*(?:万|千|百)?\s*(?:元|块钱|美元|人民币|天|月|年|日|号|个工作日|个颜色|个色|个点)/g, '_');
  const explicit = value.match(/(?:数量|印量|加印|改为|改成|改到|印|做|要)\s*(?:改为|改成|到|为|是|:)?\s*(\d+(?:\.\d+)?)\s*(万|千|百|k)?(?![\d.])(?!(?:\s*)(?:[x×*]|mm|cm|毫米|厘米|克|g|拼|色|天|面|开|元|块|折|%|张纸的尺寸))/i);
  const count = value.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*(万|千|百|k)?\s*(张|份|个|本|套|盒|只|枚|件|册|pcs)/i);
  const m = explicit || count || value.match(/(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*(万|千|百)/);
  return m ? quantityValue(m[1],m[2]) : undefined;
}

function requestedPaper(t: string, original?: string) {
  const value = t.replace(/特种工艺/g,'');
  if (/森林绿(?:细纹)?特种纸/.test(value)) {
    const grams = value.match(/(\d+)(?:g|克)森林绿/)?.[1] || '350';
    return grams + 'g 森林绿细纹特种纸' + (value.includes('正度') ? '（正度）' : '');
  }
  const exact = value.match(/(\d+(?:\.\d+)?)(?:g|克)(?:的)?(白卡|铜版|铜板|哑铜|哑粉|牛皮|双胶|黑卡|灰板|特种|艺术|道林|珠光|书写)纸?/i);
  if (exact) return exact[1]+'g '+exact[2].replace('铜板','铜版')+'纸';
  const other = value.match(/(?:黑卡|灰板|白板|双胶|道林|新闻|书写|硫酸|牛油|轻涂|轻型)纸/);
  if (other) return other[0];
  const gram = value.match(/(?:换成|改成|纸张|用纸|克重|材质)(?:为|:)?(\d+)(?:g|克)/);
  if (gram && original) return gram[1]+'g '+original.replace(/^[0-9.]+g\s*/i,'');
  return PAPERS.find(p=>p.keywords.some(k=>value.includes(k.toLowerCase())))?.name;
}

export function parseRequirement(text: string, prev: PrintSpec): ParseResult {
  text = text.normalize('NFKC').replace(/烫哑金/g,'烫金').trim();
  const t = text.toLowerCase().replace(/\s+/g, '');
  const wantsQuote = /报价|询价|核价|多少钱|价格|费用|下单|问价|报个价|重报/.test(text);
  const spec: PrintSpec = { ...prev, finishes: [...prev.finishes], notes: [...prev.notes] };
  const changes: string[] = [];

  // 先提取同一句中的数量、工艺等变更，再处理“重新报价”。
  const productWords = t.replace(/[“"「『][^”"」』]{1,30}[”"」』]/g,'');
  const product = Object.values(PRODUCTS).find(p => p.keywords.some(k =>
    k !== '包装' && k !== '书' && productWords.includes(k.toLowerCase())))
    ?? (/包装/.test(productWords) ? PRODUCTS.box : /书本|印书/.test(productWords) ? PRODUCTS.brochure : undefined);
  if (product && prev.product && product.key !== prev.product) {
    const r = parseRequirement(text, { finishes: [], notes: [] });
    return r;
  }
  if (product && spec.product !== product.key) {
    spec.product = product.key;
    changes.push(`品类：${product.name}`);
  }

  // 数量
  const alternatives = quantityOptions(text);
  const q = alternatives[0] ?? parseQuantity(text);
  if (alternatives.length > 1) {
    spec.quantityOptions = alternatives;
    changes.push('比价印量：' + alternatives.join('、'));
  } else if (q !== undefined) {
    if (spec.quantityOptions?.length) changes.push('调整为单档试价');
    spec.quantityOptions = undefined;
  }
  if (q !== undefined && q !== spec.quantity) {
    spec.quantity = q;
    changes.push(`数量：${q.toLocaleString()}`);
  }

  // 尺寸
  const size = text.normalize("NFKC").match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)(?:\s*[x×*]\s*(\d+(?:\.\d+)?))?\s*(mm|cm|毫米|厘米)?/i);
  if (size) {
    const u = /^(?:cm|厘米)$/i.test(size[4] ?? '') ? 'cm' : 'mm';
    spec.size = `${size[1]}×${size[2]}${size[3] ? '×' + size[3] : ''}${u}`;
    changes.push(`尺寸：${spec.size}`);
  } else if (/(直径|[Φφ⌀Ø])\s*\d+/.test(text)) {
    const diameter = text.match(/(?:直径|[Φφ⌀Ø])\s*(\d+(?:\.\d+)?)\s*(cm|厘米|mm|毫米)?/i)!;
    spec.size = 'Φ' + diameter[1] + (/^(cm|厘米)$/i.test(diameter[2] ?? '') ? 'cm' : 'mm');
    changes.push('尺寸：' + spec.size);
  } else {
    const a = text.match(/\b(A[3-6])\b/i);
    if (a) {
      spec.size = a[1].toUpperCase();
      changes.push(`尺寸：${spec.size}`);
    }
  }

  const depth = t.match(/(?:盒高|高度|盒深|深度)(?:从\d+(?:mm|毫米|cm|厘米)?)?(?:调整为|改到|改为|改成|调到|调为|为|:)?(\d+(?:\.\d+)?)(mm|毫米|cm|厘米)?/);
  if (!size && depth && (spec.product === 'box' || spec.product === 'bag')) {
    const dims = spec.size?.match(/([\d.]+)[x×*]([\d.]+)[x×*][\d.]+(cm|厘米|mm|毫米)?/i);
    if (dims) {
      const factor = /cm|厘米/i.test(dims[3] || '') ? 10 : 1;
      const mm = Number(depth[1]) * (/cm|厘米/i.test(depth[2] || '') ? 10 : 1);
      spec.size = [Number(dims[1])*factor,Number(dims[2])*factor,mm].join('×') + 'mm';
      changes.push('尺寸：' + spec.size);
    }
  }
  const attributes = printAttributes(text);
  if (attributes.printMode || attributes.shape || attributes.pieceWeight !== undefined) {
    Object.assign(spec, attributes);
    changes.push('制作要求：' + attributesText(spec));
  }
  const paperText = withoutPieceWeight(t).replace(/透明(?:塑料壳|塑胶壳|壳|塑料盒|保护壳)/g,'');
  const paper = requestedPaper(paperText, spec.paper);
  if (paper && paper !== spec.paper) {
    spec.paper = paper;
    changes.push('材质：' + paper);
  }

  // 工艺按各自最近的操作词判断，避免“去掉烫金，加覆膜”反向处理。
  if (/(?:去掉|取消|不要|无需|不)覆膜/.test(t)) {
    for (const film of ['覆哑膜','覆亮膜']) Object.assign(spec,changeFinish(spec,film,'exclude'));
    changes.push('移除覆膜');
  }
  for (const f of FINISHES) {
    const hits = f.keywords.map(k => t.lastIndexOf(k.toLowerCase()));
    const index = Math.max(...hits);
    if (index < 0) continue;
    if (/外发(?:工艺)?[:]?$/.test(t.slice(0,index))) continue;
    const matched = f.keywords.find(k=>t.startsWith(k.toLowerCase(),index))!;
    const after = t.slice(index+matched.length);
    const prefix = t.slice(0, index).split(/[，。,.、;；]/).pop() || '';
    const verbs = prefix.match(/去掉|不要|取消|删除|无需|不需要|不做|加上|改成|增加|改为|加|做|不/g);
    const remove = /^(去掉|不要|取消|删除|无需|不需要|不做|不)$/.test(verbs?.[verbs.length - 1] ?? '') ||
      /^(?:改成|改为|换成|换为|替换成|替换为)(?:烫银|烫金|覆膜|亮膜|哑膜|局部uv|击凸|压纹|模切|外发)/.test(after);
    if (remove) {
      Object.assign(spec,changeFinish(spec,f.name,'exclude'));
      changes.push('移除工艺：' + f.name);
    } else if (!remove && !spec.finishes.includes(f.name)) {
      Object.assign(spec,changeFinish(spec,f.name,'add'));
      changes.push('添加工艺：' + f.name);
    }
  }
  const candidates = new Set([...prev.finishes, ...(prev.excludedFinishes || []), '平张丝网', '丝印', '分切', '打码', '骑马钉', '覆胶', '镂空', '雕刻', '电镀', '覆砂膜', '打孔', '裱糊']);
  for (const match of text.matchAll(/(?:另加工艺|新增工艺|自定义工艺|特殊工艺|特种工艺|加一道|增加一道|新工艺)[:：]?\s*([^,，。；;、]{1,26})/g)) {
    const name = match[1].trim().replace(/(?:工艺|多少钱|重新报价|报价)$/,'');
    if (name && !FINISHES.some(f=>f.keywords.includes(name))) candidates.add(name);
  }
  for (const match of text.matchAll(/外发(?:工艺)?[:：]?\s*([^,，。；;、]{1,22})/g)) {
    const name = match[1].trim().replace(/(?:工艺|多少钱|重新报价|报价)$/,'');
    if (name && !/^(处理|加工|费用|价格|给|吗|到)/.test(name)) candidates.add('外发'+name);
  }
  for (const name of candidates) {
    if (!name || FINISHES.some(f=>f.name===name)) continue;
    const mention = t.lastIndexOf(name.toLowerCase());
    const special = name.startsWith('外发') && t.includes(name.slice(2)) && t.includes('外发');
    if (mention < 0 && !special) continue;
    if ([...candidates].some(other=>other!==name && other.includes(name) && t.includes(other))) continue;
    const remove = /(?:去掉|不要|取消|删除|无需|不做|不需要)$/.test(t.slice(0,mention));
    const final = spec.product==='badge' && name==='电镀' ? '外发电镀' : name;
    if (remove) {
      Object.assign(spec,changeFinish(spec,final,'exclude'));
      changes.push('移除工艺：'+final);
    } else if (!spec.finishes.includes(final)) {
      if (final.startsWith('外发')) Object.assign(spec,changeFinish(spec,final.slice(2),'remove'));
      Object.assign(spec,changeFinish(spec,final,'add'));
      changes.push('添加工艺：'+final);
    }
  }

  if (spec.size !== prev.size || spec.paper !== prev.paper) delete spec.requestedNup;
  const nup = t.match(/(?:改成|改为|采用|换成|按|用|做|切换至|[，,、。]|^)(\d+)拼/);
  if (nup && !/能否|可以吗|能不能|是否|可否|推荐|查看|[?？]/.test(t)) {
    spec.requestedNup = Number(nup[1]);
    changes.push('拼版：' + nup[1] + ' 拼');
  } else if (/自动拼版|恢复模板拼数/.test(t)) {
    delete spec.requestedNup;
    changes.push('按模板拼版');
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

  return { spec, changes, intent: wantsQuote && spec.product ? 'quote' : intent };
}

/** 填充缺省值，返回被自动补全的字段说明 */
export function completeSpec(spec: PrintSpec): { spec: PrintSpec; defaults: string[] } {
  if (!spec.product) return { spec, defaults: [] };
  const meta = PRODUCTS[spec.product];
  const s = { ...spec };
  const defaults: string[] = [];
  if (s.quantity === undefined) { s.quantity = meta.defaultQty; defaults.push(`数量 ${meta.defaultQty}${meta.unit}`); }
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
  const base = COLORS.find(c => c.name === spec.colorTheme) ?? COLORS[1];
  const variations = [
    base.palette,
    { ...base.palette, bg: base.palette.primary, primary: base.palette.bg, text: base.palette.bg },
    { ...base.palette, primary: base.palette.text, accent: base.palette.primary },
  ];
  const color = { palette: variations[(version - 1) % variations.length] };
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
      text: '已整理本次规格。请核对数量和工艺后提交询价。',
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
  if (attributesText(s)) lines.push(attributesText(s));
  if (s.excludedFinishes?.length) lines.push('已排除 ' + s.excludedFinishes.join('、'));
  if (s.quantityOptions?.length) lines.push('另需比较 ' + s.quantityOptions.join('、') + meta.unit + '，提交前可选择主报价数量。');
  if (completed!.defaults.length) lines.push(`采用推荐值的规格有 ${completed!.defaults.join('、')}`);
  lines.push('可以选择效果稿，也可以直接提交询价。');
  return {
    text: lines.join('\n'),
    quickReplies: ['换一批方案', '加烫金工艺', '换成特种纸', '给我报价'],
    generate: true,
  };
}
