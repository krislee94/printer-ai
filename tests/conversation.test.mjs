import test from 'node:test';
import assert from 'node:assert/strict';
import { conversation, fixture, now, publish, workflow } from './load.mjs';

const { selectedInquiry, updateChatDraft, draftFromInquiry, canRevise, completeSpec } = conversation;
const templatesFor = db => workflow.publicView(db, true, now).templates;

test('选择聊天会话优先使用指定单号，失效链接和新会话不使用其他订单', () => {
  const { db, q } = fixture();
  publish(db, q);
  const items = workflow.publicView(db, true, now).inquiries;
  const pending = items.find(item => item.id === q.id);
  const other = items.find(item => item.id !== q.id);
  const select = search => selectedInquiry([other, pending], new URLSearchParams(search));
  assert.equal(select(''), other);
  assert.equal(select('stage=quote'), pending);
  assert.equal(select('stage=quote&id=' + other.id), other);
  assert.equal(select('stage=quote&id=missing'), undefined);
  assert.equal(select('new=1&id=' + pending.id), undefined);
  assert.equal(selectedInquiry([], new URLSearchParams('stage=quote')), undefined);
});

test('分次报数量、材质和品类，聊天草稿沿用有效模板并得到同一份试算', () => {
  const { db } = fixture();
  const templates = templatesFor(db);
  const first = updateChatDraft(undefined, '10000 张，150×60 mm，140g 哑铜纸，双面印刷', templates).draft;
  assert.equal(first.spec.product, undefined);
  const draft = updateChatDraft(first, '兑换券，分切打码', templates).draft;
  assert.equal(draft.templateId, 'T-coupon');
  assert.equal(draft.spec.quantity, 10000);
  assert.equal(draft.spec.size, '150×60mm');
  const preview = ({ spec, templateId }) => workflow.previewInquiry(db, { spec, templateId }).current;
  assert.equal(preview(draft).total, 5601.87);
  const revised = updateChatDraft(draft, '改成5拼', templates).draft;
  assert.equal(preview(revised).total, 5447.37);
  assert.equal(preview(draft).total, 5601.87);
  assert.equal(updateChatDraft(undefined, '兑换券', []).draft.templateId, '');
});

test('更改本单的数量只影响草稿，换品类和已登记单走新建询价', () => {
  const { db, q } = fixture();
  const item = workflow.publicInquiry(q, now);
  const before = structuredClone(item);
  const templates = templatesFor(db);
  const revised = updateChatDraft(draftFromInquiry(item), '改成 2 万张，再加一道烫金', templates).draft;
  assert.equal(revised.spec.quantity, 20000);
  assert.ok(revised.spec.finishes.includes('烫金'));
  assert.equal(canRevise(item, revised), true);
  assert.equal(canRevise({ ...item, status: '已登记' }, revised), false);
  assert.deepEqual(item, before);
  const box = updateChatDraft(revised, '包装盒', templates).draft;
  assert.equal(box.spec.product, 'box');
  assert.equal(box.spec.quantity, templates.find(t => t.id === 'T-box').spec.quantity);
  assert.equal(canRevise(item, box), false);
  assert.equal(box.customer, item.request.customer);
  const cleared = updateChatDraft(revised, '去掉所有工艺', templates).draft;
  assert.deepEqual(cleared.spec.finishes, []);
  assert.ok(cleared.spec.excludedFinishes.includes('烫金'));
});

test('未选产品时的数量与工艺选择带入模板，保留明确排除的工艺', () => {
  const template = { product: 'box', quantity: 3000, finishes: ['覆亮膜', '烫金', '模切'], notes: [] };
  const partial = { quantity: 1500, finishes: ['覆哑膜'], excludedFinishes: ['烫金'], notes: [] };
  const spec = completeSpec(template, partial);
  assert.equal(spec.product, 'box');
  assert.equal(spec.quantity, 1500);
  assert.deepEqual(spec.finishes, ['模切', '覆哑膜']);
  assert.deepEqual(spec.excludedFinishes, ['烫金']);
  assert.deepEqual(template.finishes, ['覆亮膜', '烫金', '模切']);
});
