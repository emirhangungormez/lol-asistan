// İstemciyi izler ve öneri motorunun kullanacağı durumu ("ctx") üretir.
const { live } = require('./lcu');
const LANE = { top: 'top', jungle: 'jungle', middle: 'mid', mid: 'mid', bottom: 'adc', utility: 'support' };
const lane = (s) => LANE[String(s || '').toLowerCase()] || null;

function fromChampSelect(s) {
  const mine = s.myTeam.find((p) => p.cellId === s.localPlayerCellId) || {};
  const acts = (s.actions || []).flat();
  // Seçim işlemi listede yoksa (geçiş anı olabilir) yalnızca son aşamada kilitli say; yoksa rün erken yazılır.
  const own = acts.filter((x) => x.type === 'pick' && x.actorCellId === s.localPlayerCellId);
  const locked = !!mine.championId && (own.length ? own.some((x) => x.completed) : ['FINALIZATION', 'GAME_STARTING'].includes(s.timer?.phase));
  const bans = [...(s.bans?.myTeamBans || []), ...(s.bans?.theirTeamBans || []), ...acts.filter((a) => a.type === 'ban' && a.completed).map((a) => a.championId)];
  const allies = s.myTeam.filter((p) => p.cellId !== s.localPlayerCellId && p.championId > 0).map((p) => p.championId);
  const enemies = s.theirTeam.filter((p) => p.championId > 0).map((p) => ({ id: p.championId, position: lane(p.assignedPosition), threat: 1 }));
  return {
    position: lane(mine.assignedPosition), me: mine.championId || mine.championPickIntent || 0, locked, allies, enemies,
    banning: acts.some((a) => a.type === 'ban' && !a.completed),
    wanted: s.myTeam.filter((p) => p.cellId !== s.localPlayerCellId && p.championPickIntent > 0).map((p) => p.championPickIntent),
    unavailable: [...new Set([...bans, ...allies, ...enemies.map((e) => e.id)])].filter((x) => x > 0),
  };
}

function fromLive(players, activeName, st) {
  const champ = (p) => st.byKey[String(p.rawChampionName || '').replace(/^game_character_displayname_/, '').toLowerCase()] || Object.values(st.champs).find((c) => c.name === p.championName || c.en === p.championName);
  const me = players.find((p) => p.riotId === activeName || p.summonerName === activeName);
  if (!me) return null;
  const threat = (p) => Math.round(Math.min(1.8, Math.max(0.6, 1 + 0.1 * ((p.scores?.kills || 0) - (p.scores?.deaths || 0)))) * 5) / 5;
  const enemies = players.filter((p) => p.team !== me.team).map((p) => ({ id: champ(p)?.id, position: lane(p.position), threat: threat(p) })).filter((e) => e.id);
  // Skor tablosunda (Tab) zaten görünen bilgiler.
  const cards = {};
  for (const p of players) {
    const id = champ(p)?.id; if (!id || (p.team === me.team && p !== me)) continue;
    const items = (p.items || []).slice().sort((a, b) => a.slot - b.slot).filter((i) => st.items?.[i.itemID]?.gold > 0);
    cards[id] = { id, position: lane(p.position), level: p.level || 1, rune: p.runes?.keystone?.id || null, items: items.map((i) => i.itemID), gold: items.reduce((s, i) => s + st.items[i.itemID].gold * (i.count || 1), 0), k: p.scores?.kills || 0, d: p.scores?.deaths || 0, a: p.scores?.assists || 0, cs: p.scores?.creepScore || 0 };
  }
  const allies = players.filter((p) => p.team === me.team && p !== me).map((p) => champ(p)?.id).filter(Boolean);
  return { position: lane(me.position), me: champ(me)?.id || 0, locked: true, allies, enemies, cards, unavailable: [...allies, ...enemies.map((e) => e.id)] };
}

class Tracker {
  constructor(lcu, getStatic) { this.lcu = lcu; this.getStatic = getStatic; this.mastery = []; this.masteryAt = 0; this.pickable = null; this.online = false; }

  // Döner: { connected, phase, map, ctx }
  async poll() {
    let phase;
    try {
      if (!this.lcu.creds && !(await this.lcu.connect())) throw new Error('kapalı');
      phase = await this.lcu.get('/lol-gameflow/v1/gameflow-phase');
    } catch {
      this.lcu.creds = null; this.masteryAt = 0;
      return { connected: false, phase: 'None', ctx: null };
    }
    if (Date.now() - this.masteryAt > 10 * 60e3 || !this.mastery.length) {
      const m = await this.lcu.tryGet('/lol-champion-mastery/v1/local-player/champion-mastery', []);
      if (m?.length) { this.mastery = m; this.masteryAt = Date.now(); }
    }
    let ctx = null; let map = null;
    if (phase === 'ChampSelect') {
      const s = await this.lcu.tryGet('/lol-champ-select/v1/session');
      const g = await this.lcu.tryGet('/lol-gameflow/v1/session');
      map = g?.map?.id ?? g?.gameData?.queue?.mapId ?? null;
      if (!this.pickable?.length) this.pickable = await this.lcu.tryGet('/lol-champ-select/v1/pickable-champion-ids');
      if (s?.myTeam) ctx = fromChampSelect(s);
    } else this.pickable = null;
    if (['InProgress', 'Reconnect'].includes(phase)) {
      try {
        const [stats, players, name, active] = await Promise.all([live('gamestats'), live('playerlist'), live('activeplayername'), live('activeplayer').catch(() => null)]);
        map = stats.mapNumber;
        ctx = fromLive(players, name, this.getStatic());
        if (ctx) ctx.time = stats.gameTime;
        if (ctx) ctx.gold = active ? Math.floor(active.currentGold || 0) : null;
      } catch { /* oyun henüz yükleniyor */ }
    }
    if (ctx) Object.assign(ctx, { mastery: this.mastery, pickable: this.pickable?.length ? this.pickable : null });
    return { connected: true, phase, map, ctx };
  }
}
module.exports = { Tracker, fromChampSelect, fromLive, lane };
