import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, pricing, seed, recipe } from './load.mjs';

const { estimate,calculatePaper,dimensions,layoutFor } = pricing;
const approx=(actual,expected)=>assert(Math.abs(actual-expected)<1e-7,actual+' differs from '+expected);

test('兑换券 H8 和两项申放分别核算，按 A04 修正损坏的公斤公式',()=>{
  const {spec,r}=fixture();
  const e=estimate(spec,r), p=e.papers[0];
  assert.deepEqual(e.issues,[]);
  assert.equal(p.net,2500);assert.equal(p.sheets,3000);
  assert.equal(p.wholeSheets,750);
  approx(p.kg,787*1092*140*3000/4/1e9);
  assert.equal(p.material,695.19);
  assert.equal(p.plate,480);
  assert.equal(p.print,2376);
  assert.equal(e.cost,4201.19);assert.equal(e.total,5601.87);
  assert.equal(e.unitPrice,5601.87/10000);
  assert.equal(e.cost,Math.round(Object.values(e.costs).reduce((a,b)=>a+b)*100)/100);
});

test('手动 5 拼正数少 500 张，含申放用纸和实价同时变动',()=>{
  const {spec,r,p}=fixture();
  p.nup=5;
  const e=estimate(spec,r);
  assert.equal(e.papers[0].net,2000);
  assert.equal(e.papers[0].sheets,2500);
  assert.equal(e.papers[0].material,579.32);
  assert.equal(e.total,5447.37);
  assert.equal(e.papers[0].print,2376);
});
test('非整除的印数和多联按订单数量乘联数向上取整',()=>{
  const {spec,p}=fixture();
  p.pp=3;spec.quantity=10001;
  assert.equal(calculatePaper(spec,p).net,7501);
  assert.equal(calculatePaper(spec,p).sheets,8001);
});
test('样表示例 P9 按平方米计价，不错误套用公斤口径的开度',()=>{
  const {spec,p,db}=fixture();
  p.material=db.materials.find(x=>x.code==='M002');
  Object.assign(p,{printWaste:100,bindWaste:100,nup:1,opening:1});
  spec.quantity=1000;
  const a=calculatePaper(spec,p);
  approx(a.area,60.96);approx(a.kg,10.3632);assert.equal(a.material,131.67);
  p.opening=2;
  const b=calculatePaper(spec,p);
  approx(b.area,60.96);approx(b.kg,5.1816);assert.equal(b.material,131.67);
});
test('单张计价、整张折算及安全系数',()=>{
  const {spec,p,db}=fixture();
  p.material=db.materials.find(x=>x.code==='M009');
  Object.assign(p,{printWaste:100,bindWaste:100,nup:1,opening:2});
  spec.quantity=1000;
  const a=calculatePaper(spec,p);
  assert.equal(a.wholeSheets,600);
  assert.equal(a.material,1926);
});
test('多种用纸逐项汇总，未知材质、空白纸价不允许静默算零',()=>{
  const {r,spec,p}=fixture();
  r.papers.push({...structuredClone(p),id:'other',name:'第二种纸'});
  const e=estimate(spec,r);
  assert.equal(e.costs.纸张,1390.38);
  assert.equal(e.costs.印前,960);
  assert.equal(e.costs.印刷,4752);
  r.papers[1].material.price=null;
  assert.match(estimate(spec,r).issues.join(','),/第二种纸.*材料待核价/);
});
test('印刷阶梯与数码最低收费按工作表示例逐项验证',()=>{
  const {spec,p}=fixture();
  p.run=3001;
  assert.equal(calculatePaper(spec,p).print,3168);
  Object.assign(p,{press:'卷筒柔版',pressPrice:40,run:1000});
  assert.equal(calculatePaper(spec,p).print,320);
  p.run=8001;
  assert.equal(calculatePaper(spec,p).print,360);
  Object.assign(p,{press:'数码印刷',pressPrice:100,run:2500});
  assert.equal(calculatePaper(spec,p).print,300);
  p.run=3456; assert.equal(calculatePaper(spec,p).print,345.6);
  Object.assign(p,{press:'UV 印刷',pressPrice:20,run:1000});
  assert.equal(calculatePaper(spec,p).print,3600);
});
test('计件工艺、最低收费、手填批数、按重量搬运及模切开机',()=>{
  const {spec,r,db}=fixture();
  const get = name=>recipe.operation(db.processes.find(o=>o.name===name));
  const transport=get('市内分送'); transport.count=3;
  const custom={...get('手工装配'),basis:'手填数量',count:4,price:40,factor:1.2,setup:5};
  r.operations=[get('烫金'),get('搬运'),transport,custom];
  const e=estimate(spec,r);
  assert.equal(e.costs.装订加工,900);
  assert.equal(e.costs.运输,160);assert.equal(e.costs.手工,197);
  assert.equal(e.weightKg,12.6);
  spec.quantity=100;assert.equal(estimate(spec,r).costs.装订加工,500);
});
test('盒型长宽高决定展开、拼数与纸价，缺深度转人工，不套默认费用',()=>{
  const {spec,r,p}=fixture('box');
  spec.quantity=500;spec.size='240×180×65mm';
  const a=estimate(spec,r);
  assert.equal(a.papers[0].nup,3);
  spec.size='360×260×90 mm';const b=estimate(spec,r);
  assert.equal(b.papers[0].nup,1);
  assert(b.costs.纸张>a.costs.纸张);assert(b.total>a.total);
  spec.size='360×260 mm';assert.ok(estimate(spec,r).issues.length);
  p.flatWidth=920;p.flatHeight=470;
  assert.deepEqual(estimate(spec,r).issues,[]);
});
test('尺寸支持厘米、圆形、国际纸张与物理可排性检查',()=>{
  assert.deepEqual(dimensions('24 x 18 x 6.5 cm'),[240,180,65]);
  assert.deepEqual(dimensions('直径5厘米'),[50,50]);
  assert.deepEqual(dimensions('A4'),[210,297]);
  assert.deepEqual(dimensions('A4 210×285mm'),[210,285]);
  assert.deepEqual(dimensions('尺寸 12 × 8 × 4 cm'),[120,80,40]);
  const {spec,p}=fixture();
  p.nup=layoutFor(spec,p).max+1;
  assert.ok(calculatePaper(spec,p).issues.some(x=>x.includes('拼数须')));
  spec.size='3000×1700mm';
  assert.ok(calculatePaper(spec,p).issues.some(x=>x.includes('无法排下')));
});
test('徽章套装分件、加工商与外发价缺失独立阻断',()=>{
  const {spec,r}=fixture('badge');
  const e=estimate(spec,r);
  assert.equal(e.parts.length,2);assert.equal(r.papers[0].name,'配套纸盒');
  assert.equal(e.costs.部件,2510);assert.equal(e.weightKg,29);
  assert.equal(e.issues.length,2);
  const external=r.operations.find(o=>o.group==='外发');
  external.price=.25;
  assert.match(estimate(spec,r).issues.join(''),/加工商/);
  external.vendor='测试工厂';
  assert.deepEqual(estimate(spec,r).issues,[]);
  assert.equal(estimate(spec,r).costs.外发,300);
  r.parts[1].count=2;
  assert.equal(estimate(spec,r).costs.部件,3370);
  r.parts[0].price=null;
  assert.ok(estimate(spec,r).issues.length);
});
test('客户指定工艺遗漏、零价格和异常金额均不可审批',()=>{
  const {spec,r}=fixture();
  spec.finishes=['未识别工艺'];
  assert.match(estimate(spec,r).issues.join(''),/未识别工艺/);
  spec.finishes=[];
  const invalids=[
   x=>{x.papers[0].nup=0},x=>{x.papers[0].opening=0},x=>{x.papers[0].printWaste=-1},
   x=>{x.papers[0].material.price=NaN},x=>{x.operations[0].price=0},x=>{x.days=0},
   x=>{x.operations[0].count=Infinity},x=>{x.papers[0].pp=.5},x=>{x.terms=' '},
   x=>{x.markup=-10},x=>{x.papers=[]},x=>{x.papers[0].platePrice=null},
   x=>{x.papers[0].run=-100},x=>{x.papers[0].pressPrice=null},x=>{x.tax=101},
  ];
  for(const change of invalids) {const copy=structuredClone(r);change(copy);assert.ok(estimate(spec,copy).issues.length, String(change));}
});
test('手工金额必须核对依据和税前成本，清除后恢复自动试算',()=>{
  const {spec,r}=fixture();
  r.override=100; r.memo='折扣';assert.match(estimate(spec,r).issues.join(''),/低于成本/);
  r.override=6800;r.memo='';
  assert.match(estimate(spec,r).issues.join(''),/内部依据/);
  r.memo='议价确认';assert.equal(estimate(spec,r).total,6800);assert.deepEqual(estimate(spec,r).issues,[]);
  r.override=null;assert.equal(estimate(spec,r).total,5601.87);
});
test('初始模板除定制与外发待核价场景均可单独计算',()=>{
  const catalog=seed.exampleCatalog();
  for (const t of catalog.templates) {
    const e=estimate(t.spec,recipe.applyTemplate(t,t.spec,catalog));
    if(['custom','badge'].includes(t.product))assert.ok(e.issues.length);
    else assert.deepEqual(e.issues,[],t.name+': '+e.issues.join(','));
  }
});
