// Oyuncunun kendi maçlarından profil. İstemci yalnızca son 20 maçı verir; uygulama bunları
// bilgisayarda biriktirir. Hiçbir oyuncu bilgisi dışarı gönderilmez.
const fs = require('fs'); const path = require('path'); const crypto = require('crypto');
const QUEUES = new Set([400, 420, 430, 440, 480, 490]);
const SMITE = 11;
const QUEST = { 1220: 'top', 1221: 'top', 1205: 'mid', 1206: 'mid', 1207: 'adc', 1203: 'support', 1208: 'support', 2055: 'support', 1204: 'jungle', 1209: 'jungle' };
const LANE = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc' };
const ALL = ['top', 'jungle', 'mid', 'adc', 'support'];

// Takımın gerçek koridorları: önce koridor görevi eşyası ve Çarp, sonra kalan boşluk.
// İstemcinin kendi "lane" alanı sık yanıldığı için yalnızca son çare.
function teamRoles(team, isBoots = () => false) {
  const out = {}; const free = new Set(ALL); const rest = [];
  const put = (p, r) => { if (r && free.has(r)) { out[p.participantId] = r; free.delete(r); return true; } return false; };
  for (const p of team) if (!put(p, [p.spell1Id, p.spell2Id].includes(SMITE) ? 'jungle' : QUEST[p.stats.roleBoundItem])) rest.push(p);
  let left = rest.filter((p) => !(isBoots(p.stats.roleBoundItem) && put(p, 'adc')));
  left = left.filter((p) => !put(p, p.timeline?.role === 'SUPPORT' ? 'support' : LANE[p.timeline?.lane]));
  for (const p of left) put(p, [...free][0]);
  return out;
}

function toRecord(g, puuid, isBoots) {
  const pid = g.participantIdentities.find((i) => i.player?.puuid === puuid)?.participantId;
  const me = g.participants.find((p) => p.participantId === pid);
  if (!me || g.participants.length !== 10) return null;
  const mine = g.participants.filter((p) => p.teamId === me.teamId); const theirs = g.participants.filter((p) => p.teamId !== me.teamId);
  const role = teamRoles(mine, isBoots)[pid]; const er = teamRoles(theirs, isBoots);
  const opp = theirs.find((p) => er[p.participantId] === role);
  const cs = (p) => p.stats.totalMinionsKilled + p.stats.neutralMinionsKilled; const s = me.stats;
  return {
    id: g.gameId, at: g.gameCreation, dur: g.gameDuration, queue: g.queueId, win: !!s.win, champ: me.championId, role, opp: opp?.championId || 0,
    k: s.kills, d: s.deaths, a: s.assists, cs: cs(me), gold: s.goldEarned, goldDiff: opp ? s.goldEarned - opp.stats.goldEarned : 0,
    kills: mine.reduce((n, p) => n + p.stats.kills, 0), vision: s.visionScore, remake: g.gameDuration < 300 || !!s.gameEndedInEarlySurrender,
  };
}

class Profile {
  constructor(dir, log = null) { this.log = log; this.dir = dir; this.games = []; this.key = null; this.info = null; }

  async sync(lcu, isBoots) {
    const me = await lcu.get('/lol-summoner/v1/current-summoner');
    const key = crypto.createHash('sha1').update(me.puuid).digest('hex').slice(0, 16);
    if (key !== this.key) {
      this.key = key; this.games = [];
      try { this.games = JSON.parse(fs.readFileSync(this.file(), 'utf8')); } catch { /* ilk kez */ }
    }
    const ranked = await lcu.tryGet('/lol-ranked/v1/current-ranked-stats');
    const q = (t) => { const r = ranked?.queues?.find((x) => x.queueType === t); return r?.tier ? { tier: r.tier, division: r.division, lp: r.leaguePoints, wins: r.wins, losses: r.losses, best: r.highestTier, bestDivision: r.highestDivision } : null; };
    this.info = { name: me.gameName, tag: me.tagLine, level: me.summonerLevel, icon: me.profileIconId, solo: q('RANKED_SOLO_5x5'), flex: q('RANKED_FLEX_SR') };
    const list = (await lcu.tryGet('/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=19'))?.games?.games || [];
    const known = new Set(this.games.map((g) => g.id));
    const fresh = list.filter((g) => g.mapId === 11 && QUEUES.has(g.queueId) && !known.has(g.gameId));
    const recs = (await Promise.all(fresh.map((g) => lcu.tryGet(`/lol-match-history/v1/games/${g.gameId}`)))).filter(Boolean).map((g) => toRecord(g, me.puuid, isBoots)).filter(Boolean);
    this.add(recs);
    return this.view();
  }
  has(id) { return this.games.some((g) => g.id === id); }
  add(recs) {
    const known = new Set(this.games.map((g) => g.id)); const fresh = recs.filter((r) => !known.has(r.id));
    if (!fresh.length) return;
    this.games = [...this.games, ...fresh].sort((a, b) => b.at - a.at);
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(this.file() + '.yeni', JSON.stringify(this.games)); fs.renameSync(this.file() + '.yeni', this.file());
  }
  lastReview(g) { const r = review(g); return r && { ...r, build: this.log?.of(r.id) || null }; }
  file() { return path.join(this.dir, `maclar-${this.key}.json`); }
  view() {
    const g = this.games.filter((x) => !x.remake);
    const part = (l) => ({ all: summarize(l), lanes: Object.fromEntries(ALL.map((r) => [r, summarize(l.filter((x) => x.role === r))])) });
    const month = Date.now() - 30 * 86400e3;
    const everything = part(g);
    return { ...this.info, ...everything, periods: { all: everything, month: part(g.filter((x) => x.at >= month)), last: part(g.slice(0, 20)) }, oldest: g.at(-1)?.at || null, form: g.slice(0, 20).map((x) => ({ win: x.win, champ: x.champ })), review: this.lastReview(g), builds: this.log ? this.log.results(g) : [] };
  }
}

const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
function stats(l) {
  const n = l.length; if (!n) return { n: 0 };
  const min = sum(l, (x) => x.dur) / 60;
  return {
    n, w: l.filter((x) => x.win).length, wr: l.filter((x) => x.win).length / n, k: sum(l, (x) => x.k) / n, d: sum(l, (x) => x.d) / n, a: sum(l, (x) => x.a) / n,
    kda: (sum(l, (x) => x.k) + sum(l, (x) => x.a)) / Math.max(1, sum(l, (x) => x.d)), cs: sum(l, (x) => x.cs) / min,
    kp: (sum(l, (x) => x.k) + sum(l, (x) => x.a)) / Math.max(1, sum(l, (x) => x.kills)), goldDiff: sum(l, (x) => x.goldDiff) / n,
  };
}
const group = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; };

function summarize(l) {
  const champs = [...group(l, (x) => x.champ)].map(([id, g]) => ({ id, ...stats(g) })).sort((a, b) => b.n - a.n || b.wr - a.wr);
  // Tek maçlık şansı "en iyi" saymamak için en az 3 maç; yoksa 2.
  const want = Math.max(3, Math.min(20, Math.round(l.length * 0.01) + 2));
  const need = [want, 3].find((k) => champs.filter((c) => c.n >= k).length >= 2) || 2;
  const pool = champs.filter((c) => c.n >= need);
  const top = (f) => (pool.length ? pool.reduce((a, b) => (f(b) > f(a) ? b : a)) : null);
  const best = pool.length ? {
    wr: top((c) => (c.w + 2) / (c.n + 4)), kda: top((c) => c.kda), kills: top((c) => c.k), deaths: top((c) => -c.d),
  } : null;
  return { ...stats(l), champs, best, notes: notes(l), recent: l.slice(0, 10).map(({ id, at, win, champ, opp, role, k, d, a, cs, dur }) => ({ id, at, win, champ, opp, role, k, d, a, cs, dur })) };
}

// Son maçı, aynı koridordaki önceki maçların ortalamasıyla kıyaslar.
function review(g, again = true) {
  const last = g[0]; if (!last) return null;
  const before = g.slice(1).filter((x) => x.role === last.role).slice(0, 100);
  const base = { id: last.id, win: last.win, champ: last.champ, opp: last.opp, role: last.role, at: last.at, dur: last.dur, k: last.k, d: last.d, a: last.a };
  if (before.length < 10) return { ...base, rows: [] };
  // Bir önceki maçta verilen hedef bu maçta tuttu mu? (aynı koridordaysa)
  const prev = again && g[1]?.role === last.role ? review(g.slice(1), false) : null;
  // Ölüm maç uzadıkça artar; 30 dakikaya oranlanır.
  const f = { deaths: (x) => x.d / x.dur * 1800, cs: (x) => x.cs / (x.dur / 60), kp: (x) => (x.k + x.a) / Math.max(1, x.kills), gold: (x) => x.goldDiff };
  const rows = Object.entries(f).map(([kind, fn]) => {
    const v = before.map(fn); const avg = v.reduce((a, b) => a + b, 0) / v.length; const sd = Math.sqrt(v.reduce((a, b) => a + (b - avg) ** 2, 0) / v.length) || 1;
    const now = fn(last); return { kind, now, avg, z: (kind === 'deaths' ? -1 : 1) * (now - avg) / sd };
  }).filter((r) => r.kind !== 'gold' || last.opp);
  const worst = rows.slice().sort((a, b) => a.z - b.z)[0];
  const goal = prev?.focus && prev.rows.find((r) => r.kind === prev.focus); const now = goal && rows.find((r) => r.kind === goal.kind);
  const kept = now ? { kind: goal.kind, target: goal.avg, now: now.now, done: goal.kind === 'deaths' ? now.now <= Math.max(1, Math.round(goal.avg)) : now.now >= goal.avg } : null;
  return { ...base, n: before.length, rows, kept, focus: worst && worst.z <= -0.5 ? worst.kind : null };
}

// Kendi maçlarında kazanma oranını gerçekten ayıran şeyler. Fark küçükse ya da maç azsa söylenmez.
function notes(l) {
  const out = []; const MIN = Math.max(4, Math.round(l.length * 0.05));
  const split = (kind, f, cuts) => {
    let best = null;
    for (const c of cuts) {
      const lo = l.filter((x) => f(x) <= c); const hi = l.filter((x) => f(x) > c);
      if (lo.length < MIN || hi.length < MIN) continue;
      const a = stats(lo).wr; const b = stats(hi).wr; const gap = Math.abs(a - b);
      if (gap >= 0.25 && (!best || gap > best.gap)) best = { kind, cut: c, lo: a, hi: b, nLo: lo.length, nHi: hi.length, gap };
    }
    if (best) out.push(best);
  };
  split('deaths', (x) => x.d, [4, 5, 6, 7, 8]);
  split('length', (x) => x.dur / 60, [25, 30, 35]);
  split('gold', (x) => x.goldDiff, [0]);
  split('kp', (x) => ((x.k + x.a) / Math.max(1, x.kills)) * 100, [40, 50, 60]);
  const bad = [...group(l.filter((x) => x.opp), (x) => x.opp)].map(([opp, g]) => ({ kind: 'opp', opp, ...stats(g) })).filter((x) => x.n >= Math.max(2, Math.min(8, Math.round(l.length / 50))) && x.wr <= (l.length > 100 ? 0.42 : 0.34)).sort((a, b) => (b.n - b.w) - (a.n - a.w))[0];
  out.sort((a, b) => b.gap - a.gap);
  return [...out.slice(0, 3), ...(bad ? [{ kind: 'opp', opp: bad.opp, n: bad.n, w: bad.w }] : [])];
}

module.exports = { Profile, teamRoles, toRecord, summarize, stats, notes, review };
