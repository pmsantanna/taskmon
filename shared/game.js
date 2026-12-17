// Regras do jogo: espécies, zonas, batalha, XP, captura e progresso offline.
// Sem DOM e sem Electron: roda no navegador (window.Game) e no Node (require).

(function (root) {
  'use strict';
  const MV = root.Moves || require('./moves.js');
  const { MOVES, TMS, tmCompatible } = MV;
  // shared/species.js: todos os bichos. Se ele tiver um erro, nada funciona: avisa com clareza.
  const SD =
    root.SpeciesData ||
    (typeof require === 'function' ? require('./species.js') : null);
  if (!SD || !SD.SPECIES || !Object.keys(SD.SPECIES).length) {
    throw new Error(
      'O arquivo shared/species.js não carregou (ou está sem espécies). Veja o erro logo acima: normalmente é texto sem aspas, vírgula ou chave faltando.',
    );
  }
  // shared/db-data.js: gerado da pasta db/ (tools/importar-db.js). Opcional: sem ele, vale só o species.js.
  const DB = (() => {
    if (root.DBData) return root.DBData;
    if (typeof require !== 'function') return null;
    try {
      return require('./db-data.js');
    } catch {
      return null;
    }
  })() || { species: {}, items: [], effects: {} };
  const dbKey = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/♀/g, 'f')
      .replace(/♂/g, 'm')
      .replace(/[^a-z0-9]/g, '');
  // shared/gyms.js: ginásios (opcional; sem ele não há insígnias e os lugares abrem só por nível).
  const GD = root.GymData ||
    (() => {
      if (typeof require !== 'function') return null;
      try {
        return require('./gyms.js');
      } catch {
        return null;
      }
    })() || { GYMS: [] };
  // shared/story.js: eventos de história (opcional), ex.: o Bill dando o ticket do S.S. Anne
  const STD = root.StoryData ||
    (() => {
      if (typeof require !== 'function') return null;
      try {
        return require('./story.js');
      } catch {
        return null;
      }
    })() || { STORY: [] };
  const IT = root.Items || require('./items.js');
  const { NATURES, HELD, WILD_HELD } = IT;
  const NATURE_IDS = Object.keys(NATURES);

  // ---------- Tipos ----------
  // Os 18 tipos do original + "???" (misterio: sem fraqueza nem resistência). Ids sem acento.
  const TYPE_LABEL = {
    normal: 'Normal',
    fogo: 'Fogo',
    agua: 'Água',
    planta: 'Planta',
    eletrico: 'Elétrico',
    gelo: 'Gelo',
    lutador: 'Lutador',
    veneno: 'Veneno',
    terra: 'Terra',
    voador: 'Voador',
    psiquico: 'Psíquico',
    inseto: 'Inseto',
    pedra: 'Pedra',
    fantasma: 'Fantasma',
    dragao: 'Dragão',
    sombrio: 'Sombrio',
    aco: 'Aço',
    fada: 'Fada',
    misterio: '???',
  };
  const TYPE_COLOR = {
    normal: '#a8a29e',
    fogo: '#f97316',
    agua: '#3b82f6',
    planta: '#22c55e',
    eletrico: '#eab308',
    gelo: '#67e8f9',
    lutador: '#b91c1c',
    veneno: '#a855f7',
    terra: '#ca8a04',
    voador: '#8b5cf6',
    psiquico: '#ec4899',
    inseto: '#84cc16',
    pedra: '#a16207',
    fantasma: '#6d28d9',
    dragao: '#4f46e5',
    sombrio: '#57534e',
    aco: '#94a3b8',
    fada: '#f9a8d4',
    misterio: '#5eead4',
  };
  // atacante -> defensor -> multiplicador (o que não estiver aqui é 1). 0 = não afeta. Igual ao original.
  const EFFECT = {
    normal: { pedra: 0.5, aco: 0.5, fantasma: 0 },
    fogo: {
      planta: 2,
      gelo: 2,
      inseto: 2,
      aco: 2,
      fogo: 0.5,
      agua: 0.5,
      pedra: 0.5,
      dragao: 0.5,
    },
    agua: { fogo: 2, terra: 2, pedra: 2, agua: 0.5, planta: 0.5, dragao: 0.5 },
    planta: {
      agua: 2,
      terra: 2,
      pedra: 2,
      fogo: 0.5,
      planta: 0.5,
      veneno: 0.5,
      voador: 0.5,
      inseto: 0.5,
      dragao: 0.5,
      aco: 0.5,
    },
    eletrico: {
      agua: 2,
      voador: 2,
      eletrico: 0.5,
      planta: 0.5,
      dragao: 0.5,
      terra: 0,
    },
    gelo: {
      planta: 2,
      terra: 2,
      voador: 2,
      dragao: 2,
      fogo: 0.5,
      agua: 0.5,
      gelo: 0.5,
      aco: 0.5,
    },
    lutador: {
      normal: 2,
      gelo: 2,
      pedra: 2,
      sombrio: 2,
      aco: 2,
      veneno: 0.5,
      voador: 0.5,
      psiquico: 0.5,
      inseto: 0.5,
      fada: 0.5,
      fantasma: 0,
    },
    veneno: {
      planta: 2,
      fada: 2,
      veneno: 0.5,
      terra: 0.5,
      pedra: 0.5,
      fantasma: 0.5,
      aco: 0,
    },
    terra: {
      fogo: 2,
      eletrico: 2,
      veneno: 2,
      pedra: 2,
      aco: 2,
      planta: 0.5,
      inseto: 0.5,
      voador: 0,
    },
    voador: {
      planta: 2,
      lutador: 2,
      inseto: 2,
      eletrico: 0.5,
      pedra: 0.5,
      aco: 0.5,
    },
    psiquico: { lutador: 2, veneno: 2, psiquico: 0.5, aco: 0.5, sombrio: 0 },
    inseto: {
      planta: 2,
      psiquico: 2,
      sombrio: 2,
      fogo: 0.5,
      lutador: 0.5,
      veneno: 0.5,
      voador: 0.5,
      fantasma: 0.5,
      aco: 0.5,
      fada: 0.5,
    },
    pedra: {
      fogo: 2,
      gelo: 2,
      voador: 2,
      inseto: 2,
      lutador: 0.5,
      terra: 0.5,
      aco: 0.5,
    },
    fantasma: { psiquico: 2, fantasma: 2, sombrio: 0.5, normal: 0 },
    dragao: { dragao: 2, aco: 0.5, fada: 0 },
    sombrio: {
      psiquico: 2,
      fantasma: 2,
      lutador: 0.5,
      sombrio: 0.5,
      fada: 0.5,
    },
    aco: {
      gelo: 2,
      pedra: 2,
      fada: 2,
      fogo: 0.5,
      agua: 0.5,
      eletrico: 0.5,
      aco: 0.5,
    },
    fada: {
      lutador: 2,
      dragao: 2,
      sombrio: 2,
      fogo: 0.5,
      veneno: 0.5,
      aco: 0.5,
    },
    misterio: {},
  };

  // Congelado: status a mais, sem mexer no moves.js (não age; 20% de descongelar por turno; fogo descongela).
  if (MV.STATUS && !MV.STATUS.congelado)
    MV.STATUS.congelado = {
      label: 'Congelado',
      short: 'CON',
      color: '#67e8f9',
    };

  // ---------- Golpes do banco (db/) ----------
  // Entram os que não existem no moves.js (os de lá têm nome e mecânica escritos à mão e vencem). Categoria
  // como nos portáteis antigos: pelo tipo (fogo, água, planta, elétrico, psíquico, gelo, dragão, sombrio =
  // mágico). O efeito do jogo original vira o efeito daqui quando existe um parecido; os outros ficam como
  // golpe simples (o npm run validar lista quais).
  const SPECIAL_TYPES = new Set([
    'fogo',
    'agua',
    'planta',
    'eletrico',
    'psiquico',
    'gelo',
    'dragao',
    'sombrio',
  ]);
  const STAT_EFFECT = {
    ATTACK: 'atk',
    DEFENSE: 'def',
    SPEED: 'spd',
    SPECIAL_ATTACK: 'mag',
    SPECIAL_DEFENSE: 'res',
    ACCURACY: 'acc',
    EVASION: 'eva',
  };
  const MOVE_EFFECT_UNSUPPORTED = {};
  const MOVE_TYPE_EN = {
    normal: 'normal',
    fire: 'fogo',
    water: 'agua',
    grass: 'planta',
    electric: 'eletrico',
    ice: 'gelo',
    fighting: 'lutador',
    poison: 'veneno',
    ground: 'terra',
    flying: 'voador',
    psychic: 'psiquico',
    bug: 'inseto',
    rock: 'pedra',
    ghost: 'fantasma',
    dragon: 'dragao',
    dark: 'sombrio',
    steel: 'aco',
    fairy: 'fada',
    mystery: 'misterio',
  };
  function moveFromDb(id, d) {
    const type = MOVE_TYPE_EN[d.type] || 'normal';
    const m = {
      name:
        (DB.moveNames || {})[id] ||
        id
          .split('_')
          .map((w) => w[0].toUpperCase() + w.slice(1))
          .join(' '),
      type,
      cat:
        d.power > 0
          ? SPECIAL_TYPES.has(type)
            ? 'magico'
            : 'fisico'
          : 'status',
      power: d.power,
      acc: d.accuracy > 0 ? d.accuracy : null,
      pp: d.pp,
      db: true,
    };
    if (d.priority) m.priority = d.priority;
    const ch = d.chance ? { chance: d.chance / 100 } : {};
    const E = String(d.effect || 'EFFECT_HIT').replace(/^EFFECT_/, '');
    const stat = E.match(
      /^(ATTACK|DEFENSE|SPEED|SPECIAL_ATTACK|SPECIAL_DEFENSE|ACCURACY|EVASION)_(UP|DOWN)(_2)?(_HIT)?$/,
    );
    const status = {
      POISON_HIT: 'veneno',
      POISON_FANG: 'veneno',
      TWINEEDLE: 'veneno',
      POISON_TAIL: 'veneno',
      BURN_HIT: 'queimadura',
      BLAZE_KICK: 'queimadura',
      THAW_HIT: 'queimadura',
      PARALYZE_HIT: 'paralisia',
      THUNDER: 'paralisia',
      SECRET_POWER: 'paralisia',
      SLEEP: 'sono',
      YAWN: 'sono',
      POISON: 'veneno',
      TOXIC: 'veneno',
      PARALYZE: 'paralisia',
      WILL_O_WISP: 'queimadura',
      FREEZE_HIT: 'congelado',
    }[E];
    if (E === 'THAW_HIT') m.thawUser = true; // descongela quem usa
    if (E === 'TOXIC') m.badPoison = true; // veneno grave: o dano cresce a cada turno
    if (E === 'THUNDER') m.thunder = true; // na chuva não erra; no sol, 50%
    if (E === 'MORNING_SUN' || E === 'SYNTHESIS' || E === 'MOONLIGHT') m.sunHeal = true; // cura conforme o clima
    const multi = { MULTI_HIT: 3, DOUBLE_HIT: 2, TWINEEDLE: 2, TRIPLE_KICK: 6 }[
      E
    ]; // golpes de vários acertos: média
    const fixed = {
      DRAGON_RAGE: 40,
      SONICBOOM: 20,
      LEVEL_DAMAGE: 'level',
      PSYWAVE: 'level',
      SUPER_FANG: 'half',
    }[E];
    const self = (o) => ({ effect: { stat: o, target: 'self', ...ch } });
    if (stat) {
      const n = (stat[3] ? 2 : 1) * (stat[2] === 'UP' ? 1 : -1);
      const target = stat[2] === 'UP' ? 'self' : 'foe'; // subir é em quem usa (até nos _HIT); baixar é no alvo
      m.effect = {
        stat: { [STAT_EFFECT[stat[1]]]: n },
        target,
        ...(stat[4] ? ch : {}),
      };
    } else if (status) m.effect = { status, ...(m.cat === 'status' ? {} : ch) };
    else
      switch (E) {
        case 'HIT':
        case 'QUICK_ATTACK':
        case 'ALWAYS_HIT':
        case 'GUST':
        case 'EARTHQUAKE':
        case 'PURSUIT':
        case 'VITAL_THROW':
        case 'SKY_UPPERCUT':
        case 'BRICK_BREAK':
        case 'KNOCK_OFF':
        case 'THIEF':
        case 'REVENGE':
          break;
        case 'HIDDEN_POWER':
          m.power = 60;
          break;
        case 'LOW_KICK':
          m.power = 60;
          break;
        // confusão: confuse (golpe de status sempre; de dano com a chance do golpe)
        case 'CONFUSE':
        case 'TEETER_DANCE':
          m.effect = { confuse: true };
          break;
        case 'CONFUSE_HIT':
          m.effect = { confuse: true, ...ch };
          break;
        case 'SWAGGER':
          m.effect = { stat: { atk: 2 }, target: 'foe', confuse: true };
          break;
        case 'FLATTER':
          m.effect = { stat: { mag: 1 }, target: 'foe', confuse: true };
          break;
        case 'RAMPAGE':
          m.selfConfuse = true;
          break; // Thrash/Outrage: depois de usar, às vezes fica confuso
        // recuar (flinch): quem ainda não agiu perde a vez
        case 'FLINCH_HIT':
        case 'FLINCH_MINIMIZE_HIT':
        case 'TWISTER':
        case 'SNORE':
          m.effect = { flinch: true, ...ch };
          if (E === 'SNORE') m.needsSleep = true;
          break;
        case 'FAKE_OUT':
          m.effect = { flinch: true };
          m.firstTurn = true;
          break;
        case 'TRAP':
          m.trap = true;
          break; // prende: perde 1/16 do HP no fim de cada turno, de 2 a 5 turnos
        case 'TRI_ATTACK':
          m.triAttack = d.chance ? d.chance / 100 : 0.2;
          break;
        case 'RECOIL_IF_MISS':
          m.recoilIfMiss = true;
          break;
        case 'ERUPTION':
          m.power = d.power || 150;
          m.byHp = 'high';
          break;
        case 'FLAIL':
          m.power = 1;
          m.byHp = 'low';
          break;
        case 'RETURN':
          m.power = 1;
          m.byFriendship = 'high';
          break;
        case 'FRUSTRATION':
          m.power = 1;
          m.byFriendship = 'low';
          break;
        case 'FACADE':
          m.facade = true;
          break;
        case 'SMELLINGSALT':
          m.smellingSalt = true;
          break;
        case 'FALSE_SWIPE':
          m.falseSwipe = true;
          break;
        case 'MAGNITUDE':
          m.power = 1;
          m.magnitude = true;
          break;
        case 'PRESENT':
          m.power = 1;
          m.present = true;
          break;
        case 'ENDEAVOR':
          m.fixed = 'endeavor';
          break;
        case 'RAPID_SPIN':
          m.rapidSpin = true;
          break;
        case 'HAZE':
          m.haze = true;
          break;
        case 'BELLY_DRUM':
          m.bellyDrum = true;
          break;
        case 'CURSE':
          m.effect = { stat: { atk: 1, def: 1, spd: -1 }, target: 'self' };
          break;
        case 'MEMENTO':
          m.effect = { stat: { atk: -2, mag: -2 }, target: 'foe' };
          m.selfKO = true;
          break;
        case 'ENDURE':
          m.endure = true;
          break;
        case 'REFLECT':
          m.screen = 'reflect';
          break;
        case 'LIGHT_SCREEN':
          m.screen = 'lightScreen';
          break;
        case 'PAIN_SPLIT':
          m.painSplit = true;
          break;
        case 'SPLASH':
          m.splash = true;
          break;
        case 'METRONOME':
          m.metronome = true;
          break;
        case 'HIGH_CRITICAL':
          m.crit = 1;
          break;
        case 'SKY_ATTACK':
          m.crit = 1;
          m.charge = true;
          break;
        case 'ALL_STATS_UP_HIT':
          Object.assign(m, self({ atk: 1, def: 1, mag: 1, res: 1, spd: 1 }));
          break;
        case 'DEFENSE_CURL':
          Object.assign(m, self({ def: 1 }));
          break;
        case 'MINIMIZE':
          Object.assign(m, self({ eva: 1 }));
          break;
        case 'COSMIC_POWER':
          Object.assign(m, self({ def: 1, res: 1 }));
          break;
        case 'BULK_UP':
          Object.assign(m, self({ atk: 1, def: 1 }));
          break;
        case 'CALM_MIND':
          Object.assign(m, self({ mag: 1, res: 1 }));
          break;
        case 'DRAGON_DANCE':
          Object.assign(m, self({ atk: 1, spd: 1 }));
          break;
        case 'OVERHEAT':
          m.effect = { stat: { mag: -2 }, target: 'self' };
          break;
        case 'SUPERPOWER':
          m.effect = { stat: { atk: -1, def: -1 }, target: 'self' };
          break;
        case 'TICKLE':
          m.effect = { stat: { atk: -1, def: -1 }, target: 'foe' };
          break;
        case 'ABSORB':
          m.drain = 0.5;
          break;
        case 'DREAM_EATER':
          m.drain = 0.5;
          m.needsTargetSleep = true;
          break;
        case 'RECOIL':
          m.recoil = 1 / 4;
          break;
        case 'DOUBLE_EDGE':
          m.recoil = 1 / 3;
          break;
        case 'RESTORE_HP':
        case 'SOFTBOILED':
        case 'MORNING_SUN':
        case 'SYNTHESIS':
        case 'MOONLIGHT':
          m.heal = 0.5;
          break;
        case 'REST':
          m.rest = true;
          break;
        case 'PROTECT':
          m.protect = true;
          break;
        case 'RECHARGE':
          m.recharge = true;
          break;
        case 'SOLAR_BEAM':
          m.charge = true;
          m.solar = true; // no sol sai na hora; na chuva/areia/granizo, metade do poder
          m.chargeText = 'está absorvendo luz';
          break;
        case 'RAIN_DANCE':
          m.weather = 'chuva';
          break;
        case 'SUNNY_DAY':
          m.weather = 'sol';
          break;
        case 'SANDSTORM':
          m.weather = 'areia';
          break;
        case 'HAIL':
          m.weather = 'granizo';
          break;
        case 'WEATHER_BALL':
          m.weatherBall = true; // no clima: poder 100 e o tipo do clima
          break;
        case 'RAZOR_WIND':
        case 'SKULL_BASH':
          m.charge = true;
          break;
        case 'SEMI_INVULNERABLE':
          m.charge = true;
          m.chargeText = 'se preparou pro ataque';
          break;
        case 'LEECH_SEED':
          m.seed = 1 / 8;
          break;
        case 'FOCUS_ENERGY':
          m.effect = { crit: 2 };
          break;
        case 'EXPLOSION':
          m.selfKO = true;
          break;
        case 'OHKO':
          m.ohko = true;
          break;
        case 'SPIKES':
          m.hazard = 'spikes';
          break;
        case 'TRANSFORM':
          m.transform = true;
          break;
        case 'DESTINY_BOND':
          m.destinyBond = true;
          break;
        case 'COUNTER':
          m.counter = 'fisico'; // devolve 2× o dano físico que levou neste turno
          m.priority = -5;
          break;
        case 'MIRROR_COAT':
          m.counter = 'magico';
          m.priority = -5;
          break;
        case 'LOCK_ON':
          m.lockOn = true;
          break;
        case 'PERISH_SONG':
          m.perish = true;
          break;
        case 'MEAN_LOOK':
          m.meanLook = true;
          break;
        default:
          if (multi || fixed) break;
          (MOVE_EFFECT_UNSUPPORTED[E] = MOVE_EFFECT_UNSUPPORTED[E] || []).push(
            id,
          );
      }
    if (multi) m.power *= multi;
    if (fixed) m.fixed = fixed;
    if (E === 'BLAZE_KICK' || E === 'POISON_TAIL') m.crit = 1;
    return m;
  }
  for (const [id, d] of Object.entries(DB.moves || {}))
    if (!MOVES[id]) MOVES[id] = moveFromDb(id, d);
  // golpes escritos à mão no moves.js que o clima precisa reconhecer
  for (const id of ['solar_beam', 'raio_sol']) if (MOVES[id] && MOVES[id].charge) MOVES[id].solar = true;
  // Stealth Rock não existe nos dados da 3ª geração: entra aqui (ensinada pela MT51, ver as MTs do banco).
  if (!MOVES.stealth_rock)
    MOVES.stealth_rock = {
      name: 'Stealth Rock',
      type: 'pedra',
      cat: 'status',
      power: 0,
      acc: null,
      pp: 20,
      hazard: 'rocks',
    };
  // Toxic Spikes também não existe na 3ª geração (MT52, ver as MTs do banco).
  if (!MOVES.toxic_spikes)
    MOVES.toxic_spikes = {
      name: 'Toxic Spikes',
      type: 'veneno',
      cat: 'status',
      power: 0,
      acc: null,
      pp: 20,
      hazard: 'toxic',
    };
  // Sticky Web também (MT53): teia no chão que deixa mais lento quem entra.
  if (!MOVES.sticky_web)
    MOVES.sticky_web = {
      name: 'Sticky Web',
      type: 'inseto',
      cat: 'status',
      power: 0,
      acc: null,
      pp: 20,
      hazard: 'web',
    };

  // ---------- Espécies (dados em shared/species.js) ----------
  // atk/def = físico, mag/res = mágico (ataque e defesa especiais), spd = velocidade.
  const SPECIES = {};
  // Apelidos aceitos no species.js: sem acento, femininos e os nomes em inglês. Tipo desconhecido vira
  // '???' (misterio) e aparece nos avisos (SPECIES_WARNINGS / comando check / npm run validar).
  const TYPE_ALIAS = {
    luta: 'lutador',
    lutadora: 'lutador',
    psiquica: 'psiquico',
    eletrica: 'eletrico',
    dragon: 'dragao',
    normal: 'normal',
    fire: 'fogo',
    water: 'agua',
    grass: 'planta',
    electric: 'eletrico',
    ice: 'gelo',
    fighting: 'lutador',
    poison: 'veneno',
    ground: 'terra',
    flying: 'voador',
    psychic: 'psiquico',
    bug: 'inseto',
    rock: 'pedra',
    ghost: 'fantasma',
    dark: 'sombrio',
    steel: 'aco',
    fairy: 'fada',
    grama: 'planta',
    metal: 'aco',
    fada: 'fada',
    mystery: 'misterio',
  };
  // Itens de evolução com nome em inglês -> id do SHOP.
  const ITEM_ALIAS = {
    fire_stone: 'pedra_fogo',
    water_stone: 'pedra_agua',
    leaf_stone: 'pedra_folha',
    thunder_stone: 'pedra_trovao',
    moon_stone: 'pedra_lua',
  };
  const SPECIES_WARNINGS = [];
  const warnSp = (id, msg) => SPECIES_WARNINGS.push(`${id}: ${msg}`);
  const fixType = (id, t, quiet = false) => {
    const k = String(t || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const v = TYPE_LABEL[k] ? k : TYPE_ALIAS[k];
    if (!v) {
      warnSp(id, `tipo "${t}" não existe (vira ???)`);
      return 'misterio';
    }
    if (v !== t && !quiet) warnSp(id, `tipo "${t}" lido como "${v}"`);
    return v;
  };
  // Banco (db/): atributos, tipos, golpes por nível e evoluções vêm de lá quando existem pra espécie (casada
  // pelo id ou pelo nome); o resto (nome, Dex, captura...) continua no species.js.
  const dbOf = (id) =>
    (DB.species || {})[dbKey(id)] ||
    (DB.species || {})[dbKey(SD.SPECIES[id].name)] ||
    null;
  const RAW_LEARNSET = {}; // id -> { nível: [golpes] } (do banco ou do species.js)
  const FROM_DB = {}; // id -> { learnset, evolutions, stats } (o que veio do banco)
  for (const [id, d] of Object.entries(SD.SPECIES)) {
    const dbe = dbOf(id);
    const st = dbe && dbe.stats;
    const srcTypes = st && st.types && st.types.length ? st.types : d.types;
    const types = (
      Array.isArray(srcTypes) && srcTypes.length ? srcTypes : ['normal']
    )
      .slice(0, 2)
      .map((t) => fixType(id, t, srcTypes !== d.types)); // do banco: em inglês de propósito
    if (!Array.isArray(srcTypes) || !srcTypes.length)
      warnSp(id, 'sem types (vira normal)');
    const base = st
      ? {
          hp: st.hp,
          atk: st.atk,
          def: st.def,
          mag: st.mag,
          res: st.res,
          spd: st.spd,
        }
      : {
          hp: 40,
          atk: 40,
          def: 40,
          mag: 40,
          res: 40,
          spd: 40,
          ...(d.base || {}),
        };
    if (!st)
      for (const k of ['hp', 'atk', 'def', 'mag', 'res', 'spd'])
        if (!d.base || typeof d.base[k] !== 'number')
          warnSp(id, `base.${k} faltando (vira 40)`);
    FROM_DB[id] = {
      stats: !!st,
      learnset: !!(dbe && dbe.learnset),
      evolutions: !!(dbe && dbe.evolutions),
    };
    if (dbe && dbe.learnset) {
      const ls = {};
      for (const [lv, mv] of dbe.learnset)
        (ls[lv] = ls[lv] || []).includes(mv) || ls[lv].push(mv);
      RAW_LEARNSET[id] = ls;
    } else RAW_LEARNSET[id] = d.learnset || {};
    SPECIES[id] = {
      name: d.name || id,
      types,
      type: types[0],
      base,
      xp: d.xp ?? (st && st.expYield) ?? 50,
      catch:
        d.catch ??
        (st && st.catchRate != null ? Math.min(0.9, st.catchRate / 255) : 0.3),
      female:
        st && st.female !== undefined
          ? st.female
          : d.female === undefined
            ? 0.5
            : d.female,
      egg:
        st && st.eggs
          ? st.eggs.map((g) => (g === 'undiscovered' ? 'indefinido' : g))
          : d.egg || ['indefinido'],
      friendship: st && st.friendship != null ? st.friendship : 70, // carinho com que nasce/é capturado
      // habilidades possíveis (do banco, ou abilities: ['blaze'] no species.js); cada bicho tem uma
      abilities: (st && st.abilities && st.abilities.length
        ? st.abilities
        : d.abilities || []
      ).map((a) => String(a).toLowerCase()),
      legendary: !!d.legendary,
      evolutions: (Array.isArray(d.evolutions) ? d.evolutions : []).filter(
        Boolean,
      ),
    };
  }
  // chave do banco (nome sem acento/espaço) -> id da espécie no species.js
  const ID_BY_KEY = {};
  for (const [id, d] of Object.entries(SD.SPECIES)) {
    ID_BY_KEY[dbKey(d.name)] = ID_BY_KEY[dbKey(d.name)] || id;
    ID_BY_KEY[dbKey(id)] = id;
  }
  // evoluções do banco (segunda passada: precisa saber todos os ids). Métodos do formato do jogo -> campos daqui.
  {
    const idByKey = ID_BY_KEY;
    const itemId = (p) =>
      String(p)
        .replace(/^ITEM_/, '')
        .toLowerCase();
    for (const id of Object.keys(SPECIES)) {
      const dbe = dbOf(id);
      if (!dbe || !dbe.evolutions) continue;
      const out = [];
      for (const ev of dbe.evolutions) {
        const to = idByKey[ev.to];
        if (!to) continue; // evolui pra uma espécie que ainda não está no species.js
        const p = ev.param;
        switch (ev.method) {
          case 'EVO_LEVEL':
          case 'EVO_LEVEL_NINJASK':
            out.push({ to, level: p });
            break;
          case 'EVO_ITEM':
            out.push({ to, item: itemId(p) });
            break;
          case 'EVO_FRIENDSHIP':
            out.push({ to, friendship: 220 });
            break;
          case 'EVO_FRIENDSHIP_DAY':
            out.push({ to, friendship: 220, time: 'dia' });
            break;
          case 'EVO_FRIENDSHIP_NIGHT':
            out.push({ to, friendship: 220, time: 'noite' });
            break;
          case 'EVO_TRADE':
            out.push({ to, trade: true });
            break;
          case 'EVO_TRADE_ITEM':
            out.push({ to, trade: true, held: itemId(p) });
            break;
          case 'EVO_LEVEL_ATK_GT_DEF':
            out.push({ to, level: p, stat: 'atk>def' });
            break;
          case 'EVO_LEVEL_ATK_LT_DEF':
            out.push({ to, level: p, stat: 'atk<def' });
            break;
          case 'EVO_LEVEL_ATK_EQ_DEF':
            out.push({ to, level: p, stat: 'atk=def' });
            break;
          case 'EVO_LEVEL_SILCOON':
            out.push({ to, level: p, split: 0 });
            break;
          case 'EVO_LEVEL_CASCOON':
            out.push({ to, level: p, split: 1 });
            break;
          default:
            warnSp(
              id,
              `evolução "${ev.method}" pra ${to} ainda não é suportada (ignorada)`,
            );
        }
      }
      SPECIES[id].evolutions = out;
    }
  }
  /** Tipos de uma espécie ou criatura (1 ou 2). */
  const typesOf = (x) => SPECIES[typeof x === 'string' ? x : x.species].types;
  const SPECIES_ORDER = Object.keys(SPECIES); // a ordem do arquivo é a ordem da Dex
  const STARTERS = SPECIES_ORDER.filter((id) => SD.SPECIES[id].starter);
  /** De quem essa espécie evolui (ou null). */
  const prevOf = (sp) =>
    SPECIES_ORDER.find((k) => SPECIES[k].evolutions.some((e) => e.to === sp)) ||
    null;

  // Golpes por nível: as evoluções herdam a lista da forma anterior (e o que vem no arquivo soma por cima).
  const LEARNSETS = {};
  function buildLearnset(id, guard = 0) {
    if (LEARNSETS[id]) return LEARNSETS[id];
    const prev = guard < 8 && !FROM_DB[id].learnset ? prevOf(id) : null; // do banco: lista completa, sem herança
    const own = RAW_LEARNSET[id] || {};
    const merged = { ...(prev ? buildLearnset(prev, guard + 1) : {}) };
    for (const [lv, list] of Object.entries(own))
      merged[lv] = list.filter((m) => MOVES[m]);
    return (LEARNSETS[id] = merged);
  }
  SPECIES_ORDER.forEach((id) => buildLearnset(id));

  // ---------- Regiões e zonas (dados em shared/regions.js) ----------
  // Cidades não têm selvagens. Nas outras, o pool vem do regions.js + o campo zones das espécies
  // (por id do lugar ou por bioma). Pool vazio = todas as formas base (sem lendários), com o mesmo peso.
  const RD = root.RegionData ||
    (typeof require === 'function' ? require('./regions.js') : null) || {
      REGIONS: [{ id: 'regiao1', name: 'Região 1', start: 'campina' }],
      ZONES: [
        {
          id: 'campina',
          name: 'Campina',
          region: 'regiao1',
          kind: 'rota',
          at: [4, 10],
          levels: [2, 5],
        },
      ],
    };
  const BIOME_OF_KIND = {
    cidade: 'cidade',
    caverna: 'caverna',
    floresta: 'floresta',
    agua: 'lago',
  };
  const BIOME_LABEL = {
    campina: 'campo',
    lago: 'água',
    caverna: 'caverna',
    floresta: 'floresta',
    vulcao: 'vulcão',
    cidade: 'cidade',
  };
  const REGIONS = RD.REGIONS.map((r) => ({ ...r, locked: !!r.locked }));
  // Rota desenhada como caminho: path: [[col, lin], [col, lin], ...] (2+ pontos, cada trecho reto).
  // O "ponto" dela (bandeira, área da região) é o meio do caminho.
  const okPath = (p) =>
    Array.isArray(p) &&
    p.length >= 2 &&
    p.every((q) => Array.isArray(q) && q.length === 2);
  function pathMid(path) {
    const seg = path
      .slice(1)
      .map((q, i) => Math.hypot(q[0] - path[i][0], q[1] - path[i][1]));
    let half = seg.reduce((a, b) => a + b, 0) / 2;
    for (let i = 0; i < seg.length; i++) {
      if (half <= seg[i] || i === seg.length - 1) {
        const k = seg[i] ? Math.min(1, half / seg[i]) : 0;
        const a = path[i],
          b = path[i + 1];
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      }
      half -= seg[i];
    }
    return path[0];
  }
  // Lendário do lugar (legendary do regions.js): { species, level, chance } ou null
  const LEGEND_CHANCE = 1 / 15;
  function legendOf(z) {
    const l = z.legendary;
    if (!l) return null;
    const o = typeof l === 'string' ? { species: l } : l;
    if (!SPECIES[o.species]) {
      SPECIES_WARNINGS.push(
        `regions.js: ${z.id}: lendário ${o.species} não existe no species.js`,
      );
      return null;
    }
    if (!SPECIES[o.species].legendary)
      SPECIES_WARNINGS.push(
        `regions.js: ${z.id}: ${o.species} sem legendary: true no species.js (pode aparecer como selvagem comum em lugar de pool vazio)`,
      );
    const lv = Math.max(1, Math.min(100, Math.round(Number(o.level) || 50)));
    const chance = Number(o.chance) > 0 ? Math.min(1, Number(o.chance)) : LEGEND_CHANCE;
    const chase = Math.max(0, Math.round(Number(o.chase) || 0)); // some no mato N vezes antes da luta
    return { species: o.species, level: lv, chance, chase };
  }
  const ZONES = RD.ZONES.filter((z) => z && z.id).map((z) => ({
    ...z,
    path: okPath(z.path) ? z.path : null,
    label: { top: 'up', bottom: 'down' }[z.label] || z.label,
    region: z.region || REGIONS[0].id,
    kind: z.kind || 'rota',
    biome: z.biome || BIOME_OF_KIND[z.kind] || 'campina',
    // unlock: nível (número) ou { level, badges, gym }: nível do líder, nº de insígnias e/ou a insígnia de um ginásio
    unlock:
      (z.unlock && typeof z.unlock === 'object' ? z.unlock.level : z.unlock) ||
      1,
    needBadges:
      (z.unlock && typeof z.unlock === 'object' && Number(z.unlock.badges)) ||
      0,
    needGym: (z.unlock && typeof z.unlock === 'object' && z.unlock.gym) || null,
    needItem:
      (z.unlock && typeof z.unlock === 'object' && z.unlock.item) || null, // item-chave na mochila
    wild: z.wild !== false,
    levels: z.levels || [2, 5],
    at: okPath(z.path) ? pathMid(z.path) : z.at || [0, 0],
    links: (z.links || []).map((l) => (typeof l === 'string' ? { to: l } : l)),
    pool: z.pool || {},
    legend: legendOf(z),
  }));
  if (!ZONES.length)
    throw new Error('shared/regions.js está sem lugares (ZONES).');
  const zoneById = (id) => ZONES.find((z) => z.id === id) || null;
  const regionOf = (z) => REGIONS.find((r) => r.id === z.region) || REGIONS[0];
  /** Bioma de um lugar (id ou objeto): o visual da faixa e os eventos do caminho. */
  const biomeOf = (z) => {
    const zz = typeof z === 'string' ? zoneById(z) : z;
    return zz ? zz.biome : typeof z === 'string' ? z : 'campina';
  };
  /** O lugar tem bichos selvagens? (cidades não) */
  const hasWild = (z) => {
    const zz = typeof z === 'string' ? zoneById(z) : z;
    return !!zz && zz.kind !== 'cidade' && zz.wild !== false;
  };
  /** O id do lugar bate com `key` (id do lugar ou nome de bioma)? Usado em zones/fishing/evoluções/MTs. */
  const zoneMatches = (zoneId, key) =>
    !!key && (key === zoneId || key === biomeOf(zoneId));

  /**
   * Encontros do banco pra um lugar: campo encounters do regions.js ('MAP_ROUTE1' ou lista) ou, sem ele, pelo
   * nome (rota -> route; os andares e partes do mesmo lugar somam: MT_MOON_1F, _B1F... ROUTE21_NORTH/_SOUTH).
   * Versão: version da região (padrão FireRed). Devolve { land, water, fishing, maps } ou null.
   */
  function encountersFor(z) {
    const E = DB.encounters || {};
    const keys = Object.keys(E);
    if (!keys.length) return null;
    let maps;
    if (z.encounters)
      maps = []
        .concat(z.encounters)
        .map((m) => dbKey(String(m).replace(/^MAP_/, '')))
        .filter((k) => E[k]);
    else {
      const bases = [
        ...new Set(
          [dbKey(z.id), dbKey(z.name)].map((k) => k.replace(/^rota/, 'route')),
        ),
      ].filter(Boolean);
      maps = keys.filter((k) =>
        bases.some(
          (b) =>
            k === b ||
            (k.startsWith(b) &&
              /^(b?\d+f|north|south|east|west|center)$/.test(
                k.slice(b.length),
              )),
        ),
      );
    }
    if (!maps.length) return null;
    const ver =
      (REGIONS.find((r) => r.id === z.region) || {}).version || 'FireRed';
    const out = { land: [], water: [], fishing: [], maps };
    for (const k of maps) {
      const v =
        E[k][ver] || E[k].FireRed || E[k].default || Object.values(E[k])[0];
      out.land.push(...v.land);
      out.water.push(...v.water);
      out.fishing.push(...v.fishing);
    }
    return out;
  }
  for (const z of ZONES) {
    if (!hasWild(z)) {
      z.pool = {};
      continue;
    }
    // tudo soma: encontros do banco (chance de cada slot, em %) + pool do regions.js + zones das espécies
    const pool = {};
    const add = (id, w) => {
      if (SPECIES[id] && w > 0) pool[id] = (pool[id] || 0) + w;
    };
    const enc = encountersFor(z);
    if (enc) {
      z.wildLevels = {};
      z.fishPool = {};
      z.fishLevels = {};
      const land = z.kind === 'agua' || !enc.land.length ? enc.water : enc.land; // lugar de água: surfando
      const lv = (obj, id, a, b) => {
        const o = obj[id];
        obj[id] = o ? [Math.min(o[0], a), Math.max(o[1], b)] : [a, b];
      };
      for (const sl of land) {
        const id = ID_BY_KEY[sl.species];
        if (!SPECIES[id]) continue;
        add(id, sl.rate);
        lv(z.wildLevels, id, sl.min, sl.max);
      }
      for (const sl of enc.fishing) {
        const id = ID_BY_KEY[sl.species];
        if (!SPECIES[id]) continue;
        z.fishPool[id] = (z.fishPool[id] || 0) + sl.rate;
        lv(z.fishLevels, id, sl.min, sl.max);
      }
      const all = Object.values(z.wildLevels);
      if (all.length)
        z.levels = [
          Math.min(...all.map((x) => x[0])),
          Math.max(...all.map((x) => x[1])),
        ];
      z.encounterMaps = enc.maps;
    }
    for (const [id, w] of Object.entries(z.pool)) add(id, w);
    for (const [id, d] of Object.entries(SD.SPECIES)) {
      if (!d.zones) continue;
      add(id, d.zones[z.id] ?? d.zones[z.biome]);
    }
    if (!Object.keys(pool).length) {
      for (const id of SPECIES_ORDER)
        if (!prevOf(id) && !SPECIES[id].legendary) pool[id] = 1;
      if (!Object.keys(pool).length)
        SPECIES_ORDER.forEach((id) => {
          pool[id] = 1;
        });
    }
    z.pool = pool;
  }
  /** Retângulo da região no mapa do mundo, em células: area do regions.js ou a volta dos lugares + margem (null = vazia). */
  function regionArea(r) {
    if (Array.isArray(r.area) && r.area.length === 4) return r.area;
    const zs = ZONES.filter((z) => z.region === r.id);
    if (!zs.length) return null; // região vazia: fica fora do mapa
    const pts = zs.flatMap((z) => (z.path ? z.path : [z.at]));
    const xs = pts.map((q) => q[0]),
      ys = pts.map((q) => q[1]);
    return [
      Math.min(...xs) - 2,
      Math.min(...ys) - 2,
      Math.max(...xs) + 2,
      Math.max(...ys) + 2,
    ];
  }
  const START_ZONE = (
    zoneById(REGIONS[0].start) ||
    ZONES.find(hasWild) ||
    ZONES[0]
  ).id;
  // o lugar com selvagens mais fácil (menor nível), não o primeiro da lista do regions.js: a ordem lá
  // é só a de escrita (o primeiro com selvagens era a Cerulean Cave, e a 1ª luta virava um Parasect)
  const easiest = (zs) =>
    zs
      .filter(hasWild)
      .sort(
        (a, b) => a.levels[0] - b.levels[0] || a.levels[1] - b.levels[1],
      )[0];
  const FIRST_WILD = easiest(ZONES.filter((z) => !regionOf(z).locked)) ||
    easiest(ZONES) || {
      ...ZONES[0],
      kind: 'rota',
      pool: Object.fromEntries(SPECIES_ORDER.map((id) => [id, 1])),
    }; // só cidades no regions.js: ainda dá pra lutar

  const SHOP = {
    // Cápsulas (ball: true). mult = multiplicador fixo; os efeitos especiais estão em ballMult().
    'poke-ball': { name: 'Pokeball', price: 20, mult: 1, ball: true },
    'premier-ball': { name: 'Premier Ball', price: 20, mult: 1, ball: true },
    'great-ball': { name: 'Great Ball', price: 60, mult: 1.8, ball: true },
    'ultra-ball': { name: 'Ultra Ball', price: 150, mult: 2.5, ball: true },
    'quick-ball': {
      name: 'Quick Ball',
      price: 100,
      mult: 1,
      ball: true,
      quick: 4,
    }, // 4× nos primeiros 5 s da luta
    'timer-ball': {
      name: 'Timer Ball',
      price: 100,
      mult: 1,
      ball: true,
      timer: 4,
    }, // cresce com a luta, até 4×
    'dusk-ball': {
      name: 'Dusk Ball',
      price: 100,
      mult: 1,
      ball: true,
      night: 3,
    }, // 3× de noite ou na caverna
    'net-ball': { name: 'Net Ball', price: 100, mult: 1, ball: true, net: 3 }, // 3× em água e inseto
    'heal-ball': {
      name: 'Heal Ball',
      price: 60,
      mult: 1,
      ball: true,
      heal: true,
    }, // capturado sai com HP cheio
    'luxury-ball': { name: 'Luxury Ball', price: 100, mult: 1, ball: true }, // não muda a chance, mas aumenta o carinho
    'dive-ball': {
      name: 'Dive Ball',
      price: 100,
      mult: 1,
      ball: true,
      dive: 3,
    }, // 3× em água (pescado na água ou no Lago)
    'repeat-ball': {
      name: 'Repeat Ball',
      price: 100,
      mult: 1,
      ball: true,
      repeat: 3,
    }, // 3× se já capturou essa espécie
    'nest-ball': {
      name: 'Nest Ball',
      price: 100,
      mult: 1,
      ball: true,
      nest: 3,
    }, // 3× se o nível do selvagem for menor que o do líder
    'lure-ball': {
      name: 'Lure Ball',
      price: 100,
      mult: 1,
      ball: true,
      lure: 3,
    }, // 3× se o selvagem for pescado
    'master-ball': {
      name: 'Master Ball',
      price: 30000,
      mult: 1,
      ball: true,
      master: true,
    }, // nunca falha
    // Itens de esforço: +1 nível de esforço, cada um numa faixa (como no Legends: Arceus).
    esforco1: { name: 'Pó de Esforço', price: 40, grit: [0, 2] },
    esforco2: { name: 'Cascalho de Esforço', price: 120, grit: [3, 5] },
    esforco3: { name: 'Pedrisco de Esforço', price: 300, grit: [6, 8] },
    esforco4: { name: 'Rocha de Esforço', price: 800, grit: [9, 9] },
    // Itens de evolução (evo: true): usados na EQUIPE em quem evolui com eles (shared/species.js).
    pedra_fogo: { name: 'Pedra de Fogo', price: 1500, evo: true },
    pedra_agua: { name: 'Pedra da Água', price: 1500, evo: true },
    pedra_folha: { name: 'Pedra da Folha', price: 1500, evo: true },
    pedra_trovao: { name: 'Pedra do Trovão', price: 1500, evo: true },
    pedra_lua: { name: 'Pedra da Lua', price: 1500, evo: true },
    // Faz o papel da troca: quem evolui "por troca" (trade: true no species.js) evolui ao usar este item.
    // Item-chave (key): compra uma vez e não se gasta. Com held (ex.: Metal Coat), o bicho precisa segurar o item.
    cabo_ligacao: {
      name: 'Cabo de Ligação',
      price: 800,
      evo: true,
      trade: true,
      key: true,
      desc: 'Liga com outro jogo pra uma troca: quem evolui por troca evolui na hora. Não se gasta.',
    },
  };
  // Itens de história (sem preço: não estão na loja). Ganhos nos eventos do shared/story.js.
  SHOP.ss_ticket = {
    name: 'Ticket do S.S. Anne',
    short: 'Ticket',
    key: true,
    story: true,
    hint: "presente do Bill, em Bill's House, depois de vencer a Liga",
    desc: 'Passagem do navio S.S. Anne, presente do Bill. Leva até a Faraway Island.',
  };
  const GRIT_ITEMS = ['esforco1', 'esforco2', 'esforco3', 'esforco4'];

  // ---------- Itens do banco (db/) ----------
  // Remédios e outros de uso (med): efeito lido da descrição ("by 20 points", "fully restores"...) ou do
  // db/efeitos.json. Pedras (evo). Itens com efeito de segurar viram itens de segurar (HELD). Cápsulas,
  // MTs, itens-chave e cartas ficam de fora (o jogo tem os próprios). Preço = preço do arquivo / 10.
  const STAT_WORD = {
    hp: 'hp',
    attack: 'atk',
    defense: 'def',
    speed: 'spd',
    'sp. atk': 'mag',
    'sp. def': 'res',
  };
  function medFromDb(it) {
    const d = it.desc.toLowerCase();
    const fx = {};
    if (it.fieldUse === 'FieldUseFunc_RareCandy') fx.level = 1;
    const vit = d.match(
      /raises the base (hp|attack|defense|speed|sp\. atk|sp\. def)/,
    );
    if (vit) fx.effort = STAT_WORD[vit[1]];
    if (/revive/.test(d)) fx.revive = /fully/.test(d) ? 1 : 0.5;
    if (/revives all/.test(d)) fx.all = true;
    if (!fx.revive) {
      if (/fully restores (the )?hp/.test(d)) fx.heal = 'full';
      else {
        const m = d.match(/(?:hp[^.]*?by|restore) (\d+) (?:points|hp)/);
        if (m) fx.heal = Number(m[1]);
      }
    }
    if (
      /\bpp\b/.test(d) &&
      !/maximum pp|pp of a selected move to its maximum/.test(d)
    ) {
      const m = d.match(/(\d+) (?:points|pp)/);
      fx.pp = /fully restores/.test(d) || !m ? 'full' : Number(m[1]);
      fx.ppAll = /all moves/.test(d);
    }
    if (/any status|all the status|any problem/.test(d)) fx.cure = 'all';
    else if (/poison/.test(d)) fx.cure = 'veneno';
    else if (/paraly/.test(d)) fx.cure = 'paralisia';
    else if (/burn/.test(d)) fx.cure = 'queimadura';
    else if (/froz|thaw|defrost/.test(d)) fx.cure = 'congelado';
    else if (/awaken|wake up|sleep/.test(d)) fx.cure = 'sono';
    return fx;
  }
  const POWER_TYPE = {
    BUG: 'inseto',
    STEEL: 'aco',
    GROUND: 'terra',
    ROCK: 'pedra',
    GRASS: 'planta',
    DARK: 'sombrio',
    FIGHTING: 'lutador',
    ELECTRIC: 'eletrico',
    WATER: 'agua',
    FLYING: 'voador',
    POISON: 'veneno',
    ICE: 'gelo',
    GHOST: 'fantasma',
    PSYCHIC: 'psiquico',
    FIRE: 'fogo',
    DRAGON: 'dragao',
    NORMAL: 'normal',
  };
  function heldFromDb(it) {
    const h = it.holdEffect.replace(/^HOLD_EFFECT_/, ''),
      p = it.holdParam;
    const pw = h.match(/^(\w+)_POWER$/);
    if (pw && POWER_TYPE[pw[1]])
      return {
        typeBoost: { type: POWER_TYPE[pw[1]], mult: 1 + (p || 10) / 100 },
      };
    switch (h) {
      case 'RESTORE_HP':
        return { berryHealHp: p || 10 };
      case 'CURE_PAR':
        return { berryCure: 'paralisia' };
      case 'CURE_SLP':
        return { berryCure: 'sono' };
      case 'CURE_PSN':
        return { berryCure: 'veneno' };
      case 'CURE_BRN':
        return { berryCure: 'queimadura' };
      case 'CURE_FRZ':
        return { berryCure: 'congelado' };
      case 'CURE_CONFUSION':
        return { berryCure: 'confusao' };
      case 'CURE_STATUS':
        return { berryCure: true };
      case 'LEFTOVERS':
        return { leftovers: true };
      case 'SCOPE_LENS':
        return { crit: 1 };
      case 'LUCKY_EGG':
        return { xpMult: 1.5 };
      case 'DOUBLE_PRIZE':
        return { coinMult: 2 };
      case 'FRIENDSHIP_UP':
        return { friendMult: 1.5 };
      case 'EVASION_UP':
        return { evaMult: 1 - (p || 10) / 100 };
      case 'CHOICE_BAND':
        return { catBoost: { cat: 'fisico', mult: 1.5 } };
      case 'FOCUS_BAND':
        return { focusChance: (p || 10) / 100 };
      // bagas de aperto: com 1/4 do HP, sobem um atributo (1×)
      case 'ATTACK_UP':
        return { pinch: 'atk' };
      case 'DEFENSE_UP':
        return { pinch: 'def' };
      case 'SPEED_UP':
        return { pinch: 'spd' };
      case 'SP_ATTACK_UP':
        return { pinch: 'mag' };
      case 'SP_DEFENSE_UP':
        return { pinch: 'res' };
      case 'CRITICAL_UP':
        return { pinch: 'crit' };
      case 'RANDOM_STAT_UP':
        return { pinch: 'random' };
      case 'QUICK_CLAW':
        return { quickClaw: (p || 20) / 100 };
      default:
        return null; // sem efeito no jogo (ainda dá pra segurar: serve de item pra evolução por troca)
    }
  }
  const DB_ITEMS = [];
  for (const it of DB.items || []) {
    if (
      /POKE_BALLS|TM_CASE|KEY_ITEMS/.test(it.pocket) ||
      it.fieldUse === 'FieldUseFunc_Mail'
    )
      continue;
    if (SHOP[it.id] || HELD[it.id]) continue; // não troca o que o jogo já tem
    const price = it.price > 0 ? Math.max(1, Math.round(it.price / 10)) : null;
    const over = (DB.effects || {})[it.itemId] || (DB.effects || {})[it.id];
    const hue = [...it.id].reduce(
      (a, ch) => (a * 31 + ch.charCodeAt(0)) % 360,
      7,
    );
    let used = false;
    if (it.fieldUse === 'FieldUseFunc_EvoItem') {
      SHOP[it.id] = {
        name: it.name,
        price,
        evo: true,
        desc: it.desc,
        pocket: it.pocket,
        db: true,
      };
      used = true;
    } else if (/Medicine|Ether|SacredAsh|RareCandy/.test(it.fieldUse) || over) {
      const fx = { ...medFromDb(it), ...(over || {}) };
      if (Object.keys(fx).length) {
        SHOP[it.id] = {
          name: it.name,
          price,
          med: fx,
          desc: it.desc,
          pocket: it.pocket,
          db: true,
        };
        used = true;
      }
    }
    if (it.holdEffect !== 'HOLD_EFFECT_NONE' || /trade/i.test(it.desc)) {
      const fx = heldFromDb(it);
      HELD[it.id] = {
        name: it.name,
        desc: it.desc + (fx ? '' : ' (sem efeito de segurar no jogo)'),
        price,
        hue,
        pocket: it.pocket,
        db: true,
        ...(fx || {}),
      };
      used = true;
    }
    if (used) DB_ITEMS.push(it.id);
  }
  // Focus Sash não existe na 3ª geração: entra aqui (com o HP cheio, aguenta com 1 de HP; 1× por luta).
  if (!HELD.focus_sash)
    HELD.focus_sash = {
      name: 'Focus Sash',
      desc: 'Com o HP cheio, aguenta com 1 de HP um golpe que nocautearia (1× por luta).',
      price: 350,
      hue: 10,
      sash: true,
    };
  // ---------- MTs e MOs do banco (db/) ----------
  // Com a tabela de MTs/MOs, elas substituem as MTs do moves.js: mt06 = MT06 (Toxic), mo01 = MO01 (Cut).
  // Quem aprende = a tabela (por espécie). MT com preço no arquivo de itens: à venda (preço / 10); sem preço
  // (as MOs): cai de batalha em qualquer lugar, como as exclusivas.
  {
    const found = {};
    for (const dbe of Object.values(DB.species || {}))
      for (const t of dbe.tmhm || []) {
        const m = String(t).match(/^(TM|HM)(\d+)_(\w+)$/);
        if (m)
          found[(m[1] === 'TM' ? 'mt' : 'mo') + m[2]] = {
            move: m[3].toLowerCase(),
            item: `ITEM_${m[1]}${m[2]}`,
            compat: [],
          };
      }
    for (const [k, dbe] of Object.entries(DB.species || {}))
      for (const t of dbe.tmhm || []) {
        const m = String(t).match(/^(TM|HM)(\d+)_/);
        const id = ID_BY_KEY[k];
        if (m && id)
          found[(m[1] === 'TM' ? 'mt' : 'mo') + m[2]].compat.push(id);
      }
    if (Object.keys(found).length) {
      for (const k of Object.keys(TMS)) delete TMS[k];
      for (const [tmId, t] of Object.entries(found).sort((a, b) =>
        a[0] < b[0] ? -1 : 1,
      )) {
        if (!MOVES[t.move]) {
          SPECIES_WARNINGS.push(
            `db: ${tmId.toUpperCase()} ensina "${t.move}", que não existe no moves.js nem no banco (ficou de fora)`,
          );
          continue;
        }
        const it = (DB.items || []).find((i) => i.itemId === t.item);
        const price =
          it && it.price > 0 ? Math.max(1, Math.round(it.price / 10)) : null;
        TMS[tmId] = {
          move: t.move,
          price,
          compat: t.compat,
          ...(price == null ? { drop: ['*'] } : {}),
          db: true,
        };
      }
    }
    // MT extra (fora do banco): Stealth Rock, pra qualquer bicho de Pedra ou Terra. À venda na loja.
    if (
      MOVES.stealth_rock &&
      !Object.values(TMS).some((t) => t.move === 'stealth_rock')
    )
      TMS.mt51 = {
        move: 'stealth_rock',
        price: 1500,
        compat: ['pedra', 'terra'],
      };
    if (
      MOVES.toxic_spikes &&
      !Object.values(TMS).some((t) => t.move === 'toxic_spikes')
    )
      TMS.mt52 = { move: 'toxic_spikes', price: 1500, compat: ['veneno'] };
    if (
      MOVES.sticky_web &&
      !Object.values(TMS).some((t) => t.move === 'sticky_web')
    )
      TMS.mt53 = { move: 'sticky_web', price: 1500, compat: ['inseto'] };
  }
  // Pedras do banco com o mesmo papel das pedras daqui: as daqui saem da loja e viram a do banco.
  const ITEM_SAME = {
    pedra_fogo: 'fire_stone',
    pedra_agua: 'water_stone',
    pedra_folha: 'leaf_stone',
    pedra_trovao: 'thunder_stone',
    pedra_lua: 'moon_stone',
  };
  for (const [pt, eng] of Object.entries(ITEM_SAME))
    if (SHOP[eng] && SHOP[eng].db && SHOP[pt])
      Object.assign(SHOP[pt], { hidden: true, alias: eng });
  /** Id "de verdade" de um item (pedra daqui -> a do banco, quando o banco tem). */
  const itemAlias = (id) => (SHOP[id] && SHOP[id].alias) || id;
  // Evoluções por item: nome em inglês sem item no banco -> pedra daqui; pedra daqui com banco -> a do banco.
  for (const sp of Object.values(SPECIES))
    for (const e of sp.evolutions) {
      if (!e.item) continue;
      if (!SHOP[e.item] && ITEM_ALIAS[e.item] && SHOP[ITEM_ALIAS[e.item]])
        e.item = ITEM_ALIAS[e.item];
      e.item = itemAlias(e.item);
    }

  // ---------- Ginásios (shared/gyms.js + treinadores do banco) ----------
  // Cada ginásio fica numa cidade; o time vem do banco (trainer: 'LEADER_X', do trainers.h/trainer_parties.h)
  // ou do próprio gyms.js (team). A insígnia conta pro unlock dos lugares (regions.js) e libera os `opens`.
  const TRAINERS = DB.trainers || {};
  /** Time de treinador (do banco ou do gyms.js) com espécies/golpes/itens que existem aqui. */
  function buildTeam(raw, warn) {
    const team = [];
    for (const m of raw || []) {
      const sp = SPECIES[m.species] ? m.species : ID_BY_KEY[dbKey(m.species)];
      if (!sp) {
        warn(
          `espécie "${m.species}" não existe no species.js (ficou de fora do time)`,
        );
        continue;
      }
      const moves = Array.isArray(m.moves)
        ? m.moves.filter((mv) => MOVES[mv])
        : null;
      if (Array.isArray(m.moves) && moves.length < m.moves.length)
        warn(
          `golpes que não existem no moves.js (ignorados): ${m.moves.filter((mv) => !MOVES[mv]).join(', ')}`,
        );
      const held = m.held && (HELD[m.held] || SHOP[m.held]) ? m.held : null;
      team.push({
        species: sp,
        level: Math.max(1, Math.min(100, Number(m.level) || 5)),
        moves: moves && moves.length ? moves : null,
        held,
        iv: m.iv ?? null,
      });
    }
    return team;
  }
  // Sprite do treinador na faixa (assets/sprites/trainers/<nome>.png, tira de quadros 16×32 do mapa):
  // o retrato do banco (.trainerPic) -> o sprite de mapa. Classes sem sprite próprio no pacote usam o mais
  // parecido. Vale primeiro um PNG com o id do treinador (trainers/youngster_ben.png) ou com o nome do
  // retrato (trainers/super_nerd.png), se existir.
  const TRAINER_SPRITE = {
    youngster: 'youngster',
    bug_catcher: 'bug_catcher',
    lass: 'lass',
    sailor: 'sailor',
    camper: 'camper',
    picnicker: 'picnicker',
    pokemaniac: 'poke_maniac',
    super_nerd: 'man',
    hiker: 'hiker',
    biker: 'biker',
    burglar: 'balding_man',
    engineer: 'worker_m',
    fisherman: 'fisher',
    swimmer_m: 'swimmer_m_land',
    swimmer_f: 'swimmer_f_land',
    cue_ball: 'fat_man',
    gamer: 'old_man_1',
    beauty: 'beauty',
    psychic_m: 'boy',
    psychic_f: 'woman_1',
    rocker: 'rocker',
    juggler: 'man',
    tamer: 'balding_man',
    bird_keeper: 'boy',
    black_belt: 'black_belt',
    scientist: 'scientist',
    rocket_grunt_m: 'rocket_m',
    rocket_grunt_f: 'rocket_f',
    cooltrainer_m: 'cooltrainer_m',
    cooltrainer_f: 'cooltrainer_f',
    gentleman: 'gentleman',
    channeler: 'channeler',
    pokemon_ranger_m: 'cooltrainer_m',
    pokemon_ranger_f: 'cooltrainer_f',
    aroma_lady: 'woman_2',
    ruin_maniac: 'hiker',
    lady: 'woman_3',
    pokemon_breeder: 'woman_1',
    tuber_m: 'tuber_m_land',
    tuber_f: 'tuber_f',
    crush_girl: 'crush_girl',
    painter: 'woman_2',
    rich_boy: 'rich_boy',
    leader_brock: 'brock',
    leader_misty: 'misty',
    leader_lt_surge: 'lt_surge',
    leader_erika: 'erika',
    leader_koga: 'koga',
    leader_sabrina: 'sabrina',
    leader_blaine: 'blaine',
    leader_giovanni: 'giovanni',
    elite_four_lorelei: 'lorelei',
    elite_four_bruno: 'bruno',
    elite_four_agatha: 'agatha',
    elite_four_lance: 'lance',
    rival_early: 'blue',
    rival_late: 'blue',
    champion_rival: 'blue',
    red: 'red_normal',
    leaf: 'green_normal',
    professor_oak: 'prof_oak',
  };
  /** Nomes de sprite pra tentar, na ordem: o do gyms.js, o id do treinador, o retrato e o mapa acima. */
  const trainerSprites = (id, pic, own = null) =>
    [
      ...new Set(
        [own, id && String(id).toLowerCase(), pic, pic && TRAINER_SPRITE[pic]]
          .filter(Boolean)
          .map(String),
      ),
    ];

  // ---------- Combos (sets) dos treinadores ----------
  // Conjuntos de golpes + item que viram armadilhas na mão da IA dos treinadores. No gyms.js:
  // sets: { especie: 'endeavor' }. Treinador de rota às vezes vem com um (ROUTE_SET_CHANCE), num bicho da
  // lista `species` do combo. Golpe entre colchetes = o primeiro que existir; 'OHKO' = o golpe de nocaute
  // que combina com o tipo. O resto das vagas fica com os golpes de dano que ele já tinha.
  const TRAINER_SETS = {
    endeavor: {
      name: 'Faixa + Endeavor',
      held: 'focus_sash',
      moves: ['endeavor', 'quick_attack'],
      species: ['rattata', 'raticate', 'meowth', 'persian', 'spearow', 'fearow', 'doduo', 'dodrio', 'pidgey', 'pidgeotto'],
    },
    desespero: {
      name: 'Endure + Flail',
      held: 'salac_berry',
      moves: ['endure', ['reversal', 'flail']],
      species: ['magikarp', 'krabby', 'kingler', 'mankey', 'primeape', 'machop', 'machoke', 'machamp', 'hitmonlee', 'pinsir', 'tauros', 'poliwrath'],
    },
    laco: {
      name: 'Faixa + Destiny Bond',
      held: 'focus_sash',
      moves: ['destiny_bond'],
      species: ['gastly', 'haunter', 'gengar', 'koffing', 'weezing'],
    },
    contra: {
      name: 'Faixa + Counter/Mirror Coat',
      held: 'focus_sash',
      moves: ['counter', 'mirror_coat'],
      species: ['mr_mime', 'hitmonchan', 'chansey', 'clefable', 'wigglytuff', 'snorlax', 'slowbro'],
    },
    ohko: {
      name: 'Lock-On + nocaute',
      held: 'quick_claw',
      moves: [['mind_reader', 'lock_on'], 'OHKO'],
      species: ['diglett', 'dugtrio', 'nidoking', 'rhyhorn', 'rhydon', 'lapras', 'cloyster', 'dewgong', 'kingler', 'pinsir', 'seaking'],
    },
    perish: {
      name: 'Perish Song + Mean Look',
      held: 'leftovers',
      moves: ['perish_song', 'mean_look', 'protect'],
      species: ['lapras', 'gengar', 'haunter', 'gastly'],
    },
    sono: {
      name: 'Rest + Chesto',
      held: 'chesto_berry',
      moves: ['rest', 'curse'],
      species: ['snorlax', 'slowbro', 'slowpoke', 'muk', 'vaporeon', 'lapras'],
    },
    parafusao: {
      name: 'Paralisia + confusão',
      held: 'bright_powder',
      moves: ['thunder_wave', 'swagger', 'double_team'],
      species: ['pikachu', 'raichu', 'jolteon', 'electabuzz', 'magneton', 'electrode', 'gengar'],
    },
  };
  // espécies do combo com o id daqui (mr_mime -> mrmime); as que não existem saem da lista
  for (const st of Object.values(TRAINER_SETS))
    st.species = st.species
      .map((x) => (SPECIES[x] ? x : ID_BY_KEY[dbKey(x)]))
      .filter(Boolean);
  /** O golpe de nocaute que combina com quem usa. */
  function ohkoFor(c) {
    const t = typesOf(c);
    if (t.includes('terra')) return 'fissure';
    if (t.includes('gelo')) return 'sheer_cold';
    if (t.includes('inseto') || c.species === 'kingler') return 'guillotine';
    return 'horn_drill';
  }
  /** Põe o combo no bicho (golpes + item). Devolve true se aplicou. */
  function applySet(c, setId) {
    const st = TRAINER_SETS[setId];
    if (!st) return false;
    const want = st.moves
      .map((mv) =>
        mv === 'OHKO'
          ? ohkoFor(c)
          : Array.isArray(mv)
            ? mv.find((x) => MOVES[x])
            : mv,
      )
      .filter((id) => id && MOVES[id]);
    // o resto: os golpes que ele já tinha. O melhor de dano, depois os que causam status (Toxic,
    // Hypnosis...), depois os outros de dano e por fim o resto
    const old = c.moves.filter((id) => !want.includes(id) && MOVES[id]);
    const dmg = old
      .filter((id) => MOVES[id].cat !== 'status')
      .sort((a, b) => moveValue(c, b) - moveValue(c, a));
    const inflict = old.filter(
      (id) => MOVES[id].cat === 'status' && MOVES[id].effect && MOVES[id].effect.status,
    );
    const rest = [
      ...new Set([
        ...dmg.slice(0, 1),
        ...inflict,
        ...dmg.slice(1),
        ...old,
      ]),
    ];
    c.moves = [...want, ...rest].slice(0, 4);
    for (const id of c.moves) if (!c.known.includes(id)) c.known.push(id);
    c.pp = Object.fromEntries(c.moves.map((id) => [id, MOVES[id].pp]));
    if (st.held && HELD[st.held]) c.held = st.held;
    c.trainerSet = setId;
    return true;
  }
  /** sets: { especie: 'combo' } do gyms.js -> o combo em cada bicho daquela espécie do time. */
  function trainerSets(raw, team, warn) {
    if (!raw || typeof raw !== 'object') return team;
    return team.map((m) => {
      const key = Object.keys(raw).find(
        (k) => k === m.species || ID_BY_KEY[dbKey(k)] === m.species,
      );
      if (!key) return m;
      if (!TRAINER_SETS[raw[key]]) {
        warn(
          `sets: combo "${raw[key]}" não existe (use ${Object.keys(TRAINER_SETS).join(', ')})`,
        );
        return m;
      }
      return { ...m, set: raw[key] };
    });
  }

  // Estratégias que a IA dos treinadores aceita (strategy no gyms.js) e o que cada uma favorece.
  const STRATEGIES = ['hazards', 'status', 'setup', 'stall', 'offense'];
  /** strategy: 'x' ou ['x', 'y'] -> lista válida (avisa as desconhecidas). */
  function trainerStrategy(raw, warn) {
    const list = (Array.isArray(raw) ? raw : raw ? [raw] : []).map(String);
    for (const x of list)
      if (!STRATEGIES.includes(x))
        warn(
          `strategy "${x}" não existe (use ${STRATEGIES.join(', ')}; ficou de fora)`,
        );
    return list.filter((x) => STRATEGIES.includes(x));
  }
  /** items: ['hyper_potion', ...] ou { hyper_potion: 2 } -> lista de remédios da loja (avisa os outros). */
  function trainerItems(raw, warn) {
    const list = Array.isArray(raw)
      ? raw
      : raw && typeof raw === 'object'
        ? Object.entries(raw).flatMap(([k, n]) =>
            Array(Math.max(0, Number(n) || 0)).fill(k),
          )
        : [];
    return list.filter((id) => {
      const ok = SHOP[id] && SHOP[id].med && (SHOP[id].med.heal || SHOP[id].med.cure);
      if (!ok) warn(`item "${id}" não é um remédio de HP/status (ficou de fora)`);
      return ok;
    });
  }
  /** teach: { especie: ['golpe', ...] } -> golpes extras por espécie do time (avisa golpe desconhecido). */
  function trainerTeach(raw, team, warn) {
    if (!raw || typeof raw !== 'object') return team;
    return team.map((m) => {
      const key = Object.keys(raw).find(
        (k) => k === m.species || ID_BY_KEY[dbKey(k)] === m.species,
      );
      if (!key) return m;
      const extra = [].concat(raw[key]).filter((id) => {
        if (!MOVES[id]) warn(`teach: golpe "${id}" não existe (ficou de fora)`);
        return !!MOVES[id];
      });
      return extra.length ? { ...m, teach: extra } : m;
    });
  }
  const GYMS = [];
  (GD.GYMS || []).forEach((g, i) => {
    if (!g || !g.zone) return;
    const id = String(g.id || g.zone);
    const warn = (msg) => SPECIES_WARNINGS.push(`gyms.js: ${id}: ${msg}`);
    const tid = g.trainer ? String(g.trainer).replace(/^TRAINER_/, '') : null;
    const tr = tid ? TRAINERS[tid] : null;
    if (tid && !tr)
      warn(
        `treinador "${tid}" não está no banco (coloque o trainers.h e o trainer_parties.h do decomp em db/ e rode npm run db)`,
      );
    const team = trainerSets(
      g.sets,
      trainerTeach(
        g.teach,
        buildTeam(
          Array.isArray(g.team) && g.team.length ? g.team : tr ? tr.party : [],
          warn,
        ),
        warn,
      ),
      warn,
    );
    if (!team.length) warn('time vazio (sem trainer do banco nem team)');
    if (!ZONES.some((z) => z.id === g.zone))
      warn(`cidade "${g.zone}" não existe no regions.js`);
    // tipo da insígnia: o do gyms.js ou o mais comum do time
    const typeCount = {};
    for (const m of team)
      for (const t of SPECIES[m.species].types)
        typeCount[t] = (typeCount[t] || 0) + 1;
    const type =
      (g.type && fixType(id, g.type, true)) ||
      Object.keys(typeCount).sort((a, b) => typeCount[b] - typeCount[a])[0] ||
      'normal';
    const top = team.reduce((a, m) => Math.max(a, m.level), 1);
    GYMS.push({
      id,
      zone: g.zone,
      order: i + 1,
      leader: g.leader || (tr && tr.name) || `Líder ${i + 1}`,
      badge: g.badge || `Insígnia ${i + 1}`,
      type,
      team,
      top,
      reward: Number(g.reward) || top * 50,
      tm: g.tm && TMS[g.tm] ? g.tm : null,
      opens: (g.opens || []).filter((z) => {
        const ok = ZONES.some((x) => x.id === z);
        if (!ok) warn(`opens: lugar "${z}" não existe`);
        return ok;
      }),
      need: Math.max(0, Number(g.need) || 0), // insígnias que precisa ter pra desafiar
      rematch: g.rematch !== false,
      items: trainerItems(g.items ?? (tr && tr.items), warn), // remédios que o líder usa na luta
      sprite: trainerSprites(tid, tr && tr.pic, g.sprite), // sprite na faixa (trainers/<nome>.png)
      strategy: trainerStrategy(g.strategy, warn),
      intro: g.intro || null,
      lose: g.lose || null,
      win: g.win || null,
    });
  });
  const gymById = (id) => GYMS.find((g) => g.id === id) || null;
  const gymAt = (zoneId) => GYMS.find((g) => g.zone === zoneId) || null;
  /** Ginásio cuja insígnia libera o lugar (opens), ou null. */
  const gymOpening = (zoneId) =>
    GYMS.find((g) => g.opens.includes(zoneId)) || null;
  // Liga (LEAGUE no gyms.js): os membros em sequência, sem curar entre as lutas. O treinador de cada
  // um pode depender do inicial do jogador ({ inicial: 'TRAINER' }, como o rival) e ter outro time na
  // revanche (depois de ser campeão).
  const LEAGUE = (() => {
    const L = GD.LEAGUE;
    if (!L || !L.zone || !Array.isArray(L.members) || !L.members.length)
      return null;
    const warnL = (msg) => SPECIES_WARNINGS.push(`gyms.js: LEAGUE: ${msg}`);
    if (!ZONES.some((z) => z.id === L.zone))
      warnL(`lugar "${L.zone}" não existe no regions.js`);
    // { team, leader, missing } de um trainer (id do banco) ou de uma lista pronta; missing = espécies
    // que não existem aqui (o time fica desfalcado)
    const side = (src, label, quiet) => {
      const missing = [];
      const w = (m) => {
        const sp = m.match(/^espécie "([^"]+)"/);
        if (sp) missing.push(sp[1]);
        else warnL(`${label}: ${m}`);
      };
      if (Array.isArray(src))
        return { team: buildTeam(src, w), leader: null, missing, items: [] };
      const tid = String(src).replace(/^TRAINER_/, ''),
        tr = TRAINERS[tid];
      if (!tr) {
        warnL(`${label}: treinador "${tid}" não está no banco`);
        return null;
      }
      const r = {
        team: buildTeam(tr.party, w),
        leader: tr.name,
        missing,
        items: tr.items || [],
        sprite: trainerSprites(tid, tr.pic),
      };
      if (missing.length && !quiet)
        warnL(
          `${label} (${tid}): espécies que não existem no species.js (ficaram de fora): ${missing.join(', ')}`,
        );
      return r;
    };
    // trainer/rematch: id, lista, ou { inicial: id|lista } (vira um mapa por inicial). Revanche (rematch)
    // só vale com o time completo; com espécie faltando, a revanche repete o time da primeira vez.
    const variants = (src, label, rematch) => {
      if (!src) return null;
      const entries =
        typeof src === 'object' && !Array.isArray(src)
          ? Object.entries(src)
          : [['*', src]];
      const out = {},
        gaps = new Set();
      for (const [st, v] of entries) {
        const sp = st === '*' ? '*' : SPECIES[st] ? st : ID_BY_KEY[dbKey(st)];
        if (!sp) {
          warnL(`${label}: inicial "${st}" não existe no species.js`);
          continue;
        }
        const r = side(v, st === '*' ? label : `${label}/${st}`, rematch);
        if (!r || !r.team.length) continue;
        if (rematch && r.missing.length) {
          r.missing.forEach((x) => gaps.add(x));
          continue;
        }
        out[sp] = r;
      }
      if (gaps.size)
        warnL(
          `${label}: a revanche precisa de ${[...gaps].join(', ')} no species.js; até lá, repete o time da primeira vez`,
        );
      return Object.keys(out).length ? out : null;
    };
    const members = L.members
      .map((m, i) => {
        const tr0 =
          typeof m.trainer === 'string' &&
          TRAINERS[m.trainer.replace(/^TRAINER_/, '')];
        const label =
          m.leader || (tr0 && tr0.name) || m.title || `membro ${i + 1}`;
        const first = variants(m.trainer || m.team, label);
        if (!first) {
          warnL(`${label}: time vazio`);
          return null;
        }
        const wl = (msg) => warnL(`${label}: ${msg}`);
        return {
          sprite: m.sprite || null,
          strategy: trainerStrategy(m.strategy, wl),
          itemsOverride: m.items != null ? trainerItems(m.items, wl) : null,
          teach: m.teach || null,
          sets: m.sets || null,
          title:
            m.title ||
            (i === L.members.length - 1 ? 'Campeão' : 'Elite dos Quatro'),
          leader: m.leader || null,
          first,
          again: variants(m.rematch, label, true),
          intro: m.intro || null,
          win: m.win || null,
          lose: m.lose || null,
        };
      })
      .filter(Boolean);
    if (!members.length) return null;
    const top = Math.max(
      ...members.flatMap((m) =>
        Object.values(m.first).flatMap((v) => v.team.map((x) => x.level)),
      ),
    );
    return {
      id: 'liga',
      zone: L.zone,
      name: L.name || 'Liga',
      members,
      need: L.need != null ? Math.max(0, Number(L.need) || 0) : GYMS.length, // padrão: todas as insígnias
      reward: Number(L.reward) || top * 100,
      intro: L.intro || null,
      win: L.win || null,
    };
  })();
  const leagueAt = (zoneId) =>
    LEAGUE && LEAGUE.zone === zoneId ? LEAGUE : null;

  for (const z of ZONES)
    if (z.needGym && !gymById(z.needGym))
      SPECIES_WARNINGS.push(
        `regions.js: ${z.id}: unlock.gym "${z.needGym}" não existe no gyms.js`,
      );

  // Avisos do species.js (não quebram o jogo, mas algo não vai funcionar como esperado).
  for (const [id, d] of Object.entries(SD.SPECIES)) {
    if (!d.dex) warnSp(id, 'sem ficha da Dex (dex)');
    if (typeof d.catch !== 'number' || d.catch < 0 || d.catch > 1)
      warnSp(id, `catch "${d.catch}" deveria ser de 0 a 1`);
    if (typeof d.xp !== 'number') warnSp(id, 'sem xp');
    for (const e of SPECIES[id].evolutions) {
      if (!SPECIES[e.to]) warnSp(id, `evolui pra "${e.to}", que não existe`);
      if (e.item && !SHOP[e.item])
        warnSp(id, `item de evolução "${e.item}" não existe na loja (SHOP)`);
      if (
        !e.item &&
        e.level == null &&
        !e.temporary &&
        !e.friendship &&
        !e.trade
      )
        warnSp(
          id,
          `evolução pra "${e.to}" sem level, item, carinho ou troca (nunca acontece)`,
        );
      if (e.held && !HELD[e.held] && !SHOP[e.held])
        warnSp(id, `item segurado "${e.held}" da evolução não existe`);
    }
    if (FROM_DB[id].learnset) continue; // golpes do banco: avisados juntos logo abaixo
    const missing = new Set();
    for (const list of Object.values(RAW_LEARNSET[id] || {}))
      for (const m of list || []) if (!MOVES[m]) missing.add(m);
    if (missing.size)
      warnSp(
        id,
        `golpes que não existem no moves.js (ignorados): ${[...missing].join(', ')}`,
      );
  }
  {
    const miss = {};
    for (const id of Object.keys(SPECIES))
      if (FROM_DB[id].learnset)
        for (const list of Object.values(RAW_LEARNSET[id]))
          for (const m of list)
            if (!MOVES[m]) (miss[m] = miss[m] || new Set()).add(id);
    const list = Object.entries(miss).sort((a, b) => b[1].size - a[1].size);
    if (list.length)
      SPECIES_WARNINGS.push(
        `db: ${list.length} golpe(s) dos golpes por nível não existem no moves.js (ignorados, do mais usado pro menos): ${list.map(([m, set]) => `${m} (${set.size})`).join(', ')}`,
      );
  }
  {
    const list = Object.entries(MOVE_EFFECT_UNSUPPORTED).sort(
      (a, b) => b[1].length - a[1].length,
    );
    if (list.length)
      SPECIES_WARNINGS.push(
        `db: ${list.reduce((n, [, v]) => n + v.length, 0)} golpe(s) do banco com efeito sem equivalente aqui (viram golpe simples): ${list.map(([e, v]) => `${e} (${v.join(', ')})`).join('; ')}`,
      );
  }
  if (SPECIES_WARNINGS.length && typeof console !== 'undefined')
    console.warn(
      `species.js: ${SPECIES_WARNINGS.length} aviso(s)\n- ${SPECIES_WARNINGS.join('\n- ')}`,
    );
  const BALLS = Object.keys(SHOP).filter((id) => SHOP[id].ball); // na ordem da loja
  const DEFAULT_BALL = 'poke-ball'; // cápsula básica (save novo, compra automática, padrão)
  // ids antigos das cápsulas (saves de antes da troca de nomes) -> ids novos
  const OLD_BALLS = {
    capsula: 'poke-ball',
    super: 'great-ball',
    ultra: 'ultra-ball',
    rapida: 'quick-ball',
    relogio: 'timer-ball',
    noturna: 'dusk-ball',
    rede: 'net-ball',
    cura: 'heal-ball',
    mestra: 'master-ball',
  };
  /** Troca os ids antigos de cápsula na mochila e no ajuste da principal. */
  function migrateBalls(state) {
    const items = state.items || (state.items = {});
    for (const [old, id] of Object.entries(OLD_BALLS)) {
      if (items[old] != null) {
        items[id] = (items[id] || 0) + items[old];
        delete items[old];
      }
    }
    if (state.settings && OLD_BALLS[state.settings.ball])
      state.settings.ball = OLD_BALLS[state.settings.ball];
  }
  /** Quantas cápsulas (de todos os tipos) tem na mochila. */
  const ballCount = (state) =>
    BALLS.reduce((n, id) => n + (state.items[id] || 0), 0);

  /**
   * Multiplicador de captura da cápsula nesse momento.
   * ctx = { fightSeconds, zone, now, caught (já capturou a espécie), leadLevel }. wild.fished = 'agua'|'lava'.
   */
  function ballMult(item, wild, ctx = {}) {
    const b = SHOP[item] || SHOP[DEFAULT_BALL];
    let m = b.mult || 1;
    const secs = ctx.fightSeconds || 0;
    if (b.quick && secs < 5) m = b.quick;
    if (b.timer) m = Math.min(b.timer, 1 + Math.floor(secs / 5) * 0.3);
    if (b.night && (isNight(ctx.now) || biomeOf(ctx.zone) === 'caverna'))
      m = b.night;
    if (
      b.net &&
      wild &&
      typesOf(wild).some((t) => t === 'agua' || t === 'inseto')
    )
      m = b.net;
    if (b.dive && (wild?.fished === 'agua' || biomeOf(ctx.zone) === 'lago'))
      m = b.dive;
    if (b.repeat && ctx.caught) m = b.repeat;
    if (b.nest && wild && ctx.leadLevel && wild.level < ctx.leadLevel)
      m = b.nest;
    if (b.lure && wild?.fished) m = b.lure;
    return m;
  }
  /** Explicação curta do efeito da cápsula (loja/mochila). */
  function ballText(item) {
    const b = SHOP[item];
    if (!b) return '';
    if (b.master) return 'nunca falha';
    if (b.quick) return `${b.quick}× nos primeiros 5 s da luta`;
    if (b.timer) return `melhora com a luta, até ${b.timer}×`;
    if (b.night) return `${b.night}× de noite ou em caverna`;
    if (b.net) return `${b.net}× em água e inseto`;
    if (b.heal) return 'capturado sai com HP cheio';
    if (b.dive) return `${b.dive}× pescando ou em lugares de água`;
    if (b.repeat) return `${b.repeat}× em espécies já capturadas`;
    if (b.nest) return `${b.nest}× se o selvagem tiver nível menor que o líder`;
    if (b.lure) return `${b.lure}× em bichos pescados`;
    if (item === 'luxury-ball') return 'mais carinho (chance normal)';
    return `${b.mult}× chance`;
  }

  /** Qual item de esforço serve pro nível atual (null se já está no máximo). */
  const gritFor = (effort) =>
    effort >= EFFORT_MAX
      ? null
      : GRIT_ITEMS.find(
          (id) => effort >= SHOP[id].grit[0] && effort <= SHOP[id].grit[1],
        );

  /** Usa um item de esforço num atributo. Devolve o id do item gasto ou null. */
  function useGrit(state, c, stat) {
    if (!STAT_KEYS.includes(stat)) return null;
    ensureGenes(c);
    const item = gritFor(c.effort[stat]);
    if (!item || !(state.items[item] > 0)) return null;
    const before = maxHp(c);
    state.items[item]--;
    c.effort[stat]++;
    if (stat === 'hp') c.hp += maxHp(c) - before;
    return item;
  }

  const TEAM_MAX = 6;
  /** Ovos levados na equipe (ocupam vaga e são os únicos que chocam). */
  const teamEggs = (state) => (state.eggs || []).filter((e) => e.inTeam);
  /** Vagas livres na equipe (bichos + ovos levados). */
  const teamRoom = (state) =>
    TEAM_MAX - state.team.length - teamEggs(state).length;
  const TM_DROP_CHANCE = 0.025; // por vitória, se ainda houver MT exclusiva pra achar na zona
  const SHINY_CHANCE = 1 / 256;
  const OFFLINE_CAP_S = 8 * 3600;

  // ---------- Utilidades ----------
  const rand = (rng, a, b) => a + rng() * (b - a);
  const randInt = (rng, a, b) => Math.floor(rand(rng, a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = (rng) =>
    Date.now().toString(36) + Math.floor(rng() * 1e9).toString(36);

  function weighted(rng, pool) {
    const entries = Object.entries(pool);
    let r = rng() * entries.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of entries) {
      if ((r -= w) < 0) return k;
    }
    return entries[entries.length - 1][0];
  }

  // ---------- Criaturas ----------
  // ---------- IVs e níveis de esforço (sistema do Legends: Arceus) ----------
  // IV: 0–31 por atributo, sorteado ao nascer, nunca muda.
  // Nível de esforço (NE): 0–10 por atributo, sobe com os itens de esforço. Substitui os EVs.
  // Ao ser criada, a criatura já começa com NE conforme o IV (20+ → 1, 26+ → 2, 31 → 3).
  const STAT_KEYS = ['hp', 'atk', 'def', 'mag', 'res', 'spd'];
  const EFFORT_MULT = [0, 2, 3, 4, 7, 8, 9, 14, 15, 16, 25];
  const EFFORT_MAX = 10;

  const effortFromIv = (iv) => (iv >= 31 ? 3 : iv >= 26 ? 2 : iv >= 20 ? 1 : 0);

  /** Avaliação do IV, como o juiz do jogo. */
  function ivRating(iv) {
    if (iv >= 31) return 'Perfeito';
    if (iv >= 30) return 'Fantástico';
    if (iv >= 26) return 'Muito bom';
    if (iv >= 16) return 'Bom';
    if (iv >= 1) return 'Razoável';
    return 'Nada bom';
  }

  /** Bônus do nível de esforço: ⌊(round(√Base × multiplicador) + Nível) / 2,5⌋. */
  function effortBonus(base, effort, level) {
    return Math.floor(
      (Math.round(Math.sqrt(base) * EFFORT_MULT[effort || 0]) + level) / 2.5,
    );
  }

  /** Garante IVs e níveis de esforço (criaturas novas e saves antigos). */
  function ensureGenes(c, rng = Math.random) {
    if (!c.ivs)
      c.ivs = Object.fromEntries(
        STAT_KEYS.map((k) => [k, randInt(rng, 0, 31)]),
      );
    if (!c.effort)
      c.effort = Object.fromEntries(
        STAT_KEYS.map((k) => [k, effortFromIv(c.ivs[k])]),
      );
    if (!NATURES[c.nature])
      c.nature = NATURE_IDS[randInt(rng, 0, NATURE_IDS.length - 1)];
    if (c.held === undefined) c.held = null;
    if (c.gender === undefined) c.gender = rollGender(c.species, rng);
    if (!c.met)
      c.met = { how: 'antigo', zone: null, level: c.level, at: Date.now() }; // saves antigos
    if (c.steps === undefined) c.steps = 0;
    if (c.abilitySlot === undefined) c.abilitySlot = randInt(rng, 0, 1); // qual das duas habilidades da espécie
    if (c.friendship === undefined)
      c.friendship = SPECIES[c.species]
        ? (SPECIES[c.species].friendship ?? 70)
        : 70; // carinho (0–255)
    return c;
  }

  /** Registra como/onde a criatura chegou (aparece no resumo do painel). */
  function stampMet(c, how, zone) {
    c.met = { how, zone, level: c.level, at: Date.now() };
    return c;
  }

  /** 'M', 'F' ou null (sem sexo), pela proporção da espécie. */
  function rollGender(species, rng = Math.random) {
    const f = SPECIES[species].female;
    if (f == null) return null;
    return rng() < f ? 'F' : 'M';
  }

  /** +10% / −10% / 1 conforme a natureza. */
  function natureMult(c, stat) {
    const n = NATURES[c.nature];
    if (!n || n.up === n.down) return 1;
    return stat === n.up ? 1.1 : stat === n.down ? 0.9 : 1;
  }

  function stats(c) {
    if (c.tfStats) return c.tfStats; // transformado (Transform): atributos copiados do alvo, HP próprio
    const b = SPECIES[c.species].base;
    const L = c.level;
    const iv = c.ivs || {},
      ef = c.effort || {};
    // ⌊(⌊(2·Base + IV)·Nv/100⌋ + 5) × natureza⌋ + bônus de esforço
    const s = (k) =>
      Math.floor(
        (Math.floor(((2 * b[k] + (iv[k] || 0)) * L) / 100) + 5) *
          natureMult(c, k),
      ) + effortBonus(b[k], ef[k], L);
    return {
      hp:
        Math.floor(((2 * b.hp + (iv.hp || 0)) * L) / 100) +
        L +
        10 +
        effortBonus(b.hp, ef.hp, L),
      atk: s('atk'),
      def: s('def'),
      mag: s('mag'),
      res: s('res'),
      spd: s('spd'),
    };
  }

  const maxHp = (c) => stats(c).hp;
  const xpToNext = (level) => Math.floor(12 * Math.pow(level, 2.4)) + 20;

  function createCreature(species, level, rng = Math.random) {
    const c = {
      uid: uid(rng),
      species,
      level,
      xp: 0,
      shiny: rng() < SHINY_CHANCE,
    };
    ensureGenes(c, rng);
    c.hp = maxHp(c);
    ensureMoves(c);
    return c;
  }

  // ---------- Golpes ----------
  /** Golpes que a espécie aprende até `level`, na ordem em que aprende. */
  function movesUpTo(species, level) {
    const ls = LEARNSETS[species] || {};
    return Object.keys(ls)
      .map(Number)
      .sort((a, b) => a - b)
      .filter((l) => l <= level)
      .flatMap((l) => ls[l]);
  }

  /** Garante known/moves/pp (criaturas novas e saves antigos). Como no original: os 4 últimos aprendidos. */
  function ensureMoves(c) {
    if (!c.ivs || !c.nature) {
      // save antigo: sorteia o que falta mantendo a proporção do HP
      const ratio = c.hp / maxHp(c);
      ensureGenes(c);
      c.hp = Math.round(maxHp(c) * ratio);
    }
    ensureGenes(c); // campos mais novos (sexo) em saves antigos
    if (!Array.isArray(c.known)) c.known = [];
    for (const id of movesUpTo(c.species, c.level))
      if (!c.known.includes(id)) c.known.push(id);
    if (!Array.isArray(c.moves) || !c.moves.length) c.moves = c.known.slice(-4);
    c.moves = c.moves.filter((id) => MOVES[id]).slice(0, 4);
    c.pp = c.pp || {};
    for (const id of c.moves) if (c.pp[id] == null) c.pp[id] = MOVES[id].pp;
    if (c.status === undefined) c.status = null;
    return c;
  }

  /** Valor "bruto" de um golpe, pra decidir qual sai quando aprende um novo com 4 já ativos. */
  function moveValue(c, id) {
    const m = MOVES[id];
    if (m.cat === 'status') return 30;
    const stab = typesOf(c).includes(m.type) ? 1.5 : 1;
    return m.power * stab * ((m.acc ?? 100) / 100);
  }

  /**
   * Aprende um golpe. Com vaga, entra direto. Sem vaga e com `autoReplace`, troca o de menor
   * valor se o novo for melhor. Senão fica só na lista de conhecidos (dá pra trocar no painel).
   */
  function learnMove(c, id, autoReplace = true) {
    if (!MOVES[id]) return null;
    if (!c.known.includes(id)) c.known.push(id);
    if (c.moves.includes(id)) return null;
    if (c.moves.length < 4) {
      c.moves.push(id);
      c.pp[id] = MOVES[id].pp;
      return { type: 'learn', move: id };
    }
    if (autoReplace) {
      const worst = c.moves.reduce((a, b) =>
        moveValue(c, a) <= moveValue(c, b) ? a : b,
      );
      if (moveValue(c, id) > moveValue(c, worst)) {
        c.moves[c.moves.indexOf(worst)] = id;
        delete c.pp[worst];
        c.pp[id] = MOVES[id].pp;
        return { type: 'learn', move: id, replaced: worst };
      }
    }
    return { type: 'learnLater', move: id };
  }

  /** Define os golpes ativos (1 a 4, só entre os conhecidos). */
  function setMoves(c, ids) {
    const list = [...new Set(ids)]
      .filter((id) => c.known.includes(id) && MOVES[id])
      .slice(0, 4);
    if (!list.length) return false;
    for (const id of list) if (c.pp[id] == null) c.pp[id] = MOVES[id].pp;
    for (const id of Object.keys(c.pp)) if (!list.includes(id)) delete c.pp[id];
    c.moves = list;
    return true;
  }

  /** Recupera PP (amount = por golpe; Infinity = tudo). */
  function restorePp(c, amount = Infinity) {
    for (const id of c.moves)
      c.pp[id] = Math.min(MOVES[id].pp, (c.pp[id] ?? 0) + amount);
  }

  // Igual ao original: 2× super efetivo, 0.5× pouco efetivo. Contra dois tipos os multiplicadores se
  // multiplicam (4× quando os dois são fracos, 0.25× quando os dois resistem, 1× quando se anulam).
  function typeMult(attType, defTypes) {
    const list = Array.isArray(defTypes) ? defTypes : [defTypes];
    return list.reduce(
      (m, d) => m * ((EFFECT[attType] && EFFECT[attType][d]) ?? 1),
      1,
    );
  }

  // ---------- Batalha (estilo original: categoria, estágios, status, prioridade, crítico, itens) ----------
  // Crítico por estágios (gerações recentes): 0 → 1/24, 1 → 1/8, 2 → 1/2, 3+ → sempre. Dano ×1,5.
  // Golpe de crítico alto = +1, item Lente de Mira = +1, Concentração = +2.
  const CRIT_RATE = [1 / 24, 1 / 8, 1 / 2, 1];
  const heldOf = (b) => (b.c.held && HELD[b.c.held]) || {};
  const canUseOnce = (b, key) => !!heldOf(b)[key] && !b.used[b.c.held];

  function critStage(att, m) {
    return Math.min(3, (m.crit || 0) + att.critStage + (heldOf(att).crit || 0));
  }

  /** Chance de acertar: precisão do golpe × estágios (precisão − evasão, de −6 a +6) × itens. */
  function hitChance(att, def, m) {
    if (att.lockOn > 0) return 1; // Lock-On / Mind Reader: o próximo golpe não erra
    if (m.thunder && weatherOf(att) === 'chuva') return 1; // Thunder na chuva não erra
    if (m.acc == null) return 1;
    const wAcc =
      (m.thunder && weatherOf(att) === 'sol' ? 50 / m.acc : 1) *
      (weatherOf(def) === 'areia' && abl(def) === 'sand_veil' ? 0.8 : 1); // Sand Veil: mais evasão na areia
    const ab =
      (abl(att) === 'compound_eyes' ? 1.3 : 1) *
      (abl(att) === 'hustle' && m.cat === 'fisico' ? 0.8 : 1);
    return (
      ab *
      wAcc *
      (m.acc / 100) *
      accStageMult(clamp(att.stages.acc - def.stages.eva, -6, 6)) *
      (heldOf(att).accMult || 1) *
      (heldOf(def).evaMult || 1)
    );
  }

  /** Baga da Vida: abaixo da metade do HP, recupera uma parte (1× por luta). */
  function checkBerry(b, ev) {
    const c = b.c;
    // baga de aperto (Salac, Liechi...): com 1/4 do HP ou menos, sobe um atributo
    const P = heldOf(b).pinch;
    if (P && c.hp > 0 && c.hp <= maxHp(c) / 4 && canUseOnce(b, 'pinch')) {
      b.used[c.held] = true;
      ev.push({ kind: 'item', who: b.side, item: c.held, what: 'pinch' });
      if (P === 'crit') {
        b.critStage = Math.min(3, b.critStage + 2);
        ev.push({ kind: 'critUp', who: b.side, failed: false });
      } else {
        const st =
          P === 'random'
            ? ['atk', 'def', 'spd', 'mag', 'res'][Math.floor(Math.random() * 5)]
            : P;
        applyStages(b, { [st]: P === 'random' ? 2 : 1 }, ev);
      }
    }
    if (
      c.hp > 0 &&
      c.hp <= maxHp(c) / 2 &&
      (canUseOnce(b, 'berryHeal') || canUseOnce(b, 'berryHealHp'))
    ) {
      b.used[c.held] = true;
      const H = heldOf(b);
      const h = Math.min(
        maxHp(c) - c.hp,
        H.berryHealHp ? H.berryHealHp : Math.floor(maxHp(c) * H.berryHeal),
      );
      c.hp += h;
      ev.push({
        kind: 'item',
        who: b.side,
        item: c.held,
        what: 'heal',
        amount: h,
      });
    }
  }

  // ---------- Habilidades (passivas) ----------
  // Nome e descrição: db/habilidades.h (abilities.h do decomp). Quem tem qual: as espécies do banco
  // (.abilities). Cada bicho tem uma (abilitySlot 0 ou 1, sorteada como a natureza; muda junto na evolução).
  // Efeitos em batalha: veja ABILITY_FX. As de clima (Chlorophyll, Swift Swim, Sand Veil, Cloud Nine...)
  // e as de duplas/interação que o jogo não tem ficam sem efeito.
  const ABILITIES = DB.abilities || {};
  const ABILITY_PT = {
    stench: 'Selvagens aparecem menos (líder).',
    illuminate: 'Selvagens aparecem mais (líder).',
    pickup: 'Às vezes acha um item depois da luta (sem item segurado).',
    run_away: 'Sempre consegue fugir de selvagens.',
    intimidate: 'Ao entrar, baixa o Ataque do oponente.',
    trace: 'Ao entrar, copia a habilidade do oponente.',
    overgrow: 'Golpes de Planta 1,5× com 1/3 do HP ou menos.',
    blaze: 'Golpes de Fogo 1,5× com 1/3 do HP ou menos.',
    torrent: 'Golpes de Água 1,5× com 1/3 do HP ou menos.',
    swarm: 'Golpes de Inseto 1,5× com 1/3 do HP ou menos.',
    huge_power: 'Ataque dobrado.',
    pure_power: 'Ataque dobrado.',
    guts: 'Com status, Ataque 1,5× (a queimadura não corta).',
    hustle: 'Ataque 1,5×, mas golpes físicos erram mais.',
    marvel_scale: 'Com status, Defesa 1,5×.',
    thick_fat: 'Leva metade do dano de Fogo e Gelo.',
    battle_armor: 'Não leva crítico.',
    shell_armor: 'Não leva crítico.',
    levitate: 'Imune a golpes de Terra e às armadilhas do chão.',
    flash_fire: 'Imune a Fogo; levando um golpe de Fogo, os seus ficam 1,5×.',
    volt_absorb: 'Golpe Elétrico cura 1/4 do HP em vez de machucar.',
    water_absorb: 'Golpe de Água cura 1/4 do HP em vez de machucar.',
    sturdy: 'Com HP cheio, aguenta com 1 de HP o golpe que nocautearia; imune a golpes de nocaute (Fissure...).',
    rock_head: 'Não sofre recuo dos próprios golpes.',
    compound_eyes: 'Precisão 1,3×.',
    keen_eye: 'A precisão não cai.',
    hyper_cutter: 'O Ataque não cai.',
    clear_body: 'Os atributos não caem por golpes do oponente.',
    white_smoke: 'Os atributos não caem por golpes do oponente.',
    inner_focus: 'Não recua.',
    own_tempo: 'Não fica confuso.',
    insomnia: 'Não dorme.',
    vital_spirit: 'Não dorme.',
    limber: 'Não fica paralisado.',
    immunity: 'Não é envenenado.',
    water_veil: 'Não é queimado.',
    magma_armor: 'Não congela.',
    static: 'Quem encosta (golpe físico) pode ficar paralisado (30%).',
    poison_point: 'Quem encosta (golpe físico) pode ser envenenado (30%).',
    flame_body: 'Quem encosta (golpe físico) pode ser queimado (30%).',
    effect_spore: 'Quem encosta (golpe físico) pode dormir, paralisar ou envenenar (10%).',
    rough_skin: 'Quem encosta (golpe físico) perde 1/16 do HP.',
    synchronize: 'Passa de volta veneno, paralisia e queimadura.',
    shield_dust: 'Imune aos efeitos extras dos golpes.',
    serene_grace: 'Dobra a chance dos efeitos extras dos próprios golpes.',
    liquid_ooze: 'Quem suga HP dele (Absorb, semente) se machuca.',
    damp: 'Ninguém consegue usar Explosion/Self-Destruct.',
    soundproof: 'Imune a golpes de som (Growl, Sing, Supersonic...).',
    speed_boost: 'Velocidade sobe no fim de cada turno.',
    shed_skin: '1/3 de chance de curar o status no fim do turno.',
    natural_cure: 'Cura o status ao sair da luta.',
    early_bird: 'Acorda duas vezes mais rápido.',
    pressure: 'Os golpes do oponente gastam 2 PP.',
    arena_trap: 'O oponente (que não voa) não consegue trocar nem fugir.',
    shadow_tag: 'O oponente não consegue trocar nem fugir.',
    magnet_pull: 'Oponente de Aço não consegue trocar nem fugir.',
    cute_charm: 'Sem efeito aqui (não tem Atração).',
    oblivious: 'Sem efeito aqui (não tem Atração).',
    sticky_hold: 'Sem efeito aqui (ninguém rouba item).',
    lightning_rod: 'Sem efeito aqui (só vale em duplas).',
    chlorophyll: 'Velocidade dobrada no sol.',
    swift_swim: 'Velocidade dobrada na chuva.',
    sand_veil: 'Mais evasão na tempestade de areia, e a areia não machuca.',
    cloud_nine: 'Em campo, anula os efeitos do clima.',
    air_lock: 'Em campo, anula os efeitos do clima.',
    rain_dish: 'Na chuva, recupera 1/16 do HP por turno.',
    drizzle: 'Ao entrar, faz chover (a luta toda).',
    drought: 'Ao entrar, deixa o sol forte (a luta toda).',
    sand_stream: 'Ao entrar, começa uma tempestade de areia (a luta toda).',
  };
  /** Habilidade de um bicho (id, ou null). Transformado: a do alvo; Trace: a copiada. */
  function abilityOf(c) {
    const list = (SPECIES[c.species] && SPECIES[c.species].abilities) || [];
    if (!list.length) return null;
    return list[(c.abilitySlot || 0) % list.length] || list[0];
  }
  const abl = (b) => (b && (b.traced || abilityOf(b.c))) || null;
  /** { id, name, desc } da habilidade (pro painel). */
  function abilityInfo(id) {
    if (!id) return null;
    const a = ABILITIES[id] || {};
    return {
      id,
      name:
        a.name ||
        id
          .split('_')
          .map((w) => w[0].toUpperCase() + w.slice(1))
          .join(' '),
      desc: ABILITY_PT[id] || a.desc || '',
      en: a.desc || '',
    };
  }
  const SOUND_MOVES = new Set(['growl', 'roar', 'sing', 'supersonic', 'screech', 'snore', 'uproar', 'grass_whistle', 'perish_song', 'heal_bell', 'metal_sound', 'hyper_voice']);
  const grounded = (b) =>
    !typesOf(b.c).includes('voador') && abl(b) !== 'levitate';
  /** O oponente (b) está preso pela habilidade de quem está do outro lado (trap)? */
  function trappedBy(b, trap) {
    const a = abl(trap);
    if (!b || !trap || trap.c.hp <= 0 || abl(b) === 'run_away') return false;
    if (a === 'shadow_tag') return true;
    if (a === 'arena_trap') return grounded(b);
    if (a === 'magnet_pull') return typesOf(b.c).includes('aco');
    return false;
  }
  /** Habilidades de quem acabou de entrar (Intimidate, Trace). */
  function entryAbilities(b, foe) {
    const ev = [];
    if (!b || !foe || b.c.hp <= 0 || foe.c.hp <= 0) return ev;
    if (abl(b) === 'trace' && abl(foe) && abl(foe) !== 'trace') {
      b.traced = abl(foe);
      ev.push({ kind: 'ability', who: b.side, ability: 'trace', copied: b.traced });
    }
    const wa = { drizzle: 'chuva', drought: 'sol', sand_stream: 'areia' }[abl(b)];
    if (wa && b.field && !(b.field.weather && b.field.weather.kind === wa)) {
      ev.push({ kind: 'ability', who: b.side, ability: abl(b) });
      setWeather(b.field, wa, Infinity, ev, b.side);
    }
    if (abl(b) === 'intimidate') {
      ev.push({ kind: 'ability', who: b.side, ability: 'intimidate' });
      applyStages(foe, { atk: -1 }, ev, true);
    }
    return ev;
  }
  /** Efeitos de contato (golpe físico) de quem levou o golpe em quem bateu. */
  function contactAbilities(att, def, ev, rng) {
    const a = abl(def);
    if (!a || att.c.hp <= 0) return;
    const roll = rng();
    const st =
      a === 'static' && roll < 0.3
        ? 'paralisia'
        : a === 'poison_point' && roll < 0.3
          ? 'veneno'
          : a === 'flame_body' && roll < 0.3
            ? 'queimadura'
            : a === 'effect_spore' && roll < 0.1
              ? ['sono', 'paralisia', 'veneno'][Math.floor(rng() * 3)]
              : null;
    if (st && !att.c.status && !statusImmune(att, st)) {
      ev.push({ kind: 'ability', who: def.side, ability: a });
      applyStatus(att, st, null, ev, true);
    }
    if (a === 'rough_skin') {
      const amount = Math.min(att.c.hp, Math.max(1, Math.floor(maxHp(att.c) / 16)));
      att.c.hp -= amount;
      ev.push({ kind: 'ability', who: def.side, ability: a });
      ev.push({ kind: 'recoil', who: att.side, amount });
    }
  }
  /** Synchronize: quem passou veneno/paralisia/queimadura recebe de volta. */
  function syncBack(def, att, status, ev) {
    if (
      abl(def) === 'synchronize' &&
      ['veneno', 'paralisia', 'queimadura'].includes(status) &&
      !att.c.status &&
      att.c.hp > 0
    ) {
      ev.push({ kind: 'ability', who: def.side, ability: 'synchronize' });
      applyStatus(att, status, null, ev, true);
    }
  }

  // ---------- Clima ----------
  // Chuva, sol, tempestade de areia e granizo. Fica no campo da luta (field.weather = { kind, turns }):
  // por golpe dura 5 turnos; por habilidade (Drizzle...) ou do lugar (clima natural), a luta toda.
  //   chuva   Água 1,5×, Fogo 0,5×; Thunder não erra; Swift Swim dobra a Velocidade; Rain Dish cura 1/16
  //   sol     Fogo 1,5×, Água 0,5×; Solar Beam sem carga; Thunder 50%; ninguém congela; Chlorophyll
  //   areia   1/16 por turno em quem não é Pedra/Terra/Aço; Pedra com Resistência 1,5×; Sand Veil
  //   granizo 1/16 por turno em quem não é Gelo
  // Moonlight/Synthesis/Morning Sun curam 2/3 no sol e 1/4 nos outros climas; Weather Ball vira o tipo do
  // clima com poder 100; Solar Beam tem metade do poder fora do sol. Cloud Nine/Air Lock em campo anulam tudo.
  const WEATHER = {
    chuva: { name: 'Chuva', start: 'Começou a chover!', still: 'Está chovendo.', end: 'A chuva parou.', type: 'agua' },
    sol: { name: 'Sol forte', start: 'O sol ficou forte!', still: 'O sol está forte.', end: 'O sol voltou ao normal.', type: 'fogo' },
    areia: { name: 'Tempestade de areia', start: 'Começou uma tempestade de areia!', still: 'Uma tempestade de areia sopra.', end: 'A tempestade de areia passou.', type: 'pedra' },
    granizo: { name: 'Granizo', start: 'Começou a cair granizo!', still: 'Está caindo granizo.', end: 'O granizo parou.', type: 'gelo' },
  };
  /** Clima que vale pra esse batalhador agora (null sem clima ou com Cloud Nine/Air Lock em campo). */
  function weatherOf(b) {
    const f = b && b.field;
    const w = f && f.weather;
    if (!w) return null;
    for (const x of Object.values(f.active || {}))
      if (x && x.c.hp > 0 && (abilityOf(x.c) === 'cloud_nine' || abilityOf(x.c) === 'air_lock')) return null;
    return w.kind;
  }
  /** Muda o clima do campo. turns: 5 (golpe) ou Infinity. Devolve false se já era esse. */
  function setWeather(field, kind, turns, ev, who = null) {
    if (!field || !WEATHER[kind]) return false;
    if (field.weather && field.weather.kind === kind) return false;
    field.weather = { kind, turns };
    ev.push({ kind: 'weather', weather: kind, who });
    return true;
  }
  /** Fim do turno: dano de areia/granizo, Rain Dish e a contagem do clima. Chame uma vez por turno. */
  function weatherTick(field, battlers) {
    const ev = [];
    const w = field && field.weather;
    if (!w) return ev;
    for (const b of battlers) {
      if (!b || b.c.hp <= 0) continue;
      const k = weatherOf(b);
      if (!k) continue;
      const t = typesOf(b.c),
        a = abl(b);
      const hurts =
        (k === 'areia' && !t.some((x) => ['pedra', 'terra', 'aco'].includes(x)) && a !== 'sand_veil') ||
        (k === 'granizo' && !t.includes('gelo'));
      if (hurts) {
        const amount = Math.min(b.c.hp, Math.max(1, Math.floor(maxHp(b.c) / 16)));
        b.c.hp -= amount;
        ev.push({ kind: 'weatherDamage', who: b.side, weather: k, amount });
        if (b.c.hp <= 0) ev.push({ kind: 'faint', who: b.side });
      }
      if (k === 'chuva' && a === 'rain_dish' && b.c.hp < maxHp(b.c)) {
        const h = Math.min(maxHp(b.c) - b.c.hp, Math.max(1, Math.floor(maxHp(b.c) / 16)));
        b.c.hp += h;
        ev.push({ kind: 'ability', who: b.side, ability: a });
        ev.push({ kind: 'heal', who: b.side, amount: h });
      }
    }
    if (Number.isFinite(w.turns) && --w.turns <= 0) {
      ev.push({ kind: 'weatherEnd', weather: w.kind });
      field.weather = null;
    }
    return ev;
  }
  /** Weather Ball no clima: tipo do clima e poder 100 (cópia do golpe). */
  function weatherMove(att, m) {
    const k = m.weatherBall && weatherOf(att);
    if (!k) return m;
    const type = WEATHER[k].type;
    return { ...m, type, power: 100, cat: SPECIAL_TYPES.has(type) ? 'magico' : 'fisico' }; // categoria pelo tipo (3ª geração)
  }
  // Clima natural dos lugares: `clima` no regions.js ({ chuva: 0.3 } = 30% de estar chovendo, ou só 'chuva'
  // = sempre). Sem isso, o do lugar abaixo ou o do bioma. Sorteado de tempos em tempos enquanto anda.
  const ZONE_WEATHER = {
    'mt-ember': { sol: 0.5 },
    cinnabar: { sol: 0.3 },
    'seafoam-islands': { granizo: 0.5 },
    'safari-zone': { areia: 0.25 },
    'victory-road': { areia: 0.15 },
  };
  const BIOME_WEATHER = {
    vulcao: { sol: 0.4 },
    lago: { chuva: 0.3 },
    campina: { chuva: 0.12, sol: 0.12 },
    floresta: { chuva: 0.2 },
  };
  function rollZoneWeather(zoneId, rng = Math.random) {
    const z = zoneById(zoneId);
    if (!z) return null;
    let table = z.clima != null ? z.clima : ZONE_WEATHER[z.id] || BIOME_WEATHER[z.biome] || {};
    if (typeof table === 'string') table = { [table]: 1 };
    let r = rng();
    for (const [k, p] of Object.entries(table)) {
      if (!WEATHER[k]) continue;
      if (r < p) return k;
      r -= p;
    }
    return null;
  }

  const STAGES = ['atk', 'def', 'mag', 'res', 'spd', 'acc', 'eva'];
  const stageMult = (s) => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s)); // atributos: ×0.25 .. ×4
  const accStageMult = (s) => (s >= 0 ? (3 + s) / 3 : 3 / (3 - s)); // precisão/evasão: ×0.33 .. ×3

  /**
   * Armadilhas no chão de cada lado (Spikes, Stealth Rock). Valem a luta toda (no desafio, a luta com um
   * treinador), por isso ficam fora do battler: quem entra no lado leva o dano. reserve = quantos ainda
   * podem entrar desse lado (a IA só arma o chão se o outro lado tiver alguém pra trocar).
   */
  const newField = (weather = null) => ({
    lead: { spikes: 0, rocks: false, toxic: 0, web: false, reserve: 0 },
    wild: { spikes: 0, rocks: false, toxic: 0, web: false, reserve: 0 },
    weather: weather ? { kind: weather, turns: Infinity, natural: true } : null, // clima (ver WEATHER)
    active: {}, // quem está em campo de cada lado (pra Cloud Nine/Air Lock)
  });
  const hasHazards = (hz) =>
    !!hz && (hz.spikes > 0 || hz.rocks || hz.toxic > 0 || hz.web);

  /** Estado de uma criatura dentro da batalha (os estágios zeram quando a luta acaba). field = newField(). */
  function battler(c, side, field = null) {
    ensureMoves(c);
    const b = {
      field, // campo da luta (armadilhas, clima)
      c,
      side,
      hz: field ? field[side] : null, // armadilhas do chão deste lado
      tf: null, // Transform: { from, species, shiny } (b.c vira uma cópia com a forma do alvo)
      toxic: 0, // veneno grave: turnos envenenado (o dano é toxic/16); zera ao sair da luta
      stages: Object.fromEntries(STAGES.map((k) => [k, 0])),
      critStage: 0,
      used: {},
      protecting: false,
      protectChain: 0,
      mustRecharge: false,
      seeded: 0, // golpe com seed: fração do HP que a semente suga no fim de cada turno (0 = sem semente)
      charging: null, // golpe com charge: id do golpe que está carregando (sai no próximo turno)
      confused: 0, // turnos de confusão
      flinch: false, // recuou neste turno (perde a vez se ainda não agiu)
      trapped: null, // { turns, name } preso (Wrap, Fire Spin...)
      reflect: 0,
      lightScreen: 0, // turnos de barreira (metade do dano físico / mágico)
      enduring: false, // Endure neste turno
      turns: 0, // quantas vezes já agiu (Fake Out só no primeiro)
    };
    if (field) (field.active = field.active || {})[side] = b;
    return b;
  }

  function effStat(
    b,
    stat,
    { ignoreDrops = false, ignoreBoosts = false } = {},
  ) {
    let st = b.stages[stat];
    if (ignoreDrops) st = Math.max(0, st);
    if (ignoreBoosts) st = Math.min(0, st);
    let v = stats(b.c)[stat] * stageMult(st);
    if (stat === 'spd' && b.c.status === 'paralisia') v *= 0.5;
    if (stat === 'spd') {
      // Swift Swim (chuva) e Chlorophyll (sol) dobram a Velocidade
      const k = weatherOf(b), a = abl(b);
      if ((k === 'chuva' && a === 'swift_swim') || (k === 'sol' && a === 'chlorophyll')) v *= 2;
    }
    if (stat === 'res' && weatherOf(b) === 'areia' && typesOf(b.c).includes('pedra')) v *= 1.5; // areia: Pedra mais resistente
    return v;
  }

  const hasPp = (c) => c.moves.some((id) => (c.pp[id] ?? 0) > 0);

  function statusImmune(target, status, move) {
    const t = typesOf(target.c);
    if (status === 'queimadura' && t.includes('fogo')) return true;
    if (status === 'paralisia' && t.includes('eletrico')) return true;
    if (status === 'veneno' && (t.includes('veneno') || t.includes('aco')))
      return true;
    if (status === 'congelado' && t.includes('gelo')) return true;
    if (move && move.powder && t.includes('planta')) return true;
    const a = abl(target);
    if (status === 'sono' && (a === 'insomnia' || a === 'vital_spirit')) return true;
    if (status === 'paralisia' && a === 'limber') return true;
    if (status === 'veneno' && a === 'immunity') return true;
    if (status === 'queimadura' && a === 'water_veil') return true;
    if (status === 'congelado' && a === 'magma_armor') return true;
    if (status === 'congelado' && weatherOf(target) === 'sol') return true; // ninguém congela no sol
    return false;
  }

  /** Poder do golpe na hora: os que dependem de HP, carinho, status ou sorte. */
  function movePower(att, def, m, rng = Math.random) {
    let p = m.power;
    const hpR = att.c.hp / maxHp(att.c);
    if (m.byHp === 'high') p = Math.max(1, Math.floor(m.power * hpR)); // Eruption: mais forte com HP cheio
    if (m.byHp === 'low')
      p =
        hpR > 0.688
          ? 20
          : hpR > 0.354
            ? 40
            : hpR > 0.208
              ? 80
              : hpR > 0.104
                ? 100
                : hpR > 0.042
                  ? 150
                  : 200; // Flail
    if (m.byFriendship) {
      const f = att.c.friendship ?? 70;
      p = Math.max(
        1,
        Math.floor((m.byFriendship === 'high' ? f : 255 - f) / 2.5),
      );
    }
    if (m.facade && att.c.status) p *= 2;
    if (m.smellingSalt && def.c.status === 'paralisia') p *= 2;
    if (m.magnitude) {
      const r = rng();
      p =
        r < 0.05
          ? 10
          : r < 0.15
            ? 30
            : r < 0.35
              ? 50
              : r < 0.65
                ? 70
                : r < 0.85
                  ? 90
                  : r < 0.95
                    ? 110
                    : 150;
    }
    if (m.present) p = [40, 80, 120][Math.floor(rng() * 3)];
    return p;
  }

  /** Cálculo de dano do original: ((2N/5+2)·Poder·A/D)/50+2, × mesmo tipo × tipo × crítico × aleatório × queimadura. */
  function moveDamage(att, def, id, rng = Math.random) {
    const m = weatherMove(att, MOVES[id]); // Weather Ball muda de tipo no clima
    const physical = m.cat === 'fisico';
    const aa = abl(att),
      da = abl(def);
    const crit =
      rng() < CRIT_RATE[critStage(att, m)] &&
      da !== 'battle_armor' &&
      da !== 'shell_armor';
    let A = effStat(att, physical ? 'atk' : 'mag', { ignoreDrops: crit });
    let D = effStat(def, physical ? 'def' : 'res', { ignoreBoosts: crit });
    // habilidades de quem bate e de quem leva
    if (physical && (aa === 'huge_power' || aa === 'pure_power')) A *= 2;
    if (physical && aa === 'hustle') A *= 1.5;
    if (physical && aa === 'guts' && att.c.status) A *= 1.5;
    if (physical && da === 'marvel_scale' && def.c.status) D *= 1.5;
    let mult = m.typeless ? 1 : typeMult(m.type, typesOf(def.c));
    // imunidades por habilidade (a absorção acontece no useMove)
    if (
      !m.typeless &&
      ((m.type === 'terra' && da === 'levitate') ||
        (m.type === 'fogo' && da === 'flash_fire') ||
        (m.type === 'eletrico' && da === 'volt_absorb') ||
        (m.type === 'agua' && da === 'water_absorb'))
    )
      mult = 0;
    const stab = !m.typeless && typesOf(att.c).includes(m.type) ? 1.5 : 1;
    const burn =
      physical && att.c.status === 'queimadura' && aa !== 'guts' ? 0.5 : 1;
    // Overgrow/Blaze/Torrent/Swarm (1/3 do HP), Flash Fire ativado, Thick Fat
    const pinchType = { overgrow: 'planta', blaze: 'fogo', torrent: 'agua', swarm: 'inseto' }[aa];
    let abMult = 1;
    if (pinchType === m.type && att.c.hp <= maxHp(att.c) / 3) abMult *= 1.5;
    if (att.flashFire && m.type === 'fogo') abMult *= 1.5;
    if (da === 'thick_fat' && (m.type === 'fogo' || m.type === 'gelo')) abMult *= 0.5;
    // clima: Fogo e Água; Solar Beam fraco fora do sol
    const wk = weatherOf(att);
    if (wk === 'sol') abMult *= m.type === 'fogo' ? 1.5 : m.type === 'agua' ? 0.5 : 1;
    if (wk === 'chuva') abMult *= m.type === 'agua' ? 1.5 : m.type === 'fogo' ? 0.5 : 1;
    if (m.solar && wk && wk !== 'sol') abMult *= 0.5;
    // itens de quem ataca
    const h = heldOf(att);
    let item = 1;
    if (h.catBoost && h.catBoost.cat === m.cat) item *= h.catBoost.mult;
    if (h.typeBoost && h.typeBoost.type === m.type && !m.typeless)
      item *= h.typeBoost.mult;
    if (h.superMult && mult > 1) item *= h.superMult;
    if (h.orb) item *= 1.3;
    if (m.fixed || m.ohko) {
      // dano fixo (40, 20, o nível, metade do HP, igualar o HP) ou nocaute em um golpe
      const fx = m.ohko
        ? def.c.hp
        : m.fixed === 'level'
          ? att.c.level
          : m.fixed === 'half'
            ? Math.max(1, Math.floor(def.c.hp / 2))
            : m.fixed === 'endeavor'
              ? def.c.hp - att.c.hp
              : m.fixed;
      if (fx <= 0) return { amount: 0, crit: false, mult: 0 };
      return { amount: fx, crit: false, mult: mult === 0 ? 0 : 1 };
    }
    const base =
      (((2 * att.c.level) / 5 + 2) * movePower(att, def, m, rng) * A) / D / 50 +
      2;
    const amount = Math.max(
      1,
      Math.floor(
        base *
          stab *
          mult *
          (crit ? 1.5 : 1) *
          burn *
          item *
          abMult *
          ((physical ? def.reflect : def.lightScreen) && !crit ? 0.5 : 1) * // Reflect / Light Screen
          rand(rng, 0.85, 1),
      ),
    );
    return { amount, crit, mult };
  }

  function applyStages(target, changes, ev, fromFoe = false) {
    for (const [stat, delta] of Object.entries(changes)) {
      if (!STAGES.includes(stat)) continue; // atributo sem estágio de batalha (ex.: hp): ignora
      // habilidades que seguram a queda (só contra o oponente)
      const a = abl(target);
      if (
        fromFoe &&
        delta < 0 &&
        (a === 'clear_body' ||
          a === 'white_smoke' ||
          (a === 'hyper_cutter' && stat === 'atk') ||
          (a === 'keen_eye' && stat === 'acc'))
      ) {
        ev.push({ kind: 'ability', who: target.side, ability: a, blocked: stat });
        continue;
      }
      const before = target.stages[stat];
      target.stages[stat] = clamp(before + delta, -6, 6);
      ev.push({
        kind: 'stat',
        who: target.side,
        stat,
        stages: delta,
        failed: before === target.stages[stat],
      });
    }
  }

  function applyStatus(target, status, move, ev, quiet = false) {
    if (
      target.c.status ||
      target.c.hp <= 0 ||
      statusImmune(target, status, move)
    ) {
      if (!quiet) ev.push({ kind: 'fail', who: target.side });
      return false;
    }
    target.c.status = status;
    // veneno grave (Toxic, 2 camadas de Toxic Spikes): o dano cresce a cada turno enquanto ele fica na luta
    const bad = status === 'veneno' && !!(move && move.badPoison);
    target.toxic = bad ? 1 : 0;
    if (status === 'sono')
      target.c.sleep = 1 + Math.floor(rand(Math.random, 0, 3)); // 1 a 3 turnos
    if (status === 'congelado') target.frozenTurns = 0;
    ev.push({ kind: 'status', who: target.side, status, ...(bad ? { bad } : {}) });
    const cureWhat = heldOf(target).berryCure;
    if (
      canUseOnce(target, 'berryCure') &&
      (cureWhat === true || cureWhat === status)
    ) {
      // Baga Curativa age na hora (berryCure: true = qualquer status; ou o nome de um só)
      target.used[target.c.held] = true;
      target.c.status = null;
      target.c.sleep = 0;
      target.toxic = 0;
      ev.push({
        kind: 'item',
        who: target.side,
        item: target.c.held,
        what: 'cure',
        status,
      });
    }
    return true;
  }

  /**
   * Executa a ação de `att` contra `def` com o golpe `id`. Mexe no HP/PP/status e devolve
   * a lista de eventos (pra animar e escrever o log).
   */
  /** Confusão: 2 a 5 turnos. quiet = não avisa quando falha (efeito secundário). */
  function confuse(target, ev, quiet = false) {
    if (target.confused > 0 || target.c.hp <= 0 || abl(target) === 'own_tempo') {
      if (!quiet) ev.push({ kind: 'fail', who: target.side });
      return false;
    }
    target.confused = 2 + Math.floor(Math.random() * 4);
    ev.push({ kind: 'confused', who: target.side });
    const cureWhat = heldOf(target).berryCure; // baga que cura confusão (ou qualquer coisa) age na hora
    if (
      canUseOnce(target, 'berryCure') &&
      (cureWhat === true || cureWhat === 'confusao')
    ) {
      target.used[target.c.held] = true;
      target.confused = 0;
      ev.push({
        kind: 'item',
        who: target.side,
        item: target.c.held,
        what: 'cure',
        status: 'confusao',
      });
    }
    return true;
  }
  /** Dano de se machucar na confusão: golpe de poder 40, sem tipo, com o próprio Ataque contra a própria Defesa. */
  const confusionDamage = (b) =>
    Math.max(
      1,
      Math.floor(
        (((2 * b.c.level) / 5 + 2) * 40 * effStat(b, 'atk')) /
          effStat(b, 'def') /
          50 +
          2,
      ),
    );

  /**
   * Transform: o batalhador copia espécie (sprite e tipos), atributos (menos o HP), estágios e golpes do
   * alvo, com 5 PP cada. O bicho de verdade não muda: b.c vira um Proxy que lê esses campos da cópia e o
   * resto (HP, status, nível, item) do original. Some quando ele sai da luta ou a luta acaba.
   */
  function transformInto(att, def) {
    const real = att.c,
      t = def.c;
    const moves = t.moves.filter((id) => MOVES[id]).slice(0, 4);
    const over = {
      species: t.species,
      moves,
      pp: Object.fromEntries(
        moves.map((id) => [id, Math.min(5, MOVES[id].pp)]),
      ),
      tfStats: { ...stats(t), hp: maxHp(real) },
    };
    const own = (k) => Object.prototype.hasOwnProperty.call(over, k);
    att.c = new Proxy(real, {
      get: (o, k) => (own(k) ? over[k] : o[k]),
      set: (o, k, v) => {
        if (own(k)) over[k] = v;
        else o[k] = v;
        return true;
      },
    });
    att.tf = { from: real.species, species: t.species, shiny: !!t.shiny };
    att.stages = { ...def.stages };
    att.critStage = def.critStage;
  }

  /** Dano das armadilhas em quem acabou de entrar (Stealth Rock pela fraqueza a Pedra, Spikes por camada). */
  function entryHazards(b) {
    const ev = [];
    const hz = b && b.hz,
      c = b && b.c;
    if (!hasHazards(hz) || c.hp <= 0) return ev;
    const mx = maxHp(c);
    if (hz.rocks) {
      const mult = typeMult('pedra', typesOf(c));
      const amount = Math.min(c.hp, Math.max(1, Math.floor((mx * mult) / 8)));
      if (mult > 0) {
        c.hp -= amount;
        ev.push({
          kind: 'hazardDamage',
          who: b.side,
          hazard: 'rocks',
          amount,
          mult,
        });
      }
    }
    if (hz.spikes > 0 && c.hp > 0 && grounded(b)) {
      const frac = [0, 1 / 8, 1 / 6, 1 / 4][Math.min(3, hz.spikes)];
      const amount = Math.min(c.hp, Math.max(1, Math.floor(mx * frac)));
      c.hp -= amount;
      ev.push({ kind: 'hazardDamage', who: b.side, hazard: 'spikes', amount });
    }
    if (hz.toxic > 0 && c.hp > 0 && grounded(b)) {
      // Toxic Spikes: quem é de veneno (e pisa no chão) recolhe os espinhos; os outros se envenenam
      if (typesOf(c).includes('veneno')) {
        hz.toxic = 0;
        ev.push({ kind: 'hazardClear', who: b.side, hazard: 'toxic' });
      } else
        applyStatus(b, 'veneno', { badPoison: hz.toxic >= 2 }, ev, true);
    }
    if (hz.web && c.hp > 0 && grounded(b)) {
      // Sticky Web: quem pisa na teia perde 1 estágio de Velocidade
      ev.push({ kind: 'webbed', who: b.side });
      applyStages(b, { spd: -1 }, ev);
    }
    if (c.hp <= 0) ev.push({ kind: 'faint', who: b.side });
    else checkBerry(b, ev);
    return ev;
  }

  // free = golpe chamado por outro (Metronome): sem as checagens de antes de agir e sem gastar PP.
  function useMove(att, def, id, rng = Math.random, free = false) {
    const ev = [];
    const c = att.c;
    if (!free) {
      att.turns = (att.turns || 0) + 1;
      att.destinyBond = false; // Destiny Bond vale até a próxima ação de quem usou

      if (att.mustRecharge) {
        // turno perdido depois de um golpe com recarga
        att.mustRecharge = false;
        ev.push({ kind: 'cant', who: att.side, why: 'recarga' });
        return ev;
      }

      // Status que impedem de agir
      if (c.status === 'sono') {
        c.sleep = (c.sleep || 1) - (abl(att) === 'early_bird' ? 2 : 1); // Early Bird: acorda 2× mais rápido
        if (c.sleep > 0 && !(MOVES[id] && MOVES[id].needsSleep)) {
          // Snore: o único que sai dormindo
          ev.push({ kind: 'cant', who: att.side, why: 'sono' });
          return ev;
        }
        if (c.sleep <= 0) {
          c.status = null;
          ev.push({ kind: 'wake', who: att.side });
        }
      }
      if (c.status === 'paralisia' && rng() < 0.25) {
        ev.push({ kind: 'cant', who: att.side, why: 'paralisia' });
        return ev;
      }
      // recuou (golpe que faz recuar, de quem agiu antes neste turno)
      if (att.flinch) {
        att.flinch = false;
        ev.push({ kind: 'cant', who: att.side, why: 'recuo' });
        return ev;
      }
      // congelado: não age; 20% de descongelar por turno (ou na hora, com golpe que descongela quem usa)
      if (c.status === 'congelado') {
        if (!(MOVES[id] && MOVES[id].thawUser) && rng() >= 0.2) {
          ev.push({ kind: 'cant', who: att.side, why: 'congelado' });
          return ev;
        }
        c.status = null;
        ev.push({ kind: 'thaw', who: att.side });
      }
      // confusão: metade das vezes se machuca em vez de agir
      if (att.confused > 0) {
        att.confused--;
        if (att.confused === 0) ev.push({ kind: 'unconfused', who: att.side });
        else {
          ev.push({ kind: 'confusedTurn', who: att.side });
          if (rng() < 0.5) {
            const dmg = Math.min(c.hp, confusionDamage(att));
            c.hp -= dmg;
            ev.push({ kind: 'hurtSelf', who: att.side, amount: dmg });
            if (c.hp <= 0) ev.push({ kind: 'faint', who: att.side });
            return ev;
          }
        }
      }
    } // fim das checagens de antes de agir

    // golpe carregado no turno anterior: sai agora, sem gastar PP de novo
    const fromCharge = !!att.charging && att.charging === id && !!MOVES[id];
    att.charging = null;
    if (
      !fromCharge &&
      !free &&
      (!MOVES[id] || (id !== 'debater' && !(c.pp[id] > 0)))
    )
      id = 'debater';
    const m = MOVES[id];
    if (id !== 'debater' && !fromCharge && !free) {
      c.pp[id]--;
      if (abl(def) === 'pressure' && c.pp[id] > 0) c.pp[id]--; // Pressure: gasta 2 PP
    }
    // charge (ex.: um raio de sol): primeiro turno só prepara, o golpe sai no turno seguinte
    if (m.charge && !fromCharge && !(m.solar && weatherOf(att) === 'sol')) {
      att.charging = id;
      ev.push({
        kind: 'charge',
        who: att.side,
        move: id,
        text: m.chargeText || null,
      });
      return ev;
    }
    ev.push({ kind: 'use', who: att.side, move: id });
    const prevMove = att.lastMove;
    att.lastMove = id;

    // ---- golpes especiais (sem dano direto) ----
    const failNow = () => {
      ev.push({ kind: 'fail', who: att.side });
      return ev;
    };
    if (m.firstTurn && att.turns > 1) return failNow(); // Fake Out: só no primeiro turno
    if (m.needsSleep && c.status !== 'sono') return failNow(); // Snore: só dormindo
    if (m.metronome) {
      // sorteia um golpe de dano qualquer e usa
      const pool = Object.keys(MOVES).filter(
        (k) =>
          MOVES[k].power > 0 &&
          !MOVES[k].charge &&
          !MOVES[k].metronome &&
          !MOVES[k].needsSleep &&
          !MOVES[k].firstTurn &&
          !MOVES[k].needsTargetSleep &&
          k !== 'debater',
      );
      const pick = pool[Math.floor(rng() * pool.length)];
      ev.push({ kind: 'metronome', who: att.side, move: pick });
      return ev.concat(useMove(att, def, pick, rng, true));
    }
    if (m.splash) {
      ev.push({ kind: 'nothing', who: att.side });
      return ev;
    }
    if (m.endure) {
      // como Proteger: seguido, falha cada vez mais
      if (rng() >= 1 / Math.pow(3, att.protectChain)) {
        att.protectChain = 0;
        return failNow();
      }
      att.protectChain++;
      att.enduring = true;
      ev.push({ kind: 'endure', who: att.side });
      return ev;
    }
    if (m.destinyBond) {
      // quem nocautear esse bicho antes da próxima ação dele cai junto (não dá pra usar duas vezes seguidas)
      if (prevMove === id) return failNow();
      att.destinyBond = true;
      ev.push({ kind: 'destinyBondSet', who: att.side });
      return ev;
    }
    if (m.lockOn) {
      if (def.c.hp <= 0) return failNow();
      att.lockOn = 2; // vale até o fim do próximo turno
      ev.push({ kind: 'lockOn', who: att.side });
      return ev;
    }
    if (m.perish) {
      // os dois desmaiam no fim do 3º turno (quem sai da luta escapa)
      const hit = [att, def].filter((b) => b.c.hp > 0 && !b.perish);
      if (!hit.length) return failNow();
      for (const b of hit) b.perish = 4;
      ev.push({ kind: 'perish', who: att.side });
      return ev;
    }
    if (m.meanLook) {
      if (def.meanLooked || def.c.hp <= 0) return failNow();
      def.meanLooked = true; // não pode mais trocar
      ev.push({ kind: 'meanLook', who: def.side });
      return ev;
    }
    if (m.weather) {
      // Rain Dance, Sunny Day, Sandstorm, Hail: 5 turnos
      if (!setWeather(att.field, m.weather, 5, ev, att.side)) return failNow();
      return ev;
    }
    if (m.hazard) {
      // armadilha no chão do outro lado (não depende do alvo: passa por Proteger e nunca erra)
      const hz = def.hz;
      if (!hz) return failNow();
      if (m.hazard === 'spikes') {
        if (hz.spikes >= 3) return failNow();
        hz.spikes++;
      } else if (m.hazard === 'toxic') {
        if (hz.toxic >= 2) return failNow();
        hz.toxic++;
      } else if (m.hazard === 'web') {
        if (hz.web) return failNow();
        hz.web = true;
      } else {
        if (hz.rocks) return failNow();
        hz.rocks = true;
      }
      ev.push({
        kind: 'hazard',
        who: def.side,
        hazard: m.hazard,
        layers: m.hazard === 'toxic' ? hz.toxic : hz.spikes,
      });
      return ev;
    }
    if (m.transform) {
      if (att.tf || def.tf || def.c.hp <= 0) return failNow();
      transformInto(att, def);
      ev.push({ kind: 'transform', who: att.side, into: def.c.species });
      return ev;
    }
    if (m.screen) {
      if (att[m.screen] > 0) return failNow();
      att[m.screen] = 5;
      ev.push({ kind: 'screen', who: att.side, screen: m.screen });
      return ev;
    }
    if (m.haze) {
      for (const b of [att, def]) for (const k of STAGES) b.stages[k] = 0;
      ev.push({ kind: 'haze', who: att.side });
      return ev;
    }
    if (m.bellyDrum) {
      if (c.hp <= maxHp(c) / 2 || att.stages.atk >= 6) return failNow();
      const cost = Math.floor(maxHp(c) / 2);
      c.hp -= cost;
      att.stages.atk = 6;
      ev.push({ kind: 'bellyDrum', who: att.side, amount: cost });
      return ev;
    }
    if (m.painSplit) {
      const avg = Math.floor((c.hp + def.c.hp) / 2);
      c.hp = Math.min(maxHp(c), avg);
      def.c.hp = Math.min(maxHp(def.c), avg);
      ev.push({ kind: 'painSplit', who: att.side });
      return ev;
    }

    // Proteger: chance cai pra 1/3 a cada uso seguido
    if (m.protect) {
      if (rng() < 1 / Math.pow(3, att.protectChain)) {
        att.protecting = true;
        att.protectChain++;
        ev.push({ kind: 'protect', who: att.side });
      } else {
        att.protectChain = 0;
        ev.push({ kind: 'fail', who: att.side });
      }
      return ev;
    }
    att.protectChain = 0;

    // Descanso: HP cheio e dorme 2 turnos (acorda e age no 3º)
    if (m.rest) {
      if (c.hp >= maxHp(c)) {
        ev.push({ kind: 'fail', who: att.side });
        return ev;
      }
      ev.push({ kind: 'heal', who: att.side, amount: maxHp(c) - c.hp });
      c.hp = maxHp(c);
      c.status = 'sono';
      c.sleep = 3;
      ev.push({ kind: 'status', who: att.side, status: 'sono', rest: true });
      const cure = heldOf(att).berryCure;
      if (canUseOnce(att, 'berryCure') && (cure === true || cure === 'sono')) {
        // Rest + Chesto: acorda na hora, de HP cheio
        att.used[c.held] = true;
        c.status = null;
        c.sleep = 0;
        ev.push({
          kind: 'item',
          who: att.side,
          item: c.held,
          what: 'cure',
          status: 'sono',
        });
      }
      return ev;
    }

    const selfTarget =
      m.cat === 'status' &&
      (m.heal || (m.effect && (m.effect.target === 'self' || m.effect.crit)));
    if (!selfTarget && def.protecting) {
      ev.push({ kind: 'protected', who: def.side });
      return ev;
    }
    // Damp: ninguém explode
    if (m.selfKO && m.power > 0 && (abl(att) === 'damp' || abl(def) === 'damp')) {
      const who = abl(def) === 'damp' ? def : att;
      ev.push({ kind: 'ability', who: who.side, ability: 'damp' });
      return failNow();
    }
    // Soundproof (golpe de som) e Sturdy (nocaute) não pegam
    if (
      (SOUND_MOVES.has(id) && abl(def) === 'soundproof') ||
      (m.ohko && abl(def) === 'sturdy')
    ) {
      ev.push({ kind: 'ability', who: def.side, ability: abl(def) });
      ev.push({ kind: 'immune', who: def.side });
      return ev;
    }
    if (m.needsTargetSleep && def.c.status !== 'sono') return failNow(); // Dream Eater: só em quem dorme
    if (
      !selfTarget &&
      (rng() >= hitChance(att, def, m) || (m.ohko && def.c.level > c.level))
    ) {
      ev.push({ kind: 'miss', who: att.side });
      if (m.recoilIfMiss && c.hp > 0) {
        // Jump Kick: errou, se machucou
        const rc = Math.min(c.hp, Math.max(1, Math.floor(maxHp(c) / 8)));
        c.hp -= rc;
        ev.push({ kind: 'recoil', who: att.side, amount: rc });
        if (c.hp <= 0) ev.push({ kind: 'faint', who: att.side });
      }
      return ev;
    }

    if (m.counter) {
      // Counter / Mirror Coat: devolve 2× o dano (físico / mágico) que levou neste turno
      const h = att.hitThisTurn;
      if (!h || h.cat !== m.counter || h.amount <= 0 || def.c.hp <= 0)
        return failNow();
      if (typeMult(m.type, typesOf(def.c)) === 0) {
        ev.push({ kind: 'immune', who: def.side });
        return ev;
      }
      const amount = Math.min(def.c.hp, h.amount * 2);
      def.c.hp -= amount;
      ev.push({ kind: 'damage', who: def.side, amount, crit: false, mult: 1 });
      ev.push({ kind: 'counter', who: att.side });
      checkBerry(def, ev);
    } else if (m.cat !== 'status') {
      const r = moveDamage(att, def, id, rng);
      if (r.mult === 0) {
        // tipo imune (ex.: Normal em Fantasma, Elétrico em Terra): não faz nada. Por habilidade: absorve
        const da = abl(def);
        if (
          (da === 'volt_absorb' && m.type === 'eletrico') ||
          (da === 'water_absorb' && m.type === 'agua')
        ) {
          ev.push({ kind: 'ability', who: def.side, ability: da });
          const h = Math.min(maxHp(def.c) - def.c.hp, Math.floor(maxHp(def.c) / 4));
          if (h > 0) {
            def.c.hp += h;
            ev.push({ kind: 'heal', who: def.side, amount: h });
          }
          return ev;
        }
        if (da === 'flash_fire' && m.type === 'fogo') {
          def.flashFire = true;
          ev.push({ kind: 'ability', who: def.side, ability: da });
          return ev;
        }
        if (da === 'levitate' && m.type === 'terra')
          ev.push({ kind: 'ability', who: def.side, ability: da });
        ev.push({ kind: 'immune', who: def.side });
        return ev;
      }
      let dealt = Math.min(def.c.hp, r.amount);
      let held1 = false; // False Swipe / Endure: segura com 1 de HP
      if ((m.falseSwipe || def.enduring) && dealt >= def.c.hp) {
        dealt = Math.max(0, def.c.hp - 1);
        held1 = true;
      }
      // Sturdy (como nas gerações novas): com HP cheio, aguenta com 1 de HP; vale toda vez que estiver cheio
      if (dealt >= def.c.hp && def.c.hp === maxHp(def.c) && def.c.hp > 1 && abl(def) === 'sturdy') {
        dealt = def.c.hp - 1;
        def.c.hp = 1;
        ev.push({ kind: 'damage', who: def.side, amount: dealt, crit: r.crit, mult: r.mult });
        ev.push({ kind: 'ability', who: def.side, ability: 'sturdy' });
      } else if (
        // Fita de Foco: com HP cheio, segura com 1 (1× por luta)
        dealt >= def.c.hp &&
        def.c.hp === maxHp(def.c) &&
        canUseOnce(def, 'sash')
      ) {
        def.used[def.c.held] = true;
        dealt = def.c.hp - 1;
        def.c.hp -= dealt;
        ev.push({
          kind: 'damage',
          who: def.side,
          amount: dealt,
          crit: r.crit,
          mult: r.mult,
        });
        ev.push({
          kind: 'item',
          who: def.side,
          item: def.c.held,
          what: 'sash',
        });
      } else if (
        dealt >= def.c.hp &&
        heldOf(def).focusChance &&
        rng() < heldOf(def).focusChance
      ) {
        // Faixa de foco (focusChance): às vezes aguenta com 1 de HP
        dealt = def.c.hp - 1;
        def.c.hp = 1;
        ev.push({
          kind: 'damage',
          who: def.side,
          amount: dealt,
          crit: r.crit,
          mult: r.mult,
        });
        ev.push({
          kind: 'item',
          who: def.side,
          item: def.c.held,
          what: 'sash',
        });
      } else {
        def.c.hp -= dealt;
        ev.push({
          kind: 'damage',
          who: def.side,
          amount: held1 ? dealt : r.amount,
          crit: r.crit,
          mult: r.mult,
        });
        if (held1 && def.enduring) ev.push({ kind: 'endured', who: def.side });
      }
      def.hitThisTurn = { amount: dealt, cat: m.cat }; // pra Counter / Mirror Coat
      checkBerry(def, ev);
      if (m.recharge) att.mustRecharge = true;
      if (m.drain && dealt > 0 && abl(def) === 'liquid_ooze') {
        // Liquid Ooze: sugar machuca
        const h = Math.min(c.hp, Math.max(1, Math.floor(dealt * m.drain)));
        c.hp -= h;
        ev.push({ kind: 'ability', who: def.side, ability: 'liquid_ooze' });
        ev.push({ kind: 'recoil', who: att.side, amount: h });
      } else if (m.drain && dealt > 0) {
        const h = Math.min(
          maxHp(c) - c.hp,
          Math.max(1, Math.floor(dealt * m.drain)),
        );
        if (h > 0) {
          c.hp += h;
          ev.push({ kind: 'heal', who: att.side, amount: h, drain: true });
        }
      }
      if (m.recoil && dealt > 0 && abl(att) !== 'rock_head') {
        const rc = Math.min(c.hp, Math.max(1, Math.floor(dealt * m.recoil)));
        c.hp -= rc;
        ev.push({ kind: 'recoil', who: att.side, amount: rc });
      }
      if (m.cat === 'fisico' && dealt > 0) contactAbilities(att, def, ev, rng); // Static, Rough Skin...
      if (heldOf(att).orb && dealt > 0 && c.hp > 0) {
        // Orbe Vital cobra 10% do HP
        const oc = Math.min(c.hp, Math.max(1, Math.floor(maxHp(c) / 10)));
        c.hp -= oc;
        ev.push({
          kind: 'item',
          who: att.side,
          item: c.held,
          what: 'orb',
          amount: oc,
        });
      }
      checkBerry(att, ev);
      // efeito secundário (com chance), só se o alvo ainda está de pé
      const e = m.effect;
      // Serene Grace dobra a chance; Shield Dust bloqueia o que cairia no alvo
      const chance = (e && e.chance != null ? e.chance : 1) * (abl(att) === 'serene_grace' ? 2 : 1);
      const dust = abl(def) === 'shield_dust';
      if (e && def.c.hp > 0 && rng() < chance) {
        if (e.status && !dust && applyStatus(def, e.status, m, ev, true))
          syncBack(def, att, e.status, ev);
        if (e.stat && (e.target === 'self' || !dust))
          applyStages(e.target === 'self' ? att : def, e.stat, ev, e.target !== 'self');
        if (e.confuse && !dust) confuse(def, ev, true);
        if (e.flinch && !dust && abl(def) !== 'inner_focus') def.flinch = true; // só faz efeito se o alvo ainda não agiu neste turno
      }
      if (
        def.c.status === 'congelado' &&
        m.type === 'fogo' &&
        dealt > 0 &&
        def.c.hp > 0
      ) {
        def.c.status = null;
        ev.push({ kind: 'thaw', who: def.side });
      }
      if (m.trap && def.c.hp > 0 && !def.trapped) {
        def.trapped = { turns: 2 + Math.floor(rng() * 4), name: m.name };
        ev.push({ kind: 'trap', who: def.side, move: id });
      }
      if (m.triAttack && def.c.hp > 0 && rng() < m.triAttack)
        applyStatus(
          def,
          ['queimadura', 'congelado', 'paralisia'][Math.floor(rng() * 3)],
          m,
          ev,
          true,
        );
      if (m.rapidSpin && (att.trapped || att.seeded || hasHazards(att.hz))) {
        const hazards = hasHazards(att.hz);
        att.trapped = null;
        att.seeded = 0;
        if (hazards)
          Object.assign(att.hz, {
            spikes: 0,
            rocks: false,
            toxic: 0,
            web: false,
          });
        ev.push({ kind: 'spin', who: att.side, hazards });
      }
      if (m.selfConfuse && !att.confused && c.hp > 0 && rng() < 0.5)
        confuse(att, ev, true);
    } else {
      if (m.seed) {
        // semente: o alvo perde um pouco de HP no fim de cada turno e quem usou recupera
        if (def.seeded || typesOf(def.c).includes('planta'))
          ev.push({ kind: 'fail', who: def.side });
        else {
          def.seeded = m.seed === true ? 1 / 8 : m.seed;
          ev.push({ kind: 'seed', who: def.side });
        }
      }
      if (m.heal) {
        const wk = m.sunHeal && weatherOf(att); // Moonlight/Synthesis/Morning Sun: 2/3 no sol, 1/4 nos outros climas
        const frac = wk ? (wk === 'sol' ? 2 / 3 : 1 / 4) : m.heal;
        const h = Math.min(maxHp(c) - c.hp, Math.floor(maxHp(c) * frac));
        if (h > 0) {
          c.hp += h;
          ev.push({ kind: 'heal', who: att.side, amount: h });
        } else ev.push({ kind: 'fail', who: att.side });
      }
      const e = m.effect;
      if (e && e.status && applyStatus(def, e.status, m, ev))
        syncBack(def, att, e.status, ev);
      if (e && e.stat)
        applyStages(e.target === 'self' ? att : def, e.stat, ev, e.target !== 'self');
      if (e && e.confuse) confuse(def, ev, !!e.stat);
      if (e && e.crit) {
        const before = att.critStage;
        att.critStage = Math.min(3, before + e.crit);
        ev.push({
          kind: 'critUp',
          who: att.side,
          failed: before === att.critStage,
        });
      }
    }

    if (m.selfKO && c.hp > 0) {
      // autodestruir (Explosion, Memento): quem usa desmaia
      ev.push({ kind: 'recoil', who: att.side, amount: c.hp });
      c.hp = 0;
    }
    if (def.c.hp <= 0 && def.destinyBond && c.hp > 0) {
      // Destiny Bond: levou quem o nocauteou junto
      ev.push({ kind: 'destinyBond', who: def.side, by: att.side });
      c.hp = 0;
    }
    if (def.c.hp <= 0) ev.push({ kind: 'faint', who: def.side });
    if (c.hp <= 0) ev.push({ kind: 'faint', who: att.side });
    return ev;
  }

  /** Dano de queimadura (1/16) e veneno (1/8) no fim do turno. */
  function endOfTurn(b, foe = null) {
    const ev = [];
    const c = b.c;
    b.protecting = false;
    b.flinch = false;
    b.enduring = false;
    b.hitThisTurn = null;
    if (b.lockOn > 0) b.lockOn--;
    for (const sc of ['reflect', 'lightScreen'])
      if (b[sc] > 0 && --b[sc] === 0)
        ev.push({ kind: 'screenEnd', who: b.side, screen: sc });
    if (c.hp <= 0) return ev;
    if (b.perish > 0) {
      // Perish Song: conta 3, 2, 1... e desmaia
      b.perish--;
      ev.push({ kind: 'perishCount', who: b.side, n: b.perish });
      if (b.perish === 0) {
        c.hp = 0;
        ev.push({ kind: 'faint', who: b.side });
        return ev;
      }
    }
    if (b.trapped) {
      // preso: perde 1/16 do HP por turno
      const amount = Math.min(c.hp, Math.max(1, Math.floor(maxHp(c) / 16)));
      c.hp -= amount;
      ev.push({
        kind: 'trapDamage',
        who: b.side,
        amount,
        name: b.trapped.name,
      });
      if (--b.trapped.turns <= 0) {
        ev.push({ kind: 'trapEnd', who: b.side, name: b.trapped.name });
        b.trapped = null;
      }
      if (c.hp <= 0) {
        ev.push({ kind: 'faint', who: b.side });
        return ev;
      }
    }
    if (b.seeded && foe && foe.c.hp > 0) {
      // semente suga quem foi semeado e cura quem semeou
      const amount = Math.min(
        c.hp,
        Math.max(1, Math.floor(maxHp(c) * b.seeded)),
      );
      c.hp -= amount;
      let healed = Math.min(maxHp(foe.c) - foe.c.hp, amount);
      if (abl(b) === 'liquid_ooze') {
        // Liquid Ooze: a semente machuca quem semeou
        healed = 0;
        const hurt = Math.min(foe.c.hp, amount);
        foe.c.hp -= hurt;
        ev.push({ kind: 'ability', who: b.side, ability: 'liquid_ooze' });
        ev.push({ kind: 'recoil', who: foe.side, amount: hurt });
      } else foe.c.hp += healed;
      ev.push({ kind: 'seedDrain', who: b.side, by: foe.side, amount, healed });
      if (c.hp <= 0) {
        ev.push({ kind: 'faint', who: b.side });
        return ev;
      }
    }
    const frac =
      c.status === 'queimadura'
        ? 1 / 16
        : c.status === 'veneno'
          ? b.toxic > 0
            ? Math.min(15, b.toxic++) / 16 // veneno grave: 1/16, 2/16, 3/16...
            : 1 / 8
          : 0;
    if (frac) {
      const amount = Math.min(c.hp, Math.max(1, Math.floor(maxHp(c) * frac)));
      c.hp -= amount;
      ev.push({ kind: 'residual', who: b.side, status: c.status, amount });
      if (c.hp <= 0) ev.push({ kind: 'faint', who: b.side });
    }
    if (c.hp > 0 && heldOf(b).leftovers && c.hp < maxHp(c)) {
      const h = Math.min(
        maxHp(c) - c.hp,
        Math.max(1, Math.floor(maxHp(c) / 16)),
      );
      c.hp += h;
      ev.push({
        kind: 'item',
        who: b.side,
        item: c.held,
        what: 'leftovers',
        amount: h,
      });
    }
    if (c.hp > 0 && abl(b) === 'speed_boost' && b.stages.spd < 6) {
      ev.push({ kind: 'ability', who: b.side, ability: 'speed_boost' });
      applyStages(b, { spd: 1 }, ev);
    }
    if (c.hp > 0 && c.status && abl(b) === 'shed_skin' && Math.random() < 1 / 3) {
      ev.push({ kind: 'ability', who: b.side, ability: 'shed_skin' });
      ev.push({ kind: 'cured', who: b.side, status: c.status });
      c.status = null;
      c.sleep = 0;
      b.toxic = 0;
    }
    checkBerry(b, ev);
    return ev;
  }

  /** Quem age primeiro: prioridade do golpe, depois velocidade (empate = sorteio). */
  function firstToAct(a, aMove, b, bMove, rng = Math.random) {
    const pa = MOVES[aMove]?.priority || 0,
      pb = MOVES[bMove]?.priority || 0;
    if (pa !== pb) return pa > pb;
    // Garra Rápida: às vezes age primeiro
    const qa = !!heldOf(a).quickClaw && rng() < heldOf(a).quickClaw,
      qb = !!heldOf(b).quickClaw && rng() < heldOf(b).quickClaw;
    if (qa !== qb) return qa;
    const sa = effStat(a, 'spd'),
      sb = effStat(b, 'spd');
    if (sa !== sb) return sa > sb;
    return rng() < 0.5;
  }

  // ---------- IA dos treinadores (ginásios e Liga) ----------
  /**
   * Dano esperado de um golpe (sem crítico, fator aleatório no meio), sem mexer em nada. 0 = não afeta
   * ou não dá pra usar agora. A precisão fica de fora (hitChance).
   */
  function estDamage(att, def, id) {
    const m = MOVES[id];
    if (!m || (m.cat === 'status' && !m.fixed)) return 0;
    if (
      (m.needsSleep && att.c.status !== 'sono') ||
      (m.needsTargetSleep && def.c.status !== 'sono') ||
      (m.firstTurn && att.turns > 0) ||
      (m.ohko && def.c.level > att.c.level)
    )
      return 0;
    let n = 0;
    const r = moveDamage(att, def, id, () => (n++ === 0 ? 0.999 : 0.5));
    return r.mult === 0 ? 0 : r.amount;
  }
  const usableMoves = (b) =>
    b.c.moves.filter((id) => MOVES[id] && (b.c.pp[id] ?? 0) > 0);
  /** Maior dano que `att` consegue fazer em `def` no próximo golpe (e o golpe). */
  function bestHit(att, def) {
    let best = { id: null, dmg: 0 };
    for (const id of usableMoves(att)) {
      const d = estDamage(att, def, id) * hitChance(att, def, MOVES[id]);
      if (d > best.dmg) best = { id, dmg: d };
    }
    return best;
  }
  /** Quem age primeiro com esses golpes (sem sorteio: empate conta como não). */
  function actsFirst(a, aMove, b, bMove) {
    const pa = MOVES[aMove]?.priority || 0,
      pb = MOVES[bMove]?.priority || 0;
    if (pa !== pb) return pa > pb;
    return effStat(a, 'spd') > effStat(b, 'spd');
  }
  /** Quanto um remédio cura nesse bicho agora (HP) e se cura o status. */
  function medEffect(b, id) {
    const fx = (SHOP[id] && SHOP[id].med) || {};
    const c = b.c,
      mx = maxHp(c);
    const heal = fx.heal
      ? Math.min(mx - c.hp, fx.heal === 'full' ? mx : fx.heal)
      : 0;
    const cure =
      !!fx.cure && !!c.status && (fx.cure === 'all' || fx.cure === c.status);
    return { heal, cure };
  }

  /**
   * IA dos treinadores: prevê o dano dos dois lados e quem age primeiro. Mata quando dá (com prioridade se o
   * outro é mais rápido), só gasta turno com armadilha/status/subir atributo quando aguenta o próximo golpe,
   * cura com golpe ou remédio na hora certa e não repete o que não tem efeito. Quase sem sorte.
   * ctx = { items: ['hyper_potion', ...] (a lista do treinador; a IA não tira dela), strategy: ['status', ...] }
   * Devolve { move } ou { item }.
   */
  function trainerChoice(self, foe, ctx = {}, rng = Math.random) {
    const c = self.c;
    if (self.charging && MOVES[self.charging]) return { move: self.charging };
    if (self.mustRecharge) return { move: c.moves[0] || 'debater' };
    const strat = new Set(ctx.strategy || []);
    const mx = maxHp(c),
      hp = c.hp,
      hpR = hp / mx;
    const fmx = maxHp(foe.c),
      fhp = foe.c.hp;
    const threat = bestHit(foe, self); // o golpe mais forte do outro em mim
    const foeFaster = effStat(foe, 'spd') > effStat(self, 'spd');
    const mine = bestHit(self, foe);
    const canKill = usableMoves(self).some(
      (id) =>
        estDamage(self, foe, id) >= fhp &&
        hitChance(self, foe, MOVES[id]) >= 0.85 &&
        actsFirst(self, id, foe, threat.id),
    );
    // Focus Sash inteira: o golpe que mataria deixa com 1 de HP
    const sashUp =
      (canUseOnce(self, 'sash') || abl(self) === 'sturdy') && hp === mx && hp > 1;
    // HP depois do próximo golpe do outro (se ele agir antes)
    const hpAfter = threat.dmg >= hp ? (sashUp ? 1 : 0) : hp - threat.dmg;
    // aguenta mais um golpe do outro? (pra gastar um turno sem atacar)
    const doomed = threat.dmg >= hp && foeFaster && !sashUp;
    const safe = threat.dmg < hp * (strat.has('setup') ? 0.55 : 0.45);
    const lasting = threat.dmg * 2 < hp; // aguenta dois (subir atributo vale a pena)

    // ---- remédio (age antes dos golpes) ----
    const items = ctx.items || [];
    if (items.length && !canKill) {
      let pick = null,
        pickScore = 0;
      for (const id of new Set(items)) {
        const { heal, cure } = medEffect(self, id);
        let sc = 0;
        // HP baixo e, curado, aguenta o próximo golpe e mais um (senão é só adiar e gastar o remédio)
        if (heal > 0 && hpR <= 0.35 && hp + heal - threat.dmg > threat.dmg * 1.1)
          sc = 100 + (heal / mx) * 50;
        // status que atrapalha (dormindo, congelado, paralisado, veneno grave)
        if (
          cure &&
          (['sono', 'congelado', 'paralisia'].includes(c.status) ||
            (c.status === 'veneno' && self.toxic > 1)) &&
          !doomed
        )
          sc = Math.max(sc, 70 + (heal > 0 ? 20 : 0));
        if (sc > pickScore) {
          pickScore = sc;
          pick = id;
        }
      }
      if (pick) return { item: pick };
    }
    if (!hasPp(c)) return { move: 'debater' };

    const physFoe = threat.id && MOVES[threat.id].cat === 'fisico';
    const bestCat = mine.id ? MOVES[mine.id].cat : 'fisico';
    let best = null,
      bestScore = -1;
    for (const id of usableMoves(self)) {
      const m = MOVES[id];
      const acc = hitChance(self, foe, m);
      let score = 0;
      if (m.counter) {
        // devolve 2× o golpe mais forte do outro, se ele for da categoria certa e der pra aguentar
        const fits = threat.id && MOVES[threat.id].cat === m.counter;
        const sash = sashUp && threat.dmg >= hp;
        const survive = threat.dmg < hp || sash;
        const back = fits ? Math.min(fhp, (sash ? hp - 1 : threat.dmg) * 2) : 0;
        score =
          fits && survive && typeMult(m.type, typesOf(foe.c)) > 0
            ? back >= fhp
              ? 190
              : (back / fmx) * 100 * 0.9
            : 0;
      } else if (m.cat !== 'status' || m.fixed) {
        let d = estDamage(self, foe, id);
        const first = actsFirst(self, id, foe, threat.id);
        // Endeavor depois de levar o golpe (com a faixa, fica com 1): o outro vai pra perto de 1 também
        if (m.fixed === 'endeavor' && !first && hpAfter > 0)
          d = Math.max(0, fhp - hpAfter);
        if (d >= fhp) {
          // mata: o mais certeiro, e quem age antes
          score = 200 * acc + (first ? 60 : 0) + (m.priority > 0 && foeFaster ? 40 : 0);
          if (m.recoil || m.selfKO) score -= m.selfKO ? 120 : 10;
        } else {
          score = (Math.min(d, fhp) / fmx) * 100 * acc;
          if (m.recharge) score *= 0.6;
          if (m.charge) score *= 0.45;
          if (m.drain && hpR < 0.6) score *= 1.2;
          if (m.recoil && hpR < 0.3) score *= 0.7;
          if (m.trap && !foe.trapped) score *= 1.1;
          if (m.falseSwipe) score *= 0.85;
          if (m.selfKO) score = doomed || hpR < 0.25 ? score * 1.3 : score * 0.1;
          if (m.effect && m.effect.status && !foe.c.status) score *= 1.1;
          if (m.priority > 0 && doomed) score *= 1.3; // vai cair antes: ao menos bate
        }
        if (strat.has('offense')) score *= 1.15;
      } else if (doomed) {
        score = 0; // vai cair antes de agir: golpe de status não serve
      } else if (m.hazard) {
        const hz = foe.hz;
        const room =
          hz &&
          (m.hazard === 'spikes'
            ? hz.spikes < 3
            : m.hazard === 'toxic'
              ? hz.toxic < 2
              : m.hazard === 'web'
                ? !hz.web
                : !hz.rocks);
        score =
          room && hz.reserve > 0 && safe
            ? 70 + 12 * Math.min(3, hz.reserve) + (strat.has('hazards') ? 60 : 0)
            : 0;
      } else if (m.effect && m.effect.status) {
        const st = m.effect.status;
        if (foe.c.status || statusImmune(foe, st, m)) score = 0;
        else {
          score =
            st === 'sono'
              ? 115
              : st === 'paralisia'
                ? 70 + (foeFaster ? 35 : 0)
                : st === 'queimadura'
                  ? physFoe
                    ? 95
                    : 45
                  : st === 'veneno'
                    ? m.badPoison
                      ? 85
                      : 60
                    : 50;
          if (strat.has('status')) score += 45;
          if (strat.has('stall') && st === 'veneno') score += 35;
          if (!safe && st !== 'sono') score *= 0.4;
          score *= acc;
        }
      } else if (m.effect && m.effect.crit) {
        score = self.critStage < 2 && lasting ? 45 : 0;
      } else if (m.effect && m.effect.stat && m.effect.target === 'self') {
        // subir atributo: só os que ajudam e enquanto aguenta
        const cap = strat.has('setup') ? 3 : 2;
        let v = 0;
        for (const [k, delta] of Object.entries(m.effect.stat)) {
          if (delta <= 0 || self.stages[k] >= cap) continue;
          if ((k === 'atk' && bestCat === 'fisico') || (k === 'mag' && bestCat === 'magico'))
            v += 45;
          else if (k === 'spd' && foeFaster) v += 35;
          else if ((k === 'def' && physFoe) || (k === 'res' && !physFoe && threat.id))
            v += 35;
          else if (k === 'eva') v += strat.has('stall') ? 45 : 25;
        }
        score = lasting ? v : v * 0.25;
        if (strat.has('setup')) score *= 1.6;
        if (strat.has('offense')) score *= 0.6;
      } else if (m.effect && m.effect.stat) {
        // baixar atributo do outro: só o que ele usa
        let v = 0;
        for (const [k, delta] of Object.entries(m.effect.stat)) {
          if (delta >= 0 || foe.stages[k] <= -2) continue;
          if ((k === 'atk' && physFoe) || (k === 'mag' && threat.id && !physFoe))
            v += 35;
          else if (k === 'spd' && foeFaster) v += 30;
          else if (k === 'acc') v += strat.has('stall') ? 35 : 18;
          else v += 10;
        }
        score = (safe ? v : v * 0.3) * acc;
        if (m.effect.confuse)
          // Swagger num paralisado (ou com evasão alta): confuso e paralisado quase não age
          score += foe.confused
            ? 0
            : foe.c.status === 'paralisia' || self.stages.eva >= 2
              ? 110
              : 30;
      } else if (m.effect && m.effect.confuse) {
        score = foe.confused || !safe ? 0 : 50 * acc;
      } else if (m.heal) {
        const h = Math.min(mx - hp, Math.floor(mx * m.heal));
        score =
          hpR < 0.5 && h > threat.dmg
            ? 150
            : hpR < 0.7 && !doomed
              ? 45
              : 0;
        if (strat.has('stall')) score *= 1.4;
      } else if (m.rest) {
        score = hpR < 0.35 && threat.dmg < mx ? 120 : hpR < 0.55 && c.status ? 80 : 0;
      } else if (m.protect) {
        score = self.protectChain
          ? 0
          : (foe.c.status === 'veneno' ||
            foe.c.status === 'queimadura' ||
            foe.seeded ||
            (foe.perish > 0 && foe.perish < (self.perish || 99)) // o outro cai primeiro
              ? 55
              : 6) + (strat.has('stall') ? 30 : 0);
      } else if (m.screen) {
        const fits = m.screen === 'reflect' ? physFoe : !physFoe && threat.id;
        score = self[m.screen] || !fits || !safe ? 0 : 65;
      } else if (m.seed) {
        score = foe.seeded || typesOf(foe.c).includes('planta') ? 0 : safe ? 70 : 20;
      } else if (m.haze) {
        score = Object.values(foe.stages).reduce((a, v) => a + Math.max(0, v), 0) >= 2 ? 90 : 0;
      } else if (m.bellyDrum) {
        score = hpR > 0.75 && lasting && self.stages.atk < 6 ? 95 : 0;
      } else if (m.painSplit) {
        score = hpR < 0.4 && fhp / fmx > 0.6 ? 100 : 0;
      } else if (m.weather) {
        // clima que ajuda (tipo do melhor golpe, habilidade, imune ao dano) e não ajuda mais o outro
        const k = m.weather;
        const gain = (b, other) => {
          const best = bestHit(b, other).id;
          const t = best ? weatherMove(b, MOVES[best]).type : null;
          const a = abl(b), ty = typesOf(b.c);
          let g = 0;
          if ((k === 'chuva' && t === 'agua') || (k === 'sol' && t === 'fogo')) g += 2;
          if ((k === 'chuva' && t === 'fogo') || (k === 'sol' && t === 'agua')) g -= 2;
          if ((k === 'chuva' && (a === 'swift_swim' || a === 'rain_dish')) || (k === 'sol' && a === 'chlorophyll')) g += 2;
          if (k === 'sol' && usableMoves(b).some((x) => MOVES[x].solar)) g += 1;
          if (k === 'areia') g += ty.some((x) => ['pedra', 'terra', 'aco'].includes(x)) || a === 'sand_veil' ? 1 : -1;
          if (k === 'granizo') g += ty.includes('gelo') ? 1 : -1;
          return g;
        };
        const net = gain(self, foe) - gain(foe, self);
        score = weatherOf(self) === k || !safe || net <= 0 ? 0 : 40 + 15 * net;
      } else if (m.transform) {
        score = self.tf || foe.tf ? 0 : 110;
      } else if (m.endure) {
        // Endure + Flail/Reversal/Endeavor/baga de aperto: aguenta o golpe que mataria e vira o jogo
        const combo =
          usableMoves(self).some(
            (x) => MOVES[x].byHp === 'low' || MOVES[x].fixed === 'endeavor',
          ) || !!heldOf(self).pinch;
        score =
          combo && threat.dmg >= hp && hpR > 0.25 && !canKill
            ? 170 / Math.pow(3, self.protectChain)
            : 0;
      } else if (m.destinyBond) {
        // vai cair no próximo golpe do outro: leva junto. Mais lento, o laço tem que estar armado antes
        // do turno em que ele mata (com a faixa, o primeiro golpe deixa com 1 e o seguinte dispara o laço)
        const killsNext = foeFaster
          ? hpAfter > 0 && threat.dmg >= hpAfter
          : threat.dmg >= hp && !sashUp;
        score = self.lastMove === id || canKill ? 0 : killsNext ? 165 : 0;
      } else if (m.lockOn) {
        const ohko = usableMoves(self).some(
          (x) => MOVES[x].ohko && foe.c.level <= c.level,
        );
        score = ohko && !(self.lockOn > 0) && !doomed ? 150 : 0;
      } else if (m.perish) {
        // os dois caem em 3 turnos: vale quando o treinador ainda tem gente e o outro é mais forte
        const reserve = self.hz ? self.hz.reserve : 0;
        score =
          !foe.perish && reserve > 0 && (threat.dmg * 2 >= hp || mine.dmg * 3 < fhp)
            ? 120
            : 0;
      } else if (m.meanLook) {
        score =
          foe.meanLooked || foe.c.hp <= 0
            ? 0
            : usableMoves(self).some((x) => MOVES[x].perish) && foe.hz && foe.hz.reserve > 0
              ? 60 // segura o outro no Perish Song (por turnos, você não troca)
              : 5;
      } else if (m.metronome) {
        score = 30;
      } else score = 0; // golpe sem mecânica aqui (Roar, Mist...): não gasta turno
      score *= rand(rng, 0.95, 1.05);
      if (score > bestScore) {
        bestScore = score;
        best = id;
      }
    }
    // nada vale a pena (tudo 0): joga como a IA simples em vez de repetir o primeiro golpe
    if (bestScore <= 0) return { move: chooseMove(self, foe, rng) };
    return { move: best || 'debater' };
  }

  /** O treinador usa um remédio no bicho dele (em luta). Devolve os eventos. */
  function trainerUseItem(b, id) {
    const ev = [];
    const { heal, cure } = medEffect(b, id);
    const c = b.c;
    if (heal > 0) c.hp += heal;
    if (cure) {
      c.status = null;
      c.sleep = 0;
      b.toxic = 0;
    }
    if (cure && b.confused && SHOP[id].med.cure === 'all') b.confused = 0;
    ev.push({ kind: 'trainerItem', who: b.side, item: id, amount: heal, cured: cure });
    return ev;
  }

  /** IA simples (os dois lados lutam sozinhos): pontua cada golpe e escolhe com um pouco de sorte. */
  function chooseMove(self, foe, rng = Math.random) {
    const c = self.c;
    if (self.charging && MOVES[self.charging]) return self.charging; // termina o golpe carregado
    if (!hasPp(c)) return 'debater';
    const hpR = c.hp / maxHp(c);
    let best = null,
      bestScore = -1;
    for (const id of c.moves) {
      if (!(c.pp[id] > 0)) continue;
      const m = MOVES[id];
      let score = 0;
      if (m.cat !== 'status') {
        const physical = m.cat === 'fisico';
        const ratio =
          effStat(self, physical ? 'atk' : 'mag') /
          effStat(foe, physical ? 'def' : 'res');
        const stab = typesOf(c).includes(m.type) ? 1.5 : 1;
        score =
          m.power *
          stab *
          typeMult(m.type, typesOf(foe.c)) *
          ratio *
          ((m.acc ?? 100) / 100);
        if (physical && c.status === 'queimadura') score *= 0.5;
        if (m.drain && hpR < 0.6) score *= 1.25;
        if (m.recoil && hpR < 0.35) score *= 0.6;
        if (m.priority && foe.c.hp / maxHp(foe.c) < 0.2) score *= 1.6;
        if (m.recharge) score *= 0.7;
        if (m.charge) score *= 0.6;
        if (m.selfKO) score = hpR < 0.25 ? score : score * 0.1; // só no fim
        if (m.ohko)
          score = foe.c.level <= c.level ? 60 * ((m.acc ?? 100) / 100) : 0;
        if (m.fixed) score = 40;
        if (
          (m.needsSleep && self.c.status !== 'sono') ||
          (m.firstTurn && self.turns > 0) ||
          (m.needsTargetSleep && foe.c.status !== 'sono')
        )
          score = 0;
        if (m.trap && !foe.trapped) score *= 1.1;
        if (m.falseSwipe) score *= 0.8;
      } else if (m.effect?.confuse) {
        score = foe.confused ? 0 : 40 * ((m.acc ?? 100) / 100);
      } else if (m.hazard) {
        // só vale com gente pra entrar do outro lado (selvagem não troca)
        const hz = foe.hz;
        const room =
          hz &&
          (m.hazard === 'spikes'
            ? hz.spikes < 3
            : m.hazard === 'toxic'
              ? hz.toxic < 2
              : m.hazard === 'web'
                ? !hz.web
                : !hz.rocks);
        score =
          room && hz.reserve > 0
            ? { rocks: 48, spikes: 38, toxic: 40, web: 36 }[m.hazard] +
              6 * Math.min(3, hz.reserve)
            : 0;
      } else if (m.transform) {
        score = self.tf || foe.tf ? 0 : 120; // copiar o inimigo logo no começo
      } else if (m.screen) {
        score = self[m.screen] ? 0 : 30;
      } else if (m.haze) {
        score = Object.values(foe.stages).some((v) => v > 0) ? 40 : 2;
      } else if (m.bellyDrum) {
        score = hpR > 0.7 && self.stages.atk < 6 ? 45 : 0;
      } else if (m.metronome) {
        score = 35;
      } else if (m.painSplit) {
        score = hpR < 0.4 && foe.c.hp / maxHp(foe.c) > 0.6 ? 70 : 0;
      } else if (m.endure || m.splash) {
        score = 1;
      } else if (m.seed) {
        score = foe.seeded || typesOf(foe.c).includes('planta') ? 0 : 50;
      } else if (m.heal) {
        score = hpR < 0.35 ? 140 : hpR < 0.6 ? 55 : 0;
      } else if (m.rest) {
        score = hpR < 0.3 ? 130 : hpR < 0.5 && c.status ? 90 : 0;
      } else if (m.protect) {
        score = self.protectChain
          ? 3
          : foe.c.status === 'veneno' || foe.c.status === 'queimadura'
            ? 55
            : 18;
      } else if (m.effect?.status) {
        score =
          foe.c.status || statusImmune(foe, m.effect.status, m)
            ? 0
            : m.effect.status === 'sono'
              ? 75
              : 60;
        score *= (m.acc ?? 100) / 100;
      } else if (m.effect?.crit) {
        score = self.critStage < 2 && hpR > 0.5 ? 40 : 2;
      } else if (m.effect?.stat) {
        const target = m.effect.target === 'self' ? self : foe;
        const [stat, delta] = Object.entries(m.effect.stat)[0];
        const st = target.stages[stat];
        const room = delta > 0 ? st < 2 : st > -2;
        score = room ? 42 : 4;
        if (m.effect.target === 'self' && hpR < 0.5) score *= 0.4;
      }
      score *= rand(rng, 0.75, 1.25);
      if (score > bestScore) {
        bestScore = score;
        best = id;
      }
    }
    return best || 'debater';
  }

  /** Saindo da luta (troca): Natural Cure cura o status. Devolve true se curou. */
  function switchOut(b) {
    if (b && b.c.status && abl(b) === 'natural_cure') {
      b.c.status = null;
      b.c.sleep = 0;
      return true;
    }
    return false;
  }
  // Pickup: depois de vencer, quem tem Pickup e não segura nada às vezes acha um item (vai pra mochila)
  const PICKUP_ITEMS = ['potion', 'super_potion', 'antidote', 'paralyze_heal', 'awakening', 'full_heal', 'ether', 'revive', 'hyper_potion', 'rare_candy', 'nugget'];
  function pickupFinds(state, rng = Math.random) {
    const out = [];
    for (const c of state.team) {
      if (c.hp <= 0 || c.held || abilityOf(c) !== 'pickup' || rng() >= 0.1) continue;
      const pool = PICKUP_ITEMS.filter((id) => SHOP[id] || HELD[id]);
      const lvTier = Math.min(pool.length, 3 + Math.floor(c.level / 12));
      const item = pool[randInt(rng, 0, lvTier - 1)];
      state.items[item] = (state.items[item] || 0) + 1;
      out.push({ c, item });
    }
    return out;
  }
  /** Multiplicador de encontros pelo líder (Stench menos, Illuminate mais). */
  function encounterMult(state) {
    const lead = getLead(state);
    const a = lead && abilityOf(lead);
    return a === 'stench' ? 0.5 : a === 'illuminate' ? 2 : 1;
  }

  /** Limpa o que só vale durante a luta (status some depois da batalha, pra não incomodar no idle). */
  function afterBattle(c) {
    c.status = null;
    c.sleep = 0;
  }

  // ---------- Evoluções ----------
  // Cada espécie tem uma lista de evoluções (shared/species.js). Vale a primeira cujas condições batem.
  const isNight = (now = new Date()) => {
    const h = now.getHours();
    return h < 6 || h >= 18;
  };

  /** As condições "de contexto" (sexo, item segurado, zona, horário) batem? */
  function evoConditions(c, e, ctx = {}) {
    if (e.gender && c.gender !== e.gender) return false;
    if (e.held && c.held !== e.held) return false;
    if (e.zone && !zoneMatches(ctx.zone, e.zone)) return false;
    if (e.time && (e.time === 'noite') !== isNight(ctx.now)) return false;
    if (e.friendship && (c.friendship || 0) < e.friendship) return false; // carinho
    if (e.stat) {
      // comparação de atributos: 'atk>def', 'atk<def', 'atk=def'
      const m = String(e.stat).match(/^(\w+)\s*([<>=])\s*(\w+)$/);
      if (m) {
        const st = stats(c),
          a = st[m[1]],
          b = st[m[3]];
        if (!(m[2] === '>' ? a > b : m[2] === '<' ? a < b : a === b))
          return false;
      }
    }
    if (e.split != null) {
      // "personalidade": metade dos bichos vai pra um lado, metade pro outro
      const h = [...String(c.uid)].reduce(
        (x, ch) => (x * 31 + ch.charCodeAt(0)) >>> 0,
        7,
      );
      if (h % 2 !== Number(e.split)) return false;
    }
    return true;
  }
  /** Evolução que acontece subindo de nível: por nível, ou por carinho (sem item, sem troca). */
  const isLevelEvo = (c, e) =>
    !e.item &&
    !e.trade &&
    !e.temporary &&
    ((e.level != null && c.level >= e.level) ||
      (e.level == null && e.friendship));

  /** Evolução por nível que vale agora (ou null). */
  function levelEvolution(c, ctx) {
    return (
      SPECIES[c.species].evolutions.find(
        (e) => isLevelEvo(c, e) && SPECIES[e.to] && evoConditions(c, e, ctx),
      ) || null
    );
  }

  /** Evolução com esse item que vale agora (ou null). */
  function itemEvolution(c, item, ctx) {
    return (
      SPECIES[c.species].evolutions.find(
        (e) =>
          (e.item === item || (e.trade && SHOP[item] && SHOP[item].trade)) && // Cabo de Ligação = troca
          (e.level == null || c.level >= e.level) &&
          SPECIES[e.to] &&
          evoConditions(c, e, ctx),
      ) || null
    );
  }

  /**
   * Troca a espécie, mantém a proporção do HP, gasta o item segurado (se for condição) e aprende os golpes
   * novos. Com temporary (megas): guarda a forma de antes, não aprende golpes e volta no fim da luta.
   */
  function evolve(c, e, autoReplace = true) {
    const from = c.species;
    const ratio = c.hp / maxHp(c);
    if (e.temporary && !c.tempFrom) c.tempFrom = from;
    c.species = e.to;
    if (e.held) c.held = null;
    c.hp = Math.round(maxHp(c) * ratio);
    const events = [
      {
        type: 'evolve',
        from,
        to: c.species,
        how: e.item ? 'item' : 'level',
        temporary: !!e.temporary,
      },
    ];
    if (e.temporary) return events;
    for (const id of movesUpTo(c.species, c.level)) {
      if (c.known.includes(id)) continue;
      const r = learnMove(c, id, autoReplace);
      if (r) events.push(r);
    }
    return events;
  }

  /** Evoluções por nível disponíveis agora (pra evolução manual: ▲ e o botão EVOLUIR). As temporárias só na luta. */
  function availableEvolutions(c, ctx = {}) {
    return SPECIES[c.species].evolutions.filter(
      (e) =>
        (e.temporary
          ? !e.item && e.level != null && c.level >= e.level && ctx.inBattle
          : isLevelEvo(c, e)) &&
        SPECIES[e.to] &&
        evoConditions(c, e, ctx),
    );
  }

  /** Volta das evoluções temporárias (megas) no fim da luta. Devolve [{ c, from, to }]. */
  function revertTemporary(state) {
    const out = [];
    for (const c of [...state.team, ...state.box]) {
      if (!c.tempFrom || !SPECIES[c.tempFrom]) {
        delete c.tempFrom;
        continue;
      }
      const ratio = c.hp / maxHp(c),
        from = c.species;
      c.species = c.tempFrom;
      delete c.tempFrom;
      c.hp = Math.round(maxHp(c) * ratio);
      out.push({ c, from, to: c.species });
    }
    return out;
  }

  /**
   * Evolui pra `to` (evolução manual, como no Legends: Arceus). Só se estiver disponível agora, a não
   * ser com force (Pedra Coringa do modo debug). Devolve os eventos ou null.
   */
  /**
   * Aplica uma evolução adiada (state.pendingEvo) na hora da animação. Devolve os eventos (golpes novos) ou
   * null se não vale mais (bicho sumiu ou já mudou de forma). Sempre tira da lista.
   */
  function applyPendingEvolution(state, uid) {
    const list = state.pendingEvo || [];
    const p = list.find((x) => x.uid === uid);
    state.pendingEvo = list.filter((x) => x.uid !== uid);
    const c = p && [...state.team, ...state.box].find((x) => x.uid === uid);
    if (!c || c.species !== p.from) return null;
    return evolveTo(state, c, p.to, { force: true });
  }

  function evolveTo(state, c, to, { force = false } = {}) {
    if (!c || !SPECIES[to]) return null;
    const ctx = { zone: state.zone };
    let e = availableEvolutions(c, ctx).find((x) => x.to === to);
    if (!e && force)
      e =
        SPECIES[c.species].evolutions.find((x) => x.to === to) ||
        (force === 'any' ? { to } : null);
    if (!e) return null;
    const events = evolve(
      c,
      { ...e, held: force ? null : e.held },
      state.settings.autoMoves !== false,
    );
    state.dex.seen[c.species] = true;
    if (!e.temporary) state.dex.caught[c.species] = true;
    return events;
  }

  /** Texto curto do efeito de um item de uso (med). */
  function medText(fx) {
    const p = [];
    if (fx.revive)
      p.push(
        `revive com ${fx.revive >= 1 ? 'todo o' : 'metade do'} HP${fx.all ? ' (todos)' : ''}`,
      );
    if (fx.heal)
      p.push(fx.heal === 'full' ? 'cura todo o HP' : `cura ${fx.heal} de HP`);
    if (fx.cure)
      p.push(
        fx.cure === 'all'
          ? 'cura qualquer status'
          : `cura ${STATUS_LABEL_PT[fx.cure] || fx.cure}`,
      );
    if (fx.pp)
      p.push(
        `${fx.pp === 'full' ? 'recupera todo o' : `+${fx.pp}`} PP ${fx.ppAll ? 'de todos os golpes' : 'do golpe mais gasto'}`,
      );
    if (fx.level) p.push(`sobe ${fx.level} nível`);
    if (fx.effort) p.push(`+1 de esforço em ${fx.effort.toUpperCase()}`);
    return p.join(' · ') || 'sem efeito';
  }
  const STATUS_LABEL_PT = {
    veneno: 'veneno',
    paralisia: 'paralisia',
    queimadura: 'queimadura',
    sono: 'sono',
    congelado: 'congelamento',
  };
  /** Esse item de uso faz alguma coisa nesse bicho agora? */
  function medUseful(c, fx) {
    if (!c || !fx) return false;
    const fainted = c.hp <= 0;
    if (fx.revive) return fainted;
    if (fainted) return false;
    if (fx.heal && c.hp < maxHp(c)) return true;
    if (fx.cure && c.status && (fx.cure === 'all' || fx.cure === c.status))
      return true;
    if (fx.pp && c.moves.some((m) => (c.pp[m] ?? 0) < MOVES[m].pp)) return true;
    if (fx.level && c.level < 100) return true;
    if (fx.effort) {
      ensureGenes(c);
      return c.effort[fx.effort] < EFFORT_MAX;
    }
    return false;
  }
  /** Usa um item de uso (remédio, éter, doce, vitamina) num bicho. Devolve { text, events } ou null. */
  function useItem(state, c, item) {
    const it = SHOP[item],
      fx = it && it.med;
    if (!fx || !(state.items[item] > 0)) return null;
    const targets = fx.all ? [...state.team] : [c];
    if (!targets.some((t) => medUseful(t, fx))) return null;
    let events = [];
    for (const t of targets) {
      if (!medUseful(t, fx)) continue;
      if (fx.revive) t.hp = Math.max(1, Math.floor(maxHp(t) * fx.revive));
      if (fx.heal)
        t.hp =
          fx.heal === 'full' ? maxHp(t) : Math.min(maxHp(t), t.hp + fx.heal);
      if (fx.cure && t.status && (fx.cure === 'all' || fx.cure === t.status)) {
        t.status = null;
        t.sleep = 0;
      }
      if (fx.pp) {
        const list = fx.ppAll
          ? t.moves
          : [
              t.moves.reduce((a, b) =>
                (t.pp[a] ?? 0) / MOVES[a].pp <= (t.pp[b] ?? 0) / MOVES[b].pp
                  ? a
                  : b,
              ),
            ];
        for (const m of list)
          t.pp[m] =
            fx.pp === 'full'
              ? MOVES[m].pp
              : Math.min(MOVES[m].pp, (t.pp[m] ?? 0) + fx.pp);
      }
      if (fx.effort) {
        const before = maxHp(t);
        t.effort[fx.effort]++;
        if (fx.effort === 'hp') t.hp += maxHp(t) - before;
      }
      if (fx.level) events = events.concat(rareCandy(state, t));
    }
    state.items[item]--;
    return { text: medText(fx), events };
  }

  /** Doce Raro (modo debug): sobe exatamente um nível. */
  function rareCandy(state, c) {
    if (!c || c.level >= 100) return [];
    const events = gainXp(
      c,
      xpToNext(c.level) - c.xp,
      state.settings.autoMoves !== false,
      { zone: state.zone, autoEvolve: state.settings.autoEvolve !== false },
    );
    events.forEach((e) => {
      if (e.type === 'evolve') {
        state.dex.seen[e.to] = true;
        state.dex.caught[e.to] = true;
      }
    });
    return events;
  }

  /** Usa um item de evolução da mochila. Devolve os eventos (ou null se não serve pra esse bicho). */
  function evolveWithItem(state, c, item, ctx = {}) {
    if (!c || !(state.items[item] > 0)) return null;
    const e = itemEvolution(c, item, { zone: state.zone, ...ctx });
    if (!e) return null;
    if (!SHOP[item].key) state.items[item]--; // item-chave (Cabo de Ligação) não se gasta
    const events = evolve(c, e, state.settings.autoMoves !== false);
    state.dex.seen[c.species] = true;
    if (!e.temporary) state.dex.caught[c.species] = true;
    return events;
  }

  /** Quem evolui com esse item: [{ from, to, level? }] (pra mostrar na mochila/loja). */
  const evoItemTargets = (item) =>
    SPECIES_ORDER.flatMap((from) =>
      SPECIES[from].evolutions
        .filter(
          (e) => e.item === item || (e.trade && SHOP[item] && SHOP[item].trade),
        )
        .map((e) => ({ from, to: e.to, level: e.level })),
    );

  /** Texto curto das condições de uma evolução: "NV16", "Pedra do Trovão", "NV16 · noite"... */
  function evoText(e) {
    const parts = [];
    if (e.item) parts.push(SHOP[e.item] ? SHOP[e.item].name : e.item);
    if (e.level != null) parts.push(`NV${e.level}`);
    if (e.gender) parts.push(e.gender === 'F' ? 'fêmea' : 'macho');
    if (e.held)
      parts.push(`segurando ${HELD[e.held] ? HELD[e.held].name : e.held}`);
    if (e.zone) {
      const z = zoneById(e.zone);
      parts.push(z ? `em ${z.name}` : `em ${BIOME_LABEL[e.zone] || e.zone}`);
    }
    if (e.time) parts.push(e.time === 'noite' ? 'de noite' : 'de dia');
    if (e.friendship) parts.push('muito carinho');
    if (e.trade) parts.push(SHOP.cabo_ligacao.name);
    if (e.stat)
      parts.push(String(e.stat).replace('atk', 'Atq').replace('def', 'Def'));
    return parts.join(' · ');
  }

  /** Carinho: soma (com o bônus do item segurado, ex.: Soothe Bell) até 255. */
  function gainFriendship(c, n) {
    const mult = (c.held && HELD[c.held] && HELD[c.held].friendMult) || 1;
    c.friendship = Math.max(
      0,
      Math.min(255, (c.friendship ?? 70) + Math.round(n * mult)),
    );
  }

  /** Dá XP e devolve os eventos (subiu de nível, evoluiu). Mexe em `c`. ctx = { zone } pras evoluções. */
  function gainXp(c, amount, autoReplace = true, ctx = {}) {
    ensureMoves(c);
    const events = [];
    c.xp += amount;
    while (c.xp >= xpToNext(c.level) && c.level < 100) {
      const before = maxHp(c);
      c.xp -= xpToNext(c.level);
      c.level++;
      c.hp += maxHp(c) - before;
      events.push({ type: 'levelup', level: c.level });
      gainFriendship(c, (c.friendship || 0) < 100 ? 5 : 3);
      const evo = levelEvolution(c, ctx);
      if (evo && ctx.autoEvolve !== false && ctx.deferEvolve) {
        // a faixa evolui depois, com a animação
        if (!events.some((x) => x.type === 'evolveLater'))
          events.push({ type: 'evolveLater', from: c.species, to: evo.to });
      } else if (evo && ctx.autoEvolve !== false)
        events.push(...evolve(c, evo, autoReplace)); // já aprende os golpes da forma nova até aqui
      else if (evo) events.push({ type: 'canEvolve', to: evo.to }); // evolução manual: só avisa
      // golpes novos deste nível (da forma atual, já evoluída se for o caso)
      for (const id of (LEARNSETS[c.species] || {})[c.level] || []) {
        if (c.known.includes(id)) continue;
        const r = learnMove(c, id, autoReplace);
        if (r) events.push(r);
      }
    }
    return events;
  }

  // XP padrão (luta manual, por turnos): a fórmula dos portáteis (XP base × nível / 7) na curva média-rápida
  // (nível³ no total). A curva do jogo (xpToNext) é bem mais lenta, feita pro idle; aqui o XP padrão é convertido
  // pra ela nível a nível, então cada vitória manual anda na barra o mesmo tanto que andaria nos portáteis.
  const stdToNext = (level) => 3 * level * level + 3 * level + 1; // (n+1)³ - n³
  function gainStdXp(c, std, autoReplace = true, ctx = {}) {
    let events = [];
    let left = std;
    while (left > 0 && c.level < 100) {
      const need = xpToNext(c.level),
        frac = (need - c.xp) / need; // fração do nível que falta
      const stdNeed = frac * stdToNext(c.level);
      if (left >= stdNeed) {
        // fecha o nível (gainXp sobe, aprende golpe e evolui)
        events = events.concat(gainXp(c, need - c.xp, autoReplace, ctx));
        left -= stdNeed;
      } else {
        events = events.concat(
          gainXp(
            c,
            Math.max(1, Math.round((left / stdToNext(c.level)) * need)),
            autoReplace,
            ctx,
          ),
        );
        left = 0;
      }
    }
    return events;
  }

  function xpReward(wild) {
    return Math.max(1, Math.floor((SPECIES[wild.species].xp * wild.level) / 7));
  }

  function coinReward(wild, rng = Math.random) {
    return (
      wild.level * 2 +
      randInt(rng, 0, 4) +
      (SPECIES[wild.species].legendary ? 200 : 0)
    );
  }

  function catchChance(wild, item = DEFAULT_BALL, ctx = {}) {
    if (SHOP[item] && SHOP[item].master) return 1;
    const hpRatio = wild.hp / maxHp(wild);
    const base =
      SPECIES[wild.species].catch *
      (1 - hpRatio * 0.66) *
      ballMult(item, wild, ctx);
    return clamp(base, 0.02, 0.95);
  }

  // ---------- Estado do jogo ----------
  /**
   * Save com espécies que não existem mais (apagadas/renomeadas no species.js): tira esses bichos de
   * equipe, caixa, creche e ovos. Sem ninguém na equipe, volta pra escolha do inicial. Devolve quantos saíram.
   */
  function sanitizeState(state) {
    const ok = (c) => c && SPECIES[c.species];
    let removed = 0;
    const keep = (list) =>
      (list || []).filter((c) => (ok(c) ? true : (removed++, false)));
    state.team = keep(state.team);
    state.box = keep(state.box);
    if (state.daycare) {
      state.daycare.mons = keep(state.daycare.mons);
      if (state.daycare.egg && !SPECIES[state.daycare.egg.species])
        state.daycare.egg = null;
    }
    state.eggs = (state.eggs || []).filter((e) => SPECIES[e.species]);
    for (const e of state.eggs) // saves de antes: ovo vai pra equipe se couber
      if (typeof e.inTeam !== 'boolean') e.inTeam = teamRoom(state) > 0;
    if (!state.team.length && state.box.length)
      state.team.push(state.box.shift());
    if (!state.team.length) state.starterChosen = false;
    if (!state.team.some((c) => c.uid === state.lead))
      state.lead = state.team[0] ? state.team[0].uid : null;
    if (!zoneById(state.zone) || regionOf(zoneById(state.zone)).locked)
      state.zone = START_ZONE;
    migrateBalls(state); // ids antigos das cápsulas
    // saves de antes da regra: lendário que já foi capturado conta como a captura do jogo
    for (const l of LEGENDS)
      if (state.dex && state.dex.caught && state.dex.caught[l.species])
        state.legendCaught = { ...(state.legendCaught || {}), [l.species]: true };
    for (const [id, it] of Object.entries(SHOP))
      if (it.alias && state.items && state.items[id]) {
        // pedra daqui -> a do banco
        state.items[it.alias] = (state.items[it.alias] || 0) + state.items[id];
        delete state.items[id];
      }
    revertTemporary(state); // fechou o jogo no meio da luta com uma mega: volta ao normal
    return removed;
  }

  function newGame() {
    return {
      version: 1,
      starterChosen: false,
      team: [],
      box: [],
      lead: null, // uid do líder
      coins: 50,
      items: { 'poke-ball': 5 },
      tms: {}, // MTs que o jogador tem (reutilizáveis)
      daycare: { mons: [], egg: null, t: 0 },
      eggs: [],
      zone: START_ZONE,
      dex: { seen: {}, caught: {} },
      // catchMode: 'new' = espécies novas e brilhantes | 'all' = todos | 'ask' = pergunta | 'off' = só manual
      settings: {
        catchMode: 'new',
        autoBuy: false,
        autoMoves: true,
        palette: 'azul',
      },
      stats: { battles: 0, wins: 0, caught: 0 },
      badges: {}, // insígnias: { idDoGinásio: quando ganhou }
      lastSaved: Date.now(),
    };
  }

  function getLead(state) {
    return (
      state.team.find((c) => c.uid === state.lead) || state.team[0] || null
    );
  }

  function chooseStarter(state, species, rng = Math.random) {
    if (state.starterChosen || !STARTERS.includes(species)) return null;
    const c = createCreature(species, 5, rng);
    stampMet(c, 'inicial', state.zone);
    state.team.push(c);
    state.lead = c.uid;
    state.starterChosen = true;
    state.starter = species; // a Liga escolhe o time do rival por ele
    state.dex.seen[species] = true;
    state.dex.caught[species] = true;
    return c;
  }

  // ---------- Insígnias ----------
  const hasBadge = (state, gymId) => !!(state.badges && state.badges[gymId]);
  const badgeCount = (state) =>
    GYMS.filter((g) => hasBadge(state, g.id)).length;
  /** O que falta pra abrir o lugar: [{ kind: 'level'|'badges'|'gym', ... }] (vazio = aberto). */
  function zoneNeeds(state, z) {
    if (z.id === START_ZONE) return [];
    const lead = getLead(state);
    const lvl = lead ? lead.level : 1;
    const out = [];
    if (lvl < z.unlock) out.push({ kind: 'level', level: z.unlock });
    if (z.needBadges && badgeCount(state) < z.needBadges)
      out.push({ kind: 'badges', badges: z.needBadges });
    const gyms = [gymById(z.needGym), gymOpening(z.id)].filter(
      (g, i, a) => g && a.indexOf(g) === i,
    );
    for (const g of gyms)
      if (!hasBadge(state, g.id))
        out.push({ kind: 'gym', gym: g.id, badge: g.badge, leader: g.leader });
    if (z.needItem && !(state.items && state.items[z.needItem] > 0)) {
      const it = SHOP[z.needItem] || HELD[z.needItem] || { name: z.needItem };
      out.push({ kind: 'item', item: z.needItem, name: it.name, short: it.short || it.name, hint: it.hint || '' });
    }
    return out;
  }
  /** Texto do cadeado: curto ('NV 12', '2 insígnias', o líder que falta vencer) ou longo (frase pro painel). */
  function lockText(state, z, long = false) {
    const n = zoneNeeds(state, z);
    if (!n.length) return '';
    if (!long) {
      const g = n.find((x) => x.kind === 'gym'),
        b = n.find((x) => x.kind === 'badges'),
        it = n.find((x) => x.kind === 'item'),
        l = n.find((x) => x.kind === 'level');
      return g
        ? g.leader
        : b
          ? `${b.badges} insígnia${b.badges > 1 ? 's' : ''}`
          : it
            ? it.short
            : `NV ${l.level}`;
    }
    const parts = n.map((x) =>
      x.kind === 'level'
        ? `o líder chegar no nível ${x.level}`
        : x.kind === 'badges'
          ? `você tiver ${x.badges} insígnia${x.badges > 1 ? 's' : ''}`
          : x.kind === 'item'
            ? `você tiver o ${x.name}${x.hint ? ` (${x.hint})` : ''}`
            : `você ganhar a ${x.badge} (${x.leader})`,
    );
    return `Abre quando ${parts.join(' e ')}.`;
  }
  function unlockedZones(state) {
    return ZONES.filter(
      (z) => !regionOf(z).locked && !zoneNeeds(state, z).length,
    );
  }

  /** Time do líder pra luta: criaturas novas (sem brilho), com os golpes/item/IVs do banco quando tem. */
  function gymTeam(gym, rng = Math.random) {
    return gym.team.map((m) => {
      const c = createCreature(m.species, m.level, rng);
      c.shiny = false;
      c.trainer = true;
      if (m.iv != null) {
        // decomp: 0–255 vale pra todos os atributos
        const iv = Math.round((clamp(m.iv, 0, 255) * 31) / 255);
        c.ivs = Object.fromEntries(STAT_KEYS.map((k) => [k, iv]));
        c.effort = Object.fromEntries(
          STAT_KEYS.map((k) => [k, effortFromIv(iv)]),
        );
      }
      if (m.moves) {
        c.moves = m.moves.slice(0, 4);
        for (const id of c.moves) if (!c.known.includes(id)) c.known.push(id);
        c.pp = Object.fromEntries(c.moves.map((id) => [id, MOVES[id].pp]));
      }
      // golpes ensinados pela estratégia (teach): entram no lugar do golpe que vale menos
      for (const id of m.teach || []) {
        if (c.moves.includes(id)) continue;
        if (!c.known.includes(id)) c.known.push(id);
        if (c.moves.length < 4) c.moves.push(id);
        else {
          const worst = c.moves.reduce((a, b) =>
            moveValue(c, b) < moveValue(c, a) ? b : a,
          );
          delete c.pp[worst];
          c.moves[c.moves.indexOf(worst)] = id;
        }
        c.pp[id] = MOVES[id].pp;
      }
      c.held = m.held;
      if (m.set) applySet(c, m.set); // combo do gyms.js (golpes + item)
      c.hp = maxHp(c);
      return c;
    });
  }
  /**
   * Venceu o líder: insígnia (na 1ª vez), moedas e a MT de prêmio. Devolve
   * { first, coins, tm, opened: [lugares que abriram] }.
   */
  // ---------- Liga ----------
  /** Inicial que o jogador escolheu (a forma básica), pra escolher o time do rival. */
  function starterOf(state) {
    if (state.starter && SPECIES[state.starter]) return state.starter;
    const c = [...state.team, ...state.box].find(
      (x) => x.met && x.met.how === 'inicial',
    );
    let sp = c ? c.species : null;
    for (let i = 0; sp && !STARTERS.includes(sp) && i < 5; i++) sp = prevOf(sp);
    return sp && STARTERS.includes(sp) ? sp : null;
  }
  const isChampion = (state) => !!(state.league && state.league.wins > 0);
  /** Por que ainda não dá pra desafiar a Liga ('' = pode). */
  function leagueBlock(state) {
    if (!LEAGUE) return 'Não tem Liga';
    const n = badgeCount(state);
    if (n < LEAGUE.need)
      return `A ${LEAGUE.name} só recebe quem tem ${LEAGUE.need} insígnias (você tem ${n})`;
    return '';
  }
  /**
   * As lutas da Liga pra esse jogador: [{ title, leader, team: [criaturas], intro, win, lose }].
   * Depois de ser campeão, quem tem time de revanche usa ele.
   */
  function leagueRoster(state) {
    if (!LEAGUE) return [];
    const st = starterOf(state),
      again = isChampion(state);
    return LEAGUE.members.map((m) => {
      const pool = (again && m.again) || m.first;
      const v = pool[st] || pool['*'] || Object.values(pool)[0];
      return {
        title: m.title,
        leader: m.leader || v.leader || m.title,
        team: trainerSets(m.sets, trainerTeach(m.teach, v.team, () => {}), () => {}),
        items: (m.itemsOverride || v.items || []).filter(
          (id) => SHOP[id] && SHOP[id].med,
        ),
        sprite: [m.sprite, ...(v.sprite || [])].filter(Boolean),
        strategy: m.strategy,
        intro: m.intro,
        win: m.win,
        lose: m.lose,
      };
    });
  }
  const leagueStages = (state, rng = Math.random) =>
    leagueRoster(state).map((r) => ({
      ...r,
      team: gymTeam({ team: r.team }, rng),
    }));
  /** Venceu todo mundo: Hall da Fama (a equipe de agora), moedas e o título. */
  function winLeague(state) {
    const first = !isChampion(state);
    state.league = {
      wins: (state.league ? state.league.wins : 0) + 1,
      first: (state.league && state.league.first) || Date.now(),
    };
    const coins = first ? LEAGUE.reward : Math.round(LEAGUE.reward / 2);
    state.coins += coins;
    state.hallOfFame = [
      ...(state.hallOfFame || []),
      {
        at: Date.now(),
        team: state.team.map((c) => ({
          species: c.species,
          level: c.level,
          shiny: !!c.shiny,
        })),
      },
    ].slice(-20);
    state.stats.leagueWins = (state.stats.leagueWins || 0) + 1;
    return { first, coins, wins: state.league.wins };
  }

  /** Por que ainda não dá pra desafiar esse ginásio ('' = pode). */
  function gymBlock(state, g) {
    if (!g) return 'Ginásio não existe';
    if (hasBadge(state, g.id) && !g.rematch) return `Você já tem a ${g.badge}`;
    const have = badgeCount(state) - (hasBadge(state, g.id) ? 1 : 0);
    if (have < g.need)
      return `O ginásio só abre pra quem tem ${g.need} insígnia${g.need > 1 ? 's' : ''} (você tem ${have})`;
    return '';
  }
  // ---------- Treinadores de rota ----------
  // Andando num lugar com selvagens, às vezes quem aparece é um treinador do banco (trainers.h) com o time
  // no nível do lugar. Só as classes de treinador de rota do FireRed (sem líderes, Elite, rival, Rocket
  // chefe, duplas). Paga moedas pela classe × nível do bicho mais forte, pode dar um item e, na primeira
  // vitória, uma MT. Quem já foi vencido só volta quando não sobra ninguém novo no nível (revanche: metade).
  // [nome da classe, moedas por nível]
  const ROUTE_CLASSES = {
    YOUNGSTER: ['Garoto', 8],
    BUG_CATCHER: ['Caçador de Insetos', 6],
    LASS: ['Garota', 8],
    SAILOR: ['Marinheiro', 16],
    CAMPER: ['Campista', 10],
    PICNICKER: ['Piqueniqueira', 10],
    POKEMANIAC: ['Colecionador', 25],
    SUPER_NERD: ['Nerd', 12],
    HIKER: ['Montanhista', 18],
    BIKER: ['Motoqueiro', 10],
    BURGLAR: ['Ladrão', 45],
    ENGINEER: ['Engenheiro', 24],
    FISHERMAN: ['Pescador', 18],
    SWIMMER_M: ['Nadador', 6],
    SWIMMER_F: ['Nadadora', 6],
    CUE_BALL: ['Brigão', 12],
    GAMER: ['Apostador', 36],
    BEAUTY: ['Beldade', 35],
    PSYCHIC: ['Médium', 12],
    ROCKER: ['Roqueiro', 12],
    JUGGLER: ['Malabarista', 18],
    TAMER: ['Domador', 20],
    BIRD_KEEPER: ['Criador de Aves', 12],
    BLACK_BELT: ['Faixa-Preta', 12],
    SCIENTIST: ['Cientista', 24],
    TEAM_ROCKET: ['Recruta Rocket', 15],
    COOLTRAINER: ['Treinador Ás', 18],
    GENTLEMAN: ['Cavalheiro', 35],
    CHANNELER: ['Médium', 15],
    PKMN_RANGER: ['Guarda', 15],
    AROMA_LADY: ['Dama Aroma', 20],
    RUIN_MANIAC: ['Explorador', 24],
    LADY: ['Dama', 50],
    PKMN_BREEDER: ['Criador', 20],
    TUBER: ['Criança da Boia', 4],
    CRUSH_GIRL: ['Lutadora', 12],
  };
  const ROUTE_TRAINERS = Object.entries(TRAINERS)
    .filter(
      ([, t]) =>
        ROUTE_CLASSES[t.cls] &&
        (t.party || []).length &&
        t.party.every((m) => SPECIES[m.species] || ID_BY_KEY[dbKey(m.species)]),
    )
    .map(([id, t]) => {
      const team = buildTeam(t.party, () => {});
      const [title, rate] = ROUTE_CLASSES[t.cls];
      return {
        id,
        name: t.name,
        title,
        rate,
        team,
        top: team.reduce((a, m) => Math.max(a, m.level), 1),
        items: trainerItems(t.items || [], () => {}),
        sprite: trainerSprites(id, t.pic),
      };
    });
  const ROUTE_TRAINER_CHANCE = 0.14; // por encontro, num lugar com selvagens
  /** Um treinador pro lugar atual (ou o de id, pro console), ou null. */
  function pickRouteTrainer(state, rng = Math.random, id = null) {
    if (id) return ROUTE_TRAINERS.find((t) => t.id === id) || null;
    const z = zoneById(state.zone);
    if (!z || !hasWild(z) || !ROUTE_TRAINERS.length) return null;
    const [lo, hi] = z.levels;
    // até 3 níveis acima do lugar, mas não muito acima da equipe (no máximo +2 do mais forte)
    const best = state.team.reduce((a, c) => Math.max(a, c.level), 1);
    const cap = Math.max(lo, Math.min(hi + 3, best + 2));
    let pool = ROUTE_TRAINERS.filter((t) => t.top >= lo && t.top <= cap);
    if (!pool.length)
      // nenhum no nível: os 6 mais perto
      pool = [...ROUTE_TRAINERS]
        .sort((a, b) => Math.abs(a.top - hi - 2) - Math.abs(b.top - hi - 2))
        .slice(0, 6);
    const beaten = state.trainersBeaten || {};
    const fresh = pool.filter((t) => !beaten[t.id]);
    const list = fresh.length ? fresh : pool;
    return list[randInt(rng, 0, list.length - 1)];
  }
  // item de prêmio por faixa de nível do treinador
  const TRAINER_LOOT = [
    [15, ['potion', 'poke-ball', 'antidote', 'paralyze_heal', 'awakening']],
    [30, ['super_potion', 'great-ball', 'full_heal', 'revive', 'ether']],
    [Infinity, ['hyper_potion', 'ultra-ball', 'full_heal', 'revive', 'max_revive', 'rare_candy']],
  ];
  const ROUTE_SET_CHANCE = 0.15; // treinador de rota (nível 15+) com um combo num dos bichos
  /** Time do treinador de rota; às vezes um bicho vem com um combo (e a IA dele vira a esperta). */
  function routeTrainerTeam(t, rng = Math.random) {
    const team = gymTeam({ team: t.team }, rng);
    if (t.top >= 15 && rng() < ROUTE_SET_CHANCE) {
      const opts = [];
      team.forEach((c, i) => {
        for (const [id, st] of Object.entries(TRAINER_SETS))
          if (st.species.includes(c.species)) opts.push([i, id]);
      });
      if (opts.length) {
        const [i, id] = opts[randInt(rng, 0, opts.length - 1)];
        applySet(team[i], id);
      }
    }
    return team;
  }
  /** Venceu o treinador de rota: moedas, talvez um item e (na primeira vez) talvez uma MT. */
  function winRouteTrainer(state, t, rng = Math.random) {
    const first = !(state.trainersBeaten || {})[t.id];
    state.trainersBeaten = { ...(state.trainersBeaten || {}), [t.id]: Date.now() };
    const coins = Math.max(10, Math.round(t.rate * t.top * (first ? 1 : 0.5)));
    state.coins += coins;
    let item = null;
    if (rng() < (first ? 0.6 : 0.3)) {
      const tier = TRAINER_LOOT.find(([max]) => t.top <= max)[1].filter(
        (id) => SHOP[id],
      );
      if (tier.length) {
        item = tier[randInt(rng, 0, tier.length - 1)];
        state.items[item] = (state.items[item] || 0) + 1;
      }
    }
    let tm = null;
    if (first && rng() < 0.15) {
      const pool = Object.keys(TMS).filter(
        (id) => !hasTm(state, id) && TMS[id].price != null,
      );
      if (pool.length) {
        tm = pool[randInt(rng, 0, pool.length - 1)];
        state.tms = { ...(state.tms || {}), [tm]: true };
      }
    }
    state.stats.trainerWins = (state.stats.trainerWins || 0) + 1;
    return { first, coins, item, tm };
  }

  function winGym(state, gymId) {
    const g = gymById(gymId);
    if (!g) return null;
    const before = new Set(unlockedZones(state).map((z) => z.id));
    const first = !hasBadge(state, g.id);
    state.badges = {
      ...(state.badges || {}),
      [g.id]: state.badges?.[g.id] || Date.now(),
    };
    const coins = first ? g.reward : Math.round(g.reward / 4);
    state.coins += coins;
    let tm = null;
    if (g.tm && !hasTm(state, g.tm)) {
      state.tms = { ...(state.tms || {}), [g.tm]: true };
      tm = g.tm;
    }
    state.stats.gymWins = (state.stats.gymWins || 0) + 1;
    const opened = unlockedZones(state)
      .filter((z) => !before.has(z.id))
      .map((z) => z.id);
    return { first, coins, tm, opened };
  }

  // ---------- Eventos de história (shared/story.js) ----------
  // Uma vez por jogo, quando a equipe está no lugar: falas e, às vezes, um item (state.story = { id: true }).
  const STORY = (STD.STORY || [])
    .filter((e) => e && e.id && e.zone)
    .filter((e) => {
      const bad = (msg) => (SPECIES_WARNINGS.push(`story.js: ${e.id}: ${msg}`), false);
      if (!zoneById(e.zone)) return bad(`lugar ${e.zone} não existe no regions.js`);
      if (e.give && !SHOP[e.give] && !HELD[e.give]) return bad(`item ${e.give} não existe`);
      return true;
    })
    .map((e) => ({
      ...e,
      need: e.need || {},
      lines: (e.lines || []).map((l) => (Array.isArray(l) ? { who: l[0] || '', text: String(l[1] || '') } : { who: '', text: String(l) })),
    }));
  const storyDone = (state, id) => !!(state.story && state.story[id]);
  /** O próximo evento de história desse lugar que ainda não aconteceu (e já pode acontecer), ou null. */
  function storyAt(state, zoneId) {
    return (
      STORY.find((e) => {
        if (e.zone !== zoneId || storyDone(state, e.id)) return false;
        const n = e.need;
        if (n.gym && !hasBadge(state, n.gym)) return false;
        if (n.item && !(state.items && state.items[n.item] > 0)) return false;
        if (n.story && !storyDone(state, n.story)) return false;
        if (n.champion && !isChampion(state)) return false; // pós-Liga
        return true;
      }) || null
    );
  }
  /** Eventos com aviso (call) que já podem acontecer: a faixa avisa quando você vira Campeão. */
  const storyCalls = (state) =>
    STORY.filter((e) => e.call && e.need.champion && storyAt(state, e.zone) === e);
  /** Fecha o evento: marca como feito e dá o item (se tiver). Devolve { item } ou null se já tinha acontecido. */
  function finishStory(state, id) {
    const e = STORY.find((x) => x.id === id);
    if (!e || storyDone(state, id)) return null;
    state.story = { ...(state.story || {}), [id]: true };
    let item = null;
    if (e.give) {
      const it = SHOP[e.give] || HELD[e.give];
      if (!(it.key && state.items[e.give] > 0)) state.items[e.give] = (state.items[e.give] || 0) + 1;
      item = e.give;
    }
    return { item };
  }

  // ---------- Lendários ----------
  // Cada um mora num lugar (legendary no regions.js) e só pode ser capturado uma vez por jogo:
  // state.legendCaught = { moltres: true }. Capturado de qualquer jeito (addCaught), não aparece mais.
  const legendCaught = (state, sp) => !!(state.legendCaught && state.legendCaught[sp]);
  /** O lendário que ainda pode aparecer nesse lugar, ou null. */
  function legendaryAt(state, zoneId) {
    const z = zoneById(zoneId);
    return z && z.legend && !legendCaught(state, z.legend.species) ? z.legend : null;
  }
  /** O lendário do lugar, pronto pra luta (ou null se não tem / já foi capturado). */
  function legendWild(state, zoneId, rng = Math.random) {
    const lg = legendaryAt(state, zoneId);
    if (!lg) return null;
    const wild = createCreature(lg.species, lg.level, rng);
    wild.legendary = true;
    state.dex.seen[lg.species] = true;
    state.dex.seenAt = state.dex.seenAt || {};
    if (!state.dex.seenAt[lg.species]) state.dex.seenAt[lg.species] = zoneId;
    return wild;
  }
  /** Todos os lendários com lugar, e se já foram capturados (pra Dex/MAPA). */
  const LEGENDS = ZONES.filter((z) => z.legend).map((z) => ({ zone: z.id, ...z.legend }));

  function rollWild(state, rng = Math.random) {
    if (state.stats.battles === 0) {
      // primeira luta sempre tranquila: o bicho mais comum de onde a equipe está (ou do lugar mais
      // fácil, se ali não tem selvagem), nível 2
      const here = zoneById(state.zone);
      const pool = (here && hasWild(here) ? here : FIRST_WILD).pool;
      const sp = Object.keys(pool).sort((a, b) => pool[b] - pool[a])[0];
      state.dex.seen[sp] = true;
      const first = createCreature(sp, 2, rng);
      first.shiny = false;
      return first;
    }
    let zone = zoneById(state.zone) || FIRST_WILD;
    if (!hasWild(zone)) zone = FIRST_WILD; // cidade: quem chama já não deveria pedir selvagem aqui
    const lg = legendaryAt(state, zone.id);
    // o lendário do lugar (até ser capturado; derrotado ou fugido, ainda volta). Com chase, quem chama é
    // a faixa, depois de ele sumir no mato algumas vezes (legendWild)
    if (lg && !lg.chase && rng() < lg.chance) return legendWild(state, zone.id, rng);
    const species = weighted(rng, zone.pool);
    const lv = (zone.wildLevels && zone.wildLevels[species]) || zone.levels; // nível do encontro (banco) ou do lugar
    const wild = createCreature(species, randInt(rng, lv[0], lv[1]), rng);
    state.dex.seenAt = state.dex.seenAt || {};
    if (!state.dex.seenAt[species]) state.dex.seenAt[species] = zone.id; // onde viu pela 1ª vez
    if (rng() < 0.08)
      wild.held = WILD_HELD[randInt(rng, 0, WILD_HELD.length - 1)]; // vem junto na captura
    state.dex.seen[species] = true;
    return wild;
  }

  /** Semente do mundo (geração procedural do caminho, shared/world.js). */
  function ensureWorld(state) {
    if (!state.world || !state.world.seed)
      state.world = { seed: Math.floor(Math.random() * 1e9) + 1 };
    return state.world;
  }

  /**
   * Pescaria numa poça (evento do caminho). Quem pode morder: espécies com fishing: { zona: peso } no
   * species.js; sem nenhuma, as formas base do tipo do líquido (água -> agua, lava -> fogo); sem nenhuma
   * dessas, o pool normal da zona. Nível da zona.
   */
  function rollFish(state, liquid = 'agua', rng = Math.random) {
    const zone = zoneById(state.zone) || FIRST_WILD;
    let pool = {};
    if (liquid !== 'lava' && zone.fishPool)
      for (const [id, w] of Object.entries(zone.fishPool)) pool[id] = w; // pesca do banco
    for (const [id, d] of Object.entries(SD.SPECIES)) {
      const w = d.fishing && (d.fishing[zone.id] ?? d.fishing[zone.biome]);
      if (w > 0) pool[id] = (pool[id] || 0) + w;
    }
    if (!Object.keys(pool).length) {
      const t = liquid === 'lava' ? 'fogo' : 'agua';
      for (const id of SPECIES_ORDER)
        if (
          !prevOf(id) &&
          !SPECIES[id].legendary &&
          SPECIES[id].types.includes(t)
        )
          pool[id] = 1;
    }
    if (!Object.keys(pool).length)
      pool = Object.keys(zone.pool).length ? zone.pool : FIRST_WILD.pool;
    const species = weighted(rng, pool);
    const flv =
      (zone.fishLevels && zone.fishLevels[species]) ||
      (zone.wildLevels && zone.wildLevels[species]) ||
      zone.levels;
    const wild = createCreature(species, randInt(rng, flv[0], flv[1]), rng);
    wild.fished = liquid; // Lure/Dive Ball
    state.dex.seen[species] = true;
    state.dex.seenAt = state.dex.seenAt || {};
    if (!state.dex.seenAt[species]) state.dex.seenAt[species] = zone.id;
    return wild;
  }

  /** Coloca na equipe (se couber) ou na caixa. */
  function addCaught(state, c) {
    if (!c.met || c.met.how === 'antigo') stampMet(c, 'capturado', state.zone);
    delete c.fished;
    delete c.forceCatch; // console: spawn com captura garantida
    c.hp = maxHp(c);
    afterBattle(c);
    restorePp(c);
    if (teamRoom(state) > 0) state.team.push(c);
    else state.box.push(c);
    state.dex.caught[c.species] = true;
    state.stats.caught++;
    if (SPECIES[c.species].legendary)
      state.legendCaught = { ...(state.legendCaught || {}), [c.species]: true }; // 1 por jogo
    delete c.legendary;
  }

  /** XP pro líder e uma parte (30%) pro resto da equipe. Devolve os eventos do líder. */
  /**
   * opts.manual = luta por turnos: XP padrão (gainStdXp) em vez da curva reduzida do idle.
   * opts.deferEvolve = quem evoluir por nível NÃO muda agora: vai pra state.pendingEvo e a faixa aplica
   * (applyPendingEvolution) na hora da animação (luta acaba -> XP -> evolui -> muda o bicho).
   */
  function rewardWin(state, wild, rng = Math.random, opts = {}) {
    const st = ensureSettings(state);
    const give = opts.manual ? gainStdXp : gainXp;
    const later = [];
    const deferOf = (c) => (evs) => {
      for (const e of evs)
        if (e.type === 'evolveLater')
          later.push({ uid: c.uid, from: e.from, to: e.to });
      return evs;
    };
    // bicho de treinador (líder): 1,5× de EXP, como no original; as moedas vêm no fim (winGym)
    const xp =
      Math.floor(xpReward(wild) * (opts.trainer ? 1.5 : 1)) *
      (st.debug ? st.xpMult : 1); // multiplicador do modo debug
    let coins = opts.trainer ? 0 : coinReward(wild, rng);
    const lead = getLead(state);
    const auto = state.settings.autoMoves !== false;
    const xpOf = (c) => (c.held && HELD[c.held].xpMult) || 1; // Ovo da Sorte
    const ctx = {
      zone: state.zone,
      autoEvolve: st.autoEvolve !== false,
      deferEvolve: !!opts.deferEvolve,
    };
    const markEvolved = (evs) =>
      evs.forEach((e) => {
        if (e.type === 'evolve') {
          state.dex.seen[e.to] = true;
          state.dex.caught[e.to] = true;
        }
      });
    if (lead) gainFriendship(lead, 1); // vencer junto aumenta o carinho
    const events = lead
      ? deferOf(lead)(give(lead, Math.ceil(xp * xpOf(lead)), auto, ctx))
      : [];
    markEvolved(events);
    for (const c of state.team) {
      if (c !== lead)
        markEvolved(
          deferOf(c)(give(c, Math.ceil(xp * 0.3 * xpOf(c)), auto, ctx)),
        );
    }
    const coinMult = (lead && lead.held && HELD[lead.held].coinMult) || 1; // Moeda da Sorte
    coins *= coinMult;
    state.coins += coins;
    state.stats.battles++;
    state.stats.wins++;
    // às vezes o selvagem deixa um item de esforço (mais raro e melhor em nível alto)
    let drop = null;
    if (!opts.trainer && rng() < 0.12) {
      const r = rng() * (wild.level / 12);
      drop =
        r > 2.6
          ? 'esforco4'
          : r > 1.6
            ? 'esforco3'
            : r > 0.7
              ? 'esforco2'
              : 'esforco1';
      state.items[drop] = (state.items[drop] || 0) + 1;
    }
    const tm = opts.trainer ? null : rollTmDrop(state, rng);
    if (later.length)
      state.pendingEvo = [
        ...(state.pendingEvo || []).filter(
          (p) => !later.some((l) => l.uid === p.uid),
        ),
        ...later,
      ];
    return { xp, coins, events, drop, tm, later };
  }

  function buy(state, item, qty = 1) {
    const it = SHOP[item] || HELD[item];
    if (!it || qty < 1 || it.price == null) return false;
    if (it.key) {
      if (state.items[item] > 0) return false;
      qty = 1;
    } // item-chave: um só
    const cost = it.price * qty;
    if (state.coins < cost) return false;
    state.coins -= cost;
    state.items[item] = (state.items[item] || 0) + qty;
    return true;
  }

  // ---------- Categorias (bolsos da mochila e seções da loja) ----------
  const ITEM_CATS = {
    capsulas: 'CÁPSULAS',
    remedios: 'REMÉDIOS',
    frutas: 'FRUTAS',
    evolucao: 'EVOLUÇÃO',
    esforco: 'ESFORÇO',
    segurar: 'SEGURAR',
    chave: 'ITENS-CHAVE',
  };
  /** Bolso de um item: frutas pelo bolso do banco (BERRY_POUCH) ou pelo nome (berry/baga). */
  function itemCategory(id) {
    const it = SHOP[id],
      h = HELD[id];
    const pocket = (it && it.pocket) || (h && h.pocket) || '';
    if (it && it.key) return 'chave';
    if (it && it.ball) return 'capsulas';
    if (/BERRY/.test(pocket) || /berry|baga/.test(id)) return 'frutas';
    if (it && it.med) return 'remedios';
    if (it && it.evo) return 'evolucao';
    if (it && it.grit) return 'esforco';
    if (/KEY_ITEMS/.test(pocket)) return 'chave';
    return h ? 'segurar' : 'remedios';
  }

  // ---------- MTs ----------
  const hasTm = (state, tmId) => !!(state.tms && state.tms[tmId]);

  function canLearnTm(c, tmId) {
    return typesOf(c).some((t) => tmCompatible(tmId, c.species, t));
  }

  function buyTm(state, tmId) {
    const tm = TMS[tmId];
    if (!tm || tm.price == null || hasTm(state, tmId) || state.coins < tm.price)
      return false;
    state.coins -= tm.price;
    state.tms = { ...(state.tms || {}), [tmId]: true };
    return true;
  }

  /**
   * Ensina a MT. Com vaga, o golpe já fica ativo. Sem vaga: troca por `replace` (um dos ativos)
   * ou, sem replace, só guarda entre os conhecidos. Devolve o resultado ou null.
   */
  function teachTm(state, c, tmId, replace = null) {
    if (!hasTm(state, tmId) || !canLearnTm(c, tmId)) return null;
    ensureMoves(c);
    const id = TMS[tmId].move;
    if (c.moves.includes(id)) return null;
    if (!c.known.includes(id)) c.known.push(id);
    if (c.moves.length < 4) {
      c.moves.push(id);
      c.pp[id] = MOVES[id].pp;
      return { move: id, active: true };
    }
    if (replace && c.moves.includes(replace)) {
      c.moves[c.moves.indexOf(replace)] = id;
      delete c.pp[replace];
      c.pp[id] = MOVES[id].pp;
      return { move: id, active: true, replaced: replace };
    }
    return { move: id, active: false };
  }

  /** MT exclusiva que pode cair agora (da zona atual e que o jogador ainda não tem). */
  function rollTmDrop(state, rng = Math.random) {
    const pool = Object.keys(TMS).filter(
      (id) =>
        TMS[id].drop &&
        TMS[id].drop.some((k) => k === '*' || zoneMatches(state.zone, k)) &&
        !hasTm(state, id),
    );
    if (!pool.length || rng() >= TM_DROP_CHANCE) return null;
    const id = pool[randInt(rng, 0, pool.length - 1)];
    state.tms = { ...(state.tms || {}), [id]: true };
    return id;
  }

  // ---------- Creche, ovos e eclosão ----------
  // Dois bichos de sexos opostos que compartilham um grupo de ovo, deixados na creche, às vezes
  // produzem um ovo. O filhote costuma ser da linhagem da mãe (35%) ou do pai (20%); no resto, qualquer
  // forma base (não lendária) dos grupos de ovo que o casal divide. Ele herda 3 IVs dos pais (5 com
  // Laço do Destino) e a natureza de quem segura a Pedra Eterna.
  // O ovo só choca levado na equipe (ocupa uma vaga), com o tempo de jogo; guardado, fica parado.
  const DAYCARE_MAX = 2;
  const EGGS_MAX = 4;
  const EGG_CHECK_S = 60; // a cada quanto tempo a creche tenta fazer um ovo

  function baseSpecies(sp) {
    for (let guard = 0; guard < 5; guard++) {
      const prev = prevOf(sp);
      if (!prev) break;
      sp = prev;
    }
    return sp;
  }

  /** Chance de ovo por tentativa (0 = incompatível). Mesma espécie se dá melhor. */
  function breedChance(a, b) {
    if (!a || !b || !a.gender || !b.gender || a.gender === b.gender) return 0;
    const ga = SPECIES[a.species].egg,
      gb = SPECIES[b.species].egg;
    if (ga.includes('indefinido') || gb.includes('indefinido')) return 0;
    if (!ga.some((g) => gb.includes(g))) return 0;
    return baseSpecies(a.species) === baseSpecies(b.species) ? 0.5 : 0.25;
  }

  function breedMood(chance) {
    if (chance >= 0.5) return 'Os dois parecem se dar muito bem.';
    if (chance > 0) return 'Os dois se dão bem.';
    return 'Os dois preferem brincar com outros.';
  }

  /** Tempo (s) pra chocar: espécies mais raras demoram mais. */
  const hatchTime = (sp) => Math.round(300 + (1 - SPECIES[sp].catch) * 900);

  /** Formas base (não lendárias) dos grupos de ovo que os dois dividem: o que pode sair do ovo. */
  function eggPool(a, b) {
    const ga = SPECIES[a.species].egg,
      gb = SPECIES[b.species].egg;
    const shared = ga.filter((g) => gb.includes(g) && g !== 'indefinido');
    const out = SPECIES_ORDER.filter((sp) => {
      const d = SPECIES[sp];
      return (
        !d.legendary &&
        baseSpecies(sp) === sp &&
        (d.egg || []).some((g) => shared.includes(g))
      );
    });
    return out.length ? out : [baseSpecies((a.gender === 'F' ? a : b).species)];
  }

  const EGG_MOTHER = 0.35, EGG_FATHER = 0.2; // o resto (45%) é sorteado entre todo o grupo

  function makeEgg(a, b, rng = Math.random) {
    const pool = eggPool(a, b);
    const mother = a.gender === 'F' ? a : b,
      father = mother === a ? b : a;
    const pick = (p) => (pool.includes(baseSpecies(p.species)) ? baseSpecies(p.species) : null);
    const r = rng();
    const species =
      (r < EGG_MOTHER && pick(mother)) ||
      (r >= EGG_MOTHER && r < EGG_MOTHER + EGG_FATHER && pick(father)) ||
      pool[randInt(rng, 0, pool.length - 1)];
    const knot = [a, b].some((p) => p.held === 'laco_destino');
    const stats = [...STAT_KEYS].sort(() => rng() - 0.5).slice(0, knot ? 5 : 3);
    const ivs = Object.fromEntries(
      STAT_KEYS.map((k) => [k, randInt(rng, 0, 31)]),
    );
    for (const k of stats) ivs[k] = (rng() < 0.5 ? a : b).ivs[k];
    const stone = [a, b].filter((p) => p.held === 'pedra_eterna');
    const nature = stone.length
      ? stone[randInt(rng, 0, stone.length - 1)].nature
      : NATURE_IDS[randInt(rng, 0, NATURE_IDS.length - 1)];
    return {
      id: uid(rng),
      species,
      ivs,
      nature,
      shiny: rng() < SHINY_CHANCE,
      progress: 0,
      need: hatchTime(species),
      inherited: stats,
    };
  }

  function hatchEgg(state, egg, rng = Math.random) {
    const c = {
      uid: uid(rng),
      species: egg.species,
      level: 1,
      xp: 0,
      shiny: egg.shiny,
      ivs: egg.ivs,
      nature: egg.nature,
    };
    ensureGenes(c, rng);
    c.friendship = 120; // filhote nasce com mais carinho
    stampMet(c, 'ovo', 'creche');
    c.hp = maxHp(c);
    ensureMoves(c);
    if (teamRoom(state) > 0) state.team.push(c);
    else state.box.push(c);
    state.dex.seen[c.species] = true;
    state.dex.caught[c.species] = true;
    state.stats.hatched = (state.stats.hatched || 0) + 1;
    return c;
  }

  function ensureBreeding(state) {
    if (!state.daycare) state.daycare = { mons: [], egg: null, t: 0 };
    if (!state.eggs) state.eggs = [];
  }

  /** Avança creche e ovos em `dt` segundos. Devolve eventos: {type:'egg'} e {type:'hatch', creature}. */
  function tickBreeding(state, dt, rng = Math.random) {
    ensureBreeding(state);
    const ev = [];
    const dc = state.daycare;
    const [a, b] = dc.mons;
    const chance = breedChance(a, b);
    if (chance && !dc.egg) {
      dc.t += dt;
      while (dc.t >= EGG_CHECK_S && !dc.egg) {
        dc.t -= EGG_CHECK_S;
        if (rng() < chance) {
          dc.egg = makeEgg(a, b, rng);
          ev.push({ type: 'egg', species: dc.egg.species });
        }
      }
    } else if (!chance) dc.t = 0;
    if (dc.egg && state.eggs.length < EGGS_MAX) {
      // pega o ovo sozinho quando há espaço: vai pra equipe se tiver vaga, senão fica guardado
      dc.egg.inTeam = teamRoom(state) > 0;
      state.eggs.push(dc.egg);
      dc.egg = null;
    }
    for (const egg of [...state.eggs]) {
      if (!egg.inTeam) continue; // guardado: não choca
      egg.progress = Math.min(egg.need, egg.progress + dt);
      if (egg.progress >= egg.need) {
        state.eggs.splice(state.eggs.indexOf(egg), 1);
        ev.push({ type: 'hatch', creature: hatchEgg(state, egg, rng) });
      }
    }
    return ev;
  }

  /** Deixa na creche (sai da equipe/caixa). A equipe precisa ficar com alguém. */
  function daycarePut(state, cUid) {
    ensureBreeding(state);
    if (state.daycare.mons.length >= DAYCARE_MAX) return false;
    const fromTeam = state.team.findIndex((c) => c.uid === cUid);
    const fromBox = state.box.findIndex((c) => c.uid === cUid);
    if (fromTeam < 0 && fromBox < 0) return false;
    if (fromTeam >= 0 && state.team.length <= 1) return false;
    const [c] =
      fromTeam >= 0
        ? state.team.splice(fromTeam, 1)
        : state.box.splice(fromBox, 1);
    afterBattle(c);
    c.hp = maxHp(c);
    state.daycare.mons.push(c);
    if (state.lead === c.uid) state.lead = state.team[0].uid;
    state.daycare.t = 0;
    return true;
  }

  /** Leva o ovo na equipe (precisa de vaga) ou guarda (para de chocar). */
  function eggMove(state, eggId, toTeam) {
    ensureBreeding(state);
    const e = state.eggs.find((x) => x.id === eggId);
    if (!e || !!e.inTeam === !!toTeam) return false;
    if (toTeam && teamRoom(state) <= 0) return false;
    e.inTeam = !!toTeam;
    return true;
  }

  function daycareTake(state, cUid) {
    ensureBreeding(state);
    const i = state.daycare.mons.findIndex((c) => c.uid === cUid);
    if (i < 0) return false;
    const [c] = state.daycare.mons.splice(i, 1);
    if (teamRoom(state) > 0) state.team.push(c);
    else state.box.push(c);
    state.daycare.t = 0;
    return true;
  }

  // ---------- Modo de luta ----------
  // 'auto' = o líder escolhe os golpes sozinho | 'turno' = a luta para na sua vez e você escolhe
  const BATTLE_MODES = {
    auto: 'Automática (o líder escolhe os golpes)',
    turno: 'Por turnos (você escolhe cada ação)',
  };
  function toggleBattle(state) {
    const st = ensureSettings(state);
    st.battleMode = st.battleMode === 'turno' ? 'auto' : 'turno';
    return st.battleMode;
  }
  const isTurnBased = (state) => ensureSettings(state).battleMode === 'turno';
  /**
   * Chance de fugir de um selvagem (como nos portáteis da 3ª geração): mais rápido foge sempre; senão
   * (velocidade do líder × 128 / velocidade do selvagem + 30 por tentativa anterior) / 256.
   */
  function fleeChance(bl, bw, tries = 0) {
    if (abl(bl) === 'run_away') return 1; // Run Away: sempre foge
    if (trappedBy(bl, bw)) return 0; // Arena Trap, Shadow Tag, Magnet Pull
    const a = effStat(bl, 'spd'),
      b = effStat(bw, 'spd');
    if (a >= b || b <= 0) return 1;
    return clamp((Math.floor((a * 128) / b) + 30 * tries) / 256, 0, 1);
  }

  // ---------- Captura automática ----------
  const CATCH_MODES = {
    new: 'Espécies novas e brilhantes',
    all: 'Capturar todos',
    ask: 'Perguntar depois de derrotar',
    off: 'Só manual (clicar no derrotado)',
  };

  /** Settings de saves antigos (autoCatch booleano) viram catchMode. */
  function ensureSettings(state) {
    const st = state.settings || (state.settings = {});
    if (!CATCH_MODES[st.catchMode])
      st.catchMode = st.autoCatch === false ? 'off' : 'new';
    delete st.autoCatch;
    if (st.autoBuy === undefined) st.autoBuy = false;
    if (st.autoMoves === undefined) st.autoMoves = true;
    if (!BATTLE_MODES[st.battleMode]) st.battleMode = 'auto';
    if (!['azul', 'vermelho', 'verde', 'noite'].includes(st.palette))
      st.palette = 'azul'; // tema da moldura (Assets.PALETTES)
    // faixa (Layout B): recolhida, card da direita fechado e qual card mostra
    if (st.collapsed === undefined) st.collapsed = false;
    if (st.cardClosed === undefined) st.cardClosed = false;
    if (!['bichos', 'ovo', 'hoje'].includes(st.card)) st.card = 'bichos';
    if (st.showTeam === undefined) st.showTeam = true; // faixa: equipe toda andando ou só o líder
    // evolução: sozinha ao subir de nível, ou manual (fica na forma atual com ▲ e você evolui pelo STATUS)
    if (st.autoEvolve === undefined) st.autoEvolve = true;
    if (st.battleFx === undefined) st.battleFx = true; // efeito do golpe (fx/<tipo>.png) em cima do alvo
    // modo debug: Doce Raro e Pedra Coringa infinitos na mochila e multiplicador de XP
    if (st.debug === undefined) st.debug = false;
    if (![1, 2, 5, 10, 100].includes(st.xpMult)) st.xpMult = 1;
    migrateBalls(state);
    if (!SHOP[st.ball] || !SHOP[st.ball].ball) st.ball = DEFAULT_BALL; // cápsula principal (captura e clique no selvagem)
    return st;
  }

  /** Liga/desliga a captura automática (AUTO da faixa): ligado = modo automático, desligado = pergunta. */
  function toggleAuto(state) {
    const st = ensureSettings(state);
    if (st.catchMode === 'all' || st.catchMode === 'new') {
      st.autoPrev = st.catchMode;
      st.catchMode = 'ask';
    } else st.catchMode = st.autoPrev || 'new';
    return st.catchMode;
  }
  const isAuto = (state) =>
    ['all', 'new'].includes(ensureSettings(state).catchMode);

  /** Resumo do dia (card "Hoje" da faixa). Zera quando vira o dia. */
  function today(state, now = new Date()) {
    const date = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    if (!state.today || state.today.date !== date)
      state.today = { date, caught: 0, xp: 0, items: 0, active: 0 };
    return state.today;
  }

  /** Os modos automáticos querem capturar esse selvagem depois de derrotado? */
  function wantsCatch(state, wild) {
    switch (ensureSettings(state).catchMode) {
      case 'all':
        return true;
      case 'new':
        return !state.dex.caught[wild.species] || wild.shiny;
      default:
        return false; // 'ask' e 'off' decidem na hora (pergunta / clique)
    }
  }

  /** Sem cápsula e com compra automática ligada: compra 5 (ou o que der). Devolve quantas comprou. */
  function autoBuyCapsules(state) {
    if (!state.settings.autoBuy || ballCount(state) > 0) return 0;
    const qty = Math.min(5, Math.floor(state.coins / SHOP[DEFAULT_BALL].price));
    if (qty > 0) buy(state, DEFAULT_BALL, qty);
    return qty;
  }

  // ---------- Soltar (liberar) ----------
  /** IV total em % (0–100). */
  const ivPercent = (c) =>
    Math.round(
      (STAT_KEYS.reduce((t, k) => t + (c.ivs?.[k] || 0), 0) / (31 * 6)) * 100,
    );
  const perfectIvs = (c) =>
    STAT_KEYS.filter((k) => (c.ivs?.[k] || 0) >= 31).length;

  /**
   * Filtro da caixa. f = { species, nature, natureNot, maxIv, minIv, shiny: 'any'|'only'|'no', gender }
   * (campos vazios = qualquer).
   */
  function matchesFilter(c, f = {}) {
    if (f.species && c.species !== f.species) return false;
    if (f.nature) {
      const neutral = !NATURES[c.nature]?.up;
      const hit = f.nature === '_neutral' ? neutral : c.nature === f.nature;
      if (f.natureNot ? hit : !hit) return false;
    }
    const iv = ivPercent(c);
    if (f.maxIv != null && f.maxIv !== '' && iv > Number(f.maxIv)) return false;
    if (f.minIv != null && f.minIv !== '' && iv < Number(f.minIv)) return false;
    if (f.shiny === 'only' && !c.shiny) return false;
    if (f.shiny === 'no' && c.shiny) return false;
    if (f.gender && c.gender !== f.gender) return false;
    return true;
  }

  /**
   * Solta criaturas da caixa (equipe e trancadas 🔒 nunca). Como no Legends: Arceus, soltar dá
   * itens de esforço; aqui também algumas moedas. O item segurado volta pra mochila.
   */
  function releaseCreatures(state, uids, rng = Math.random) {
    const set = new Set(uids);
    const out = { count: 0, coins: 0, items: {} };
    state.box = state.box.filter((c) => {
      if (!set.has(c.uid) || c.locked) return true;
      out.count++;
      out.coins += c.level * 2;
      if (c.held) state.items[c.held] = (state.items[c.held] || 0) + 1;
      if (rng() < 0.3) {
        const id =
          c.level >= 30 ? 'esforco3' : c.level >= 15 ? 'esforco2' : 'esforco1';
        out.items[id] = (out.items[id] || 0) + 1;
        state.items[id] = (state.items[id] || 0) + 1;
      }
      return false;
    });
    state.coins += out.coins;
    state.stats.released = (state.stats.released || 0) + out.count;
    return out;
  }

  function toggleLock(state, cUid) {
    const c = [...state.team, ...state.box].find((x) => x.uid === cUid);
    if (!c) return false;
    c.locked = !c.locked;
    return true;
  }

  /** Dá um item pra criatura segurar (null = tirar). O item anterior volta pra mochila. */
  function hold(state, c, item) {
    if (item && (!HELD[item] || !(state.items[item] > 0))) return false;
    if (c.held) state.items[c.held] = (state.items[c.held] || 0) + 1;
    c.held = item || null;
    if (item) state.items[item]--;
    return true;
  }

  function moveCreature(state, uidToMove, to) {
    const from = to === 'team' ? state.box : state.team;
    const dest = to === 'team' ? state.team : state.box;
    const i = from.findIndex((c) => c.uid === uidToMove);
    if (i < 0) return false;
    if (to === 'team' && teamRoom(state) <= 0) return false;
    if (to === 'box' && state.team.length <= 1) return false; // precisa de pelo menos um na equipe
    const [c] = from.splice(i, 1);
    dest.push(c);
    if (to === 'box' && state.lead === c.uid) state.lead = state.team[0].uid;
    return true;
  }

  /**
   * Arrastar e soltar nos painéis: põe a criatura na equipe na posição `index` (reordena, ou traz do Baú;
   * com a equipe cheia, troca de lugar com quem estava ali, que vai pro Baú) ou manda pro Baú.
   * Devolve { ok, msg, swapped, leadChanged }.
   */
  function placeCreature(state, uid, to, index = Infinity) {
    const ti = state.team.findIndex((c) => c.uid === uid),
      bi = state.box.findIndex((c) => c.uid === uid);
    if (ti < 0 && bi < 0) return { ok: false, msg: 'Bicho não encontrado' };
    const lead0 = state.lead;
    const fixLead = () => {
      if (!state.team.some((c) => c.uid === state.lead))
        state.lead = state.team[0].uid;
    };
    if (to === 'box') {
      if (bi >= 0) return { ok: false };
      if (state.team.length <= 1)
        return { ok: false, msg: 'Precisa ter alguém na equipe' };
      const [c] = state.team.splice(ti, 1);
      state.box.push(c);
      fixLead();
      return { ok: true, leadChanged: state.lead !== lead0 };
    }
    const at = Math.max(
      0,
      Math.min(
        Number.isFinite(index) ? index : state.team.length,
        TEAM_MAX - 1,
      ),
    );
    if (ti >= 0) {
      // reordenar
      const [c] = state.team.splice(ti, 1);
      state.team.splice(Math.min(at, state.team.length), 0, c);
      return { ok: true, leadChanged: false };
    }
    const [c] = state.box.splice(bi, 1);
    if (teamRoom(state) > 0) {
      state.team.splice(Math.min(at, state.team.length), 0, c);
      return { ok: true, leadChanged: false };
    }
    // equipe cheia: troca com quem está no lugar (o líder trocado passa a liderança pro que chegou)
    const [out] = state.team.splice(Math.min(at, state.team.length - 1), 1, c);
    state.box.push(out);
    if (state.lead === out.uid) state.lead = c.uid;
    return { ok: true, swapped: out.uid, leadChanged: state.lead !== lead0 };
  }

  /**
   * Progresso enquanto o app estava fechado. Versão simplificada: uma batalha a cada ~20 s,
   * sempre vencida, sem capturas. Devolve um resumo pra mostrar na tela.
   */
  function simulateOffline(state, seconds, rng = Math.random) {
    const lead = getLead(state);
    if (!lead || seconds < 60) return null;
    const s = Math.min(seconds, OFFLINE_CAP_S);
    const battles = hasWild(state.zone) ? Math.floor(s / 20) : 0; // em cidade só descansa
    const startLevel = lead.level;
    let xp = 0,
      coins = 0;
    const evolutions = [];
    for (let i = 0; i < battles; i++) {
      const wild = rollWild(state, rng);
      const r = rewardWin(state, wild, rng);
      xp += r.xp;
      coins += r.coins;
      r.events
        .filter((e) => e.type === 'evolve')
        .forEach((e) => evolutions.push(e));
    }
    lead.hp = maxHp(lead);
    afterBattle(lead);
    for (const c of state.team) restorePp(c);
    const hatched = [];
    for (let t = 0; t < s; t += EGG_CHECK_S) {
      tickBreeding(state, Math.min(EGG_CHECK_S, s - t), rng).forEach((e) => {
        if (e.type === 'hatch') hatched.push(e.creature);
      });
    }
    return {
      seconds: s,
      battles,
      xp,
      coins,
      levels: lead.level - startLevel,
      evolutions,
      hatched,
    };
  }

  const api = {
    TYPE_LABEL,
    TYPE_COLOR,
    EFFECT,
    SPECIES,
    SPECIES_ORDER,
    STARTERS,
    ZONES,
    SPECIES_WARNINGS,
    REGIONS,
    START_ZONE,
    zoneById,
    regionOf,
    regionArea,
    biomeOf,
    hasWild,
    zoneMatches,
    BIOME_LABEL,
    SHOP,
    TEAM_MAX,
    teamRoom,
    teamEggs,
    eggPool,
    eggMove,
    stampMet,
    CATCH_MODES,
    ensureSettings,
    toggleAuto,
    isAuto,
    BATTLE_MODES,
    toggleBattle,
    isTurnBased,
    fleeChance,
    today,
    wantsCatch,
    autoBuyCapsules,
    ivPercent,
    perfectIvs,
    matchesFilter,
    releaseCreatures,
    toggleLock,
    DAYCARE_MAX,
    EGGS_MAX,
    EGG_CHECK_S,
    rollGender,
    baseSpecies,
    breedChance,
    breedMood,
    hatchTime,
    makeEgg,
    hatchEgg,
    ensureBreeding,
    tickBreeding,
    daycarePut,
    daycareTake,
    TMS,
    TM_DROP_CHANCE,
    hasTm,
    canLearnTm,
    buyTm,
    teachTm,
    rollTmDrop,
    describeMove: MV.describeMove,
    NATURES,
    HELD,
    natureMult,
    hold,
    critStage,
    hitChance,
    CRIT_RATE,
    STAT_KEYS,
    EFFORT_MULT,
    EFFORT_MAX,
    GRIT_ITEMS,
    ivRating,
    effortBonus,
    effortFromIv,
    ensureGenes,
    gritFor,
    useGrit,
    MOVES,
    LEARNSETS,
    prevOf,
    sanitizeState,
    ensureWorld,
    rollFish,
    availableEvolutions,
    evolveTo,
    rareCandy,
    revertTemporary,
    BALLS,
    encountersFor,
    dexOf: (id) => ({
      ...((SD.SPECIES[id] && SD.SPECIES[id].dex) || {}),
      ...((dbOf(id) || {}).dex || {}),
    }),
    useItem,
    medText,
    medUseful,
    itemAlias,
    DB_ITEMS,
    FROM_DB,
    gainFriendship,
    DEFAULT_BALL,
    migrateBalls,
    ballCount,
    ballMult,
    ballText,
    evolveWithItem,
    itemEvolution,
    levelEvolution,
    evoItemTargets,
    ITEM_CATS,
    itemCategory,
    evoText,
    isNight,
    CATEGORY: MV.CATEGORY,
    STATUS: MV.STATUS,
    STAT_LABEL: MV.STAT_LABEL,
    stats,
    maxHp,
    xpToNext,
    createCreature,
    typeMult,
    gainStdXp,
    applyPendingEvolution,
    typesOf,
    gainXp,
    xpReward,
    coinReward,
    movesUpTo,
    ensureMoves,
    learnMove,
    setMoves,
    restorePp,
    hasPp,
    battler,
    newField,
    entryHazards,
    hasHazards,
    effStat,
    moveDamage,
    useMove,
    endOfTurn,
    firstToAct,
    chooseMove,
    WEATHER,
    weatherOf,
    weatherTick,
    rollZoneWeather,
    ABILITIES,
    abilityOf,
    abilityInfo,
    entryAbilities,
    trappedBy,
    switchOut,
    pickupFinds,
    encounterMult,
    trainerChoice,
    trainerUseItem,
    estDamage,
    STRATEGIES,
    TRAINER_SETS,
    applySet,
    routeTrainerTeam,
    afterBattle,
    catchChance,
    newGame,
    getLead,
    chooseStarter,
    unlockedZones,
    GYMS,
    gymById,
    gymAt,
    gymTeam,
    winGym,
    ROUTE_TRAINERS,
    TRAINER_SPRITE,
    ROUTE_TRAINER_CHANCE,
    pickRouteTrainer,
    winRouteTrainer,
    gymBlock,
    LEAGUE,
    leagueAt,
    leagueBlock,
    leagueStages,
    leagueRoster,
    winLeague,
    isChampion,
    starterOf,
    hasBadge,
    badgeCount,
    zoneNeeds,
    lockText,
    rollWild,
    addCaught,
    LEGENDS,
    legendaryAt,
    legendCaught,
    legendWild,
    STORY,
    storyAt,
    storyDone,
    storyCalls,
    finishStory,
    rewardWin,
    buy,
    moveCreature,
    placeCreature,
    simulateOffline,
    clamp,
    rand,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
