// Rün sayfasını istemciye yazar. Yalnızca adı PREFIX ile başlayan kendi sayfasını değiştirir.
const PREFIX = 'Asistan:';

async function applyRunes(lcu, runes, label) {
  const body = { name: `${PREFIX} ${label}`.slice(0, 40), primaryStyleId: runes.primary, subStyleId: runes.secondary, selectedPerkIds: runes.perks, current: true };
  const pages = await lcu.get('/lol-perks/v1/pages');
  const own = pages.find((p) => p.name?.startsWith(PREFIX) && p.isEditable !== false && !p.isTemporary);
  let id;
  if (own) {
    await lcu.call('PUT', `/lol-perks/v1/pages/${own.id}`, body);
    id = own.id;
  } else {
    const inv = await lcu.get('/lol-perks/v1/inventory');
    if (!inv.canAddCustomPage) throw new Error('Boş rün sayfan yok. İstemcide bir sayfayı sil, sonra yeniden dene.');
    id = (await lcu.call('POST', '/lol-perks/v1/pages', body)).id;
  }
  await lcu.call('PUT', '/lol-perks/v1/currentpage', id);
  const now = await lcu.get(`/lol-perks/v1/pages/${id}`);
  const same = [...(now?.selectedPerkIds || [])].sort().join() === [...runes.perks].sort().join();
  if (!same || now.isValid === false) throw new Error('İstemci rün sayfasını kabul etmedi.');
  return id;
}
module.exports = { applyRunes, PREFIX };
