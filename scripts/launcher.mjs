import { closeSync, existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';

const home = fileURLToPath(new URL('../', import.meta.url));
const entry = join(home, 'dist-server/start.js');
const data = resolve(process.env.PRINTER_DATA || join(home, '.printer-ai-data'));
const port = Number(process.env.PRINTER_PORT || 5288);
const marker = join(data, '.service-' + port + '.json');
const logfile = join(data, 'service-' + port + '.log');
const mode = process.argv[2] || 'start';
const office = 'http://127.0.0.1:' + port;
const customer = 'http://127.0.0.1:' + (port + 1);

async function check(root) {
  try {
    const response = await fetch(root + '/api/health', {
      redirect: 'error', signal: AbortSignal.timeout(1200),
    });
    if (!response.ok) return;
    const info = await response.json();
    if (info.service === 'printer-ai-quote' && info.version === 1) return info;
  } catch {
    // 尚未启动或本机端口由其他服务占用。留给 listen() 输出具体错误。
  }
}

async function running() {
  const [a,b] = await Promise.all([check(office),check(customer)]);
  return a?.customerOnly === false && b?.customerOnly === true &&
    a.instance && a.instance === b.instance ? a : undefined;
}
function owned(info) {
  if (!info || !existsSync(marker)) return false;
  const saved = JSON.parse(readFileSync(marker,'utf8'));
  return Number.isSafeInteger(saved.pid) && saved.pid > 1 &&
    saved.pid === info.pid && saved.instance === info.instance && saved.port === port;
}
async function startup() {
  if (!existsSync(entry) || !existsSync(join(home,'dist/index.html'))) {
    throw Error('未找到已构建的网页或报价服务。请使用完整解压的运行包，或在源码目录运行 npm run build。');
  }
  mkdirSync(data,{recursive:true,mode:0o700});
  const fd = openSync(logfile,'a',0o600);
  const child = spawn(process.execPath,[entry],{
    cwd:home, env:{...process.env, PRINTER_PORT:String(port), PRINTER_DATA:data},
    detached:true, stdio:['ignore',fd,fd],
  });
  closeSync(fd);
  let failure;
  child.on('error',err=>{failure=err;});
  child.unref();
  for(let attempt=0;attempt<40;attempt++){
    if(failure) throw failure;
    if(child.exitCode !== null || child.signalCode) break;
    const info = await running();
    if(info && info.pid===child.pid){
      writeFileSync(marker, JSON.stringify({pid:info.pid,instance:info.instance,port}),{mode:0o600});
      return;
    }
    await pause(140);
  }
  // 只结束本次启动且尚未就绪的子进程，保留所有数据及已运行的其他服务。
  if(child.exitCode===null && !child.signalCode) child.kill('SIGTERM');
  throw Error('启动失败。请检查两个端口是否空闲，以及数据目录能否读写。日志位于 ' + logfile);
}

async function main() {
  if (!Number.isInteger(port) || port < 1 || port > 65534) throw Error('PRINTER_PORT 需要是 1 至 65534 的整数。');
  if (Number(process.versions.node.split('.')[0])<20) throw Error('此入口需要 Node.js 20 或更高版本。');
  if (!['start','customer','stop'].includes(mode)) throw Error('不支持该启动方式。');
  const info = await running();
  if(mode==='stop'){
    if(!info){console.log('未发现正在运行的本机双入口服务。');return;}
    if(!owned(info)) throw Error('服务由其他目录或命令启动。请在原目录操作，当前服务已保留。');
    process.kill(info.pid,'SIGTERM');
    for(let i=0;i<30;i++){
      await pause(100);
      const endpoints=await Promise.all([check(office),check(customer)]);
      if(endpoints.every(x=>x?.instance!==info.instance)){
        unlinkSync(marker);
        console.log('报价系统已停止，本机询价和附件已保留。');
        return;
      }
    }
    throw Error('停止结果未确认，请检查运行状态。');
  }
  if (!info) await startup();
  else if (owned(info)) console.log('本目录的报价系统已启动，沿用当前数据。');
  else console.log('已检测到另一份运行中的报价系统。本次打开该系统，数据仍在原启动目录。');
  console.log('报价后台  ' + office + '/#/admin/costing');
  console.log('完整演示  ' + office + '/');
  console.log('客户专用  ' + customer + '/');
  console.log('仅此电脑可访问。关闭终端不影响本机演示。');
  if(process.platform==='darwin' && process.env.PRINTER_NO_OPEN!=='1'){
    const opened=spawnSync('/usr/bin/open',[mode==='customer'?customer+'/':office+'/']);
    if(opened.status!==0) console.warn('浏览器未自动打开，请用上方网址进入。');
  }
}
main().catch(error=>{console.error('中华印刷 · '+error.message);process.exitCode=1;});
