import { bases, groups, paperUnits, type Material, type Process, type Source } from './model';

export function requireValue(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
export function textField(v: unknown, label: string, max = 120, optional = false) {
  requireValue(typeof v === 'string' && (optional || v.trim()) && v.trim().length <= max, label + '缺失或过长（最多 ' + max + ' 字）');
  return v.trim();
}

export function validateEntry(row: Material | Process, type: 'material' | 'process') {
  requireValue(/^[\w.-]{1,40}$/.test(row.code) && !/^[=+-]/.test(row.code), '编码须为 1–40 位英文字母、数字、点、横线或下划线');
  textField(row.name, '名称', 50);
  requireValue(typeof row.enabled === 'boolean', '请指定启用状态');
  requireValue(row.price === null || (Number.isFinite(row.price) && row.price > 0 && row.price <= 100000000), '单价须为正数，待核价请留空');
  requireValue(Number.isFinite(row.factor) && row.factor > 0 && row.factor <= 100, '系数须大于 0 且不超过 100');
  if (type === 'material') {
    requireValue('unit' in row && paperUnits.includes(row.unit), '材料计价方式须为公斤、面积或单张');
    requireValue([row.gsm, row.length, row.width].every(x => Number.isFinite(x) && x > 0 && x <= 100000), '长、宽和克重须为正数');
  } else {
    requireValue('group' in row && groups.includes(row.group) && bases.includes(row.basis), '请核对工艺分类与计价方式');
    requireValue([row.minimum, row.setup].every(x => Number.isFinite(x) && x >= 0), '最低收费和开机费须为非负数');
    textField(row.vendor, '加工商', 100, true);
  }
}

export const materialColumns = ['编码', '名称', '计价方式', '长度mm', '宽度mm', '克重g', '单价', '系数'];
export const processColumns = ['编码', '名称', '分类', '计价方式', '单价', '系数', '开机费', '最低收费', '加工商'];
export function csvExample(material: boolean) {
  return material
    ? [materialColumns.join(','), 'M101,180g 环保书纸,公斤,787,1092,180,6.5,1.07', 'M102,透明标签,面积,250,350,100,3.1,1.06'].join('\r\n')
    : [processColumns.join(','), 'G101,外发丝印,外发,每件,0.45,1,0,300,加工商甲（示例）', 'G102,人工折装,手工,每件,0.15,1,0,100,'].join('\r\n');
}

/** Excel CSV 支持 UTF-8 BOM、CRLF、双引号内的逗号及转义双引号。 */
function rowsFrom(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false, closed = false;
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\n') {
      row.push(field.trim());
      field = ''; closed = false;
      if (c === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else {
      requireValue(c !== '"' && !closed, 'CSV 第 ' + (rows.length + 1) + ' 行引号位置错误');
      field += c;
    }
  }
  requireValue(!quoted, 'CSV 最后一条引号未闭合');
  return rows;
}

function numeric(v: string) {
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
}

export function readCSV(text: string, material: boolean, source: Source) {
  const [header, ...rows] = rowsFrom(text);
  const columns = material ? materialColumns : processColumns;
  requireValue(header && header.join('|') === columns.join('|'), '表头或列顺序不匹配，请下载对应的 CSV 模板');
  requireValue(rows.length && rows.length <= 500, '每次可导入 1–500 行');
  const materials: Material[] = [], processes: Process[] = [];
  const codes = new Set<string>();
  const errors: string[] = [];
  rows.forEach((cells, index) => {
    try {
      requireValue(cells.length === columns.length, '列数不匹配');
      const [code, name, a, b, c, d, e, f, vendor] = cells;
      requireValue(!codes.has(code.toUpperCase()), '编码重复 ' + code);
      codes.add(code.toUpperCase());
      const base = { code: code.toUpperCase(), name, source, enabled: true };
      if (material) {
        const item = { ...base, unit: a as Material['unit'], length: numeric(b), width: numeric(c), gsm: numeric(d), price: e === '' ? null : numeric(e), factor: numeric(f) };
        validateEntry(item, 'material');
        materials.push(item);
      } else {
        const item = { ...base, group: a as Process['group'], basis: b as Process['basis'], price: c === '' ? null : numeric(c), factor: numeric(d), setup: numeric(e), minimum: numeric(f), vendor };
        validateEntry(item, 'process');
        processes.push(item);
      }
    } catch (error) { errors.push('第 ' + (index + 2) + ' 行 · ' + (error as Error).message); }
  });
  requireValue(!errors.length, errors.slice(0, 6).join('\n'));
  return { materials, processes };
}

export function erpExample() {
  const materials = readCSV(materialColumns.join(',') + '\nERP11,230g 环保白卡纸,公斤,889,1194,230,6.8,1.06', true, 'ERP 模拟').materials;
  const processes = readCSV(processColumns.join(',') + '\nERP21,平张排废,装订加工,每正张,0.05,1,0,300,', false, 'ERP 模拟').processes;
  return { materials, processes };
}
