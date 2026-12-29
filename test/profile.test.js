const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { teamRoles, toRecord, summarize, notes, Profile } = require('../src/profile'); const { buildOrder } = require('../src/buildorder');
const P = (id, item, lane, role, spells = [4, 14], team = 100, st = {}) => ({ participantId: id, teamId: team, championId: id, spell1Id: spells[0], spell2Id: spells[1], timeline: { lane, role }, stats: { roleBoundItem: item, kills: 1, deaths: 1, assists: 1, totalMinionsKilled: 100, neutralMinionsKilled: 0, goldEarned: 10000, visionScore: 5, win: team === 100, ...st } });
const boots = (x) => x === 3006;
const team = (o, t) => [P(o + 1, 1221, 'JUNGLE', 'NONE', [4, 12], t), P(o + 2, 1209, 'JUNGLE', 'NONE', [4, 11], t), P(o + 3, 1206, 'TOP', 'SOLO', [4, 14], t), P(o + 4, 3006, 'BOTTOM', 'CARRY', [4, 21], t), P(o + 5, 1208, 'BOTTOM', 'SUPPORT', [4, 14], t)];
const game = (id) => ({ gameId: id, gameCreation: id, gameDuration: 1800, queueId: 420, mapId: 11, participantIdentities: [{ participantId: 1, player: { puuid: 'u' } }], participants: [...team(0, 100), ...team(5, 200)] });

test('koridor: istemci "orman" dese de görev eşyası üst diyorsa üsttür', () => assert.deepEqual(teamRoles(team(0, 100), boots), { 1: 'top', 2: 'jungle', 3: 'mid', 4: 'adc', 5: 'support' }));
test('koridor: işaret yoksa kalan boşluk verilir', () => { const t = team(0, 100); t[2].stats.roleBoundItem = 0; t[2].timeline = { lane: 'NONE', role: 'SUPPORT' }; assert.equal(teamRoles(t, boots)[3], 'mid'); });
test('maç kaydı koridor rakibini bulur', () => { const r = toRecord(game(1), 'u', boots); assert.equal(r.role, 'top'); assert.equal(r.opp, 6); assert.equal(r.win, true); assert.equal(r.kills, 5); });

const R = (champ, win, k, d, a, extra = {}) => ({ champ, win, k, d, a, dur: 1800, cs: 150, kills: 20, goldDiff: 0, opp: 0, at: 0, ...extra });
test('özet: tek maçlık şampiyon "en iyi" sayılmaz', () => {
  const s = summarize([R(1, true, 20, 0, 5), ...[1, 2, 3].map(() => R(2, true, 5, 2, 5)), ...[1, 2, 3].map((i) => R(3, i === 1, 8, 6, 2))]);
  assert.equal(s.best.wr.id, 2); assert.equal(s.best.kills.id, 3); assert.equal(s.best.deaths.id, 2); assert.equal(s.n, 7); assert.equal(s.champs[0].n, 3);
});
test('boş geçmiş çökmez', () => { const s = summarize([]); assert.equal(s.n, 0); assert.equal(s.best, null); assert.deepEqual(s.notes, []); });
test('not: yalnızca belirgin fark söylenir', () => {
  const l = [...Array(5)].map(() => R(1, true, 5, 2, 5)).concat([...Array(5)].map(() => R(1, false, 5, 9, 5)));
  assert.equal(notes(l)[0].kind, 'deaths'); assert.deepEqual(notes(l.slice(0, 5)), []);
});
test('geçmiş birikir, aynı maç iki kez yazılmaz', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asistan-')); let list = [game(1), game(2)];
  const lcu = { get: async (p) => (p.includes('current-summoner') ? { puuid: 'u', gameName: 'x' } : null), tryGet: async (p) => (p.includes('ranked') ? null : p.includes('/games/') ? list.find((g) => p.endsWith(`/${g.gameId}`)) : { games: { games: list } }) };
  await new Profile(dir).sync(lcu, boots); list = [game(2), game(3)];
  assert.equal((await new Profile(dir).sync(lcu, boots)).all.n, 3); fs.rmSync(dir, { recursive: true });
});

const items = { 1: { gold: 3000, from: ['10', '11'] }, 2: { gold: 1100, from: ['12'] }, 3: { gold: 2800, from: [] }, 10: { gold: 1300, from: [] }, 11: { gold: 900, from: [] }, 12: { gold: 300, from: [] } };
const B = { starter: [9], boots: 2, core: [1, 3], late: [] };
test('sıradaki eşya: eldeki parça düşülür, altın hesaplanır', () => {
  const o = buildOrder(B, [10], 500, items); assert.equal(o.next, 1); assert.equal(o.left, 1700); assert.equal(o.missing, 1200); assert.deepEqual(o.parts.map((p) => p.have), [true, false]);
  assert.equal(buildOrder(B, [1], 5000, items).next, 2); assert.equal(buildOrder(B, [1, 2, 3], 0, items).next, null); assert.deepEqual(buildOrder(B, [], 500, items).start, [9]);
});

test('son maç kendi ortalamanla kıyaslanır, en zayıf yön hedef olur', () => {
  const { review } = require('../src/profile'); const g = (o) => ({ role: 'adc', win: true, champ: 1, opp: 2, dur: 1800, k: 5, d: 5, a: 5, cs: 180, kills: 20, goldDiff: 0, at: 1, ...o });
  const past = [...Array(20)].map((_, i) => g({ d: 4 + (i % 3), cs: 170 + i, goldDiff: i * 10 - 100 }));
  const r = review([g({ d: 15 }), ...past]); assert.equal(r.focus, 'deaths'); assert.equal(r.n, 20); assert.ok(r.rows.find((x) => x.kind === 'deaths').now === 15);
  assert.equal(review([g({ d: 5, cs: 200, goldDiff: 200 }), ...past]).focus, null); assert.deepEqual(review([g({})]).rows, []); assert.equal(review([]), null);
});
test('çok maçta az oynanan şampiyon "en iyi" seçilmez', () => {
  const mk = (champ, n, win) => [...Array(n)].map((_, i) => ({ role: 'mid', win: win || i % 2 === 0, champ, opp: 9, dur: 1800, k: 5, d: 5, a: 5, cs: 150, kills: 20, goldDiff: 0, at: i }));
  assert.notEqual(summarize([...mk(1, 300), ...mk(2, 200), ...mk(3, 3, true)]).best.wr.id, 3);
});
