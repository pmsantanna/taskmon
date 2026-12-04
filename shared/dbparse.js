// Leitor dos arquivos da pasta db/ (o "banco de dados" do jogo). Sem DOM: roda no Node (tools/importar-db.js)
// e no navegador. Reconhece o tipo de cada arquivo pelo conteúdo, não pelo nome:
//
//   evoluções      tabela no formato  [SPECIES_X] = {{EVO_LEVEL, 16, SPECIES_Y}, ...}
//   golpes/nível   blocos             static const u16 sXLevelUpLearnset[] = { LEVEL_UP_MOVE(1, MOVE_Y), ... }
//   itens          JSON               { "items": [ { "english", "itemId", "price", "holdEffect", ... } ] }
//   atributos      blocos             [SPECIES_X] = { .baseHP = 45, .baseAttack = 49, ... .type1 = TYPE_Y ... }
//   efeitos        JSON               { "ITEM_X": { "heal": 20 }, ... }  (efeito de item escrito à mão)
//
// As espécies são casadas pelo nome sem acento, espaço nem pontuação (SPECIES_NIDORAN_F -> nidoranf,
// sMrMimeLevelUpLearnset -> mrmime), então batem com os ids e nomes do species.js.

(function (root) {
  'use strict';

  /** Chave de comparação: minúsculo, sem acento e só letras/números. */
  const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/♀/g, 'f').replace(/♂/g, 'm').replace(/[^a-z0-9]/g, '');
  /** MOVE_LEECH_SEED -> leech_seed, ITEM_THUNDER_STONE -> thunder_stone. */
  const lowId = (s, prefix) => String(s || '').replace(new RegExp(`^${prefix}_`), '').toLowerCase();

  function detect(text) {
    const t = String(text || '');
    if (/^\s*\{[\s\S]*"items"\s*:\s*\[/.test(t)) return 'items';
    if (/^\s*\{\s*"ITEM_/.test(t)) return 'effects';
    if (/LevelUpLearnset\s*\[\s*\]/.test(t)) return 'learnsets';
    if (/\{\s*EVO_[A-Z_]+\s*,/.test(t)) return 'evolutions';
    if (/\.baseHP\s*=/.test(t)) return 'stats';
    return null;
  }

  /** { especie: [ { method, param, to } ] } */
  function parseEvolutions(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*SPECIES_/).slice(1);
    for (const ch of chunks) {
      const m = ch.match(/^(\w+)\s*\]/);
      if (!m) continue;
      const evos = [];
      const re = /\{\s*(EVO_\w+)\s*,\s*(\w+)\s*,\s*SPECIES_(\w+)\s*\}/g;
      let e;
      while ((e = re.exec(ch))) evos.push({ method: e[1], param: /^\d+$/.test(e[2]) ? Number(e[2]) : e[2], to: key(e[3]) });
      if (evos.length && !out[key(m[1])]) out[key(m[1])] = evos;
    }
    return out;
  }

  /** { especie: [[nível, golpe], ...] } (a primeira definição de cada espécie vale) */
  function parseLearnsets(text) {
    const out = {};
    const re = /\bs(\w+?)LevelUpLearnset\s*\[\s*\]\s*=\s*\{([\s\S]*?)\};/g;
    let m;
    while ((m = re.exec(String(text)))) {
      const k = key(m[1]);
      if (out[k]) continue;
      const list = [];
      const mv = /LEVEL_UP_MOVE\s*\(\s*(\d+)\s*,\s*MOVE_(\w+)\s*\)/g;
      let x;
      while ((x = mv.exec(m[2]))) list.push([Number(x[1]), x[2].toLowerCase()]);
      out[k] = list;
    }
    return out;
  }

  /** { especie: { hp, atk, def, spd, mag, res, types: [...], catchRate, expYield } } */
  function parseStats(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*SPECIES_/).slice(1);
    const num = (ch, f) => { const m = ch.match(new RegExp(`\\.${f}\\s*=\\s*(\\d+)`)); return m ? Number(m[1]) : null; };
    for (const ch of chunks) {
      const m = ch.match(/^(\w+)\s*\]/);
      if (!m || !/\.baseHP/.test(ch)) continue;
      const stats = { hp: num(ch, 'baseHP'), atk: num(ch, 'baseAttack'), def: num(ch, 'baseDefense'), spd: num(ch, 'baseSpeed'), mag: num(ch, 'baseSpAttack'), res: num(ch, 'baseSpDefense') };
      if (Object.values(stats).some((v) => v == null)) continue;
      let types = [];
      const t1 = ch.match(/\.type1\s*=\s*TYPE_(\w+)/), t2 = ch.match(/\.type2\s*=\s*TYPE_(\w+)/), ts = ch.match(/\.types\s*=\s*\{\s*TYPE_(\w+)\s*(?:,\s*TYPE_(\w+))?/);
      if (t1) types = [t1[1], t2 && t2[1]];
      else if (ts) types = [ts[1], ts[2]];
      types = [...new Set(types.filter(Boolean).map((t) => t.toLowerCase()))];
      if (!out[key(m[1])]) out[key(m[1])] = { ...stats, types, catchRate: num(ch, 'catchRate'), expYield: num(ch, 'expYield') };
    }
    return out;
  }

  /** Lista de itens: { id, name, price, desc, pocket, holdEffect, holdParam, fieldUse, battleUse } */
  function parseItems(text) {
    const data = typeof text === 'string' ? JSON.parse(text) : text;
    const title = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])([a-zà-ú])/g, (a, b, c) => b + c.toUpperCase()).replace(/Poké/gi, 'Poké');
    return (data.items || []).filter((it) => it && it.itemId && it.itemId !== 'ITEM_NONE').map((it) => ({
      id: lowId(it.itemId, 'ITEM'),
      itemId: it.itemId,
      name: title(it.english),
      price: Number(it.price) || 0,
      desc: String(it.description_english || '').replace(/\\n/g, ' ').replace(/\s+/g, ' ').trim(),
      pocket: it.pocket || '',
      holdEffect: it.holdEffect || 'HOLD_EFFECT_NONE',
      holdParam: Number(it.holdEffectParam) || 0,
      fieldUse: it.fieldUseFunc || '',
      battleUse: it.battleUseFunc || '',
    }));
  }

  /** Lê vários arquivos { nome: texto } e junta tudo num só objeto (o que vai pro db-data.js). */
  function parseAll(files) {
    const db = { species: {}, items: [], effects: {}, files: {} };
    const sp = (k) => (db.species[k] = db.species[k] || {});
    for (const [name, text] of Object.entries(files)) {
      const kind = detect(text);
      db.files[name] = kind || 'ignorado';
      try {
        if (kind === 'evolutions') for (const [k, v] of Object.entries(parseEvolutions(text))) sp(k).evolutions = v;
        else if (kind === 'learnsets') for (const [k, v] of Object.entries(parseLearnsets(text))) sp(k).learnset = v;
        else if (kind === 'stats') for (const [k, v] of Object.entries(parseStats(text))) sp(k).stats = v;
        else if (kind === 'items') db.items = parseItems(text);
        else if (kind === 'effects') Object.assign(db.effects, JSON.parse(text));
      } catch (err) {
        db.files[name] = `erro: ${err.message}`;
      }
    }
    return db;
  }

  const api = { key, detect, parseEvolutions, parseLearnsets, parseStats, parseItems, parseAll };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DBParse = api;
})(typeof window !== 'undefined' ? window : globalThis);
