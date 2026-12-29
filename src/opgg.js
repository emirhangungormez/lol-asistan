// OP.GG'nin geliştiricilere açık MCP servisi: https://mcp-api.op.gg/mcp
const URL_ = 'https://mcp-api.op.gg/mcp';
const TTL = 6 * 3600e3;

// "class A: x,y\n\nA(1,[B("s",None)])" biçimini düz nesneye çevirir.
function parseCompact(text) {
  const classes = {};
  for (const m of text.matchAll(/^class (\w+): ?(.*)$/gm)) classes[m[1]] = m[2].split(',').map((s) => s.trim()).filter(Boolean);
  const start = text.search(/^\w+\(/m);
  if (start < 0) throw new Error('OP.GG yanıtı okunamadı');
  let i = start;
  const ws = () => { while (/\s/.test(text[i] || '')) i++; };
  const list = (end) => {
    const out = [];
    for (;;) {
      ws();
      if (text[i] === end) { i++; return out; }
      out.push(value());
      ws();
      if (text[i] === ',') i++;
      else if (text[i] !== end) throw new Error('OP.GG yanıtı okunamadı');
    }
  };
  function value() {
    ws();
    if (text[i] === '[') { i++; return list(']'); }
    if (text[i] === '"') {
      const m = /"(?:[^"\\]|\\.)*"/y; m.lastIndex = i;
      const s = m.exec(text); if (!s) throw new Error('OP.GG yanıtı okunamadı');
      i += s[0].length; return JSON.parse(s[0]);
    }
    const m = /[\w.+-]+/y; m.lastIndex = i;
    const tok = m.exec(text)?.[0]; if (!tok) throw new Error('OP.GG yanıtı okunamadı');
    i += tok.length;
    if (text[i] === '(' && classes[tok]) {
      i++;
      const args = list(')');
      return Object.fromEntries(classes[tok].map((k, n) => [k, args[n] ?? null]));
    }
    if (/^(None|null)$/.test(tok)) return null;
    if (/^true$/i.test(tok)) return true;
    if (/^false$/i.test(tok)) return false;
    return Number(tok);
  }
  return value();
}

// Aynı anda en çok 4 istek.
let active = 0; const queue = [];
async function limited(fn) {
  if (active >= 4) await new Promise((r) => queue.push(r));
  active++;
  try { return await fn(); } finally { active--; queue.shift()?.(); }
}

async function call(name, args) {
  return limited(async () => {
    const res = await fetch(URL_, {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    });
    if (!res.ok) throw new Error(`OP.GG HTTP ${res.status}`);
    let s = await res.text();
    if (!s.trimStart().startsWith('{')) s = s.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)).join('');
    const j = JSON.parse(s);
    const text = j.result?.content?.[0]?.text;
    if (j.error || j.result?.isError || !text) {
      const e = new Error(`OP.GG: ${j.error?.message || text || 'boş yanıt'}`);
      e.permanent = /invalid/i.test(e.message);
      throw e;
    }
    return text.trimStart().startsWith('{') ? JSON.parse(text) : parseCompact(text);
  });
}

const opName = (en) => en.split('&')[0].trim().toUpperCase().replace(/['.’]/g, '').replace(/[\s-]+/g, '_');

const ITEMS = '{ids[],play,win,pick_rate}';
const RUNES = '{id,primary_page_id,primary_rune_ids[],secondary_page_id,secondary_rune_ids[],stat_mod_ids[],play,win,pick_rate}';

class Opgg {
  constructor(cache) { this.cache = cache; this.patch = ''; }

  meta() {
    const pos = ['top', 'jungle', 'mid', 'adc', 'support'];
    return this.cache.get(`${this.patch}|meta3`, TTL, async () => {
      const r = await call('lol_list_lane_meta_champions', {
        position: 'all',
        desired_output_fields: pos.map((p) => `data.positions.${p}[].{champion,play,win,win_rate,pick_rate,ban_rate,role_rate,tier,rank}`),
      });
      if (!r.data?.positions?.top?.length) throw new Error('OP.GG: meta listesi boş');
      // Hazır oranlar tam sayıya yuvarlanmış geliyor; sayılardan yeniden hesapla. Her maçta koridor başına iki şampiyon var.
      for (const rows of Object.values(r.data.positions)) {
        const games = rows.reduce((n, x) => n + x.play, 0) / 2;
        for (const x of rows) if (x.play > 0 && x.win > 0) { x.win_rate = x.win / x.play; x.pick_rate = x.play / games; }
      }
      return r.data.positions;
    });
  }

  guide(me, enemy, position) {
    return this.cache.get(`${this.patch}|guide2|${me}|${enemy}|${position}`, TTL, async () => {
      const d = (await call('lol_get_lane_matchup_guide', { my_champion: opName(me), opponent_champion: opName(enemy), position })).data || {};
      return {
        core: d.core_items || [], boots: d.boots || [], starter: d.starter_items || [], last: d.last_items || [],
        single: d.single_items || [], runes: d.runes || [], pages: d.rune_pages || [], spells: d.summoner_spells || [],
        skills: d.skill_masteries || [], counters: d.counters || [],
        lane: { advantage: d.lane_advantage_champion || null, solo: d.lane_solo_kill_advantage_champion || null, style: d.recommended_play_style || null },
      };
    });
  }

  analysis(champ, position) {
    return this.cache.get(`${this.patch}|analysis|${champ}|${position}`, TTL, async () => (await call('lol_get_champion_analysis', {
      game_mode: 'ranked', champion: opName(champ), position,
      desired_output_fields: [
        'data.damage_type', `data.core_items.${ITEMS}`, `data.boots.${ITEMS}`, `data.starter_items.${ITEMS}`,
        `data.fourth_items[].${ITEMS}`, `data.fifth_items[].${ITEMS}`, `data.sixth_items[].${ITEMS}`, `data.last_items[].${ITEMS}`,
        `data.runes.${RUNES}`, `data.summoner_spells.${ITEMS}`, 'data.skill_masteries.{ids[],play,win,pick_rate}',
      ],
    })).data);
  }
}
module.exports = { Opgg, parseCompact, opName, call };
