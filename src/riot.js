// Riot'un resmi API'sinden eski maçları bir kez indirir. İstekler yalnızca *.api.riotgames.com adresine gider.
const QUEUES = [420, 440, 400, 430, 490, 480];
const POS = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' };
const GAP = 1250; // ücretsiz anahtar: 2 dakikada 100 istek
const KEY = /^RGAPI-[0-9a-f-]{36}$/i;

function routing(region) {
  const r = String(region || '').toUpperCase().replace(/\d+$/, '');
  if (['NA', 'BR', 'LA', 'LAN', 'LAS'].includes(r)) return { match: 'americas', account: 'americas' };
  if (['KR', 'JP'].includes(r)) return { match: 'asia', account: 'asia' };
  if (['OC', 'OCE', 'PH', 'SG', 'TH', 'TW', 'VN'].includes(r)) return { match: 'sea', account: 'asia' };
  return { match: 'europe', account: 'europe' };
}

function fromMatch(m, puuid) {
  const g = m.info; const me = g?.participants?.find((p) => p.puuid === puuid);
  if (!me || g.participants.length !== 10) return null;
  const mine = g.participants.filter((p) => p.teamId === me.teamId);
  const opp = me.teamPosition ? g.participants.find((p) => p.teamId !== me.teamId && p.teamPosition === me.teamPosition) : null;
  return {
    id: g.gameId, at: g.gameCreation, dur: g.gameDuration, queue: g.queueId, win: !!me.win, champ: me.championId, role: POS[me.teamPosition] || null, opp: opp?.championId || 0,
    k: me.kills, d: me.deaths, a: me.assists, cs: me.totalMinionsKilled + me.neutralMinionsKilled, gold: me.goldEarned, goldDiff: opp ? me.goldEarned - opp.goldEarned : 0,
    kills: mine.reduce((n, p) => n + p.kills, 0), vision: me.visionScore, remake: g.gameDuration < 300 || !!me.gameEndedInEarlySurrender,
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Importer {
  constructor({ fetchFn = fetch, gap = GAP } = {}) { this.fetch = fetchFn; this.gap = gap; this.nextAt = 0; this.stopped = false; }
  stop() { this.stopped = true; }

  async request(host, path, key) {
    for (let attempt = 0; ; attempt++) {
      if (this.stopped) throw Object.assign(new Error('durduruldu'), { stopped: true });
      const wait = this.nextAt - Date.now(); if (wait > 0) await sleep(wait);
      this.nextAt = Date.now() + this.gap;
      let res;
      try { res = await this.fetch(`https://${host}.api.riotgames.com${path}`, { headers: { 'X-Riot-Token': key }, signal: AbortSignal.timeout(20000) }); } catch (e) {
        if (attempt >= 4) throw new Error('Riot sunucusuna ulaşılamadı. İnternetini kontrol edip yeniden başlat.');
        await sleep(this.gap * 2 ** attempt); continue;
      }
      if (res.ok) return res.json();
      if (res.status === 401 || res.status === 403) throw Object.assign(new Error('Anahtar geçersiz ya da süresi dolmuş. Riot sayfasından yenisini alıp yapıştır.'), { badKey: true });
      if (res.status === 404) return null;
      if (res.status === 429) { this.nextAt = Date.now() + (Number(res.headers.get('retry-after')) || 10) * 1000 + 250; attempt = Math.min(attempt, 2); continue; }
      if (attempt >= 4) throw new Error(`Riot sunucusu yanıt vermedi (${res.status}). Biraz sonra yeniden başlat.`);
      await sleep(this.gap * 2 ** attempt);
    }
  }

  // known(id): zaten kayıtlı mı · save(kayıtlar): ara kayıt · progress({ phase, done, total })
  async run({ key, name, tag, region, known, save, progress }) {
    const at = routing(region);
    progress({ phase: 'list', done: 0, total: 0 });
    const acc = await this.request(at.account, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, key);
    if (!acc?.puuid) throw new Error('Riot bu hesabı bulamadı.');
    const ids = [];
    for (const q of QUEUES) {
      for (let start = 0; ; start += 100) {
        const page = (await this.request(at.match, `/lol/match/v5/matches/by-puuid/${acc.puuid}/ids?queue=${q}&start=${start}&count=100`, key)) || [];
        ids.push(...page.filter((id) => !known(Number(id.split('_')[1]))));
        progress({ phase: 'list', done: 0, total: ids.length });
        if (page.length < 100) break;
      }
    }
    let done = 0; let added = 0; let batch = [];
    const flush = () => { if (batch.length) { save(batch); added += batch.length; batch = []; } };
    try {
      for (const id of ids) {
        const m = await this.request(at.match, `/lol/match/v5/matches/${id}`, key);
        const r = m && fromMatch(m, acc.puuid); if (r) batch.push(r);
        done++; if (batch.length >= 20) flush();
        progress({ phase: 'games', done, total: ids.length });
      }
    } finally { flush(); }
    return { added, total: ids.length };
  }
}
module.exports = { Importer, fromMatch, routing, KEY, GAP };
