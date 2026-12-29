// Sihirdar büyüleri ve mağazadaki eşya seti. Kullanıcının kendi setleri korunur.
const { PREFIX } = require('./runes');
const FLASH = 4;

function orderSpells(ids, flashOnD = true) {
  if (!ids.includes(FLASH)) return ids.slice(0, 2);
  const other = ids.find((x) => x !== FLASH);
  return flashOnD ? [FLASH, other] : [other, FLASH];
}
async function applySpells(lcu, ids, flashOnD) {
  if (ids?.length !== 2) return;
  const [spell1Id, spell2Id] = orderSpells(ids, flashOnD);
  await lcu.call('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id, spell2Id });
}

function itemSet(champId, title, rec, pick) {
  const block = (type, ids) => ({ type, items: ids.filter(Boolean).map((id) => ({ id: String(id), count: 1 })) });
  // Seçilen build mağazada en üstte durur.
  const list = (rec.options || []).slice().sort((a, b) => (b.id === pick) - (a.id === pick));
  return {
    uid: `lol-asistan-${champId}`, title: `${PREFIX} ${title}`.slice(0, 60), associatedChampions: [champId], associatedMaps: [11],
    map: 'any', mode: 'any', type: 'custom', startedFrom: 'blank', sortrank: 0, preferredItemSlots: [],
    blocks: [
      ...(list.length ? [block('Başlangıç', list[0].build.starter)] : []),
      ...list.map((o) => block(o.name, [o.build.boots, ...o.build.core, ...o.build.late])),
    ].filter((b) => b.items.length),
  };
}
async function applyItems(lcu, champId, title, rec, pick) {
  if (!rec.options?.length) return;
  const { summonerId } = await lcu.get('/lol-summoner/v1/current-summoner');
  const path = `/lol-item-sets/v1/item-sets/${summonerId}/sets`;
  const cur = await lcu.get(path);
  const others = (cur.itemSets || []).filter((s) => !s.title?.startsWith(PREFIX));
  await lcu.call('PUT', path, { ...cur, itemSets: [...others, itemSet(champId, title, rec, pick)] });
}
module.exports = { applySpells, applyItems, itemSet, orderSpells };
