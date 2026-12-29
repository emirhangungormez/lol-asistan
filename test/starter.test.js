const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { chooseStarter, similarFoes } = require('../src/starter'); const { BuildLog } = require('../src/buildlog'); const { review } = require('../src/profile');
const items = Object.fromEntries([[1054, 450], [1055, 450], [1120, 450], [2003, 50], [1101, 450], [1102, 450], [1001, 300]].map(([id, gold]) => [id, { id, gold }]));
const c = (name, tag, attackrange) => ({ name, tags: [tag], base: { attackrange } }); const jax = c('Jax', 'Fighter', 125); const teemo = c('Teemo', 'Mage', 500); const garen = c('Garen', 'Fighter', 175);
const o = (ids, play, win = play / 2) => ({ ids, play, win }); const a = { starter_items: o([1055, 2003], 900) };
const run = (starter, x = {}) => chooseStarter({ g: { starter }, a, items, me: jax, foe: garen, keystone: 8010, position: 'top', ...x });
test('eşleşmede en çok alınan seçilir, ikinci yaygın olan da söylenir', () => { const s = run([o([1055, 2003], 57), o([1054, 2003], 22)]); assert.deepEqual(s.ids, [1055, 2003]); assert.deepEqual(s.alt.ids, [1054, 2003]); assert.match(s.why, /Garen karşısında/); });
test('uzaktan vuran rakibe kalkan, nedeniyle', () => { const s = run([o([1055, 2003], 12), o([1054, 2003], 40)], { foe: teemo }); assert.deepEqual(s.ids, [1054, 2003]); assert.match(s.why, /Teemo uzaktan yıpratır/); });
test('benzer rakiplere karşı dünya verisi az maçlı eşleşmeyi tamamlar', () => { const s = run([o([1055, 2003], 4), o([1054, 2003], 3)], { foe: teemo, similar: [o([1054, 2003], 200), o([1055, 2003], 60)] }); assert.deepEqual(s.ids, [1054, 2003]); assert.equal(s.games, 267); assert.equal(s.similar, 260); });
test('benzer rakip: aynı menzil tipi, aynı sınıf önce, kendisi hariç', () => { const C = (id, tag, r) => ({ ...c(`c${id}`, tag, r), id }); const by = { a: C(1, 'Mage', 500), b: C(2, 'Fighter', 125), c: C(3, 'Marksman', 550), d: C(4, 'Mage', 550), e: C(5, 'Mage', 500) }; const rows = ['b', 'c', 'd', 'a', 'e'].map((champion, i) => ({ champion, play: 100 - i, role_rate: 0.5 })); assert.deepEqual(similarFoes(by.a, by.e, rows, by).map((x) => x.id), [4, 3]); });
test('üç maçlık şans seçimi değiştirmez', () => assert.deepEqual(run([o([1055, 2003], 50, 24), o([1120, 2003], 3, 3)]).ids, [1055, 2003]));
test('500 altını aşan kayıtlar (geç alışveriş) sayılmaz', () => assert.deepEqual(run([o([1001, 1054, 2003], 90), o([1055, 2003], 5)]).ids, [1055, 2003]));
test('rakip yoksa genel tercih, veri yoksa boş', () => { const s = run([], { g: null, foe: null }); assert.deepEqual(s.ids, [1055, 2003]); assert.equal(s.why, null); assert.equal(chooseStarter({ g: null, a: {}, items, me: jax, foe: null }), null); });
test('build kaydı: çoğu alınan build oynanmış sayılır, farklı alınan sayılmaz', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'secim-')); const its = Object.fromEntries([1, 2, 3, 4, 5].map((id) => [id, { id, gold: 3000, tags: [], into: [], from: [] }])); const b = { core: [1, 2], late: [3] };
  let l = new BuildLog(dir); l.note(10, 'damage', b, [1, 2, 4], its); l.note(11, 'damage', b, [4, 5], its); l.note(12, 'popular', b, [], its); l = new BuildLog(dir);
  assert.deepEqual(l.results([{ id: 10, win: true }, { id: 11, win: true }, { id: 12, win: false }, { id: 13, win: true }]), [{ id: 'damage', n: 1, w: 1 }]); assert.equal(l.of(11).played, false); fs.rmSync(dir, { recursive: true });
});
test('önceki maçın hedefi bu maçta denetlenir', () => {
  const G = (id, d) => ({ id, role: 'adc', champ: 1, opp: 2, dur: 1800, k: 5, d, a: 5, cs: 200, kills: 20, goldDiff: 0, win: true }); const old = Array.from({ length: 12 }, (_, i) => G(i, 4 + (i % 2)));
  const good = review([G(100, 2), G(99, 12), ...old]); assert.equal(good.kept.kind, 'deaths'); assert.equal(good.kept.done, true); assert.equal(review([G(100, 9), G(99, 12), ...old]).kept.done, false); assert.equal(review([G(100, 5), G(99, 4), ...old]).kept, null);
});
