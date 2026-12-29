const { app, BrowserWindow, ipcMain, shell, screen, globalShortcut, safeStorage, Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { Lcu } = require('./src/lcu');
const { Cache } = require('./src/cache');
const { loadStatic } = require('./src/ddragon');
const { Opgg } = require('./src/opgg');
const { Tracker } = require('./src/tracker');
const { slotsFor, recommend } = require('./src/engine');
const { applyRunes } = require('./src/runes');
const { Profile } = require('./src/profile');
const { Importer, KEY, GAP } = require('./src/riot');
const { matchOrder, popularOrder, BootMemory } = require('./src/livebuild');
const { BuildLog } = require('./src/buildlog');
const { pickOf, NAMES } = require('./src/builds');
const { Updater } = require('./src/updater');
const { Presence } = require('./src/presence');
const { applySpells, applyItems } = require('./src/loadout');

let buildLog; let win; let st; let profile; let profileAt = 0; let profileBusy = false;
const panels = {};
let cache; let opgg; let tracker; let settings; let timer;
const lcu = new Lcu();
const ui = { demo: process.argv.includes('--demo'), position: null, opponent: null, preview: null, moving: false, hidden: false };
const state = { connected: false, phase: 'None', ctx: null, rec: null, loading: false, error: null, runeStatus: null, patch: null, updatedAt: null, demo: false, top: [] };
let lastKey = ''; let seq = 0; let applied = {}; let staticAt = 0; let wasActive = false;

const settingsFile = () => path.join(app.getPath('userData'), 'ayarlar.json');
const saveSettings = () => fs.writeFileSync(settingsFile(), JSON.stringify(settings));
const send = (ch, v) => { for (const w of [win, ...Object.values(panels)]) if (w && !w.isDestroyed()) w.webContents.send(ch, v); };
const push = () => send('state', { ...state, settings, position: ui.position, opponentOverride: ui.opponent, preview: ui.preview, moving: ui.moving });

async function refreshStatic() {
  if (st && Date.now() - staticAt < 30 * 60e3) return;
  const next = await loadStatic(cache);
  staticAt = Date.now();
  if (st?.patch === next.patch) return;
  st = next; opgg.patch = st.patch; state.patch = st.patch; lastKey = '';
  sendCatalog();
}
function sendCatalog() {
  if (!st) return;
  const slim = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { name: v.name, icon: v.icon }]));
  const champs = slim(st.champs); for (const [id, c] of Object.entries(st.champs)) champs[id].splash = `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.key}_0.jpg`;
  send('catalog', { champs, items: slim(st.items), perks: slim(st.perks), spells: slim(st.spells) });
}

function demoCtx() {
  const id = (k) => st.byKey[k.toLowerCase()].id;
  const enemies = ['Jinx', 'Leona', 'Zed', 'LeeSin', 'DrMundo'].map((k) => ({ id: id(k), threat: 1 }));
  const allies = ['Thresh', 'Ahri', 'Vi', 'Garen'].map(id);
  const mastery = tracker.mastery.length ? tracker.mastery : ['Caitlyn', 'Ashe', 'Ezreal', 'Jhin'].map((k, i) => ({ championId: id(k), championPoints: 200000 / (i + 1) }));
  const card = (k, level, items, kda, cs) => ({ id: id(k), level, items, gold: items.reduce((s, i) => s + (st.items[i]?.gold || 0), 0), rune: k === 'Jinx' ? 8008 : 8021, k: kda[0], d: kda[1], a: kda[2], cs });
  const cards = { [id('Caitlyn')]: card('Caitlyn', 9, [1055, 3006, 6676, 1038], [3, 1, 2], 84), [id('Jinx')]: card('Jinx', 8, [1055, 3006, 1038, 1018], [1, 2, 3], 79), [id('DrMundo')]: card('DrMundo', 9, [3075, 3047, 1011], [1, 1, 1], 80), [id('Leona')]: card('Leona', 7, [3047, 3076], [0, 2, 4], 10), [id('Zed')]: card('Zed', 9, [6676, 1036], [3, 2, 1], 78), [id('LeeSin')]: card('LeeSin', 8, [3047, 1036], [2, 2, 3], 60) };
  return { position: 'adc', me: id('Caitlyn'), locked: true, allies, enemies, cards, gold: 1350, unavailable: [...allies, ...enemies.map((e) => e.id)], mastery, pickable: null };
}

// Rün, büyü ve mağaza setini istemciye yazar. Her biri ayrı açılıp kapatılabilir.
const activeRunes = () => { const r = state.rec?.runes; return r ? (settings.runeMode === 'counter' && r.counter) || r.popular || r.counter : null; };
async function applyLoadout(manual, only) {
  const { rec, ctx } = state;
  if (!rec?.champ || !ctx) return;
  if (state.demo) { state.runeStatus = { ok: true, text: 'Örnek maç: istemciye yazılmadı' }; return push(); }
  const opp = rec.opponent ? ` vs ${st.champs[rec.opponent].name}` : '';
  const title = `${st.champs[rec.champ].name}${opp}`;
  const b = (x) => (x ? [x.starter, x.boots, x.core, x.late] : null);
  const runes = activeRunes();
  const jobs = [
    ['Rünler', settings.autoRunes, runes && runes.perks, () => applyRunes(lcu, runes, title)],
    ['Büyüler', settings.autoSpells, rec.spells?.length === 2 && rec.spells, () => applySpells(lcu, rec.spells, settings.flashOnD)],
    ['Mağaza seti', settings.autoItems, rec.options?.length > 0 && [settings.buildPick, rec.options.map((o) => b(o.build))], () => applyItems(lcu, rec.champ, title, rec, settings.buildPick)],
  ];
  const done = []; const failed = [];
  for (const [name, on, data, run] of jobs) {
    if (only && name !== only) continue;
    const key = JSON.stringify([rec.champ, data]);
    if (!data || (!manual && (!on || applied[name] === key))) continue;
    applied[name] = key;
    try { await run(); done.push(name); } catch (e) { failed.push(`${name} yazılamadı. ${e.message}`); }
  }
  if (failed.length) state.runeStatus = { ok: false, text: failed.join(' ') };
  else if (done.length) state.runeStatus = { ok: true, text: `İstemciye yazıldı: ${done.join(', ')}` };
  push();
}

// Oyun içi paneller: normal, saydam pencereler. Oyuna kod eklemez, tıklamaları oyuna geçirir.
const PANELS = {
  build: { w: 340, h: 340, at: (d, w, h) => ({ x: d.x + 12, y: d.y + d.height - h - 12 }) },
  duel: { w: 380, h: 96, at: (d, w) => ({ x: Math.round(d.x + (d.width - w) / 2), y: d.y + 4 }) },
};
function createPanel(name) {
  const { w: W, h: H, at } = PANELS[name];
  let pos = settings.panelPos[name];
  // Eşya paneli alttan hizalı; boyu değişince kullanıcının koyduğu yerde kalsın.
  if (pos && name === 'build') pos = { x: pos.x, y: pos.y + (pos.h || 180) - H };
  if (!pos || !screen.getAllDisplays().some(({ bounds: d }) => pos.x >= d.x - W / 2 && pos.x < d.x + d.width - 40 && pos.y >= d.y - 10 && pos.y < d.y + d.height - 40)) pos = at(screen.getPrimaryDisplay().bounds, W, H);
  const area = screen.getDisplayNearestPoint(pos).bounds; pos = { x: pos.x, y: Math.max(name === 'build' ? area.y - H + 60 : area.y, Math.min(pos.y, area.y + area.height - H)) };
  const o = new BrowserWindow({
    ...pos, width: W, height: H, show: false, frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, skipTaskbar: true, focusable: false, hasShadow: false, title: `LoL Asistan paneli ${name}`,
    webPreferences: { preload: path.join(__dirname, 'ui', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  o.on('page-title-updated', (e) => e.preventDefault());
  o.setAlwaysOnTop(true, 'screen-saver');
  o.setIgnoreMouseEvents(true);
  o.webContents.on('will-navigate', (e) => e.preventDefault());
  o.loadFile(path.join(__dirname, 'ui', 'overlay.html'), { hash: name });
  panels[name] = o;
}
// Panelin yalnızca üst şeridi fareyi yakalar, geri kalanı oyuna geçirir. Şeridin yerini panel bildirir.
const zones = {}; const catching = {}; let drag = null;
function watchMouse() {
  if (!Object.values(panels).some((o) => !o.isDestroyed() && o.isVisible())) return;
  const c = screen.getCursorScreenPoint();
  for (const [name, o] of Object.entries(panels)) {
    if (o.isDestroyed() || !o.isVisible()) continue;
    if (drag?.name === name) { o.setPosition(Math.round(c.x - drag.dx), Math.round(c.y - drag.dy)); continue; }
    const z = zones[name]; const [x, y] = o.getPosition();
    const on = !!z && c.x >= x + z.x && c.x < x + z.x + z.w && c.y >= y + z.y && c.y < y + z.y + z.h;
    if (on !== !!catching[name]) { catching[name] = on; o.setIgnoreMouseEvents(!on); }
  }
}
function endDrag() {
  if (!drag) return;
  const [x, y] = panels[drag.name].getPosition(); settings.panelPos[drag.name] = { x, y, h: PANELS[drag.name].h }; drag = null; saveSettings();
}
function setMoving(v) {
  ui.moving = !!v; if (!v) endDrag();
  syncPanels(); push();
}
function syncPanels() {
  for (const [name, o] of Object.entries(panels)) {
    if (o.isDestroyed()) continue;
    const want = settings.panels[name] && (ui.moving || (!ui.hidden && !!state.cards && !state.unsupported));
    if (want && !o.isVisible()) { o.showInactive(); o.setAlwaysOnTop(true, 'screen-saver'); }
    if (!want && o.isVisible()) { if (drag?.name === name) endDrag(); o.hide(); }
  }
}

// Oynanan maç: bitince özeti açılır. Maç kaydı istemciye birkaç saniye sonra düştüğü için bir süre sık bakılır.
let game = null; let ended = null; let gameAsked = 0;
async function followGame(phase, ctx) {
  if (['InProgress', 'Reconnect'].includes(phase)) {
    if (!ctx || state.unsupported || (game && !game.over) || Date.now() - gameAsked < 5000) return;
    gameAsked = Date.now(); const id = (await lcu.tryGet('/lol-gameflow/v1/session'))?.gameData?.gameId;
    if (id) { game = { id }; ended = null; }
  } else if (game && phase !== 'GameStart') { ended = { id: game.id, until: Date.now() + 4 * 60e3 }; game = null; profileAt = Math.min(profileAt, Date.now() - 3 * 60e3); }
}
function showSummary() {
  if (!ended) return;
  if (state.profile?.review?.id === ended.id) { state.summary = ended.id; ended = null; if (settings.summary && !win.isVisible()) win.showInactive(); if (settings.summary) win.moveTop(); } else if (Date.now() > ended.until) ended = null;
}

// Profil: maçta değilken 3 dakikada bir, yeni maç var mı diye bakar.
async function syncProfile(phase) {
  if (profileBusy || !st || !lcu.creds || ['ChampSelect', 'InProgress', 'Reconnect', 'GameStart'].includes(phase) || Date.now() - profileAt < (ended ? 10e3 : 3 * 60e3)) return;
  profileBusy = true; profileAt = Date.now();
  try { state.profile = await profile.sync(lcu, (i) => !!st.items[i]?.tags.includes('Boots')); state.profileError = null; } catch (e) { state.profileError = e.message; profileAt = Date.now() - 2.5 * 60e3; } finally { profileBusy = false; }
  showSummary(); push();
}

// Eski maçları indirme. Anahtar Windows'un şifrelemesiyle saklanır, iş bitince ya da geçersizse silinir.
const keyFile = () => path.join(app.getPath('userData'), 'riot-anahtar');
const dropKey = () => fs.rmSync(keyFile(), { force: true });
let importer = null; let resumed = false;
async function startImport(key) {
  if (importer) return;
  const setImp = (v) => { state.importing = v; push(); };
  if (!KEY.test(key)) return setImp({ error: 'Bu bir Riot anahtarına benzemiyor. RGAPI- ile başlayan metnin tamamını yapıştır.' });
  if (!profile.key || !state.profile || !lcu.creds) return setImp({ error: 'Önce LoL istemcisini açıp profilin görünmesini bekle.' });
  if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(keyFile(), safeStorage.encryptString(key));
  importer = new Importer(); const mineKey = profile.key; let last = 0;
  try {
    const region = (await lcu.tryGet('/riotclient/region-locale'))?.region;
    const r = await importer.run({
      key, name: state.profile.name, tag: state.profile.tag, region, known: (id) => profile.has(id),
      save: (recs) => { if (profile.key !== mineKey) { importer.stop(); return; } profile.add(recs); state.profile = profile.view(); },
      progress: (p) => { state.importing = { ...p, minutes: Math.ceil(((p.total - p.done) * GAP) / 60e3) }; if (Date.now() - last > 900) { last = Date.now(); push(); } },
    });
    dropKey(); setImp({ finished: true, added: r.added });
  } catch (e) {
    if (e.badKey || e.stopped) dropKey();
    setImp(e.stopped ? { stopped: true } : { error: e.message });
  } finally { importer = null; }
}
function resumeImport() {
  if (resumed || importer || !state.profile || !lcu.creds) return;
  resumed = true;
  try { startImport(safeStorage.decryptString(fs.readFileSync(keyFile()))); } catch { /* yarım kalan indirme yok */ }
}

// Oyunla birlikte açılma: bilgisayar açılınca arka planda bekler, istemci açılınca pencere gelir.
const HIDDEN = '--arka'; const presence = new Presence(); let tray = null; let quitting = false; let autoShown = false;
function showWindow() { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
// Görev çubuğu simgesi: mavi ve kırmızı yarım, uygulamadaki iki taraf gibi.
function trayIcon() {
  const n = 32; const b = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const a = Math.max(0, Math.min(1, 15 - Math.hypot(x - 15.5, y - 15.5))); const gap = Math.abs(x + (y - 15.5) * 0.35 - 15.5) < 1.6; const c = x + (y - 15.5) * 0.35 < 15.5 ? [245, 199, 130] : [122, 138, 255];
    const v = gap ? 0 : a; b.set([c[0] * v, c[1] * v, c[2] * v, 255 * v].map(Math.round), (y * n + x) * 4);
  }
  return nativeImage.createFromBitmap(b, { width: n, height: n });
}
function syncAutoStart() {
  // Klasör taşındıysa kayıt her açılışta yeni yere göre tazelenir.
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: settings.autoStart, args: [HIDDEN] });
  if (settings.autoStart && !tray) {
    tray = new Tray(trayIcon()); tray.setToolTip('LoL Asistan'); tray.on('click', showWindow);
    tray.setContextMenu(Menu.buildFromTemplate([{ label: 'Aç', click: showWindow }, { label: 'Çıkış', click: () => { quitting = true; app.quit(); } }]));
  } else if (!settings.autoStart && tray) { tray.destroy(); tray = null; }
}
function followClient(connected) {
  const e = presence.step(connected);
  if (!settings.autoStart || !e || win.isDestroyed()) return;
  if (e === 'open' && !win.isVisible()) { win.showInactive(); win.moveTop(); autoShown = true; }
  if (e === 'close' && autoShown && !ui.demo && !win.isFocused()) { win.hide(); autoShown = false; }
}

// Güncelleme: pencere gizliyken kendiliğinden kurulur, açıkken üstte "Güncelle" düğmesi çıkar.
let updater = null;
function setupUpdates() {
  if (!app.isPackaged || process.argv.includes('--demo')) return;
  updater = new Updater(require('electron-updater').autoUpdater, (version) => { state.update = version; push(); });
}
function installUpdate() {
  if (importer || !updater?.can(state.phase)) return;
  settings.reopenHidden = !win.isVisible(); saveSettings(); quitting = true;
  updater.install(state.phase);
}

const bootMemory = new BootMemory();
async function tick() {
  clearTimeout(timer);
  let delay = 2500;
  try {
    await refreshStatic();
    const p = await tracker.poll();
    followClient(p.connected);
    let ctx = p.ctx;
    state.demo = ui.demo && !ctx;
    if (ctx) ui.demo = false;
    if (state.demo) ctx = demoCtx();
    if (p.phase === 'ChampSelect') delay = 1000; else if (ctx && !state.demo) delay = 1000;
    const active = !!ctx;
    if (!active || (wasActive && p.phase === 'ChampSelect' && state.phase !== 'ChampSelect')) {
      Object.assign(ui, { position: null, opponent: null, preview: null }); applied = {}; state.runeStatus = null; if (!active && wasActive) profileAt = Math.min(profileAt, Date.now() - 2.5 * 60e3);
      if (!active) { state.rec = null; lastKey = ''; seq++; state.loading = false; }
    }
    if (active && !wasActive && p.phase === 'ChampSelect' && win) { win.showInactive(); win.moveTop(); }
    wasActive = active;
    Object.assign(state, { connected: p.connected, phase: p.phase, top: tracker.mastery.slice().sort((a, b) => b.championPoints - a.championPoints).slice(0, 5).map((m) => ({ id: m.championId, points: m.championPoints })), error: null });
    state.unsupported = !!ctx && !state.demo && p.map != null && p.map !== 11;

    if (ctx && !state.unsupported) {
      if (ctx.locked) ui.preview = null;
      if (ui.opponent && !ctx.enemies.some((e) => e.id === ui.opponent)) ui.opponent = null;
      const eff = { ...ctx, position: ui.position || ctx.position, opponent: ui.opponent, me: ui.preview || ctx.me };
      state.ctx = { me: ctx.me, locked: ctx.locked, enemies: ctx.enemies, allies: ctx.allies, position: ctx.position, banning: !!ctx.banning };
      const key = JSON.stringify([eff.position, eff.me, eff.locked, eff.opponent, eff.enemies, eff.unavailable, eff.banning, eff.wanted, eff.mastery.length, st.patch]);
      if (key !== lastKey) { lastKey = key; compute(eff, p.phase); }
      state.gold = ctx.gold ?? null;
      state.cards = ctx.cards ? bootMemory.apply(ctx.cards, st.items, ctx.me, state.gold || 0, ctx.time || 0) : null;
    } else { state.ctx = null; state.cards = null; }
    if (ctx) state.summary = null;
    if (!state.demo) await followGame(p.phase, ctx);
    updateOrder();
    syncProfile(p.phase);
    resumeImport();
    state.fullscreen = p.connected && (settings.panels.build || settings.panels.duel) && lcu.exclusiveFullscreen();
    if (p.phase !== 'InProgress' && p.phase !== 'Reconnect') ui.hidden = false;
    syncPanels();
    updater?.check(); if (settings.autoStart && !win.isVisible()) installUpdate();
  } catch (e) { state.error = st ? e.message : `Oyun verisi indirilemedi, yeniden deneniyor. (${e.message})`; }
  push();
  timer = setTimeout(tick, delay);
}

function updateOrder() {
  const mine = state.cards?.[state.ctx?.me];
  const rec = state.rec;
  if (!mine || rec?.champ !== state.ctx.me) { state.order = null; return; }
  // Hangi ayakkabı olduğu bilinmiyorsa önerileni alınmış say.
  const have = (b) => (mine.boots === -1 && b?.boots ? [...mine.items, b.boots] : mine.items);
  const slots = slotsFor(rec.position);
  const foes = state.ctx.enemies.map((e) => state.cards[e.id]).filter(Boolean).map((c) => ({ name: st.champs[c.id].name, items: c.items }));
  const list = (rec.options || []).map(({ build, ...o }) => ({ ...o, ...(o.id === 'match' ? matchOrder(build, rec.team, foes, have(build), state.gold, st.items, slots) : popularOrder(build, have(build), state.gold, st.items)) }));
  state.order = list.length ? { list, pick: pickOf(list, settings.buildPick).id, starter: rec.starter || null } : null;
  if (game && state.order && !state.demo) { const o = rec.options.find((x) => x.id === state.order.pick); buildLog.note(game.id, o.id, o.build, mine.items, st.items); }
}

async function compute(eff, phase) {
  const my = ++seq;
  state.loading = true; push();
  try {
    const rec = await recommend(eff, { st, opgg });
    if (my !== seq) return;
    state.rec = rec; updateOrder(); state.updatedAt = Date.now(); state.recError = rec.errors[0] || null;
    if (rec.errors.length) setTimeout(() => { if (my === seq) lastKey = ''; }, 8000);
    // Rün yalnızca şampiyon kilitlendikten sonra yazılır; rakip belli oldukça güncellenir.
    if (eff.locked && (phase === 'ChampSelect' || state.demo)) await applyLoadout(false);
    // Benzer rakiplerin dünya verisi gelince başlangıç eşyası kesinleşir, mağaza seti de tazelenir.
    rec.widen?.().then(() => { if (my !== seq) return; updateOrder(); push(); if (eff.locked && state.phase === 'ChampSelect') return applyLoadout(false); }).catch(() => {});
  } catch (e) {
    if (my !== seq) return;
    state.recError = `Öneriler alınamadı, yeniden deneniyor. (${e.message})`;
    setTimeout(() => { if (my === seq) lastKey = ''; }, 5000);
  } finally { if (my === seq) { state.loading = false; push(); } }
}

const LANES = ['top', 'jungle', 'mid', 'adc', 'support'];
const actions = {
  ready() { sendCatalog(); push(); },
  position(v) { ui.position = LANES.includes(v) && v !== ui.position ? v : null; ui.opponent = null; tick(); },
  opponent(v) { ui.opponent = Number(v) === ui.opponent ? null : Number(v); tick(); },
  preview(v) { ui.preview = Number(v) === ui.preview ? null : Number(v); tick(); },
  async runes() { await applyLoadout(true); },
  async buildPick(v) {
    if (!Object.hasOwn(NAMES, v)) return;
    settings.buildPick = v; saveSettings(); updateOrder(); push();
    if (settings.autoItems && state.ctx?.locked && !ui.preview && state.phase === 'ChampSelect') await applyLoadout(true, 'Mağaza seti');
  },
  async runeMode(v) {
    if (!['popular', 'counter'].includes(v)) return;
    settings.runeMode = v; saveSettings(); push();
    if (state.ctx?.locked && !ui.preview && state.phase === 'ChampSelect') await applyLoadout(true, 'Rünler');
  },
  auto(v) {
    if (!['autoRunes', 'autoSpells', 'autoItems', 'flashOnD'].includes(v?.name)) return;
    settings[v.name] = !!v.on; saveSettings();
    if (v.on && state.ctx?.locked && state.phase === 'ChampSelect') applyLoadout(false);
    push();
  },
  panel(v) { if (!Object.hasOwn(PANELS, v?.name)) return; settings.panels[v.name] = !!v.on; saveSettings(); syncPanels(); push(); },
  moving(v) { setMoving(v); },
  collapse(v) { if (!Object.hasOwn(PANELS, v)) return; settings.collapsed[v] = !settings.collapsed[v]; saveSettings(); push(); },
  zone(v) { if (Object.hasOwn(PANELS, v?.name) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k]))) zones[v.name] = v; },
  dragStart(v) { if (!Object.hasOwn(PANELS, v)) return; const c = screen.getCursorScreenPoint(); const [x, y] = panels[v].getPosition(); drag = { name: v, dx: c.x - x, dy: c.y - y }; },
  dragEnd() { endDrag(); },
  onTop(v) { settings.onTop = !!v; saveSettings(); win.setAlwaysOnTop(settings.onTop); push(); },
  autoStart(v) { settings.autoStart = !!v; saveSettings(); syncAutoStart(); push(); },
  importGames(v) { startImport(String(v || '').trim()); },
  stopImport() { importer?.stop(); },
  update() { installUpdate(); },
  closeSummary() { state.summary = null; push(); },
  summary(v) { settings.summary = !!v; saveSettings(); push(); },
  riot() { shell.openExternal('https://developer.riotgames.com/'); },
  demo(v) { ui.demo = !!v; tick(); },
  refresh() { cache.clear(); staticAt = 0; profileAt = 0; lastKey = ''; tick(); },
  opgg() { shell.openExternal('https://www.op.gg/'); },
};

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => { if (win && !argv.includes(HIDDEN)) showWindow(); });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    settings = { runeMode: 'popular', buildPick: 'popular', autoRunes: true, autoSpells: true, autoItems: true, flashOnD: true, panels: { build: true, duel: true }, panelPos: {}, collapsed: {}, onTop: false, autoStart: false, summary: true };
    try { Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))); } catch { /* ilk açılış */ }
    cache = new Cache(path.join(app.getPath('userData'), 'veri'));
    opgg = new Opgg(cache); tracker = new Tracker(lcu, () => st); buildLog = new BuildLog(path.join(app.getPath('userData'), 'profil')); profile = new Profile(path.join(app.getPath('userData'), 'profil'), buildLog);
    const hidden = settings.autoStart && (process.argv.includes(HIDDEN) || settings.reopenHidden);
    if (settings.reopenHidden) { delete settings.reopenHidden; saveSettings(); }
    state.version = app.getVersion();
    win = new BrowserWindow({
      show: !hidden,
      width: 1020, height: 900, minWidth: 400, minHeight: 520, backgroundColor: '#0c1920', title: 'LoL Asistan', titleBarStyle: 'hidden', titleBarOverlay: { color: '#0c1920', symbolColor: '#9fb3ba', height: 44 }, autoHideMenuBar: true, alwaysOnTop: settings.onTop,
      webPreferences: { preload: path.join(__dirname, 'ui', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e) => e.preventDefault());
    ipcMain.handle('action', (_e, name, v) => (Object.hasOwn(actions, name) ? actions[name](v) : undefined));
    win.loadFile(path.join(__dirname, 'ui', 'index.html'));
    // Oyunla açılma açıksa kapat düğmesi arka plana alır; tamamen çıkmak simgenin menüsünde.
    win.on('close', (e) => { if (settings.autoStart && !quitting) { e.preventDefault(); autoShown = false; win.hide(); } });
    win.on('session-end', () => { quitting = true; });
    win.on('closed', () => { for (const o of Object.values(panels)) if (!o.isDestroyed()) o.destroy(); });
    Object.keys(PANELS).forEach(createPanel);
    const mouse = setInterval(watchMouse, 30); app.on('will-quit', () => clearInterval(mouse));
    globalShortcut.register('Control+Shift+O', () => setMoving(!ui.moving));
    globalShortcut.register('Control+Shift+H', () => {
      // Kapatılmış panel varken gizliden dönüş hepsini geri getirir; hepsi kapalıysa da açar.
      const names = Object.keys(PANELS); const none = !names.some((n) => settings.panels[n]);
      if (ui.hidden || none) { ui.hidden = false; for (const n of names) settings.panels[n] = true; saveSettings(); } else ui.hidden = true;
      syncPanels(); push();
    });
    app.on('will-quit', () => globalShortcut.unregisterAll());
    syncAutoStart(); setupUpdates();
    tick();
  });
}
