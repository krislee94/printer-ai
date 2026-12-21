import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { estimateSheet, fixture, pricing, recipe } from './load.mjs';

function render({ q, db }, editable = false) {
  const result = pricing.estimate(q.request.spec, q.recipe);
  const sections = estimateSheet.estimateSections(q.recipe, result);
  const html = renderToStaticMarkup(createElement(estimateSheet.default, {
    inquiry: q, catalog: db, printNo: q.printNo, recipe: q.recipe, result,
    setRecipe: editable ? () => {} : undefined,
    onNewMaterial: editable ? () => {} : undefined,
  }));
  return { sections, html, result };
}

test('估价单与台账共用 A–H 小计，版费、印前工艺及印刷工艺各入账一次', () => {
  const sample = fixture();
  const { db, r } = sample;
  r.operations.push(recipe.operation(db.processes.find(p => p.name === '印前排版')),
    recipe.operation({ ...recipe.newProcess(), group: '印刷', name: '印刷附加费', price: 20, basis: '每批' }));
  const { sections, html, result } = render(sample);
  assert.deepEqual(sections.map(s => s.code), [...'ABCDEFGH']);
  assert.equal(sections[1].amount, 580);
  assert.equal(sections[2].amount, 2396);
  assert.equal(pricing.round(sections.reduce((sum, s) => sum + s.amount, 0)), result.cost);
  assert.match(html, /印刷单价<\/th><td>¥0\.2396/);
  assert.match(html, /运输<\/th><td>¥0\.0050/);
  assert.match(html, /印前排版/);
  assert.match(html, /印刷附加费/);
  assert.doesNotMatch(html, /<(input|select|button)\b/);
});

test('数码机型在数码栏展示，外发缺价时隐藏实报金额并允许填写加工商', () => {
  const sample = fixture('badge');
  Object.assign(sample.p, { press: '数码印刷', pressPrice: 100, run: 2500 });
  const { sections, html } = render(sample, true);
  assert.equal(sections[2].amount, 300);
  assert.equal(sections[3].amount, pricing.round(2.51 * sample.spec.quantity));
  assert.equal(sections[6].pending, true);
  assert.match(html, /<td><\/td>(?:<td><\/td>){7}<td>配套纸盒<\/td>/);
  assert.match(html, /外发加工商 · 外发电镀/);
  assert.match(html, /实报出总额<\/th><td><span class="estimate-pending">待核价/);
  assert.equal(html.match(/<th scope="col">工艺<\/th>/g).length, 15);
});

test('估价单工艺行可直接录入单价、最低收费、开机费和计价系数，并按规则计算成本', () => {
  const sample = fixture();
  const process = recipe.operation({ ...recipe.newProcess(), group: '装订加工', name: '局部UV', basis: '每件', price: 0.1, factor: 2, minimum: 5000, setup: 100 });
  sample.r.operations.push(process);
  const { html, result } = render(sample, true);
  const line = result.operations.at(-1);
  assert.equal(line.amount, 5000);
  assert.equal(result.costs.装订加工, 5600);
  assert.match(html, /最低收费 · 局部UV/);
  assert.match(html, /开机费 · 局部UV/);
  assert.match(html, /计价系数 · 局部UV/);
  assert.match(html, /工艺成本 = max/);
  assert.match(html, /新增印前工艺成本/);
});

test('估价单纸张区提供新增材料入口，材料保存后可加入当前用纸明细', () => {
  const sample = fixture();
  const { html } = render(sample, true);
  assert.match(html, /新增材料并计入本单/);
});
