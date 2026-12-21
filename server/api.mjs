import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { initialDatabase } from '../src/quotation/seed';
import { publicView, transition, previewInquiry } from '../src/quotation/workflow';

const maxFile = 10 * 1024 * 1024;
function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json;charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(data));
}
async function parse(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw Error('请求格式错误');
  let length = 0;
  const chunks = [];
  for await (const chunk of req) {
    length += chunk.byteLength;
    if (length > 15 * 1024 * 1024) throw Error('文件超过 10 MB 或请求太大');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
function attachment(action) {
  if (action.kind !== 'create' || !action.fileData) return;
  const name = action.request.file?.name || '';
  if (typeof name !== 'string' || name.length > 160 || /[\\/\u0000-\u001f]/.test(name) ||
      !/\.(pdf|png|jpe?g|xlsx?|docx?|zip|ai|psd|tiff?)$/i.test(name)) throw Error('附件名称或格式不支持');
  const data = Buffer.from(action.fileData, 'base64');
  if (!data.length || data.length !== action.request.file.size || data.length > maxFile) throw Error('附件不完整、为空或超过 10 MB');
  return { data, info: { id: randomUUID(), name, size: data.length } };
}

export function createApi(dir, customerUrl = '') {
  // Both reverse-proxy paths share one explicit HTTPS origin. The upstream
  // host must still be loopback. Never derive the origin from forwarded headers.
  const publicOrigin = customerUrl.startsWith('https://') ? new URL(customerUrl).origin : undefined;
  const path = join(dir, 'inquiries.json');
  const instance = randomUUID();
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const save = data => {
    const temp = path + '.' + randomUUID() + '.tmp';
    writeFileSync(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
    renameSync(temp, path);
  };
  const read = () => {
    const state = JSON.parse(readFileSync(path, 'utf8'));
    if (state.schema !== 1 || !Array.isArray(state.inquiries)) throw Error('请检查本地数据版本');
    return state;
  };
  if (!existsSync(path)) save(initialDatabase());
  else read();
  return async function api(req, res, customerOnly = false) {
    const url = req.url.split('?')[0];
    const origin = publicOrigin ?? 'http://' + req.headers.host;
    if (req.headers.origin && req.headers.origin !== origin) return json(res, 403, { error: '只允许同源访问' });
    if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return json(res, 403, {error:'仅限本机演示'});
    const role = req.headers['x-demo-role'] || 'customer';
    if (!['sales', 'pricer', 'admin', 'customer'].includes(role) || (customerOnly && role !== 'customer')) return json(res, 403, { error: '无此岗位权限' });
    try {
      if (url === '/api/health' && req.method === 'GET') return json(res, 200, { service: 'printer-ai-quote', version: 1, customerOnly, instance, pid: customerOnly ? undefined : process.pid });
      if (url === '/api/portal' && req.method === 'GET') {
        const snapshot = publicView(read(), customerOnly);
        if (!customerOnly) snapshot.customerUrl = customerUrl;
        return json(res, 200, snapshot);
      }
      if (url === '/api/estimate' && req.method === 'POST') {
        const request = await parse(req);
        return json(res, 200, previewInquiry(read(), request));
      }
      if (url === '/api/staff' && req.method === 'GET') {
        if (role === 'customer') return json(res, 403, { error: '请从报价后台进入' });
        return json(res, 200, read());
      }
      if (req.method === 'GET' && url.startsWith('/api/files/')) {
        const id = url.slice('/api/files/'.length);
        const file = read().inquiries.find(q => q.request.file?.id === id)?.request.file;
        if (!file || !/^[0-9a-f-]{36}$/.test(id) || !existsSync(join(dir, id))) return json(res, 404, { error: '附件不存在' });
        const bytes = readFileSync(join(dir, id));
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Length': bytes.length,
          'X-Content-Type-Options': 'nosniff', 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
        });
        return res.end(bytes);
      }
      if (url === '/api/action' && req.method === 'POST') {
        const action = await parse(req);
        const file = attachment(action);
        // Body is fully buffered. No await in the read/validate/replace section.
        const db = read();
        const result = transition(db, role, action, Date.now(), file?.info);
        if (file) writeFileSync(join(dir, file.info.id), file.data, { flag: 'wx', mode: 0o600 });
        try { save(db); }
        catch (error) {
          if (file) unlinkSync(join(dir, file.info.id));
          throw error;
        }
        return json(res, 200, result);
      }
      return json(res, 404, { error: '没有找到该接口' });
    } catch (error) {
      if (error.code || error instanceof SyntaxError || error instanceof TypeError) {
        console.error('[printer-ai]', error.message);
        return json(res, 400, { error: '请求格式或本地文件异常，请检查后重试，原数据已保留。' });
      }
      return json(res, 409, { error: error.message || '操作失败' });
    }
  };
}
