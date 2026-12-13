export const uid = (prefix = '') =>
  prefix + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 6).toUpperCase();

export const money = (n: number) =>
  '¥' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtTime = (t: number, withDate = true) => {
  const d = new Date(t);
  const p = (x: number) => String(x).padStart(2, '0');
  const time = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return withDate ? `${d.getMonth() + 1}-${p(d.getDate())} ${time}` : time;
};

export const fmtDate = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
