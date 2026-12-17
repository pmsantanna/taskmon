// Leitor dos arquivos da pasta db/ (o "banco de dados" do jogo). Sem DOM: roda no Node (tools/importar-db.js)
// e no navegador. Reconhece o tipo de cada arquivo pelo conteúdo, não pelo nome:
//
//   evoluções      tabela no formato  [SPECIES_X] = {{EVO_LEVEL, 16, SPECIES_Y}, ...}
//   golpes/nível   blocos             static const u16 sXLevelUpLearnset[] = { LEVEL_UP_MOVE(1, MOVE_Y), ... }
//   itens          JSON               { "items": [ { "english", "itemId", "price", "holdEffect", ... } ] }
//   atributos      blocos             [SPECIES_X] = { .baseHP = 45, .baseAttack = 49, ... .type1 = TYPE_Y ... }
//   efeitos        JSON               { "ITEM_X": { "heal": 20 }, ... }  (efeito de item escrito à mão)
//   golpes         blocos             [MOVE_X] = { .effect = EFFECT_Y, .power = 40, .type = TYPE_Z, ... }
//   nomes de golpe linhas             [MOVE_X] = _("NOME"),
//   textos da Dex  blocos             const u8 gXPokedexText[] = _("..." "...");
//   fichas da Dex  blocos             [NATIONAL_DEX_X] = { .categoryName = _("SEED"), .height = 7, .weight = 69, ... }
//                                     (altura e peso em décimos: 7 = 0,7 m, 69 = 6,9 kg)
//   MTs e MOs      tabela             [SPECIES_X] = TMHM_LEARNSET(TMHM(TM06_TOXIC) | TMHM(HM01_CUT) ...)
//   encontros      JSON               { "wild_encounter_groups": [ { "fields": [...], "encounters": [...] } ] }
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
    if (/"wild_encounter_groups"\s*:/.test(t)) return 'encounters';
    if (/TMHM_LEARNSET\s*\(/.test(t)) return 'tmhm';
    if (/LevelUpLearnset\s*\[\s*\]/.test(t)) return 'learnsets';
    if (/\.categoryName\s*=/.test(t)) return 'dexEntries';
    if (/PokedexText\s*\[\s*\]\s*=/.test(t)) return 'dexTexts';
    if (/\[\s*MOVE_\w+\s*\]\s*=\s*\{[\s\S]*?\.effect\s*=/.test(t)) return 'moves';
    if (/\[\s*MOVE_\w+\s*\]\s*=\s*_\(\s*"/.test(t)) return 'moveNames';
    if (/\{\s*EVO_[A-Z_]+\s*,/.test(t)) return 'evolutions';
    if (/\.baseHP\s*=/.test(t)) return 'stats';
    if (/gAbilityNames\s*\[/.test(t)) return 'abilities';
    if (/sParty_\w+\s*\[\s*\]\s*=/.test(t)) return 'trainerParties';
    if (/\[\s*TRAINER_\w+\s*\]\s*=\s*\{[\s\S]*?\.trainerName\s*=/.test(t)) return 'trainers';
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
      // sexo: PERCENT_FEMALE(12.5) -> 0.125; MON_FEMALE -> 1; MON_MALE -> 0; MON_GENDERLESS -> null
      let female;
      const g = ch.match(/\.genderRatio\s*=\s*([A-Z_]+)(?:\(\s*([\d.]+)\s*\))?/);
      if (g) female = g[1] === 'PERCENT_FEMALE' ? Number(g[2]) / 100 : g[1] === 'MON_FEMALE' ? 1 : g[1] === 'MON_MALE' ? 0 : g[1] === 'MON_GENDERLESS' ? null : undefined;
      const eg = ch.match(/\.eggGroups\s*=\s*\{([^}]*)\}/);
      const eggs = eg ? [...new Set(eg[1].split(',').map((x) => x.trim().replace(/^EGG_GROUP_/, '').toLowerCase()).filter(Boolean))] : null;
      // habilidades: .abilities = {ABILITY_OVERGROW, ABILITY_NONE} -> ['overgrow']
      const ab = ch.match(/\.abilities\s*=\s*\{([^}]*)\}/);
      const abilities = ab ? (ab[1].match(/ABILITY_\w+/g) || []).filter((x) => x !== 'ABILITY_NONE').map((x) => x.slice(8).toLowerCase()) : [];
      if (!out[key(m[1])]) out[key(m[1])] = { ...stats, types, catchRate: num(ch, 'catchRate'), expYield: num(ch, 'expYield'), female, eggs, friendship: num(ch, 'friendship'), abilities };
    }
    return out;
  }

  /** abilities.h do decomp: { overgrow: { name: 'Overgrow', desc: 'Ups GRASS moves in a pinch.' } } */
  function parseAbilities(text) {
    const out = {};
    const descs = {};
    for (const m of String(text).matchAll(/s(\w+)Description\s*\[\s*\]\s*=\s*_\(\s*"([^"]*)"/g)) descs[m[1]] = m[2];
    const ptr = {};
    for (const m of String(text).matchAll(/\[\s*ABILITY_(\w+)\s*\]\s*=\s*s(\w+)Description/g)) ptr[m[1]] = descs[m[2]] || '';
    const title = (s) => String(s).toLowerCase().replace(/(^|\s)([a-z])/g, (a, b, c) => b + c.toUpperCase());
    for (const m of String(text).matchAll(/\[\s*ABILITY_(\w+)\s*\]\s*=\s*_\(\s*"([^"]*)"/g)) {
      if (m[1] === 'NONE') continue;
      out[m[1].toLowerCase()] = { name: title(m[2]), desc: (ptr[m[1]] || '').replace(/POKéMON/g, 'Pokémon') };
    }
    return out;
  }

  /** { golpe: { effect, power, type, accuracy, pp, chance, priority, target } } */
  function parseMoves(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*MOVE_/).slice(1);
    for (const ch of chunks) {
      const m = ch.match(/^(\w+)\s*\]\s*=\s*\{/);
      if (!m || m[1] === 'NONE') continue;
      const body = ch.slice(0, ch.indexOf('}') + 1);
      const f = (n, re = '(-?\\d+)') => { const x = body.match(new RegExp(`\\.${n}\\s*=\\s*${re}`)); return x ? x[1] : null; };
      const id = m[1].toLowerCase();
      if (out[id]) continue;
      out[id] = {
        effect: f('effect', '(EFFECT_\\w+)'), type: (f('type', 'TYPE_(\\w+)') || 'NORMAL').toLowerCase(),
        power: Number(f('power')) || 0, accuracy: Number(f('accuracy')) || 0, pp: Number(f('pp')) || 0,
        chance: Number(f('secondaryEffectChance')) || 0, priority: Number(f('priority')) || 0, target: f('target', '(MOVE_TARGET_\\w+)'),
      };
    }
    return out;
  }
  const titleCase = (s) => String(s || '').toLowerCase().replace(/(^|[\s-])([a-zà-ú])/g, (a, b, c) => b + c.toUpperCase()).replace(/Poké/gi, 'Poké');
  /** { golpe: 'Nome' } */
  function parseMoveNames(text) {
    const out = {};
    const re = /\[\s*MOVE_(\w+)\s*\]\s*=\s*_\(\s*"([^"]*)"\s*\)/g;
    let m;
    while ((m = re.exec(String(text)))) if (m[1] !== 'NONE') out[m[1].toLowerCase()] = titleCase(m[2]);
    return out;
  }
  /** { especie: 'texto' } (os textos "Unused" e o "Dummy" ficam de fora) */
  function parseDexTexts(text) {
    const out = {};
    const re = /\bg(\w+?)PokedexText\s*\[\s*\]\s*=\s*_\(([\s\S]*?)\);/g;
    let m;
    while ((m = re.exec(String(text)))) {
      if (/Unused$/.test(m[1]) || /^Dummy/.test(m[1])) continue;
      const parts = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1]);
      const t = parts.join('').replace(/\\n/g, ' ').replace(/\s+/g, ' ').replace(/POKéMON/g, 'Pokémon').trim();
      if (t) out[key(m[1])] = t;
    }
    return out;
  }
  /** { especie: { cat, height (m), weight (kg), textKey } } */
  function parseDexEntries(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*NATIONAL_DEX_/).slice(1);
    for (const ch of chunks) {
      const m = ch.match(/^(\w+)\s*\]/);
      if (!m || m[1] === 'NONE') continue;
      const cat = ch.match(/\.categoryName\s*=\s*_\(\s*"([^"]*)"/), h = ch.match(/\.height\s*=\s*(\d+)/), w = ch.match(/\.weight\s*=\s*(\d+)/), d = ch.match(/\.description\s*=\s*g(\w+?)PokedexText\b/);
      if (!out[key(m[1])]) out[key(m[1])] = { cat: cat ? titleCase(cat[1]) : null, height: h ? Number(h[1]) / 10 : null, weight: w ? Number(w[1]) / 10 : null, textKey: d ? key(d[1]) : null };
    }
    return out;
  }

  /** { especie: ['TM06_TOXIC', 'HM01_CUT', ...] } */
  function parseTmhm(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*SPECIES_/).slice(1);
    for (const ch of chunks) {
      const m = ch.match(/^(\w+)\s*\]\s*=\s*TMHM_LEARNSET\s*\(([\s\S]*?)\)\s*,?\s*(?:\n\s*\n|$)/);
      if (!m) continue;
      const list = [...m[2].matchAll(/TMHM\s*\(\s*((?:TM|HM)\d+_\w+)\s*\)/g)].map((x) => x[1]);
      if (!out[key(m[1])]) out[key(m[1])] = list;
    }
    return out;
  }

  /**
   * Encontros por mapa: { chave do mapa (sem MAP_): { versao: { land, water, fishing } } }, cada lista com
   * { species, min, max, rate } (rate = chance do slot em %). versao = FireRed, LeafGreen ou default.
   */
  function parseEncounters(text) {
    const data = typeof text === 'string' ? JSON.parse(text) : text;
    const out = {};
    for (const g of data.wild_encounter_groups || []) {
      const rates = {};
      for (const f of g.fields || []) rates[f.type] = f.encounter_rates || [];
      for (const e of g.encounters || []) {
        if (!e.map) continue;
        const mk = key(String(e.map).replace(/^MAP_/, ''));
        const ver = /FireRed/i.test(e.base_label || '') ? 'FireRed' : /LeafGreen/i.test(e.base_label || '') ? 'LeafGreen' : 'default';
        const slots = (type) => ((e[type] && e[type].mons) || []).map((mon, i) => ({ species: key(String(mon.species).replace(/^SPECIES_/, '')), min: mon.min_level, max: mon.max_level, rate: (rates[type] || [])[i] || 1 }));
        (out[mk] = out[mk] || {})[ver] = { land: slots('land_mons'), water: slots('water_mons'), fishing: slots('fishing_mons') };
      }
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

  // ---------- Treinadores (trainer_parties.h + trainers.h do decomp) ----------
  /** { sParty_Nome: [ { species, level, iv, held, moves } ] } */
  function parseTrainerParties(text) {
    const out = {};
    let src = String(text);
    // #define DUMMY_TRAINER_MON { .lvl = 5, .species = ... } (com \ no fim das linhas): troca pelo conteúdo
    const defs = {};
    src = src.replace(/^[ \t]*#define[ \t]+(\w+)[ \t]*((?:[^\n]*\\\r?\n)*[^\n]*)/gm, (all, name, body) => {
      defs[name] = body.replace(/\\\r?\n/g, '\n');
      return '';
    });
    for (const [name, body] of Object.entries(defs)) src = src.replace(new RegExp(`\\b${name}\\b`, 'g'), body);
    // o corpo de um time não tem ';' (vale pra time de uma linha só: = {DUMMY_TRAINER_MON};)
    const re = /sParty_(\w+)\s*\[\s*\]\s*=\s*\{([^;]*)\}\s*;/g;
    let m;
    while ((m = re.exec(src))) {
      // cada bicho é um bloco { ... } no primeiro nível do corpo (os golpes ficam num { } de dentro)
      const blocks = [];
      let depth = 0, start = -1;
      for (let i = 0; i < m[2].length; i++) {
        const ch = m[2][i];
        if (ch === '{') { if (depth++ === 0) start = i; }
        else if (ch === '}' && depth > 0 && --depth === 0) blocks.push(m[2].slice(start, i + 1));
      }
      const mons = [];
      for (const b of blocks) {
        const sp = b.match(/\.species\s*=\s*SPECIES_(\w+)/);
        if (!sp) continue;
        const lvl = b.match(/\.lvl\s*=\s*(\d+)/), iv = b.match(/\.iv\s*=\s*(\d+)/), held = b.match(/\.heldItem\s*=\s*(ITEM_\w+)/);
        const mv = b.match(/\.moves\s*=\s*\{([^}]*)\}/);
        mons.push({
          species: key(sp[1]), level: lvl ? Number(lvl[1]) : 5, iv: iv ? Number(iv[1]) : 0,
          held: held && held[1] !== 'ITEM_NONE' ? lowId(held[1], 'ITEM') : null,
          moves: mv ? (mv[1].match(/MOVE_\w+/g) || []).filter((x) => x !== 'MOVE_NONE').map((x) => lowId(x, 'MOVE')) : null,
        });
      }
      out[`sParty_${m[1]}`] = mons;
    }
    return out;
  }
  /** { LEADER_BROCK: { name, cls, partyRef, items, pic } } (o time em si vem do trainer_parties.h). */
  function parseTrainers(text) {
    const out = {};
    const chunks = String(text).split(/\[\s*TRAINER_(?=\w+\s*\]\s*=\s*\{)/).slice(1);
    const title = (s) => String(s).toLowerCase().replace(/(^|[\s.-])([a-z])/g, (a, b, c) => b + c.toUpperCase());
    for (const ch of chunks) {
      const id = ch.match(/^(\w+)/)[1];
      const nm = ch.match(/\.trainerName\s*=\s*_\(\s*"([^"]*)"/), cls = ch.match(/\.trainerClass\s*=\s*TRAINER_CLASS_(\w+)/);
      const party = ch.match(/sParty_\w+/);
      if (!nm || id === 'NONE') continue;
      // itens que o treinador usa na luta (.items = {ITEM_HYPER_POTION, ...}): ids em minúsculas sem ITEM_
      const its = ch.match(/\.items\s*=\s*\{([^}]*)\}/);
      const items = its ? (its[1].match(/ITEM_\w+/g) || []).filter((x) => x !== 'ITEM_NONE').map((x) => x.slice(5).toLowerCase()) : [];
      const pic = ch.match(/\.trainerPic\s*=\s*TRAINER_PIC_(\w+)/); // retrato (vira o sprite na faixa)
      out[id] = { name: title(nm[1]), cls: cls ? cls[1] : '', partyRef: party ? party[0] : null, items, pic: pic ? pic[1].toLowerCase() : null };
    }
    return out;
  }

  /** Lê vários arquivos { nome: texto } e junta tudo num só objeto (o que vai pro db-data.js). */
  function parseAll(files) {
    const db = { species: {}, items: [], effects: {}, moves: {}, moveNames: {}, encounters: {}, trainers: {}, abilities: {}, files: {} };
    const parties = {}, trainers = {};
    const texts = {};
    const sp = (k) => (db.species[k] = db.species[k] || {});
    for (const [name, text] of Object.entries(files)) {
      const kind = detect(text);
      db.files[name] = kind || 'ignorado';
      try {
        if (kind === 'evolutions') for (const [k, v] of Object.entries(parseEvolutions(text))) sp(k).evolutions = v;
        else if (kind === 'learnsets') for (const [k, v] of Object.entries(parseLearnsets(text))) sp(k).learnset = v;
        else if (kind === 'stats') for (const [k, v] of Object.entries(parseStats(text))) sp(k).stats = v;
        else if (kind === 'abilities') Object.assign(db.abilities, parseAbilities(text));
        else if (kind === 'items') db.items = parseItems(text);
        else if (kind === 'effects') Object.assign(db.effects, JSON.parse(text));
        else if (kind === 'moves') Object.assign(db.moves, parseMoves(text));
        else if (kind === 'tmhm') for (const [k, v] of Object.entries(parseTmhm(text))) sp(k).tmhm = v;
        else if (kind === 'encounters') Object.assign(db.encounters, parseEncounters(text));
        else if (kind === 'moveNames') Object.assign(db.moveNames, parseMoveNames(text));
        else if (kind === 'dexTexts') Object.assign(texts, parseDexTexts(text));
        else if (kind === 'trainerParties') Object.assign(parties, parseTrainerParties(text));
        else if (kind === 'trainers') Object.assign(trainers, parseTrainers(text));
        else if (kind === 'dexEntries') for (const [k, v] of Object.entries(parseDexEntries(text))) sp(k).dex = { ...(sp(k).dex || {}), ...v };
      } catch (err) {
        db.files[name] = `erro: ${err.message}`;
      }
    }
    // texto da Dex: pela ficha (description = gXPokedexText) ou pelo nome da espécie
    for (const [k, v] of Object.entries(texts)) {
      const owner = Object.keys(db.species).find((s) => db.species[s].dex && db.species[s].dex.textKey === k) || k;
      sp(owner).dex = { ...(sp(owner).dex || {}), desc: v };
    }
    for (const s of Object.values(db.species)) if (s.dex) delete s.dex.textKey;
    // treinador + time (sem o trainers.h, cada sParty_ vira um "treinador" com o nome do time)
    for (const [id, t] of Object.entries(trainers)) if (t.partyRef && parties[t.partyRef]) db.trainers[id] = { name: t.name, cls: t.cls, party: parties[t.partyRef], ...(t.items && t.items.length ? { items: t.items } : {}), ...(t.pic ? { pic: t.pic } : {}) };
    if (!Object.keys(trainers).length) for (const [ref, party] of Object.entries(parties)) db.trainers[ref.replace(/^sParty_/, '')] = { name: ref.replace(/^sParty_/, ''), cls: '', party };
    return db;
  }

  const api = { key, detect, parseEvolutions, parseLearnsets, parseStats, parseItems, parseMoves, parseMoveNames, parseDexTexts, parseDexEntries, parseTmhm, parseEncounters, parseTrainerParties, parseTrainers, parseAbilities, parseAll };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DBParse = api;
})(typeof window !== 'undefined' ? window : globalThis);
