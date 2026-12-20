import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, act, workflow, pricing, publish, now, ai, draft, insights } from './load.mjs';

const preview = (db, spec, templateId='T-' + spec.product) => workflow.previewInquiry(db, { templateId, spec });
function submit(db, q, spec, reference) {
  const request={...q.request, spec};
  workflow.transition(db,'customer',{kind:'create',request,reference},now);
  return db.inquiries[0];
}

test('兑换券 4→5 拼只用有效模板，参考、建单、核价和发布一致',()=>{
  const {db,q,spec}=fixture();
  const before=structuredClone(db);
  const first=preview(db,spec);
  assert.equal(first.current.nup,4);
  assert.equal(first.current.total,5601.87);
  assert.deepEqual(db,before);
  assert.equal(first.suggestion.next.nup,5);
  assert.equal(first.suggestion.saved,154.5);
  const next={...spec,...first.suggestion.patch};
  const selected=preview(db,next);
  assert.equal(selected.current.total,5447.37);
  assert.equal(selected.current.sheets,2500);
  const copy=submit(db,q,next,selected.reference);
  assert.equal(copy.recipe.papers[0].nup,5);
  assert.equal(publish(db,copy).total,5447.37);
  assert.equal(q.recipe.papers[0].nup,4);
  assert.doesNotMatch(JSON.stringify(first),/"(recipe|markup|vendor|override|memo|price|cost|profit|operations|materials|factor|plate|netCost|fee|platePrice|printNo)"/);
});
test('白卡礼盒 65/63mm 均为 3 拼，不能凭空降价或承诺 5 拼',()=>{
  const {db,spec}=fixture('box');
  const results=[65,63].map(h=>preview(db,{...spec,size:'240×180×'+h+'mm'}));
  assert.equal(results[0].current.nup,3);
  assert.equal(results[1].current.nup,3);
  assert.equal(results[0].current.total, results[1].current.total);
  assert.equal(results[0].suggestion,null);
  const invalid=preview(db,{...spec,size:'240×180×65mm',requestedNup:5});
  assert.equal(invalid.current.total,null);assert.equal(invalid.suggestion,null);
});
test('同纸不同开料的降本方案保留客户材质和尺寸，所有印量均按同一公式结算',()=>{
  const {db,q,spec}=fixture('box');
  const original={...spec,paper:'350g 森林绿细纹特种纸',size:'240×180×65mm',quantityOptions:[500,1000,3000],finishes:['烫金','击凸/压纹','覆哑膜']};
  const {current,suggestion,tiers}=preview(db,original);
  assert.equal(tiers.length,3);assert(current.total>0);
  assert(suggestion.saved>0);assert.match(suggestion.patch.paper,/森林绿/);
  for (const tier of tiers){
    const updated={...original,quantity:tier.quantity};
    const copy=submit(db,q,updated,preview(db,updated).reference);
    assert.equal(pricing.estimate(updated,copy.recipe).total,tier.total);
    assert.equal(copy.recipe.papers[0].material.name,updated.paper);
  }
  const adjusted={...original,...suggestion.patch};
  const copy=submit(db,q,adjusted,preview(db,adjusted).reference);
  assert.equal(copy.request.spec.size,original.size);
  assert.equal(publish(db,copy).total,suggestion.next.total);
  assert.equal(pricing.round(current.total-suggestion.next.total),suggestion.saved);
});
test('缺价或不适配不展示内部试算，不匹配模板不能静默换品类',()=>{
  const {db,spec}=fixture('badge');
  const trial=preview(db,spec);
  assert.equal(trial.current.total,null);
  assert(!trial.suggestion);
  assert.doesNotMatch(JSON.stringify(trial),/供应商|加工商|外发电镀|1\.65/);
  assert.throws(()=>preview(db,spec,'T-box'),/模板/);
  assert.equal(preview(db,{...fixture().spec,paper:'999g 纸'}).current.total,null);
  assert.throws(()=>preview(db,{...spec,quantity:0}),/印量/);
});
test('试价不信任前端数值，资料调价后必须先重新试算',()=>{
  const {db,q,spec}=fixture();
  const {reference}=preview(db,spec);
  assert.throws(()=>submit(db,q,spec,{...reference,total:1}),/重新试算/);
  db.catalogRevision++;
  assert.throws(()=>submit(db,q,spec,reference),/重新试算/);
  assert.equal(db.inquiries.length,5);
});
test('营业审批初值保留手工价，滑块改价须留依据，待发布预览精确匹配实发',()=>{
  const {db,q,r}=fixture();
  act(db,q,'pricer','price',{recipe:{...r,override:6000,memo:'核准总额'},printNo:''});
  const plan=workflow.salesPreview(q,18,'');
  assert.equal(plan.result.total,6000);
  assert.equal(plan.selling,undefined);
  assert.equal(workflow.salesPreview(q,20,'已核准').selling.override,null);
  assert.throws(()=>act(db,q,'sales','confirm',{expectedTotal:5601.87}),/金额/);
  act(db,q,'sales','confirm',{expectedTotal:6000});
  const offer=workflow.offerFor(q,now);
  assert.throws(()=>act(db,q,'sales','publish',{expectedTotal:5601.87}),/金额/);
  act(db,q,'sales','publish',{expectedTotal:6000});
  assert.deepEqual(offer,q.offer);
});
test('暗房沿用原解析器，多轮改量与工艺否定不丢失规格',()=>{
  const spec={...fixture('box').spec,finishes:['局部UV','烫金']};
  const res=ai.parseRequirement('改成1500套，尺寸240×180×63mm，去掉UV',spec).spec;
  assert.equal(res.quantity,1500);assert.equal(res.size,'240×180×63mm');
  assert.deepEqual(res.finishes,['烫金']);
  const v=ai.parseRequirement('5000张兑换券，分切打码',res).spec;
  assert.equal(v.quantity,5000);assert.equal(v.product,'coupon');
  assert(!v.finishes.includes('烫金'));
  assert.equal(ai.parseRequirement('把盒高改到63mm',{...spec,size:'240×180×65mm'}).spec.size,'240×180×63mm');
  assert.equal(ai.parseRequirement('1500套，森林绿细纹特种纸，烫哑金',spec).spec.paper,'350g 森林绿细纹特种纸');
});

test('一条消息里指定兑换券印量和拼数，询问拼数不会修改草稿',()=>{
  const {spec}=fixture('coupon');
  const next=ai.parseRequirement('5000张兑换券，5拼',spec).spec;
  assert.equal(next.quantity,5000);
  assert.equal(next.requestedNup,5);
  assert.equal(ai.parseRequirement('改为4拼可以吗？',next).spec.requestedNup,5);
  assert.equal(ai.parseRequirement('恢复模板拼数',next).spec.requestedNup,undefined);
});

test('撤回和客户改量后，从模拟队列移除上一版本并阻止旧操作',()=>{
  for (const action of ['reopen','revise']){
    const {db,q}=fixture();
    const offer=publish(db,q);
    act(db,q,'customer','accept',{offerId:offer.id,simulate:true});
    const {id}=db.simulation.queue.find(o=>o.inquiryId===q.id);
    act(db,q,action==='reopen'?'sales':'customer',action,{note:'客户改量',spec:{...q.request.spec,quantity:13000}});
    assert(!db.simulation.queue.some(o=>o.id===id));
    assert.throws(()=>workflow.transition(db,'sales',{kind:'advance',orderId:id,stageIndex:0}),/撤回/);
  }
});
test('切换暗房样片后按新模板和单位处理，清空工艺不回填哑膜',()=>{
  const {db}=fixture();
  const portal=workflow.publicView(db,true,now);
  const box=draft.sampleDraft(portal);
  const changed=draft.chatDraft(box,'改成1500套，不要覆膜，盒高改为63mm',portal).draft;
  assert.equal(changed.spec.quantity,1500);
  assert.equal(changed.spec.size,'240×180×63mm');
  assert(!changed.spec.finishes.includes('覆哑膜'));
  const coupon=draft.chatDraft(changed,'5000张兑换券，去掉打码',portal).draft;
  assert.equal(coupon.spec.size,'150×60mm');
  assert.equal(coupon.customer,'云上书店');
  assert.equal(coupon.templateId,'T-coupon');
  assert.equal(coupon.spec.quantity,5000);
  assert.deepEqual(coupon.spec.finishes,['分切']);
  assert.deepEqual(coupon.spec.excludedFinishes,['打码']);
  assert.deepEqual(draft.tierQuantities(coupon.spec),[5000,10000,20000]);
  const clean=draft.chatDraft(box,'去掉所有工艺',portal).draft;
  assert.deepEqual(clean.spec.finishes,[]);
  assert(!clean.spec.excludedFinishes.includes('分切'));
  const prompt=draft.chatDraft(box,'能不能改为5拼？',portal).draft;
  assert.equal(prompt.spec.requestedNup,undefined);
});

test('客户撤销选定的五拼后重新按原模板四拼报价，不沿用旧拼数',()=>{
  const {db,q,spec}=fixture();
  const chosen={...spec,requestedNup:5};
  const row=submit(db,q,chosen,preview(db,chosen).reference);
  assert.equal(publish(db,row).total,5447.37);
  act(db,row,'customer','revise',{spec,note:'取消定制拼数，恢复模板'});
  assert.equal(row.recipe.papers[0].nup,4);
  assert.equal(row.recipe.papers[0].auto,false);
  assert.equal(publish(db,row).total,5601.87);
  assert.equal(row.history[0].offer.total,5447.37);
});

test('客户明确提出盒高且省略单位时不改印量，归零和超过上限的印量不能提交',()=>{
  const {db,spec}=fixture('box');
  const parsed=ai.parseRequirement('盒高改成63',spec);
  assert.equal(parsed.spec.quantity,spec.quantity);
  assert.equal(parsed.spec.size,'200×150×63mm');
  assert.throws(()=>preview(db,{...spec,quantity:0}));
  assert.throws(()=>preview(db,{...spec,quantity:100000001}));
});

test('已接受总额与同品同纸的历史对比取自本机台账，撤回后不重复计入',()=>{
  const {db,q,spec}=fixture();
  const other=submit(db,q,{...spec,quantity:10500});
  const third=submit(db,q,{...spec,quantity:21000});
  const initial=insights.quoteStats(db.inquiries);
  const current=pricing.estimate(q.request.spec,q.recipe);
  assert.equal(insights.unitBenchmark(db.inquiries,q,current.cost,now),null);
  const offer=publish(db,other);
  publish(db,third);
  act(db,other,'customer','accept',{offerId:offer.id});
  assert.equal(insights.unitBenchmark(db.inquiries,q,current.cost,now).count,1);
  assert.equal(insights.unitBenchmark(db.inquiries,q,current.cost,now+91*86400000),null);
  const stats=insights.quoteStats(db.inquiries);
  assert.equal(stats.offers,initial.offers+2);
  assert.equal(stats.accepted,initial.accepted+1);
  assert.equal(stats.amount,initial.amount+offer.total);
  const name=q.request.customer;
  const first=insights.customerStats(db.inquiries,[name])[0];
  assert.equal(first.name,name);
  assert.equal(first.count,3);
  assert.equal(first.score,50);
  assert.equal(insights.trend(db.inquiries,new Date(now)).length,14);
  act(db,other,'sales','reopen',{note:'调整印数'});
  assert.deepEqual(insights.quoteStats(db.inquiries).amount,initial.amount);
  assert.equal(insights.unitBenchmark(db.inquiries,q,current.cost,now),null);
});

test('服务端拒绝仅靠切换管理员标识越过报价员和营业员',()=>{
  const {db,q,r}=fixture();
  assert.throws(()=>act(db,q,'admin','price',{recipe:r,printNo:''}));
  act(db,q,'pricer','price',{recipe:r,printNo:''});
  assert.throws(()=>act(db,q,'admin','confirm'));
  act(db,q,'sales','confirm');
  assert.throws(()=>act(db,q,'admin','publish'));
  assert.equal(q.stage,'ready');
});
