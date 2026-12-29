// Riot Data Dragon: güncel yama numarası, Türkçe adlar, simgeler, eşya özellikleri.
const BASE = 'https://ddragon.leagueoflegends.com';
const getJson = async (u) => {
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Data Dragon HTTP ${r.status}`);
  return r.json();
};
const SHARDS = {
  5008: 'Uyarlanabilir Güç', 5005: 'Saldırı Hızı', 5007: 'Yetenek Hızı', 5010: 'Hareket Hızı',
  5001: 'Seviyeyle Artan Can', 5011: 'Can', 5013: 'Sıkılık ve Yavaşlatma Direnci',
};

async function loadStatic(cache) {
  const patch = await cache.get('versions', 30 * 60e3, async () => (await getJson(`${BASE}/api/versions.json`))[0]);
  const raw = await cache.get(`static|${patch}`, 30 * 86400e3, async () => {
    const d = (l, f) => getJson(`${BASE}/cdn/${patch}/data/${l}/${f}.json`);
    const [cTr, cEn, iTr, iEn, runes, spells] = await Promise.all([
      d('tr_TR', 'champion'), d('en_US', 'champion'), d('tr_TR', 'item'), d('en_US', 'item'), d('tr_TR', 'runesReforged'), d('tr_TR', 'summoner')]);
    return { cTr, cEn, iTr, iEn, runes, spells };
  });
  const champs = {}; const byEn = {}; const byKey = {};
  for (const c of Object.values(raw.cEn.data)) {
    const o = { id: +c.key, key: c.id, en: c.name, name: raw.cTr.data[c.id]?.name || c.name, tags: c.tags, info: c.info, base: c.stats, icon: `${BASE}/cdn/${patch}/img/champion/${c.image.full}` };
    champs[o.id] = o; byEn[c.name] = o; byKey[c.id.toLowerCase()] = o;
  }
  const items = {};
  for (const [id, i] of Object.entries(raw.iEn.data)) {
    items[id] = {
      id: +id, name: raw.iTr.data[id]?.name || i.name, en: i.name, desc: i.description, stats: i.stats || {}, tags: i.tags || [],
      gold: i.gold.total, from: i.from || [], into: i.into || [], icon: `${BASE}/cdn/${patch}/img/item/${i.image.full}`,
    };
  }
  const perks = {};
  for (const s of raw.runes) {
    perks[s.id] = { id: s.id, name: s.name, icon: `${BASE}/cdn/img/${s.icon}` };
    s.slots.forEach((slot, n) => slot.runes.forEach((r) => { perks[r.id] = { id: r.id, name: r.name, icon: `${BASE}/cdn/img/${r.icon}`, style: s.id, slot: n }; }));
  }
  for (const [id, name] of Object.entries(SHARDS)) perks[id] = { id: +id, name, icon: null };
  const spells = {};
  for (const s of Object.values(raw.spells.data)) spells[s.key] = { id: +s.key, name: s.name, icon: `${BASE}/cdn/${patch}/img/spell/${s.image.full}` };
  return { patch, champs, byEn, byKey, items, perks, spells };
}
module.exports = { loadStatic };
