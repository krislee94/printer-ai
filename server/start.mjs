import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.mjs';

const home = fileURLToPath(new URL('../', import.meta.url));
const root = join(home, 'dist');
const port = Number(process.env.PRINTER_PORT || 5288);
if (!Number.isInteger(port) || port < 1 || port > 65534) throw Error('PRINTER_PORT 需要是 1 至 65534 的整数');
const external = process.env.PRINTER_CUSTOMER_URL && new URL(process.env.PRINTER_CUSTOMER_URL);
if (external && (external.protocol !== 'https:' || external.username || external.password || external.search || external.hash)) {
  throw Error('PRINTER_CUSTOMER_URL 应为不含账号、参数和片段的 HTTPS 客户入口');
}
const customerUrl = external ? external.href : 'http://127.0.0.1:' + (port + 1);
const serveApi = createApi(resolve(process.env.PRINTER_DATA || join(home, '.printer-ai-data')), customerUrl);
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.ico':'image/x-icon' };

function handle(req, res, customerOnly) {
  const path = req.url.split('?')[0];
  if (path.startsWith('/api/')) return serveApi(req, res, customerOnly);
  const file = path === '/' ? '/index.html' : path;
  if (!/^\/(index\.html|assets\/[a-zA-Z0-9._-]+)$/.test(file) || !types[extname(file)] || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = readFileSync(join(root, file));
    res.writeHead(200, {
      'Content-Type': types[extname(file)], 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer', 'Cross-Origin-Resource-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404).end('未找到网页，请先构建前端。'); }
}
for (const customerOnly of [false, true]) {
  const target = port + Number(customerOnly);
  const server = createServer((req, res) => handle(req, res, customerOnly));
  server.on('error', err => {
    console.error('端口 ' + target + ' 无法监听。', err.message);
    process.exit(1);
  });
  server.listen(target, '127.0.0.1', () => console.log((customerOnly ? '客户专用' : '本机演示') + '  http://127.0.0.1:' + target + '/'));
}
