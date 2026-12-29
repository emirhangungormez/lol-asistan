const test = require('node:test'); const assert = require('node:assert');
const E = require('../src/engine'); const { parseCompact, opName } = require('../src/opgg'); const { fromChampSelect, fromLive } = require('../src/tracker'); const { applyRunes } = require('../src/runes');
const champ = (id, key, tags = ['Fighter'], info = { attack: 8, magic: 2 }) => ({ id, key, en: key, name: key, tags, info });

test('OP.GG sıkışık biçimi okunur', () => {
  const r = parseCompact('class A: data\nclass B: name,ids,x\n\nA([B("K\'Sante, (\\"q\\")",[1,2],None),B("Dr. Mundo",[],0.5)])');
  assert.deepEqual(r, { data: [{ name: 'K\'Sante, ("q")', ids: [1, 2], x: null }, { name: 'Dr. Mundo', ids: [], x: 0.5 }] });
});
test('şampiyon adları servise uygun', () => assert.deepEqual(["Kai'Sa", 'Dr. Mundo', 'Nunu & Willump', 'Lee Sin'].map(opName), ['KAISA', 'DR_MUNDO', 'NUNU', 'LEE_SIN']));
test('az maçlı oran %50 yönüne çekilir', () => assert.ok(E.shrink(9, 10) < E.shrink(550, 1000)));

test('koridorlar en olası dağılımla bulunur', () => {
  const row = (champion, role_rate) => ({ champion, role_rate });
  const meta = { top: [row('Garen', 0.9), row('Pantheon', 0.4)], jungle: [row('LeeSin', 0.9)], mid: [row('Pantheon', 0.3)], adc: [], support: [row('Pantheon', 0.2)] };
  assert.deepEqual(E.assignRoles([1, 2, 3].map((id) => ({ champ: champ(id, ['Garen', 'Pantheon', 'LeeSin'][id - 1]) })), meta), { 1: 'top', 2: 'mid', 3: 'jungle' });
});
test('takıma uygunluk: zırh AD, büyü direnci AP takıma', () => {
  const armor = { id: 1, stats: { FlatArmorMod: 50 }, desc: '', tags: [], from: [] }; const mr = { id: 2, stats: { FlatSpellBlockMod: 50 }, desc: '', tags: [], from: [] };
  const ad = E.profile([1, 2, 3].map((i) => ({ champ: champ(i, 'Zed'), damage: 'AD' })), 1);
  const ap = E.profile([1, 2, 3].map((i) => ({ champ: champ(i, 'Ahri'), damage: 'AP' })), 1);
  assert.ok(E.teamFit(armor, ad).score > 0 && E.teamFit(mr, ad).score < 0 && E.teamFit(mr, ap).score > 0 && E.teamFit(armor, ap).score < 0);
});
test('counter listesi yasaklıları ve az maçlıları eler, rakip gözünden oranı çevirir', () => {
  const st = { champs: { 1: {}, 2: {}, 3: {} } };
  const r = E.rankCounters([{ champion_id: 1, play: 1000, win: 450 }, { champion_id: 2, play: 1000, win: 400 }, { champion_id: 3, play: 20, win: 1 }], st, new Set([2]));
  assert.equal(r.length, 1); assert.equal(r[0].id, 1); assert.ok(Math.abs(r[0].winRate - 0.55) < 1e-9);
});

test('şampiyon seçimi oturumu çözülür', () => {
  const s = { localPlayerCellId: 1, myTeam: [{ cellId: 0, championId: 10 }, { cellId: 1, championId: 51, assignedPosition: 'bottom' }], theirTeam: [{ cellId: 5, championId: 222 }, { cellId: 6, championId: 0 }], bans: { myTeamBans: [7, -1], theirTeamBans: [] }, actions: [[{ type: 'ban', completed: true, championId: 8 }], [{ type: 'pick', actorCellId: 1, completed: false, championId: 51 }]] };
  const c = fromChampSelect(s);
  assert.equal(c.position, 'adc'); assert.equal(c.me, 51); assert.equal(c.locked, false); assert.equal(c.enemies.length, 1);
  assert.deepEqual(c.unavailable.sort((a, b) => a - b), [7, 8, 10, 222]);
  s.actions[1][0].completed = true; assert.equal(fromChampSelect(s).locked, true);
});
test('oyun içi oyuncu listesi çözülür', () => {
  const st = { byKey: { darius: { id: 122 }, garen: { id: 86 } }, champs: {} };
  const c = fromLive([{ riotId: 'a#1', team: 'ORDER', position: 'TOP', rawChampionName: 'game_character_displayname_Darius' }, { riotId: 'b#1', team: 'CHAOS', position: 'TOP', rawChampionName: 'game_character_displayname_Garen', scores: { kills: 5, deaths: 0 } }], 'a#1', st);
  assert.equal(c.me, 122); assert.equal(c.enemies[0].id, 86); assert.ok(c.enemies[0].threat > 1);
});

function fakeLcu(pages, canAdd) {
  const log = [];
  return { log, get: async (p) => (p.endsWith('/pages') ? pages : p.endsWith('/inventory') ? { canAddCustomPage: canAdd } : pages.find((x) => p.endsWith(`/${x.id}`))),
    call: async (m, p, b) => { log.push([m, p]); if (m === 'POST') { const n = { id: 99, isValid: true, ...b }; pages.push(n); return n; } if (/pages\/\d+$/.test(p)) Object.assign(pages.find((x) => p.endsWith(`/${x.id}`)), b); } };
}
const R = { primary: 8000, secondary: 8200, perks: [1, 2, 3, 4, 5, 6, 7, 7, 8] };
test('rün: kullanıcının sayfasına dokunmaz, kendi sayfasını günceller', async () => {
  const user = { id: 1, name: 'Benim', selectedPerkIds: [9] }; const l = fakeLcu([user], true);
  await applyRunes(l, R, 'X'); await applyRunes(l, R, 'Y');
  assert.deepEqual(user, { id: 1, name: 'Benim', selectedPerkIds: [9] });
  assert.equal(l.log.filter((x) => x[0] === 'POST').length, 1); assert.ok(!l.log.some((x) => x[0] === 'DELETE'));
});
test('rün: yer yoksa hata verir, hiçbir şeyi değiştirmez', async () => {
  const l = fakeLcu([{ id: 1, name: 'Benim' }], false); await assert.rejects(applyRunes(l, R, 'X'), /Boş rün/); assert.equal(l.log.length, 0);
});

const page = (prim, sec, mods, play, wr) => ({ primary_page_id: 8000, secondary_page_id: 8400, primary_rune_ids: prim, secondary_rune_ids: sec, stat_mod_ids: mods, play, win: play * wr });
const cut = page([8008, 8009, 9103, 8017], [8473, 8242], [1, 2, 3], 900, 0.5); const coup = page([8008, 8009, 9103, 8014], [8444, 8451], [1, 2, 3], 1000, 0.5);
const team = (tags, n = 3) => E.profile([...Array(n)].map((_, i) => ({ champ: champ(i + 1, i ? 'Leona' : 'Ornn', tags), damage: 'AD' })), 1);
test('rün: varsayılan en çok kullanılan, rakip yokken karşı rün yok', () => { const r = E.chooseRunes({ runes: [cut, coup] }, { runes: coup }); assert.deepEqual(r.popular.perks.slice(0, 4), [8008, 8009, 9103, 8014]); assert.equal(r.counter, null); });
test('rün: dayanıklı ve kitle kontrollü takıma göre değişir, nedeni yazar', () => { const r = E.chooseRunes({ runes: [cut, coup] }, { runes: coup }, team(['Tank']), { name: 'X', keystone: 8112 }); assert.ok(r.counter.perks.includes(8017)); assert.ok(r.counter.why[8017] && r.counter.why[8242] && r.counter.why[8473]); });
test('rün: kırılgan ve yıpratan rakibe karşı', () => { const r = E.chooseRunes({ runes: [cut, coup] }, { runes: coup }, E.profile([1, 2, 3].map((i) => ({ champ: champ(i, 'Ezreal', ['Marksman']), damage: 'AD' })), 1), { name: 'X', keystone: 8229 }); assert.ok(r.counter.perks.includes(8444)); });
test('rün: az oynanan sayfa takıma uysa da seçilmez', () => { const r = E.chooseRunes({ runes: [{ ...cut, play: 20, win: 20 }, coup] }, { runes: coup }, team(['Tank']), null); assert.ok(r.counter.perks.includes(8014)); });
test('rün: küçük fark yaygın rünü değiştirmez', () => { const r = E.chooseRunes({ runes: [{ ...cut, play: 115, win: 60 }] }, { runes: coup }, E.profile([{ champ: champ(1, 'Ezreal', ['Fighter']), damage: 'AD' }], 1), null); assert.deepEqual(r.counter.perks, r.popular.perks); });
test('rün: ana rün kalır, yan rünler takıma göre aynı sırada değişir', () => {
  const alt = page([8010, 8009, 9103, 8017], [8473, 8242], [5005, 5008, 5013], 60, 0.4); const usual = page([8008, 8009, 9103, 8014], [8444, 8451], [5005, 5008, 5001], 1000, 0.5);
  const c = E.chooseRunes({ runes: [usual, alt] }, { runes: usual }, team(['Tank']), { name: 'X', keystone: 8112 }).counter;
  assert.deepEqual(c.perks, [8008, 8009, 9103, 8017, 8473, 8242, 5005, 5008, 5013]); assert.equal(c.swaps.length, 4);
});
test('rün: oyuncuların kullanmadığı alternatife geçilmez', () => { const c = E.chooseRunes({ runes: [coup] }, { runes: coup }, team(['Tank']), null).counter; assert.deepEqual(c.swaps, []); });

{
  const row = (champion, win_rate, pick_rate) => ({ champion, win_rate, pick_rate, ban_rate: 0.1, role_rate: 0.9, play: 50000 });
  const cs = [champ(1, 'A', []), champ(2, 'B', []), champ(3, 'C', [])]; cs.forEach((c) => { c.en = c.en || c.key; });
  const st = { champs: Object.fromEntries(cs.map((c) => [c.id, c])), byEn: Object.fromEntries(cs.map((c) => [c.en, c])) };
  const meta = { mid: [row(cs[0].en, 0.52, 0.10), row(cs[1].en, 0.54, 0.01), row(cs[2].en, 0.49, 0.2)] };
  test('yasak: sık seçilen güçlü öne geçer, zayıf önerilmez, takımın istediği atlanır', () => { assert.deepEqual(E.rankBans('mid', meta, null, st, new Set()).map((x) => x.id), [1, 2]); assert.deepEqual(E.rankBans('mid', meta, null, st, new Set([1])).map((x) => x.id), [2]); });
  test('yasak: şampiyonun belliyse onu yenenler gelir', () => assert.deepEqual(E.rankBans('mid', meta, [{ champion_id: 3, win: 4600, play: 10000 }, { champion_id: 1, win: 5200, play: 10000 }], st, new Set()).map((x) => x.id), [3]));
  test('bildiklerinden öneri ustalık puanına değil dünya oranına göre sıralanır', () => assert.deepEqual(E.rankPool([{ championId: 3, championPoints: 9e5 }, { championId: 1, championPoints: 2e4 }, { championId: 2, championPoints: 1e4 }], 'mid', meta, [], st, new Set()).map((x) => x.id), [2, 1]));
}

test('kilit: seçim listesi bir an boş gelirse kilitli sayılmaz, son aşamada sayılır', () => {
  const s = (actions, phase) => fromChampSelect({ localPlayerCellId: 0, myTeam: [{ cellId: 0, championId: 51, assignedPosition: 'bottom' }], theirTeam: [], actions, timer: { phase } }).locked;
  const mine = (completed) => [[{ type: 'pick', actorCellId: 0, championId: 51, completed }]];
  assert.equal(s([], 'BAN_PICK'), false); assert.equal(s(mine(false), 'BAN_PICK'), false); assert.equal(s(mine(true), 'BAN_PICK'), true); assert.equal(s([], 'FINALIZATION'), true);
});

test('fiziksel build\'e büyücü ya da tank eşyası girmez, karma ve tank build serbest', () => {
  const i = (stats) => ({ stats }); const L = { 1: i({ FlatPhysicalDamageMod: 30, FlatMagicDamageMod: 30, PercentAttackSpeedMod: 0.25 }), 2: i({ PercentAttackSpeedMod: 0.4, FlatCritChanceMod: 0.25 }), 3: i({ FlatMagicDamageMod: 105, FlatArmorMod: 50 }), 4: i({ FlatArmorMod: 75, FlatHPPoolMod: 350 }), 5: i({ FlatPhysicalDamageMod: 55, FlatArmorMod: 45 }) };
  const f = E.suits([1, 2], L); assert.equal(f(L[3]), false); assert.equal(f(L[4]), false); assert.equal(f(L[5]), true); assert.equal(E.suits([4], L)(L[4]), true); assert.equal(E.suits([3], L)(L[3]), true);
});
