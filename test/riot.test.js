const test = require('node:test'); const assert = require('node:assert'); const { Importer, fromMatch, routing, KEY } = require('../src/riot');
const pos = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const match = (id) => ({ info: { gameId: id, gameCreation: id, gameDuration: 1800, queueId: 420, participants: [...Array(10)].map((_, i) => ({ puuid: i ? `x${i}` : 'me', teamId: i < 5 ? 100 : 200, teamPosition: pos[i % 5], championId: i + 1, win: i < 5, kills: 2, deaths: 1, assists: 3, totalMinionsKilled: 100, neutralMinionsKilled: 5, goldEarned: 10000 - i, visionScore: 9 })) } });
const res = (status, body, headers = {}) => ({ ok: status < 300, status, headers: { get: (k) => headers[k] ?? null }, json: async () => body });
function server(count, hook = () => null) {
  const calls = [];
  return { calls, fetchFn: async (u, o) => {
    calls.push(u); assert.ok(new URL(u).hostname.endsWith('.api.riotgames.com')); assert.ok(!u.includes('RGAPI')); assert.equal(o.headers['X-Riot-Token'], 'K');
    const h = hook(u, calls.length); if (h) return h;
    if (u.includes('by-riot-id')) return res(200, { puuid: 'me' });
    if (u.includes('/ids?')) { const q = new URL(u).searchParams; if (q.get('queue') !== '420') return res(200, []); const s = +q.get('start'); return res(200, [...Array(Math.max(0, Math.min(100, count - s)))].map((_, i) => `TR1_${s + i + 1}`)); }
    return res(200, match(+u.split('_').pop()));
  } };
}
const run = (s, known = () => false) => { const saved = []; const imp = new Importer({ fetchFn: s.fetchFn, gap: 0 }); return { imp, saved, p: imp.run({ key: 'K', name: 'çı tır', tag: 'emro', region: 'TR', known, save: (r) => saved.push(...r), progress: () => {} }) }; };

test('maç kaydı doğru çevrilir', () => { const r = fromMatch(match(7), 'me'); assert.equal(r.role, 'top'); assert.equal(r.opp, 6); assert.equal(r.kills, 10); assert.equal(r.goldDiff, 5); assert.equal(r.cs, 105); });
test('100 üstü maç sayfa sayfa gelir, kayıtlılar atlanır', async () => { const s = server(250); const r = run(s, (id) => id <= 20); assert.deepEqual(await r.p, { added: 230, total: 230 }); assert.equal(new Set(r.saved.map((x) => x.id)).size, 230); assert.ok(s.calls[0].includes('%C3%A7%C4%B1%20t%C4%B1r')); });
test('sınır aşılınca bekleyip sürer', async () => { let hit = 0; const s = server(3, (u) => (u.endsWith('TR1_2') && !hit++ ? res(429, {}, { 'retry-after': '0.01' }) : null)); const r = run(s); assert.equal((await r.p).added, 3); });
test('anahtar yarıda dolarsa inenler kaybolmaz', async () => { const s = server(30, (u) => (u.endsWith('TR1_26') ? res(403, {}) : null)); const r = run(s); await assert.rejects(r.p, (e) => e.badKey); assert.equal(r.saved.length, 25); });
test('durdurulabilir', async () => { const s = server(30); const r = run(s, () => false); r.imp.stop(); await assert.rejects(r.p, (e) => e.stopped); });
test('bölge ve anahtar biçimi', () => { assert.equal(routing('TR').match, 'europe'); assert.equal(routing('OC1').account, 'asia'); assert.ok(KEY.test('RGAPI-12345678-1234-1234-1234-123456789abc')); assert.ok(!KEY.test('abc')); });
