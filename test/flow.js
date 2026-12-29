// Uçtan uca akış: sahte istemciyle şampiyon seçimi (electron test/flow.js <geçici klasör>). Gerçek istemciye dokunmaz.
const { app } = require('electron'); const path = require('path'); const L = require('../src/lcu'); const { Lcu } = L;
app.setPath('userData', path.join(process.argv[2], 'profil-akis'));
for (const f of ['ayarlar.json', 'profil']) require('fs').rmSync(path.join(process.argv[2], 'profil-akis', f), { recursive: true, force: true }); // her deneme varsayılan ayarlarla başlar
const log = []; const pages = [{ id: 1, name: 'Benim', selectedPerkIds: [1], isEditable: true }];
const S = { localPlayerCellId: 0, myTeam: [{ cellId: 0, championId: 0, championPickIntent: 51, assignedPosition: 'bottom' }], theirTeam: [], bans: { myTeamBans: [], theirTeamBans: [] }, actions: [[{ type: 'pick', actorCellId: 0, completed: false }]] };
let sets = { itemSets: [{ title: 'Benim setim' }] };
const pl = (n, team, position, key, level, items) => ({ riotId: n, team, position, rawChampionName: `game_character_displayname_${key}`, level, items: items.map((itemID, slot) => ({ itemID, slot, count: 1 })), scores: { kills: 2, deaths: 1, assists: 0, creepScore: 50 } });
L.live = async (p) => ({ gamestats: { mapNumber: 11 }, activeplayername: 'ben#1', activeplayer: { currentGold: 640.5 }, playerlist: [pl('ben#1', 'ORDER', 'BOTTOM', 'Caitlyn', 7, myItems), pl('o#1', 'CHAOS', 'BOTTOM', 'Jinx', 6, foeItems), pl('o#2', 'CHAOS', 'UTILITY', 'Leona', 5, [])] }[p]);
let myItems = [1055, 3340]; let history = [];
const part = (id, team, champ, item, role, st = {}) => ({ participantId: id, teamId: team, championId: champ, spell1Id: 4, spell2Id: role === 'jungle' ? 11 : 14, timeline: {}, stats: { roleBoundItem: item, kills: 4, deaths: 3, assists: 6, totalMinionsKilled: 180, neutralMinionsKilled: 0, goldEarned: 11000, visionScore: 10, win: team === 100, ...st } });
const match = (id) => ({ gameId: id, gameCreation: Date.now() + id, gameDuration: 1800, queueId: 420, mapId: 11, participantIdentities: [{ participantId: 4, player: { puuid: 'u' } }], participants: [100, 200].flatMap((t, n) => [['1221', 86], ['1209', 64], ['1206', 103], ['1207', n ? 222 : 51], ['1208', 89]].map(([q, c], i) => part(n * 5 + i + 1, t, c, +q, i === 1 ? 'jungle' : '', { deaths: id % 5 + 2 }))) });
const foeItems = [1055, 3006]; let phase = 'ChampSelect'; let map = 11;
Lcu.prototype.connect = async function () { this.creds = {}; return true; };
Lcu.prototype.call = async (m, p, b) => {
  if (m !== 'GET') log.push(`${m} ${b.name || p}`);
  if (m === 'POST') { const n = { id: 2, isValid: true, isEditable: true, ...b }; pages.push(n); return n; }
  if (m === 'PATCH') return null;
  if (m === 'PUT' && p.includes('item-sets')) { sets = b; return null; }
  if (m === 'PUT') { const t = pages.find((x) => p.endsWith(`/pages/${x.id}`)); if (t) Object.assign(t, b); return null; }
  if (p.endsWith('current-summoner')) return { summonerId: 5, puuid: 'u', gameName: 'Deneme', tagLine: 'TR1', summonerLevel: 30 };
  if (p.includes('item-sets')) return sets;
  if (p.endsWith('gameflow-phase')) return phase;
  if (p.endsWith('champ-select/v1/session')) return JSON.parse(JSON.stringify(S));
  if (p.endsWith('gameflow/v1/session')) return { map: { id: map }, gameData: { gameId: 777 } };
  if (p.includes('/matches?')) return { games: { games: history } };
  if (p.includes('match-history/v1/games/')) return match(+p.split('/').pop());
  if (p.endsWith('champion-mastery')) return [{ championId: 51, championPoints: 500000 }, { championId: 22, championPoints: 90000 }, { championId: 81, championPoints: 80000 }];
  if (p.endsWith('/pages')) return pages; if (/pages\/\d+$/.test(p)) return pages.find((x) => p.endsWith(`/${x.id}`));
  if (p.endsWith('inventory')) return { canAddCustomPage: true };
  return [];
};
let bad = 0; const ok = (n, v) => { console.log(v ? 'tamam' : 'HATA ', n); if (!v) bad++; };
app.once('browser-window-created', (_e, w) => w.webContents.once('did-finish-load', async () => {
  const text = () => w.webContents.executeJavaScript('document.body.innerText');
  const until = async (f) => { const end = Date.now() + 9000; while (Date.now() < end) { if (await f()) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
  ok('rakip yokken koridorun güçlüleri ve build görünür', await until(async () => { const t = await text(); return t.includes('Bu koridorun en güçlüleri') && t.includes('En çok kullanılan'); }));
  ok('kilitlemeden rün yazılmaz', log.length === 0);
  S.actions.unshift([{ type: 'ban', actorCellId: 0, completed: false }]);
  ok('yasaklama sırasında dünya geneline göre öneri çıkar', await until(async () => { const t = await text(); return t.includes('Yasaklama önerisi') && t.includes('Caitlyn oynayanları'); }));
  await new Promise((r) => setTimeout(r, 500)); ok('yasak önerisi istemciye bir şey yazmaz', log.length === 0);
  S.actions[0][0].completed = true; ok('yasaklar bitince öneri kalkar', await until(async () => !(await text()).includes('Yasaklama önerisi')));
  S.myTeam[0].championId = 51; S.actions[1][0].completed = true;
  ok('kilitlenince rün yazılır', await until(() => log.some((x) => x.startsWith('POST Asistan: Caitlyn'))));
  ok('büyüler ve mağaza seti yazılır, kullanıcının seti kalır', await until(() => log.some((x) => x.startsWith('PATCH')) && sets.itemSets.length === 2 && sets.itemSets[0].title === 'Benim setim' && sets.itemSets[1].blocks.length >= 4 && sets.itemSets[1].blocks[1].type === 'En çok kullanılan' && sets.itemSets[1].blocks.some((b) => b.type === 'En çok hasar')));
  S.theirTeam = [{ championId: 222 }, { championId: 89 }];
  ok('rakip belli olunca counter listesi gelir', await until(async () => (await text()).includes('Jinx için en iyi counterlar')));
  await new Promise((r) => setTimeout(r, 1500));
  const mine = () => pages[1]?.selectedPerkIds.join(); const pop = mine(); const clickMode = (t) => w.webContents.executeJavaScript(`[...document.querySelectorAll('.pickmode button')].find((b) => b.textContent === '${t}').click()`);
  await clickMode('Karşı takıma göre'); ok('karşı takıma göre seçilince rün istemcide değişir ya da aynı olduğu yazılır', await until(async () => mine() !== pop || (await text()).includes('en iyisi en çok kullanılan')));
  await clickMode('En çok kullanılan'); ok('en çok kullanılana geri dönülür', await until(() => mine() === pop));
  ok('tek sayfa kullanılır, kullanıcının sayfası aynı', log.filter((x) => x.startsWith('POST')).length === 1 && pages.length === 2 && pages[0].name === 'Benim');
  const over = require('electron').BrowserWindow.getAllWindows().find((x) => x.getTitle().endsWith('duel'));
  ok('panel seçimde gizli', !over.isVisible());
  phase = 'InProgress'; const oText = () => over.webContents.executeJavaScript('document.body.innerText');
  ok('maçta panel açılır, iki koridoru gösterir', await until(async () => over.isVisible() && (await oText()).includes('2/1/0') && /altın (öndesin|geridesin)|Başa baş/.test(await oText())));
  const build = require('electron').BrowserWindow.getAllWindows().find((x) => x.getTitle().endsWith('build'));
  ok('eşya sırası sol altta açılır, sıradaki eşya ve eksik altın görünür', await until(async () => build.isVisible() && /altın eksik/.test(await build.webContents.executeJavaScript('document.body.innerText'))));
  const bText = () => build.webContents.executeJavaScript('document.body.innerText'); let t0;
  ok('panelde build seçenekleri var', await until(async () => { t0 = await bText(); return t0.includes('En çok kullanılan') && t0.includes('En çok hasar') && t0.includes('Bu maça göre'); }));
  await build.webContents.executeJavaScript("[...document.querySelectorAll('.opt')].find((b) => b.textContent.includes('Bu maça göre')).click()");
  foeItems.push(3075, 3143, 3110); ok('rakip zırh alınca maça göre sıra değişir, nedeni yazar', await until(async () => { const t = await bText(); return /zırh topluyor/.test(t) && t !== t0; }));
  ok('maçta uygulama ekranı canlı sırayı gösterir, rünleri gizler', await until(async () => { const t = await text(); return t.includes('Bu maça göre') && !t.includes('Şimdi uygula') && /Seviye 7, 2 \/ 1 \/ 0/.test(t); }));
  if (process.argv.includes('--resim')) { require('fs').writeFileSync(path.join(process.argv[2], 'macta.png'), (await w.webContents.capturePage()).toPNG()); }
  const writes = log.length; await new Promise((r) => setTimeout(r, 1000)); ok('maç içinde istemciye yazılmaz', log.length === writes);
  phase = 'ChampSelect'; ok('maç bitince panel gizlenir', await until(() => !over.isVisible()));
  map = 12; ok('desteklenmeyen harita belirtilir', await until(async () => (await text()).includes('Bu mod desteklenmiyor')));
  phase = 'None'; ok('maç bitince profile döner', await until(async () => (await text()).includes('Tekli / Çiftli')));
  // İkinci maç: başlangıç eşyası, build kaydı ve maç sonu özeti.
  phase = 'InProgress'; map = 11; myItems = []; ok('maç başında başlangıç eşyası ve nedeni yazar', await until(async () => { const t = await bText(); return t.includes('Başla') && t.includes('Jinx ve benzeri rakiplere karşı'); }));
  ok('başlangıç simgeleri yüklenir', await until(() => build.webContents.executeJavaScript("[...document.querySelectorAll('.detail img')].length > 0 && [...document.querySelectorAll('.detail img')].every((i) => i.complete && i.naturalWidth)"))); await new Promise((r) => setTimeout(r, 200));
  if (process.argv.includes('--resim')) require('fs').writeFileSync(path.join(process.argv[2], 'baslangic.png'), (await build.webContents.capturePage()).toPNG());
  myItems = [3031, 3036, 6676]; const logFile = path.join(process.argv[2], 'profil-akis', 'profil', 'secimler.json');
  ok('oynanan build maç numarasıyla kaydedilir', await until(() => { try { return JSON.parse(require('fs').readFileSync(logFile, 'utf8'))[777].done === 3; } catch { return false; } }));
  history = [777, ...Array.from({ length: 14 }, (_, i) => i + 1)].map((gameId) => ({ gameId, mapId: 11, queueId: 420 })); phase = 'EndOfGame'; const sum = Date.now() + 22000; let shown = false; while (Date.now() < sum && !(shown = (await text()).includes('Kazandın'))) await new Promise((r) => setTimeout(r, 200));
  ok('maç bitince özet kendiliğinden açılır', shown && /"Bu maça göre" (build'iyle oynadın|seçiliydi)/.test(await text()) && (await text()).includes('Hedefini tutturdun'));
  if (process.argv.includes('--resim')) require('fs').writeFileSync(path.join(process.argv[2], 'ozet.png'), (await w.webContents.capturePage()).toPNG());
  await w.webContents.executeJavaScript("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Profilime dön').click()"); ok('özet kapanınca profil gelir', await until(async () => (await text()).includes('Tekli / Çiftli') && !(await text()).includes('Kazandın')));
  console.log('istekler:', log.join(' | ')); app.exit(bad ? 1 : 0);
}));
require('../main.js');
