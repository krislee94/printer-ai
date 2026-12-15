import test from 'node:test';
import assert from 'node:assert/strict';
import {ai, seed, recipe, pricing} from './load.mjs';

const parse = (text, prev = {finishes:[],notes:[]})=>ai.parseRequirement(text,prev);
const box = parse('做 500 个礼盒，240×180×65mm，350g 白卡，哑膜加烫金').spec;

test('同句话中先改量和工艺再询价，原稿不变',()=>{
  const r=parse('改成1000个，去掉烫金，重新报价',box);
  assert.equal(r.intent,'quote');
  assert.equal(r.spec.quantity,1000);
  assert.deepEqual(r.spec.finishes,['覆哑膜']);
  assert.equal(box.quantity,500);
  assert.ok(box.finishes.includes('烫金'));
});
test('只改尺寸与材质不能误改印量',()=>{
  const changed=parse('改成 360×260×90 mm，重新报价',box).spec;
  assert.equal(changed.quantity,500);
  assert.equal(changed.size,'360×260×90mm');
  assert.equal(parse('尺寸改到 24x18x6.5 厘米',box).spec.quantity,500);
  assert.equal(parse('换成 300 克铜版纸',box).spec.quantity,500);
});
test('中文、万、千分位、英文字母和多品类重叠',()=>{
  assert.equal(parse('做一万张优惠券').spec.quantity,10000);
  assert.equal(parse('印10,000份兑换券，150×60 mm').spec.quantity,10000);
  assert.equal(parse('做包装卡 3000张，180×90mm').spec.product,'packCard');
  assert.equal(parse('1.5 万套徽章，配塑料壳和纸盒').spec.product,'badge');
  assert.equal(parse('不干胶标签 1.5 万张，直径 5 cm').spec.size,'Φ5cm');
  assert.equal(parse('数量改成2K',box).spec.quantity,2000);
});
test('不把未建档的 400g 白卡、黑卡或 250g 铜版替换成其他克重',()=>{
  assert.equal(parse('400g 白卡纸 1000张包装卡').spec.paper,'400g 白卡纸');
  assert.equal(parse('1000张兑换券，250g 铜版纸').spec.paper,'250g 铜版纸');
  assert.equal(parse('把纸换成黑卡纸',box).spec.paper,'黑卡纸');
  const {spec}=ai.completeSpec(parse('400g 白卡纸 1000张包装卡').spec);
  const catalog=seed.exampleCatalog();
  const r=recipe.applyTemplate(catalog.templates.find(t=>t.product==='packCard'),spec,catalog);
  assert.ok(pricing.estimate(spec,r).issues.some(i=>i.includes('材料待核价')));
});
test('不漏算特殊工艺、无价外发、打码和丝印',()=>{
  assert.ok(parse('加一道丝印，报价',box).spec.finishes.includes('丝印'));
  assert.ok(parse('改成500张优惠券，加打码，多少钱',box).spec.finishes.includes('打码'));
  assert.ok(parse('外发镭射雕刻，重新报价',box).spec.finishes.includes('外发镭射雕刻'));
  const {spec}=ai.completeSpec(parse('做5000张标签，特种工艺：镂空').spec);
  assert.notEqual(spec.paper,'珠光特种纸');
  assert.ok(spec.finishes.includes('镂空'));
  assert.ok(!parse('去掉镂空，多少钱',spec).spec.finishes.includes('镂空'));
  assert.ok(parse('加亮膜，取消烫金',box).spec.finishes.includes('覆亮膜'));
});
test('多档数量保留到试算，单档变更不残留旧档位',()=>{
  const spec=parse('同款礼盒5000个和10000个分别报价',box).spec;
  assert.deepEqual(spec.quantityOptions,[5000,10000]);
  assert.equal(spec.quantity,5000);
  assert.equal(parse('改成2000个，重报',spec).spec.quantityOptions,undefined);
  assert.deepEqual(parse('印一万张和两万张兑换券，分别报价').spec.quantityOptions,[10000,20000]);
  assert.deepEqual(parse('5000、10000、20000张分档报价',box).spec.quantityOptions,[5000,10000,20000]);
  assert.equal(parse('一套徽章，金属件和塑料壳各1个，做1000套').spec.quantity,1000);
});
test('议价金额、日期、折扣、色数都不能覆盖已确认的印量',()=>{
  for(const note of ['单价改成 0.65 元，重新报价','总价改到1万','改成 3000 元可以吗','交期改成5天','日期改成12月20日','改成9折','改成4个色','预算1万元']){
    assert.equal(parse(note,box).spec.quantity,500,note);
  }
  assert.equal(parse('价格改为 1000 元，印量 2500 个',box).spec.quantity,2500);
});

test('不同批次的设计稿要有实际差别',()=>{
  const a=ai.generateDesigns(box,1),b=ai.generateDesigns(box,2);
  assert.equal(a.length,3);
  assert.notDeepEqual(a.map(d=>d.palette),b.map(d=>d.palette));
});

test('印量、尺寸、交期和克重相邻时不把其他数字当作阶梯',()=>{
  for(const s of ['500个，240×180×65mm','改为500个，350g白卡','10000张，150×60 mm','150×60，10000张',
    '做5000张，2026年1月交','双面印10000张，150×60，140g 哑铜纸','5000张，3000本']){
    assert.deepEqual(ai.quantityOptions(s),[],s);
  }
  assert.equal(parse('150×60，10000张兑换券').spec.quantity,10000);
  assert.equal(parse('改成1万2千张',box).spec.quantity,12000);
  assert.equal(parse('一万二千张兑换券').spec.quantity,12000);
});

test('单重、用纸克重和透明塑料壳不混用，包装袋与包装标签按具体品类识别',()=>{
  const a=parse('做1000套圆形徽章，直径40毫米，每套重35g，配透明塑料壳和纸盒').spec;
  assert.equal(a.product,'badge');assert.equal(a.quantity,1000);assert.equal(a.shape,'圆形');
  assert.equal(a.size,'Φ40mm');assert.equal(a.pieceWeight,35);assert.equal(a.paper,undefined);
  assert.equal(parse('做500个包装袋，品牌「云上书店」').spec.product,'bag');
  assert.equal(parse('做500张包装标签').spec.product,'sticker');
  const b=parse('每个重300g，纸张还是老样子',box).spec;
  assert.equal(b.pieceWeight,300);assert.equal(b.paper,box.paper);
  const c=parse('350g白卡纸，成品单重0.25kg，双面彩色',box).spec;
  assert.equal(c.pieceWeight,250);assert.equal(c.printMode,'双面四色');assert.equal(c.paper,'350g 白卡纸');
  assert.equal(parse('双面胶',box).spec.printMode,undefined);
});

test('客户明确要求正反色数，主纸印工和用版联动，录入冲突不能送审',()=>{
  const cat=seed.exampleCatalog();const t=cat.templates.find(x=>x.product==='flyer');
  for (const [message,front,back] of [['单面黑白',1,0],['双面黑白印刷',1,1],['双面四色',4,4],['正四反一',4,1],['单面彩印',4,0],['双面印刷',4,4],['印色4+1',4,1]]){
    const spec=parse(message,t.spec).spec;
    const r=recipe.applyTemplate(t,spec,cat);
    const line=r.papers[0];
    assert.deepEqual([line.front,line.back,line.plateCount],[front,back,front+back],message);
    assert.deepEqual(pricing.estimate(spec,r).issues,[],message);
    line.back=back ? 0 : 4;
    assert.ok(pricing.estimate(spec,r).issues.some(x=>x.includes('正反色数')),message);
  }
});
test('徽章成品变化映射至金属部件，纸盒展开不被直径替换，重量差异需确认',()=>{
  const cat=seed.exampleCatalog();const t=cat.templates.find(x=>x.product==='badge');
  const spec=parse('异形徽章，45×35mm，每套重50克',t.spec).spec;
  const r=recipe.applyTemplate(t,spec,cat);
  assert.equal(r.parts[0].shape,'异形');assert.equal(r.parts[0].size,'45×35mm');
  assert.equal(r.parts[1].size,'65×65×12mm');assert.equal(r.papers[0].flatWidth,230);
  assert.equal(r.weight,50);assert.equal(pricing.estimate(spec,r).weightKg,50);
  r.weight=20;assert.ok(pricing.estimate(spec,r).issues.some(x=>x.includes('成品单重')));
});
test('同名材料的空格和克字能规范匹配，另存模板按本单实际纸张显示',()=>{
  const cat=seed.exampleCatalog();const t=cat.templates.find(x=>x.product==='coupon');
  const spec={...t.spec,paper:'200克铜版纸'};
  const r=recipe.applyTemplate(t,spec,cat);
  assert.equal(r.papers[0].material.code,'M006');
  assert.equal(recipe.templateCopy('新版',t.spec,r).spec.paper,'200g 铜版纸');
});

test('客户明确不要模板自带的打码或电镀，核价时不能自动加回',()=>{
  const c=seed.exampleCatalog();
  for(const [words,op] of [['做10000张兑换券，不要打码，请报价','打码'],['做1000套徽章，不需要电镀，报价','外发电镀']]){
    const spec=ai.completeSpec(parse(words).spec).spec;
    const t=c.templates.find(x=>x.product===spec.product);
    assert(t.recipe.operations.some(x=>x.name===op));
    const r=recipe.applyTemplate(t,spec,c);
    assert(!r.operations.some(x=>x.name===op),op);
    const restored=parse('加上'+op+'，重新报价',spec).spec;
    assert.equal(recipe.adaptRecipe(r,spec,restored,c).operations.filter(x=>x.name===op).length,1);
  }
});

test('替换工艺不能留下原烫金，也不能把外发烫金算成两道工艺',()=>{
  const changed=parse('把烫金改成烫银，重新报价',box).spec;
  assert.ok(!changed.finishes.includes('烫金'));
  assert.ok(changed.finishes.includes('烫银'));
  assert.deepEqual(parse('做500个盒子，外发烫金，重新报价').spec.finishes,['外发烫金']);
});
