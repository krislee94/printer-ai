import type { PrintSpec } from '../types';
import type { PaperLine } from './model';

export const printModes = ['单面印刷','双面印刷','单面单色','双面单色','单面四色','双面四色','正四反一'] as const;
export type PrintMode = typeof printModes[number];
export const requestedShapes = ['矩形','圆形','异形'] as const;
export type RequestedShape = typeof requestedShapes[number];

/** 只读取明确指明的印色和成品单重。“350g 白卡”属于材料克重。 */
const piecePattern = /(?:成品单重|成品重量|每(?:个|件|张|套|份|本)(?:净重|约重|重量|重|约)|单件重量|单重)(?:约|为|是|:)?(\d+(?:\.\d+)?)(kg|千克|公斤|g|克)(?!白卡|铜版|双胶|哑铜|的纸)/i;

export function withoutPieceWeight(text: string) {
  return text.replace(piecePattern, '');
}

export function printAttributes(text: string): Partial<PrintSpec> {
  const value = text.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/双面胶(?:带)?/g,'');
  const out: Partial<PrintSpec> = {};
  if (/(?:正(?:面)?(?:四色|4色|彩色|彩|四|4)[,、]?反(?:面)?(?:黑白|黑|单色|一色|1色|一|1)|(?:印色|印刷|色数)[:为]?4\+1)/.test(value)) out.printMode = '正四反一';
  else if (/(?:印色|印刷|色数)[:为]?4\+4/.test(value)) out.printMode = '双面四色';
  else {
    const sides = [...value.matchAll(/(单面|双面|正反面)(?:印刷|印)?(单色|黑白|一色|1色|彩色|四色|4色|彩印)?/g)].pop();
    if (sides) {
      const single = sides[1] === '单面';
      if (!sides[2]) out.printMode = single ? '单面印刷' : '双面印刷';
      else if (/单色|黑白|一色|1色/.test(sides[2])) out.printMode = single ? '单面单色' : '双面单色';
      else out.printMode = single ? '单面四色' : '双面四色';
    }
  }
  const weight = value.match(piecePattern);
  if (weight) out.pieceWeight = Number(weight[1]) * (/kg|千克|公斤/.test(weight[2]) ? 1000 : 1);
  if (/异形(?:产品|成品|标签|徽章|外形|贴纸)|(?:外形|形状)(?:为|是|:)?异形/.test(value)) out.shape = '异形';
  else if (/长方形|矩形|正方形|方形/.test(value)) out.shape = '矩形';
  else if (/圆形|圆款|直径|[φ⌀ø]\d/.test(value)) out.shape = '圆形';
  return out;
}

export function printColors(mode: PrintMode, line: PaperLine) {
  const front = mode.includes('单色') ? 1 : mode.includes('四') ? 4 : line.front || 4;
  const back = mode === '正四反一' ? 1 : mode.startsWith('单面') ? 0 :
    mode === '双面印刷' ? line.back || front : front;
  return { front, back };
}

export function changeFinish(spec:PrintSpec, name:string, action:'add'|'remove'|'exclude') {
  const remove = new Set([name]);
  if (action==='add' && (name==='覆哑膜' || name==='覆亮膜')) {
    remove.add('覆哑膜');
    remove.add('覆亮膜');
  }
  const finishes = spec.finishes.filter(x=>!remove.has(x));
  const excluded = (spec.excludedFinishes || []).filter(x=>x!==name);
  if (action==='add') finishes.push(name);
  else if (action==='exclude') excluded.push(name);
  return {finishes, excludedFinishes:excluded.length ? excluded : undefined};
}

export function finishText(spec:PrintSpec, fallback='按模板工艺') {
  const skipped=spec.excludedFinishes?.length ? '不做' + spec.excludedFinishes.join('、') : '';
  return [spec.finishes.join('、'),skipped].filter(Boolean).join('，') || fallback;
}

export function attributesText(spec: PrintSpec) {
  return [spec.printMode, spec.shape, spec.pieceWeight ? '单重 ' + spec.pieceWeight + ' g' : ''].filter(Boolean).join(' · ');
}
