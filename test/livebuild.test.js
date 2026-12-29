const test = require('node:test'); const assert = require('node:assert'); const { matchOrder, popularOrder, scan, BootMemory } = require('../src/livebuild');
const it = (id, gold, stats = {}, desc = '', tags = [], from = []) => ({ id, name: `E${id}`, gold, stats, desc, tags, from, into: [] });
const items = Object.fromEntries([it(1, 3000, { FlatPhysicalDamageMod: 60 }), it(2, 3000), it(3, 3000), it(4, 3000, {}, '30% Armor Penetration'), it(5, 3000, {}, '40% Wounds'), it(6, 3000), it(7, 3000),
  it(8, 1100, { FlatArmorMod: 25 }, '', ['Boots']), it(9, 1100, { FlatSpellBlockMod: 20 }, '', ['Boots']), it(20, 2700, { FlatArmorMod: 80 }), it(21, 3000, { PercentLifeStealMod: 0.15 }, '', ['LifeSteal']), it(22, 3000, { FlatMagicDamageMod: 120 }), it(30, 400)].map((x) => [x.id, x]));
const B = { starter: [30], boots: 8, core: [1, 2, 3], late: [6, 7], pool: [4, 5, 6, 7].map((id) => ({ id, base: id >= 6 ? 0.52 : 0.51 })), bootPool: [{ id: 8, base: 0.5 }, { id: 9, base: 0.5 }] };
const team = { n: 5, ad: 0.6, ap: 0.4, tank: 0.2, heal: [], cc: [] };
const run = (foe, owned = [1]) => matchOrder(B, team, [{ name: 'Mundo', items: foe }], owned, 0, items); const ids = (o) => o.order.map((x) => x.id);
test('rakibin eşyası yokken ana sıra korunur, altı eşya olur', () => { const o = run([]); assert.deepEqual(ids(o), [1, 8, 2, 3, 6, 7]); assert.equal(o.next, 8); });
test('zırh alınca zırh delme öne geçer ve nedeni yazar', () => { const o = run([20, 20]); assert.equal(ids(o)[2], 4); assert.ok(o.reasons.some((r) => r.id === 4 && /Mundo zırh/.test(r.text))); });
test('can çalma alınca iyileşme azaltan eklenir', () => assert.ok(ids(run([21, 21])).includes(5)));
test('büyü hasarı alınınca bot değişir, alınmış bot değişmez', () => { assert.ok(ids(run([22, 22, 22, 22])).includes(9)); assert.ok(ids(run([22, 22, 22, 22], [1, 8])).includes(8)); });
test('plan dışı alınmış eşya sayılır, sıra altıyı geçmez', () => { const o = run([], [7, 8]); assert.equal(o.order.length, 6); assert.ok(o.order.find((x) => x.id === 7).have); assert.equal(o.next, 1); });
test('ilk ana eşya bitmeden sıra bozulmaz', () => assert.equal(ids(run([20, 20], [30]))[0], 1));
test('en çok kullanılan sıra rakipten etkilenmez, farklı botu sayar', () => { const o = popularOrder(B, [1, 9], 0, items); assert.deepEqual(ids(o), [1, 9, 2, 3, 6, 7]); assert.equal(o.next, 2); });
test('eşyası olmayan rakipler sorun çıkarmaz', () => assert.equal(scan([{ name: 'x', items: [999] }], items).armor, 0));
test('alt koridorda altı eşya artı ayakkabı', () => { const b = { ...B, pool: [...B.pool, { id: 20, base: 0.4 }] }; assert.equal(matchOrder(b, team, [], [1], 0, items, 6).order.length, 7); });
const card = (list, position = 'adc') => ({ 5: { id: 5, position, items: list, gold: 0 } });
test('görev ayakkabıyı gizleyince alınmış sayılır, satın alma önerilmez', () => {
  const m = new BootMemory(); m.apply(card([1, 8]), items, 5, 0, 700); const c = m.apply(card([1]), items, 5, 0, 800)[5];
  assert.deepEqual(c.items, [1, 8]); assert.equal(c.gold, 1100); assert.notEqual(matchOrder(B, team, [], c.items, 0, items, 6).next, 8);
});
test('başka koridorda satılan ayakkabı hatırlanmaz, yeni maçta bellek sıfırlanır', () => {
  const m = new BootMemory(); m.apply(card([8], 'mid'), items, 5, 0, 700); assert.deepEqual(m.apply(card([1], 'mid'), items, 5, 0, 800)[5].items, [1]);
  m.apply(card([8]), items, 5, 0, 900); assert.deepEqual(m.apply(card([1]), items, 5, 0, 30)[5].items, [1]);
});
test('gizli temel ayakkabı: altın düşünce yükseltilmiş sayılır', () => {
  const it2 = { ...items, 1001: { ...items[8], id: 1001, gold: 300 } }; const m = new BootMemory(); m.apply(card([1, 1001]), it2, 5, 900, 700);
  assert.equal(m.apply(card([1]), it2, 5, 1000, 800)[5].boots, 1001); assert.equal(m.apply(card([1]), it2, 5, 200, 801)[5].boots, -1);
});
