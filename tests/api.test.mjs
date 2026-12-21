import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { api, fixture, exporter, pricing, recipe } from './load.mjs';

const {costingCSV,comparisonCSV}=exporter;

test('估价单与页面同一快照，草稿标记、Excel 转义及 UTF-8 中文',()=>{
  const {q,spec,r}=fixture();
  q.request.name='  =1+2';
  q.request.customer='客户,"小印"';
  r.papers[0].nup=5;
  const csv=costingCSV(q,r,pricing.estimate(spec,r),'@ABC',true);
  assert.equal(csv.charCodeAt(0),0xfeff);
  assert.ok(csv.includes('"客户,""小印"""'));
  assert.ok(csv.includes('"\u0027  =1+2"'));
  assert.ok(csv.includes('"\u0027@ABC"'));
  assert.doesNotMatch(csv,/"\s*[@+=-]/);
  assert.match(csv,/未保存草稿/);
  assert.match(csv,/5,2000,400,100,2500,/);
  assert.match(csv,/579\.32/);assert.match(csv,/5447\.37/);
});
test('估价导出遇到缺价不输出误导性总价，多档对比按不同数量分别计算',()=>{
  const {q,spec,r}=fixture('badge');
  const csv=costingCSV(q,r,pricing.estimate(spec,r),'',false);
  assert.match(csv,/待补资料/);assert.match(csv,/外发电镀/);
  assert.match(csv,/金属徽章/);assert.match(csv,/塑料壳/);
  assert.doesNotMatch(csv,/建议含税总额|本版含税总额/);
  const c=fixture();
  const rows=[5000,10000,20000].map(quantity=>({paper:c.spec.paper,quantity,result:pricing.estimate({...c.spec,quantity},recipe.comparedRecipe(c.r))}));
  const comparison=comparisonCSV(c.q,rows,false);
  assert.match(comparison,/5000,1250,/);
  assert.match(comparison,/10000,2500,/);
  assert.match(comparison,/20000,5000,/);
  assert.match(comparison,/5601\.87/);
});

// 使用独立的、临时创建的测试目录与回环端口，不访问演示数据。
async function service(t, dir, customerOnly, customerUrl) {
  const handler=api.createApi(dir, customerUrl);
  const server=createServer((req,res)=>handler(req,res,customerOnly));
  await new Promise((resolve,reject)=>server.on('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const base='http://127.0.0.1:'+server.address().port+'/api/';
  return (target,role='customer',body,origin)=>fetch(base+target,{
    method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Demo-Role':role,...(origin && {Origin:origin})},body:body?JSON.stringify(body):undefined,
  });
}
function directory(t) {
  const dir=mkdtempSync(join(tmpdir(),'printer-ai-api-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('HTTPS 子路径代理保留客户链接、同源试算和双入口岗位限制',async t=>{
  const dir=directory(t);
  const origin='https://print.example.test', url=origin+'/printer-ai/';
  const customer=await service(t,dir,true,url), office=await service(t,dir,false,url);
  const request=fixture().q.request;
  assert.equal((await (await office('portal')).json()).customerUrl,url);
  assert.equal((await (await customer('portal')).json()).customerUrl,undefined);
  assert.equal((await customer('estimate','customer',request,origin)).status,200);
  assert.equal((await office('estimate','pricer',request,origin)).status,200);
  assert.equal((await customer('staff','pricer',undefined,origin)).status,403);
  assert.equal((await office('estimate','pricer',request,'https://different.example.test')).status,403);
  const local=await service(t,dir,false,'http://127.0.0.1:5289');
  assert.equal((await local('estimate','pricer',request,origin)).status,403);
});

test('本机双入口共用询价，客户入口拒绝后台操作，重建服务后稿件和金额保留',async t=>{
  const dir=directory(t);
  const customer=await service(t,dir,true), office=await service(t,dir,false);
  assert.equal((await customer('staff','sales')).status,403);
  assert.equal((await customer('action','pricer',{kind:'edit'})).status,403);
  assert.equal((await office('staff')).status,403);
  const bytes=Buffer.from('%PDF-demo\n演示文件');
  const request={...fixture().q.request,file:{name:'样张（测试）.pdf',size:bytes.length}};
  const result=await customer('action','customer',{kind:'create',request,fileData:bytes.toString('base64')});
  assert.equal(result.status,200);
  const {id}=await result.json();
  const q=(await (await office('staff','pricer')).json()).inquiries.find(x=>x.id===id);
  const file='files/'+q.request.file.id;
  assert.equal(q.stage,'pricing');
  const {revision,recipe:r}=q;r.papers[0].nup=5;
  const action={id,revision,kind:'price',recipe:r,printNo:'YN120'};
  assert.equal((await office('action','pricer',action)).status,200);
  const resumed=await service(t,dir,false);
  const db=await (await resumed('staff','sales')).json();
  const updated=db.inquiries.find(x=>x.id===id);
  assert.equal(updated.stage,'sales');assert.equal(updated.printNo,'YN120');
  assert.equal(pricing.estimate(updated.request.spec,updated.recipe).total,5447.37);
  assert.equal((await resumed('action','pricer',action)).status,409);
  const attachment=await resumed(file,'sales');
  assert.equal(attachment.status,200);
  assert.match(attachment.headers.get('content-disposition'),/attachment/);
  assert.deepEqual(Buffer.from(await attachment.arrayBuffer()),bytes);
  assert.deepEqual(Buffer.from(await (await customer(file)).arrayBuffer()),bytes);
  const portal=await (await customer('portal')).json();
  assert(portal.customerOnly);assert(!portal.customerUrl);
  assert.doesNotMatch(JSON.stringify(portal),/YN120|5447\.37|"recipe"|"price"|"markup"|"memo"|"vendor"/);
});
test('空、大小不匹配或类型不支持的附件不产生残留文件，失败不改原记录',async t=>{
  const dir=directory(t), client=await service(t,dir,true);
  const dbPath=join(dir,'inquiries.json'), before=readFileSync(dbPath);
  const data=Buffer.from('example');
  const request=fixture().q.request;
  for(const [name,size,bytes] of [['样张.pdf',1,data],['附件.txt',data.length,data],['空白.pdf',0,Buffer.alloc(0)]]){
    const res=await client('action','customer',{kind:'create',request:{...request,file:{name,size}},fileData:bytes.toString('base64') || ' '});
    assert.equal(res.status,409);
  }
  assert.deepEqual(readdirSync(dir),['inquiries.json']);
  assert.deepEqual(readFileSync(dbPath),before);
});
test('并发保存同一版本，仅一次成功且文件为完整 JSON',async t=>{
  const dir=directory(t), client=await service(t,dir,false);
  const db=await (await client('staff','sales')).json();
  const q=db.inquiries.find(x=>x.request.spec.product==='coupon');
  const results=await Promise.all([4,5].map(nup=>{
    const r=structuredClone(q.recipe);r.papers[0].nup=nup;
    return client('action','pricer',{kind:'edit',revision:q.revision,id:q.id,recipe:r,printNo:'X'+nup});
  }));
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
  const saved=JSON.parse(readFileSync(join(dir,'inquiries.json'),'utf8')).inquiries.find(x=>x.id===q.id);
  assert.equal(saved.revision,q.revision+1);
  assert.equal(saved.printNo,'X'+saved.recipe.papers[0].nup);
});

test('客户试价接口只读、两端一致，目录变动后过期的参考价不能静默建单',async t=>{
  const dir=directory(t);
  const customer=await service(t,dir,true), office=await service(t,dir,false);
  const before=readFileSync(join(dir,'inquiries.json'));
  const request=fixture().q.request;
  const trial=await (await customer('estimate','customer',request)).json();
  assert.equal(trial.current.total,5601.87);
  assert.deepEqual(trial,await (await office('estimate','pricer',request)).json());
  assert.doesNotMatch(JSON.stringify(trial),/"(recipe|memo|markup|cost|profit|price|vendor|printNo|override|platePrice|operations|rates)"/);
  assert.deepEqual(before,readFileSync(join(dir,'inquiries.json')));
  const db=await (await office('staff','sales')).json();
  const paper={...db.materials[0],price:8.1};
  assert.equal((await office('action','pricer',{kind:'catalog',catalogRevision:db.catalogRevision,source:'手工',materials:[paper],processes:[]})).status,200);
  const action={kind:'create',request,reference:trial.reference};
  assert.equal((await customer('action','customer',action)).status,409);
  const next=await (await customer('estimate','customer',request)).json();
  assert(next.current.total>trial.current.total);
  const created=await (await customer('action','customer',{...action,reference:next.reference})).json();
  const q=(await (await office('staff','sales')).json()).inquiries.find(q=>q.id===created.id);
  assert.equal(pricing.estimate(q.request.spec,q.recipe).total,next.current.total);
  assert.equal(q.reference.total,next.current.total);
  const portal=await (await customer('portal')).json();
  assert(!portal.inquiries.find(q=>q.id===created.id).reference);
  assert(!portal.inquiries.find(q=>q.id===created.id).offer);
});

test('双入口规则、模拟队列与报价版本共用持久化，登记前不推进，确认过时不可重复执行',async t=>{
  const dir=directory(t), customer=await service(t,dir,true), office=await service(t,dir,false);
  const portal=async()=>await (await customer('portal')).json();
  const config={kind:'rule',rule:'r1',enabled:false,revision:(await portal()).revision};
  assert.equal((await customer('action','customer',config)).status,409);
  assert.equal((await office('action','admin',{...config,rule:'r4'})).status,409);
  assert.equal((await office('action','admin',config)).status,200);
  assert.equal((await portal()).simulation.settings.r1,false);
  assert.equal((await (await customer('estimate','customer',fixture().q.request)).json()).suggestion,null);
  const q=(await portal()).inquiries.find(q=>q.status==='待您确认');
  const accept={kind:'accept',id:q.id,offerId:q.offer.id,revision:q.revision,simulate:true};
  assert.equal((await customer('action','customer',accept)).status,200);
  assert.equal((await customer('action','customer',accept)).status,409);
  const staff=await (await office('staff','pricer')).json();
  const order=staff.simulation.queue.find(o=>o.inquiryId===q.id);
  assert.equal(order.version,q.version);
  assert.equal(order.stageIndex,0);
  const advance={kind:'advance',orderId:order.id,stageIndex:0};
  assert.equal((await office('action','admin',advance)).status,409);
  const record={kind:'record',id:q.id,revision:q.revision+1};
  assert.equal((await office('action','admin',record)).status,409);
  assert.equal((await office('action','sales',record)).status,200);
  assert.equal((await customer('action','customer',advance)).status,409);
  assert.equal((await office('action','admin',advance)).status,200);
  assert.equal((await office('action','admin',advance)).status,409);
  const restarted=await service(t,dir,true);
  const restored=await (await restarted('portal')).json();
  assert.equal(restored.simulation.queue.find(o=>o.id===order.id).stageIndex,1);
  assert.equal(restored.simulation.settings.r1,false);
});
