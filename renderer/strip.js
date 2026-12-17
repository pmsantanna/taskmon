// A faixa (Layout B2), logo acima da barra de tarefas: loop do jogo, animações e cliques.
// Este arquivo é o "dono" do estado do jogo; o painel só manda comandos e recebe cópias.

(async () => {
  'use strict';
  const G = window.Game;
  const A = window.Assets;
  const bridge = window.bridge;

  // ?speed=10 na URL acelera tudo (útil pra testar no navegador)
  const SPEED = Number(new URLSearchParams(location.search).get('speed')) || 1;

  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  // ---------- Layout ----------
  // Faixa B2: tudo em px do design (800×200), ampliado por k = altura da janela / 200.
  // O "campo" (chão + bichos) começa em x=196 (depois da ficha do líder) e vai até o card da direita.
  const FX = 0;            // início do campo (a ficha do líder saiu; o chão vai de ponta a ponta)
  const FEET = 148;        // linha dos pés (bottom: 52 no design)
  const BOX = 64;          // caixa de cada bicho (64×48, sprite 12×12 em 4×)
  const BOX_H = 48;
  const GAP = 52;          // distância entre os bichos da fila
  const SCENE_DY = 24;
  const TAG_GAP = 144;     // distância líder -> selvagem (centro a centro)
  const snap = (v) => Math.round(v / 2) * 2; // posições sempre em pixel de arte inteiro (2 px do design)
  // Rolagem em pixel da TELA (não de arte): com 2+ px de tela por pixel de arte, o cenário anda 1 px por vez
  // em vez de pular o pixel de arte inteiro. Cada pixel de arte continua do mesmo tamanho (nada borra);
  // só a posição fica mais fina. Usado pelo que rola com o caminho (chão, horizonte, enfeites, poças, itens).
  const dsnap = (v) => (kd > 0 ? Math.round(v * kd) / kd : snap(v));
  /** Desenha fn(x em pixel de arte) deslocado pela fração de pixel de tela que falta até sx. */
  function subpx(sx, fn) {
    const a = snap(sx), t = dsnap(sx) - a;
    if (!t) return fn(a);
    ctx.save(); ctx.translate(t, 0);
    try { fn(a); } finally { ctx.restore(); }
  }
  // O card e os botões ficam na borda da tela e os bichos andam pro meio dela (ver layout()).
  let mirror = false, mirrorText = false;
  bridge.onSide && bridge.onSide((m) => { mirror = !!m; });     // a cena (chão, bichos, balões) fica 24 px mais baixa: mais céu, menos terra
  let W = 0, H = 0, k = 1, DW = 800, fieldW = 652, groundW = 800, leadX = 370, wildTargetX = 480;
  let dpr = 1, kd = 1, oy = 0, axis = 800, fieldX0 = 0, enterX = 800, sceneFlip = false;

  // Tamanho do canvas em pixels físicos. Chamado no resize, quando o DPI muda (o evento
  // 'resize' NÃO dispara se só a escala mudar) e quando o main reposiciona a janela.
  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.imageSmoothingEnabled = false;
  }

  let dprQuery = null;
  function watchDpr() {
    if (dprQuery) dprQuery.removeEventListener('change', onDprChange);
    dprQuery = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    dprQuery.addEventListener('change', onDprChange);
  }
  function onDprChange() { resize(); watchDpr(); }

  window.addEventListener('resize', resize);
  bridge.onRelayout(resize);
  watchDpr();
  resize();

  // texturas do design (chão e arbustos); tiles da pasta de sprites têm prioridade
  const img = (src) => { const i = new Image(); i.src = src; return i; };
  const TEX = { chao: img('../assets/b/chao.png'), arbustos: img('../assets/b/arbustos.png') };

  const FIGHTING = ['fight', 'down', 'prompt', 'retry', 'throw', 'shake'];
  function layout() {
    // pixels físicos por unidade do design: N/2, com N inteiro quando a janela tem altura múltipla
    // de 100 px físicos (o main ajusta). Assim cada pixel de arte (2 unidades) = N pixels da tela.
    const pn = canvas.height / 100, pi = Math.round(pn);
    kd = pi >= 1 && Math.abs(pn - pi) < 0.06 ? pi / 2 : canvas.height / 200;
    k = kd / dpr || 1;
    oy = H - 200 * k; // sobra (fração de px) em cima: a cena fica colada na base
    DW = W / k;
    axis = Math.floor(DW / 2) * 2; // eixo do espelhamento, par pra continuar no grid
    groundW = Math.ceil(DW);
    // parte visível do chão (o card da direita cobre o resto); a fila inteira cabe atrás do líder
    fieldW = Math.max(200, Math.round(DW - (state.settings.cardClosed ? 48 : 148)));
    const n = state.settings.showTeam === false ? 1 : state.team.length;
    // Contas "lógicas": o card fica na esquerda e os bichos andam pra direita, saindo da borda da
    // tela pro meio. A fila começa colada no card (o último da fila do lado dele), o líder vai na
    // frente e o selvagem 110 px adiante, chegando pelo lado aberto. Com o card na borda DIREITA da
    // tela a cena é espelhada (aí eles andam pra esquerda). O card passa por cima do chão e
    // abrir/fechar ele não mexe na cena.
    const CARD = 148;
    sceneFlip = !mirror;                                // mirror = card à esquerda (vem do main)
    // etiquetas centralizadas em cima de cada um (até ~140 de largura): o líder sozinho se afasta um
    // pouco do card e o selvagem fica longe o bastante pras duas etiquetas não se encostarem
    const baseLead = snap(Math.max(CARD + 12 + GAP * (n - 1), CARD + 40));
    // Centraliza a cena na largura da faixa: a fila + o líder + o selvagem + o que fica depois dele (o
    // treinador, ou o menu de golpes na luta por turnos) no meio do espaço entre o card e a borda aberta.
    const turnMenu = state.settings.battleMode === 'turno' || (typeof sim !== 'undefined' && sim && leaderFight());
    const after = turnMenu ? 14 + 192 + 12 : 26 + BOX / 2 + 12;
    const slack = DW - 12 - (baseLead + TAG_GAP + BOX + after);
    leadX = snap(baseLead + Math.max(0, slack / 2));
    wildTargetX = leadX + TAG_GAP;
    fieldX0 = Math.round(DW - fieldW);                  // início (lógico) da parte visível do chão
    enterX = DW + 10;                                   // o selvagem entra pela borda aberta
    // largura mínima pra caber a fila inteira (a largura normal vem da bandeja)
    let need = 24 + GAP * (n - 1) + TAG_GAP + BOX + 60 + CARD;
    // luta por turnos: o painel de golpes (Turno H) fica no lado aberto e não pode cobrir o selvagem
    if (turnMenu) need = Math.max(need, baseLead + TAG_GAP + BOX + 14 + 192 + 12);
    if (need !== layout.need) { layout.need = need; if (bridge.stripWidth) bridge.stripWidth(need); }
    if (sim && sim.wild && FIGHTING.includes(sim.phase)) sim.wildX = wildTargetX;
  }

  // ---------- Estado ----------
  const saved = await bridge.load();
  let state = saved && saved.version === 1 ? { ...G.newGame(), ...saved } : G.newGame();
  // saves antigos não tinham golpes
  G.ensureBreeding(state);
  G.ensureSettings(state);
  const gone = G.sanitizeState(state); // espécies apagadas/renomeadas no shared/species.js
  G.ensureWorld(state); // semente do caminho procedural
  [...state.team, ...state.box, ...state.daycare.mons].forEach((c) => G.ensureMoves(c));
  await A.load();
  A.setPalette(state.settings.palette);
  StripUI.init(document.body);
  A.onChange(() => StripUI.icons());
  // fontes de pixel antes do primeiro desenho (sem travar se demorarem)
  let sim = null; // definido logo abaixo; layout() checa
  let resizing = false; // arrastando a alça de largura (borda aberta)
  await Promise.race([
    Promise.all([...[500, 600, 700].map((w) => document.fonts.load(`${w} 16px "Pixelify Sans"`)), document.fonts.load('14px Silkscreen')]).catch(() => {}),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  layout();

  sim = {
    phase: 'walk', t: 0, encounterAt: 3,
    wild: null, wildX: 0, wildAlpha: 1,
    turnT: 0, queue: [], bl: null, bw: null, log: [], ppT: 0, defeated: false, catchTries: 0, prompt: null,
    walkT: 0, walkFlip: false, lastReward: null, xpGain: 0, xpGainT: 0, alertT: 0, sparkT: 0,
    lunge: null, floaters: [], bubbles: {}, statFx: {}, moveFx: [], capsule: null, fled: false,
    event: null, doneEvents: new Set(), // eventos do caminho (shared/world.js)
    evoQueue: [], evoAnim: null, evoReady: {}, // animação de evolução e avisos de "pode evoluir"
    toasts: [], toast: null, flash: 0, scroll: 0, anim: 0,
    gym: null, badgeFx: null, // desafio de ginásio em andamento; insígnia aparecendo depois da 1ª vitória
  };
  queuePendingEvolutions(); // evolução que ficou pendente (o jogo fechou antes da animação)

  const name = (c) => G.SPECIES[c.species].name + (c.shiny ? ' ✨' : '');
  const nextEncounter = () => G.rand(Math.random, 5, 10) / G.encounterMult(state); // Stench/Illuminate do líder

  // ---------- Mensagens ----------
  /** Mensagem na caixa de diálogo da faixa. opts: { sub, kind: 'info'|'success'|'alert' } */
  function toast(text, seconds = 2.6, opts = {}) {
    // texto longo fica mais tempo na tela (dá pra ler tudo)
    const len = text.length + (opts.sub ? opts.sub.length : 0);
    sim.toasts.push({ text, seconds: Math.max(seconds, 1.5 + len * 0.06), sub: opts.sub || '', kind: opts.kind || 'info' });
  }

  /** Número/texto subindo na cena (px do campo). size 14 = dano; 11 = textinho. */
  function floater(text, x, y, color = '#f2ecd8', life = 0.9, size = 14) {
    sim.floaters.push({ text, x, y, t: 0, color, life, size });
  }

  // Atributo subiu/caiu: o bicho fica todo vermelho (subiu) ou azul (caiu), com faixas claras
  // correndo pra cima ou pra baixo por cima dele, como nos portáteis antigos.
  const STAT_FX_S = 0.9;
  function statFx(who, up) { sim.statFx[who] = { up, t: 0 }; }

  // Balões do design: um por dono ('lead', 'wild', 'cap'); o novo substitui o anterior.
  // y = topo do balão em px do campo.
  const BUBBLE_Y = { lead: 36, wild: 38, cap: 92 }; // o líder tem as barrinhas de HP/EXP em cima da cabeça
  function bubble(who, text, { accent = '#6a6f66', color = '#f2ecd8', life = 1.2, y } = {}) {
    sim.bubbles[who] = { text, accent, color, life, t: 0, y };
  }

  // Registro da batalha (aparece no painel) e textos de evento.
  function log(line) {
    sim.log.push(line);
    if (sim.log.length > 6) sim.log.shift();
  }

  // ---------- Persistência e sincronização com o painel ----------
  function save() {
    state.lastSaved = Date.now();
    bridge.save(state);
  }

  /** Desafio em andamento, pro painel: quem é o líder e quantos bichos ainda faltam. */
  function gymInfo() {
    const gy = sim.gym, sg = gy && gymStage();
    if (!sg) return null;
    return { id: gy.id, kind: gy.kind, leader: sg.leader, title: sg.title, stage: gy.stage + 1, stages: gy.stages.length, left: sg.team.length - gy.idx - (sim.defeated ? 1 : 0), total: sg.team.length };
  }
  /** Luta atual do desafio: { title, leader, team, intro, win, lose } (no ginásio, só tem uma). */
  const gymStage = () => sim.gym && sim.gym.stages[sim.gym.stage];

  function sync() {
    const w = sim.wild;
    bridge.pushState({
      ...state,
      battle: w && ['appear', 'fight', 'throw', 'shake', 'prompt', 'down', 'retry'].includes(sim.phase)
        ? { species: w.species, level: w.level, hp: w.hp, max: G.maxHp(w), shiny: w.shiny, gender: w.gender, status: w.status || null, moves: w.moves, log: sim.log, ask: sim.phase === 'prompt' ? sim.prompt : null, defeated: !!sim.defeated, tries: sim.catchTries || 0, caps: G.ballCount(state), ball: state.settings.ball, caught: !!state.dex.caught[w.species], gym: gymInfo() }
        : null,
      resting: sim.phase === 'rest',
    });
  }

  // progresso offline
  if (gone) toast(`${gone} bicho(s) do save não existem mais no species.js e saíram`, 6, { kind: 'alert' });
  if (state.starterChosen) {
    const summary = G.simulateOffline(state, (Date.now() - state.lastSaved) / 1000);
    if (summary) {
      const h = Math.floor(summary.seconds / 3600), m = Math.round((summary.seconds % 3600) / 60);
      toast(`Enquanto você estava fora (${h ? h + 'h ' : ''}${m}min)`, 6, { sub: `+${summary.xp.toLocaleString('pt-BR')} EXP · +${summary.coins.toLocaleString('pt-BR')} moedas · ${summary.battles} batalhas` });
      summary.evolutions.forEach((e) => toast(`${G.SPECIES[e.from].name} evoluiu para ${G.SPECIES[e.to].name}!`, 4));
      (summary.hatched || []).forEach((c) => toast(`Enquanto você estava fora, nasceu um ${name(c)}!`, 4));
    }
  } else {
    bridge.openPanel();
  }
  save();

  // ---------- Batalha ----------
  /** Começa uma luta. wild/fromX opcionais (pescaria: o bicho sai da poça). */
  function startEncounter(wild = null, fromX = null) {
    sim.wild = wild || G.rollWild(state);
    sim.wildX = fromX != null ? fromX : enterX;
    sim.appearFrom = sim.wildX;
    sim.wildAlpha = 1;
    sim.fled = false;
    sim.fightT = 0; // tempo de luta (Cápsula Rápida/Relógio)
    sim.defeated = false;
    sim.catchTries = 0;
    sim.prompt = null;
    sim.queue = [];
    sim.choosing = null;
    sim.fleeTries = 0;
    sim.ranAway = false;
    sim.round = 0;
    sim.lastReward = null;
    sim.fought = new Set();
    sim.legendLeft = false;
    // armadilhas do chão (Spikes, Stealth Rock): valem a luta toda; no desafio, até o treinador trocar
    const fk = sim.gym ? `${sim.gym.id}:${sim.gym.stage}` : null;
    if (!fk || sim.fieldKey !== fk) { // treinador novo: chão limpo e a mochila dele cheia
      sim.field = G.newField(sim.zoneWeather); sim.fieldKey = fk; // a luta começa com o clima do lugar
      sim.trainerItems = sim.gym ? [...(gymStage().items || [])] : [];
    }
    const gym = sim.gym && gymStage();
    sim.log = [gym ? `${gym.leader} mandou ${name(sim.wild)} nv ${sim.wild.level}!` : `Um ${name(sim.wild)} selvagem nv ${sim.wild.level} apareceu!`];
    if (sim.field && sim.field.weather) sim.log.push(G.WEATHER[sim.field.weather.kind].still);
    setPhase('appear');
    if (gym) {
      state.dex.seen[sim.wild.species] = true;
      bubble('wild', `VAI, ${G.SPECIES[sim.wild.species].name.toUpperCase()}!`, { accent: '#e0a040', color: '#f2ecd8', life: 1.4 });
    } else {
      sim.alertT = 1.6;
      bubble('wild', '!', { accent: '#c0402e', color: '#e06a52', life: 1.6 }); // "!" em cima do selvagem
      if (sim.wild.legendary) { // lendário: só uma captura por jogo
        if (state.settings.collapsed) state.settings.collapsed = false;
        sim.log[0] = `O lendário ${name(sim.wild)} nv ${sim.wild.level} apareceu!`;
        toast(`O lendário ${name(sim.wild)} apareceu!`, 4.5, { kind: 'alert', sub: 'Só dá pra capturar uma vez por jogo' });
      } else if (sim.wild.shiny) toast(`Um ${name(sim.wild)} brilhante apareceu!`, 4, { kind: 'alert' });
    }
    sync();
  }

  function setPhase(p) {
    sim.phase = p;
    sim.t = 0;
    // lendário que foi embora sem ser capturado: avisa que ele ainda volta
    const w = sim.wild;
    if ((p === 'win' || p === 'rest') && w && w.legendary && !sim.legendLeft && !G.legendCaught(state, w.species)) {
      sim.legendLeft = true;
      const z = G.LEGENDS.find((l) => l.species === w.species);
      toast(`${G.SPECIES[w.species].name} foi embora…`, 3.5, { sub: `Ainda pode aparecer de novo${z ? ` em ${G.zoneById(z.zone).name}` : ''}` });
    }
  }

  function endBattle() {
    const lead = G.getLead(state);
    if (lead) G.afterBattle(lead);
    for (const c of state.team) if (sim.fought && sim.fought.has(c.uid)) G.afterBattle(c); // quem entrou trocando
    sim.choosing = null;
    sim.fought = new Set();
    sim.gym = null; // luta acabou (ou foi interrompida): o desafio do ginásio acaba junto
    // megas (evolução temporária) voltam ao normal quando a luta acaba
    const back = G.revertTemporary(state);
    for (const r of back) toast(`${G.SPECIES[r.from].name} voltou a ser ${G.SPECIES[r.to].name}`, 3);
    if (back.length) { save(); sync(); }
    sim.queue = [];
    sim.bl = sim.bw = null;
    sim.field = null;
    sim.fieldKey = null;
    sim.wild = null;
    sim.capsule = null;
    delete sim.bubbles.cap;
    setPhase('walk');
    sim.encounterAt = nextEncounter();
    layout(); // saiu do desafio de líder: a faixa volta à largura do ajuste
  }

  // ---------- Turnos (estilo original) ----------
  const posOf = (who) => (who === 'lead' ? leadX + BOX / 2 : sim.wildX + BOX / 2);
  const nameSide = (who) => (who === 'lead' ? name(G.getLead(state)) : sim.gym ? `${name(sim.wild)} de ${gymStage().leader}` : `${name(sim.wild)} selvagem`);
  const STAT_SHORT = { atk: 'Atq', def: 'Def', mag: 'Mag', res: 'Res', spd: 'Vel', acc: 'Prec', eva: 'Eva' };
  // Selos de tipo da etiqueta do selvagem: nomes em inglês (abreviados como nos jogos antigos) e as
  // cores clássicas de cada tipo; a faixa de cima é mais clara e o contorno é a cor escurecida.
  const TYPE_EN = {
    normal: ['NORMAL', '#a8a878'], fogo: ['FIRE', '#f08030'], agua: ['WATER', '#6890f0'], planta: ['GRASS', '#78c850'],
    eletrico: ['ELECTR', '#f8d030'], gelo: ['ICE', '#98d8d8'], lutador: ['FIGHT', '#c03028'], veneno: ['POISON', '#a040a0'],
    terra: ['GROUND', '#e0c068'], voador: ['FLYING', '#a890f0'], psiquico: ['PSYCHC', '#f85888'], inseto: ['BUG', '#a8b820'],
    pedra: ['ROCK', '#b8a038'], fantasma: ['GHOST', '#705898'], dragao: ['DRAGON', '#7038f8'], sombrio: ['DARK', '#705848'],
    aco: ['STEEL', '#b8b8d0'], fada: ['FAIRY', '#ee99ac'], misterio: ['???', '#68a090'],
  };
  const shade = (hex, f) => `#${[1, 3, 5].map((i) => Math.round(f < 0 ? parseInt(hex.slice(i, i + 2), 16) * (1 + f) : parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * f).toString(16).padStart(2, '0')).join('')}`;
  const typeChip = (t) => {
    const [label, base] = TYPE_EN[t] || [String(t).toUpperCase(), '#888888'];
    return { label, base, light: shade(base, 0.35), dark: shade(base, -0.55) };
  };
  // cores de tipo do Layout B (faixa no topo do balão) e do texto do balão
  // faixa colorida no topo do balão do golpe (cor do tipo escurecida) e texto do balão (clareada)
  const TYPE_B = Object.fromEntries(Object.entries(TYPE_EN).map(([t, [, c]]) => [t, shade(c, -0.35)]));
  const TYPE_TXT = Object.fromEntries(Object.entries(TYPE_EN).map(([t, [, c]]) => [t, shade(c, 0.45)]));

  /** Quantos ainda podem entrar de cada lado (a IA só arma Spikes/Stealth Rock se o outro lado for trocar). */
  function updateReserve() {
    if (!sim.field) return;
    const sg = sim.gym && gymStage();
    sim.field.wild.reserve = sg ? Math.max(0, sg.team.length - sim.gym.idx - 1) : 0;
    sim.field.lead.reserve = sim.gym || G.isTurnBased(state) ? aliveMates().length : 0;
  }
  /** Quem acabou de entrar pisa nas armadilhas do seu lado. Devolve true se desmaiou com isso. */
  function enterField(b) {
    const ev = G.entryHazards(b);
    if (ev.length) showEvents(ev);
    return b.c.hp <= 0;
  }

  /** Monta a rodada: os dois escolhem golpe (o líder pode vir escolhido) e a ordem sai por prioridade/velocidade. */
  function startRound(am = (updateReserve(), G.chooseMove(sim.bl, sim.bw))) {
    updateReserve();
    const wa = wildAction();
    const a = { who: 'lead', move: am }, b = { who: 'wild', ...wa };
    // remédio do treinador sai antes dos golpes
    sim.queue = !wa.item && G.firstToAct(sim.bl, am, sim.bw, wa.move) ? [a, b] : [b, a];
    sim.queue.push({ end: true });
  }
  /** O que o lado de lá faz: selvagem = IA simples; treinador (ginásio/Liga) = IA esperta, com remédios e estratégia. */
  function wildAction() {
    if (!sim.gym || (sim.gym.kind === 'trainer' && !sim.gym.smart)) return { move: G.chooseMove(sim.bw, sim.bl) }; // treinador de rota: IA simples (com combo, a esperta)
    const sg = gymStage();
    return G.trainerChoice(sim.bw, sim.bl, { items: sim.trainerItems || [], strategy: sg.strategy || [] });
  }

  // ---------- Luta por turnos ----------
  // Desafio de líder (ginásio e Liga) é sempre por turnos, seja qual for o ajuste; treinador de rota e
  // selvagem seguem o ajuste (AUTO/TURNO).
  function leaderFight() { return !!(sim.gym && sim.gym.kind !== 'trainer'); }
  function turnBased() { return G.isTurnBased(state) || leaderFight(); }
  // No modo 'turno' a luta para na vez do líder e mostra o menu: os golpes, CÁPSULA, ITEM, TROCAR e FUGIR.
  // sim.choosing = 'moves' | 'item' | 'swap' | 'faint' (desmaiou: escolher quem entra) | null
  /** Precisa perguntar? (carregando um golpe ou recarregando, o turno sai sozinho) */
  const needsChoice = () => turnBased() && sim.bl && !sim.bl.charging && !sim.bl.mustRecharge && sim.bl.c.hp > 0;
  function openChoice(kind) {
    sim.choosing = kind;
    if (state.settings.collapsed) state.settings.collapsed = false; // recolhida: abre pra escolher
    sync();
  }
  /** Só o selvagem age nesta rodada (o líder gastou a vez com item, troca, cápsula ou fuga que falhou). */
  function wildOnlyRound() {
    updateReserve();
    sim.queue = [{ who: 'wild', ...wildAction() }, { end: true }];
    sim.turnT = 0.5;
  }
  const aliveMates = () => state.team.filter((c) => c.uid !== state.lead && c.hp > 0);
  function chooseAction(hit) {
    if (sim.phase !== 'fight' || !sim.choosing) return;
    const lead = G.getLead(state);
    const [kind, arg] = [hit.slice(3).split(':')[0], hit.slice(3).split(':').slice(1).join(':')];
    switch (kind) {
      case 'mv': { // golpe (do batalhador: transformado, são os golpes copiados)
        const fc = sim.bl ? sim.bl.c : lead;
        const usable = fc.moves.filter((m) => (fc.pp[m] ?? 0) > 0);
        if (arg !== 'debater' && !usable.includes(arg)) return;
        if (arg === 'debater' && usable.length) return;
        sim.choosing = null;
        startRound(arg);
        sim.turnT = 0.1;
        break;
      }
      case 'item': case 'swap': case 'back':
        if (kind === 'back' && sim.choosing === 'ball') { sim.choosing = 'moves'; break; }
        sim.choosing = kind === 'back' ? (sim.choosing === 'faint' ? 'faint' : 'moves') : kind;
        break;
      case 'it': { // usar remédio no líder
        const it = G.SHOP[arg];
        const res = it && G.useItem(state, lead, arg);
        if (!res) { toast('Não teria efeito agora'); return; }
        sim.choosing = null;
        log(`Você usou ${it.name} em ${name(lead)}!`);
        bubble('lead', it.name.toUpperCase(), { accent: '#8ac25a', color: '#c8e8a8', life: 1.2 });
        sim.glow = { who: 'lead', t: 0, color: '#8ac25a' };
        handleXpEvents(res.events || [], lead);
        wildOnlyRound();
        save();
        break;
      }
      case 'sw': { // trocar o líder no meio da luta
        const next = state.team.find((c) => c.uid === arg && c.hp > 0);
        if (!next || next.uid === lead.uid) return;
        const forced = sim.choosing === 'faint';
        if (!forced && sim.bl && sim.bl.meanLooked) { toast(`${name(lead)} não consegue fugir do olhar!`); return; } // Mean Look
        if (!forced && G.trappedBy(sim.bl, sim.bw)) { toast(`${name(lead)} está preso pela habilidade do oponente!`); return; } // Arena Trap...
        sim.choosing = null;
        switchIn(next, forced);
        break;
      }
      case 'ball': // cápsula: escolher qual usar
        if (sim.gym) { toast('Não dá pra capturar o bicho de um treinador!'); return; }
        if (!G.BALLS.some((id) => (state.items[id] || 0) > 0)) { toast('Sem cápsulas! Compre no painel.'); return; }
        sim.choosing = 'ball';
        break;
      case 'bl': { // lança a cápsula escolhida
        if (sim.gym) return;
        if (!G.SHOP[arg] || !G.SHOP[arg].ball || !((state.items[arg] || 0) > 0)) return;
        sim.choosing = null;
        throwCapsule(arg);
        break;
      }
      case 'run': { // fugir
        if (sim.gym) { sim.choosing = null; loseGym(true); break; } // ginásio: desistir do desafio
        if (sim.choosing === 'faint') { // desistir: o desmaiado descansa
          sim.choosing = null;
          faint(true);
          break;
        }
        sim.choosing = null;
        if (Math.random() < G.fleeChance(sim.bl, sim.bw, sim.fleeTries)) {
          log('Fugiu sem problemas!');
          bubble('lead', 'FUGIU!', { accent: '#6a6f66', color: '#c8ccc4', life: 1.3 });
          sim.lastReward = null;
          sim.ranAway = true;
          state.stats.battles++;
          setPhase('win');
        } else {
          sim.fleeTries++;
          log('Não conseguiu fugir!');
          bubble('lead', 'NÃO DEU!', { accent: '#c0402e', color: '#e06a52', life: 1.2 });
          wildOnlyRound();
        }
        break;
      }
    }
    sync();
  }

  /** Põe outro bicho no lugar do líder. forced = entrou no lugar do desmaiado (sem ataque de graça). */
  function switchIn(next, forced) {
    const lead = G.getLead(state);
    sim.fought.add(lead.uid);
    log(forced ? `Vai, ${name(next)}!` : `${name(lead)}, volte! Vai, ${name(next)}!`);
    state.lead = next.uid;
    if (G.switchOut(sim.bl)) log(`Natural Cure: ${name(lead)} se curou ao sair!`); // Natural Cure
    sim.bl = G.battler(next, 'lead', sim.field);
    sim.fought.add(next.uid);
    bubble('lead', `VAI, ${G.SPECIES[next.species].name.toUpperCase()}!`, { accent: '#e0a040', color: '#f2ecd8', life: 1.3 });
    sim.flash = 0.5;
    if (enterField(sim.bl)) { sim.queue = []; faint(); save(); return; } // caiu nas armadilhas
    showEvents(G.entryAbilities(sim.bl, sim.bw)); // Intimidate, Trace
    if (forced) { sim.queue = []; sim.turnT = 0.6; }
    else wildOnlyRound();
    save();
  }

  // ---------- Ginásios ----------
  // Desafio na cidade do ginásio (card da faixa ou MAPA). O líder manda o time um por um; não dá pra
  // capturar nem fugir (FUGIR = desistir). Na luta automática, quem desmaia é trocado pelo próximo de pé;
  // por turnos, você escolhe. Todos desmaiados = derrota (a equipe descansa e dá pra tentar de novo).
  function startGym(id) {
    if (id === 'liga') { startLeague(); return; }
    const g = G.gymById(id);
    if (!g || !state.starterChosen) return;
    if (state.zone !== g.zone) { toast(`O ginásio de ${g.leader} fica em ${G.zoneById(g.zone).name}. Viaje pra lá antes.`, 3); return; }
    const block = G.gymBlock(state, g);
    if (block) { toast(block, 3); return; }
    if (!readyForChallenge()) return;
    beginChallenge({ kind: 'gym', id: g.id, stages: [{ title: 'Líder', leader: g.leader, team: G.gymTeam(g), items: g.items, strategy: g.strategy, sprite: g.sprite, intro: g.intro, win: g.win, lose: g.lose }] },
      g.intro ? `${g.leader}: “${g.intro}”` : `${g.leader}, líder do ginásio, aceitou o desafio!`);
  }
  // Liga: os membros um atrás do outro, sem curar no meio (remédios da mochila valem). Perdeu ou desistiu
  // em qualquer luta: volta tudo pro começo.
  function startLeague() {
    const L = G.LEAGUE;
    if (!L || !state.starterChosen) return;
    if (state.zone !== L.zone) { toast(`A ${L.name} fica em ${G.zoneById(L.zone).name}. Viaje pra lá antes.`, 3); return; }
    const block = G.leagueBlock(state);
    if (block) { toast(block, 3); return; }
    if (!readyForChallenge()) return;
    const stages = G.leagueStages(state);
    beginChallenge({ kind: 'league', id: 'liga', stages }, `Bem-vindo à ${L.name}! ${stages.length} lutas seguidas, sem descanso.`);
    stageIntro(stages[0]);
  }
  function readyForChallenge() {
    if (sim.gym || sim.phase !== 'walk' || sim.evoAnim) { toast('Espere a equipe terminar o que está fazendo', 2.5); return false; }
    const up = state.team.filter((c) => c.hp > 0);
    if (!up.length) { toast('A equipe precisa descansar antes'); return false; }
    if (G.getLead(state).hp <= 0) state.lead = up[0].uid;
    return true;
  }
  function beginChallenge(gy, msg) {
    sim.gym = { ...gy, stage: 0, idx: 0 };
    sim.fieldKey = null; // desafio novo: chão limpo
    if (gy.kind !== 'trainer') layout(); // líder: por turnos, a faixa precisa caber o menu de golpes
    if (state.settings.collapsed && gy.kind !== 'trainer') state.settings.collapsed = false; // treinador de rota: não abre a faixa
    toast(msg, 3.5, { kind: 'alert' });
    trainerEnters();
    startEncounter(gymStage().team[0]);
  }
  // ---------- Treinadores de rota ----------
  // No lugar de um encontro selvagem, às vezes um treinador do banco desafia (G.pickRouteTrainer). A luta é
  // como a do ginásio (time um por um, sem captura, FUGIR = desistir), com a IA simples; prêmio no fim.
  /** Sorteia um treinador pro encontro (ou força o de id, pelo console). Devolve true se começou a luta. */
  function routeTrainer(id = null, forceSet = null) {
    if (!id && (state.stats.battles < 5 || Math.random() >= G.ROUTE_TRAINER_CHANCE)) return false;
    if (!state.team.some((c) => c.hp > 0)) return false;
    const t = G.pickRouteTrainer(state, Math.random, id);
    if (!t) return false;
    if (G.getLead(state).hp <= 0) state.lead = state.team.find((c) => c.hp > 0).uid;
    const team = G.routeTrainerTeam(t);
    if (forceSet) G.applySet(team[team.length - 1], forceSet); // console: combo no último bicho
    const trick = team.some((c) => c.trainerSet); // tem combo: a IA vira a esperta
    beginChallenge({ kind: 'trainer', id: t.id, trainer: t, smart: trick, stages: [{ title: t.title, leader: t.name, team, items: t.items, strategy: [], sprite: t.sprite }] },
      `${t.title} ${t.name} quer lutar!`);
    if (trick) toast('Esse treinador parece perigoso…', 3, { kind: 'alert' });
    return true;
  }
  /** Venceu o treinador de rota: moedas, item, MT. */
  function winTrainerNow(sg) {
    const gy = sim.gym;
    const r = G.winRouteTrainer(state, gy.trainer);
    sim.gym = null;
    toast(`Você venceu ${sg.title} ${sg.leader}!`, 3, { kind: 'success', sub: `+${r.coins.toLocaleString('pt-BR')} moedas${r.first ? '' : ' (revanche)'}` });
    if (r.item) toast(`${sg.leader} te deu: ${G.SHOP[r.item].name}!`, 3);
    if (r.tm) toast(`${sg.leader} te deu a ${r.tm.toUpperCase()}: ${G.MOVES[G.TMS[r.tm].move].name}!`, 4, { kind: 'success' });
    log(`Você venceu ${sg.title} ${sg.leader}!`);
    setPhase('win');
  }
  const stageIntro = (sg) => toast(sg.intro ? `${sg.leader}: “${sg.intro}”` : `${sg.title} ${sg.leader} entra na arena!`, 3, { kind: 'alert' });
  /** Um bicho do treinador caiu: o próximo entra, o próximo treinador (Liga) ou acabou o desafio. */
  function gymAdvance() {
    const gy = sim.gym, sg = gymStage();
    if (gy.idx + 1 < sg.team.length) { setPhase('gymNext'); return; }
    if (gy.stage + 1 < gy.stages.length) { // Liga: o próximo membro
      const nx = gy.stages[gy.stage + 1];
      if (sg.win) toast(`${sg.leader}: “${sg.win}”`, 3);
      toast(`Você venceu ${sg.leader}!`, 2.5, { kind: 'success', sub: `A seguir: ${nx.title} ${nx.leader} · luta ${gy.stage + 2} de ${gy.stages.length}` });
      log(`Você venceu ${sg.leader}!`);
      gy.nextStage = true;
      setPhase('gymNext');
      return;
    }
    if (gy.kind === 'league') return winLeagueNow(sg);
    if (gy.kind === 'trainer') return winTrainerNow(sg);
    const g = G.gymById(gy.id);
    const r = G.winGym(state, gy.id);
    sim.gym = null;
    if (g.win) toast(`${g.leader}: “${g.win}”`, 3.5);
    toast(r.first ? `Você ganhou a ${g.badge}!` : `Venceu ${g.leader} de novo!`, 4, { kind: 'success' });
    toast(`${g.leader} te pagou ${r.coins.toLocaleString('pt-BR')} moedas`, 2.5);
    if (r.tm) toast(`${g.leader} te deu a ${r.tm.toUpperCase()}: ${G.MOVES[G.TMS[r.tm].move].name}!`, 4);
    if (r.opened.length) toast(`Agora dá pra viajar pra ${r.opened.map((id) => G.zoneById(id).name).join(', ')}`, 4.5);
    if (r.first) sim.badgeFx = { gym: g.id, t: 0 };
    log(`Você venceu ${g.leader}!`);
    setPhase('win');
  }
  function winLeagueNow(sg) {
    const r = G.winLeague(state);
    sim.gym = null;
    if (sg.win) toast(`${sg.leader}: “${sg.win}”`, 3.5);
    toast(r.first ? `Você é o novo Campeão da ${G.LEAGUE.name}!` : `Campeão de novo! (${r.wins}ª vez)`, 4.5, { kind: 'success', sub: 'A equipe entrou pro Hall da Fama' });
    toast(`Prêmio da ${G.LEAGUE.name}: ${r.coins.toLocaleString('pt-BR')} moedas`, 3);
    if (r.first && G.LEAGUE.win) toast(G.LEAGUE.win, 4);
    if (r.first) G.storyCalls(state).forEach((e) => toast(e.call, 4, { kind: 'alert' })); // eventos pós-Liga (ticket do Bill)
    sim.badgeFx = { gym: 'liga', t: 0 };
    log(`Você venceu ${sg.leader} e virou Campeão!`);
    setPhase('win');
  }
  /** Perdeu (todos desmaiados) ou desistiu: o desafio acaba. */
  function loseGym(forfeit = false) {
    const gy = sim.gym, sg = gymStage(), league = gy.kind === 'league';
    sim.gym = null;
    sim.queue = [];
    sim.choosing = null;
    state.stats.battles++;
    if (forfeit) {
      toast(league ? `Você saiu da ${G.LEAGUE.name}. Da próxima vez, começa de novo pela primeira luta.` : gy.kind === 'trainer' ? `Você fugiu da luta com ${sg.title} ${sg.leader}.` : `Você desistiu do desafio de ${sg.leader}. Dá pra tentar de novo quando quiser.`, 3.5);
      setPhase('win');
    } else {
      toast(league ? `Você perdeu para ${sg.leader}… a ${G.LEAGUE.name} recomeça do zero` : `Você perdeu para ${gy.kind === 'trainer' ? `${sg.title} ${sg.leader}` : sg.leader}… a equipe vai descansar`, 3.5);
      if (sg.lose) toast(`${sg.leader}: “${sg.lose}”`, 3.5);
      setPhase('rest');
    }
    sync();
  }

  // ---------- Efeito do golpe (fx/<tipo>.png) ----------
  // Eventos que mostram o efeito (no e.who deles) e os que cancelam (errou, não afeta, falhou).
  const FX_ON = new Set(['damage', 'stat', 'status', 'confused', 'trap', 'screen', 'protect', 'endure', 'critUp', 'haze', 'bellyDrum', 'painSplit', 'heal', 'seed', 'hazard', 'transform', 'destinyBondSet', 'lockOn', 'perish', 'meanLook']);
  const FX_OFF = new Set(['miss', 'immune', 'fail', 'nothing', 'cant', 'protected']);
  // Toca uma vez em cima de quem leva o golpe (ou de quem usa, num golpe em si mesmo). Ajustes >
  // "Efeitos de batalha" desliga.
  function moveFx(who, type) {
    if (state.settings.battleFx === false || !A.fx(type)) return;
    sim.moveFx = sim.moveFx.filter((f) => f.who !== who); // golpe de vários acertos: recomeça
    sim.moveFx.push({ who, type, t: 0, flip: who === 'lead' }); // no líder o golpe vem da direita
  }
  const moveFxDone = (f) => { const sh = A.fx(f.type); return !sh || f.t >= sh.frames / sh.fps; };
  function drawMoveFx() {
    for (const f of sim.moveFx) {
      const sh = A.fx(f.type);
      if (!sh || !sim.wild) continue;
      const frame = Math.min(sh.frames - 1, Math.floor(f.t * sh.fps));
      const size = 64, x = snap(posOf(f.who) - size / 2) + (f.who === 'wild' ? -lungeOffset('wild') : lungeOffset('lead'));
      A.drawSheet(ctx, sh, frame, x, FEET + 4 - size, size, size, { flip: f.flip !== sh.facesLeft });
    }
  }

  function showEvents(events) {
    let fxType = null, fxShown = false; // tipo do último golpe usado nesta ação
    for (const e of events) {
      if (fxType && !fxShown && FX_ON.has(e.kind) && e.who) { moveFx(e.who, fxType); fxShown = true; }
      else if (fxType && e.kind === 'damage') moveFx(e.who, fxType); // os outros acertos do mesmo golpe
      if (FX_OFF.has(e.kind)) fxType = null;
      // números saem do corpo do bicho e sobem (em cima da cabeça ficam as barrinhas)
      const x = posOf(e.who), y = 106, ty = 100;
      const who = nameSide(e.who);
      switch (e.kind) {
        case 'use': {
          const m = G.MOVES[e.move];
          bubble(e.who, `${m.name.toUpperCase()}!`, { accent: TYPE_B[m.type] || '#6a6f66', color: TYPE_TXT[m.type] || '#f2ecd8', life: 1.2, y: e.who === 'wild' ? 38 : 36 });
          fxType = m.type; fxShown = false;
          if (m.cat !== 'status') sim.lunge = { who: e.who, t: 0 };
          else sim.glow = { who: e.who, t: 0, color: G.TYPE_COLOR[m.type] };
          log(`${who} usou ${m.name}!`);
          break;
        }
        case 'damage': {
          const color = e.mult > 1 ? '#e0a040' : e.mult < 1 ? '#a8b0a8' : e.who === 'lead' ? '#e06a52' : '#f2ecd8';
          floater(`-${e.amount}`, x, y, color, 0.9, e.crit ? 18 : 14);
          if (e.crit) floater('CRÍTICO!', x, y - 16, '#e0a040', 1.1, 11);
          sim.hit = { who: e.who, t: 0, crit: e.crit };
          if (e.crit) log('Um golpe crítico!');
          if (e.mult >= 4) log('É extremamente efetivo!');
          else if (e.mult > 1) log('É super efetivo!');
          if (e.mult <= 0.25) log('Quase não fez efeito…');
          else if (e.mult < 1) log('Não é muito efetivo…');
          break;
        }
        case 'immune': log(`Não afeta ${who}…`); floater('NÃO AFETA', x, ty, '#a8b0a8', 1.1, 11); break;
        case 'miss': log('Mas errou!'); floater('ERROU!', posOf(e.who === 'lead' ? 'wild' : 'lead'), ty, '#a8b0a8', 1.1, 11); break;
        case 'critUp':
          if (e.failed) log(`A concentração de ${who} já está no máximo!`);
          else { floater('FOCO↑', x, ty, '#e0a040', 1.1, 11); log(`${who} está concentrado!`); statFx(e.who, true); }
          break;
        case 'item': {
          const it = G.HELD[e.item];
          const msg = {
            heal: `${who} comeu a ${it.name} e recuperou HP!`,
            cure: `${who} usou a ${it.name} e se curou!`,
            sash: `${who} aguentou firme com a ${it.name}!`,
            orb: `${who} perdeu um pouco de HP pela ${it.name}.`,
            pinch: `${who} comeu a ${it.name} no aperto!`,
            leftovers: `${who} recuperou um pouco de HP com as ${it.name}.`,
          }[e.what];
          if (e.what === 'heal' || e.what === 'leftovers') floater(`+${e.amount}`, x, y, '#8ac25a');
          else if (e.what === 'orb') floater(`-${e.amount}`, x, y, '#e06a52');
          else floater(it.name.toUpperCase(), x, ty, '#ead9b0', 1.2, 11);
          log(msg);
          break;
        }
        case 'stat': {
          const up = e.stages > 0;
          if (e.failed) { log(`${G.STAT_LABEL[e.stat]} de ${who} não vai mais ${up ? 'subir' : 'cair'}!`); break; }
          statFx(e.who, up);
          floater(`${(STAT_SHORT[e.stat] || e.stat).toUpperCase()}${up ? '↑' : '↓'}${Math.abs(e.stages) > 1 ? (up ? '↑' : '↓') : ''}`, x, ty, up ? '#8ac25a' : '#e06a52', 1.1, 11);
          log(`${G.STAT_LABEL[e.stat]} de ${who} ${up ? 'subiu' : 'caiu'}${Math.abs(e.stages) > 1 ? ' muito' : ''}!`);
          break;
        }
        case 'status': {
          const st = G.STATUS[e.status];
          floater(st.short.toUpperCase(), x, ty, st.color, 1.1, 11);
          log(e.rest ? `${who} dormiu e recuperou a saúde!` : e.bad ? `${who} ficou gravemente envenenado!` : `${who} ficou ${st.label.toLowerCase()}!`);
          break;
        }
        case 'fail': floater('FALHOU', posOf(e.who), ty, '#a8b0a8', 1.1, 11); log('Mas falhou!'); break;
        case 'charge': // golpe com charge: turno de preparo (brilho amarelo em volta)
          floater('CARREGANDO', x, ty, '#f8d040', 1.1, 11);
          bubble(e.who, G.MOVES[e.move].name.toUpperCase(), { accent: '#e0a040', color: '#f8d040', life: 1.1 });
          sim.glow = { who: e.who, t: 0, color: '#f8d040' };
          log(`${who} ${e.text || 'está concentrando energia'}!`);
          break;
        case 'cant':
          if (e.why === 'recarga') {
            floater('RECARGA', x, ty, '#a8b0a8', 1.1, 11);
            bubble(e.who, 'RECARREGANDO…', { accent: '#6a6f66', color: '#c8ccc4', life: 1.1 });
            log(`${who} precisa recarregar!`);
            break;
          }
          if (e.why === 'recuo') { floater('RECUOU', x, ty, '#a8b0a8', 1.1, 11); log(`${who} recuou e não conseguiu agir!`); break; }
          if (e.why === 'congelado') { floater('CON', x, ty, G.STATUS.congelado.color, 1.1, 11); sim.glow = { who: e.who, t: 0, color: '#67e8f9' }; log(`${who} está congelado!`); break; }
          floater(e.why === 'sono' ? 'ZZZ' : 'PAR', x, ty, G.STATUS[e.why].color, 1.1, 11);
          log(e.why === 'sono' ? `${who} está dormindo.` : `${who} está paralisado e não consegue se mexer!`);
          break;
        case 'thaw': floater('DESCONGELOU', x, ty, '#67e8f9', 1.1, 11); log(`${who} descongelou!`); break;
        case 'confused': floater('CONFUSO', x, ty, '#d8a0e8', 1.1, 11); sim.glow = { who: e.who, t: 0, color: '#d8a0e8' }; log(`${who} ficou confuso!`); break;
        case 'confusedTurn': floater('???', x, ty, '#d8a0e8', 0.9, 11); log(`${who} está confuso…`); break;
        case 'unconfused': log(`${who} não está mais confuso!`); break;
        case 'hurtSelf': floater(`-${e.amount}`, x, y, '#d8a0e8'); sim.hit = { who: e.who, t: 0 }; log(`${who} se machucou na confusão!`); break;
        case 'trap': floater('PRESO', x, ty, '#e0a040', 1.1, 11); log(`${who} ficou preso pelo ${G.MOVES[e.move].name}!`); break;
        case 'trapDamage': floater(`-${e.amount}`, x, y, '#e0a040'); log(`${who} sofre com o ${e.name}!`); break;
        case 'trapEnd': log(`${who} se soltou do ${e.name}!`); break;
        case 'spin': log(e.hazards ? `${who} girou e varreu as armadilhas do chão!` : `${who} se livrou do que o prendia!`); break;
        case 'hazard': {
          const rocks = e.hazard === 'rocks', tox = e.hazard === 'toxic', web = e.hazard === 'web';
          const where = e.who === 'lead' ? 'em volta da sua equipe' : sim.gym ? `em volta da equipe de ${gymStage().leader}` : `em volta de ${who}`;
          floater(rocks ? 'PEDRAS' : web ? 'TEIA' : `${tox ? 'VENENO' : 'ESPINHOS'} ${'▲'.repeat(e.layers)}`, x, ty, rocks ? '#d8c060' : tox ? '#c080e0' : web ? '#e8e4d8' : '#c8ccc4', 1.2, 11);
          log(rocks ? `Pedras pontudas flutuam ${where}!` : web ? `Uma teia grudenta se esticou ${where}!` : tox ? `Espinhos venenosos se espalharam ${where}!` : `Espinhos se espalharam ${where}!`);
          break;
        }
        case 'hazardDamage': {
          floater(`-${e.amount}`, x, y, e.hazard === 'rocks' ? '#d8c060' : '#c8ccc4');
          sim.hit = { who: e.who, t: 0 };
          log(e.hazard === 'rocks' ? `Pedras pontudas cravaram em ${who}!` : `${who} se machucou nos espinhos!`);
          break;
        }
        case 'ability': { // habilidade agiu: o nome sobe em cima do bicho
          const ab = G.abilityInfo(e.ability), nm = ab ? ab.name : e.ability;
          floater(nm.toUpperCase(), x, ty - 14, '#e8d8a0', 1.3, 10);
          const msg = {
            intimidate: `${nm} de ${who} assustou o oponente!`,
            trace: `${who} copiou ${G.abilityInfo(e.copied)?.name || e.copied} com ${nm}!`,
            volt_absorb: `${who} absorveu a eletricidade!`,
            water_absorb: `${who} absorveu a água!`,
            flash_fire: `${who} absorveu o fogo e ficou mais forte!`,
            liquid_ooze: `${who} soltou um líquido tóxico!`,
            damp: `${nm} de ${who} impediu a explosão!`,
            synchronize: `${who} passou o status de volta!`,
          }[e.ability];
          log(e.blocked ? `${nm} de ${who} impediu a queda de ${G.STAT_LABEL[e.blocked]}!` : msg || `${nm} de ${who}!`);
          break;
        }
        case 'weather': {
          const W = G.WEATHER[e.weather];
          floater(W.name.toUpperCase(), (posOf('lead') + posOf('wild')) / 2, ty - 20, WEATHER_COLOR[e.weather], 1.6, 11);
          log(W.start);
          break;
        }
        case 'weatherEnd': log(G.WEATHER[e.weather].end); break;
        case 'weatherDamage':
          floater(`-${e.amount}`, x, y, WEATHER_COLOR[e.weather]);
          sim.hit = { who: e.who, t: 0 };
          log(`${who} é atingido ${e.weather === 'areia' ? 'pela areia' : 'pelo granizo'}!`);
          break;
        case 'cured': floater('CUROU', x, ty, '#8ac25a', 1.1, 11); log(`${who} se curou!`); break;
        case 'destinyBondSet': floater('LAÇO', x, ty, '#a070c0', 1.2, 11); sim.glow = { who: e.who, t: 0, color: '#a070c0' }; log(`${who} quer levar o oponente junto!`); break;
        case 'destinyBond': floater('LEVOU JUNTO!', posOf(e.by), ty, '#a070c0', 1.4, 12); log(`${who} levou ${nameSide(e.by)} junto!`); break;
        case 'counter': floater('DEVOLVEU!', x, ty, '#e0a040', 1.2, 11); log(`${who} devolveu o golpe em dobro!`); break;
        case 'lockOn': floater('MIRA', x, ty, '#e06a52', 1.2, 11); sim.glow = { who: e.who, t: 0, color: '#e06a52' }; log(`${who} mirou no oponente!`); break;
        case 'perish': floater('CANTO DA MORTE', x, ty, '#c8ccc4', 1.4, 11); log('Os dois vão desmaiar em 3 turnos!'); break;
        case 'perishCount': floater(`${e.n}`, x, ty, e.n ? '#c8ccc4' : '#e06a52', 1, 16); log(e.n ? `Contagem de ${who}: ${e.n}` : `A contagem de ${who} chegou a 0!`); break;
        case 'meanLook': floater('PRESO', x, ty, '#a070c0', 1.2, 11); log(`${who} não pode mais fugir!`); break;
        case 'trainerItem': {
          const it = G.SHOP[e.item];
          const by = sim.gym ? gymStage().leader : 'O treinador';
          if (e.amount > 0) floater(`+${e.amount}`, x, y, '#8ac25a');
          floater(it.name.toUpperCase(), x, ty, '#ead9b0', 1.2, 11);
          bubble(e.who, it.name.toUpperCase(), { accent: '#8ac25a', color: '#c8e8a8', life: 1.2 });
          sim.glow = { who: e.who, t: 0, color: '#8ac25a' };
          log(`${by} usou ${it.name} em ${G.SPECIES[sim.wild.species].name}!${e.cured ? ' O status foi curado.' : ''}`);
          break;
        }
        case 'webbed': log(`${who} ficou preso na teia grudenta!`); break;
        case 'hazardClear': floater('RECOLHEU', x, ty, '#c080e0', 1.1, 11); log(`${who} recolheu os espinhos venenosos!`); break;
        case 'transform': {
          floater('TRANSFORM', x, ty, '#d8a0e8', 1.2, 11);
          sim.glow = { who: e.who, t: 0, color: '#d8a0e8' };
          sim.tfFx = { who: e.who, t: 0 };
          log(`${who} se transformou em ${G.SPECIES[e.into].name}!`);
          break;
        }
        case 'screen': {
          const nm = e.screen === 'reflect' ? 'Reflect' : 'Light Screen';
          floater(nm.toUpperCase(), x, ty, '#f8e080', 1.1, 11); sim.glow = { who: e.who, t: 0, color: '#f8e080' };
          log(`${nm} deixou ${who} mais resistente a golpes ${e.screen === 'reflect' ? 'físicos' : 'mágicos'}!`);
          break;
        }
        case 'screenEnd': log(`O ${e.screen === 'reflect' ? 'Reflect' : 'Light Screen'} de ${who} acabou!`); break;
        case 'haze': floater('NÉVOA', x, ty, '#c8ccc4', 1.1, 11); log('Todas as mudanças de atributos foram desfeitas!'); break;
        case 'bellyDrum': floater(`-${e.amount}`, x, y, '#e06a52'); floater('ATQ MÁX', x, ty, '#8ac25a', 1.1, 11); statFx(e.who, true); log(`${who} gastou HP e maximizou o Ataque!`); break;
        case 'painSplit': floater('DIVIDIU', x, ty, '#c8ccc4', 1.1, 11); log('Os dois dividiram a dor!'); break;
        case 'metronome': log(`O dedo balançou… saiu ${G.MOVES[e.move].name}!`); break;
        case 'nothing': floater('…', x, ty, '#a8b0a8', 1.1, 11); log('Mas nada aconteceu!'); break;
        case 'endure': floater('AGUENTAR', x, ty, '#e0a040', 1.1, 11); sim.glow = { who: e.who, t: 0, color: '#e0a040' }; log(`${who} se preparou pra aguentar!`); break;
        case 'endured': floater('AGUENTOU', x, ty, '#e0a040', 1.1, 11); log(`${who} aguentou o golpe!`); break;
        case 'protect': floater('PROTEGER', x, ty, '#8ab8e8', 1.1, 11); sim.glow = { who: e.who, t: 0, color: '#7dd3fc' }; log(`${who} se protegeu!`); break;
        case 'protected': floater('BLOQUEOU', x, ty, '#8ab8e8', 1.1, 11); log(`${who} se protegeu do ataque!`); break;
        case 'wake': log(`${who} acordou!`); break;
        case 'heal': floater(`+${e.amount}`, x, y, '#8ac25a'); log(e.drain ? `${who} sugou energia!` : `${who} recuperou HP!`); break;
        case 'recoil': floater(`-${e.amount}`, x, y, '#e06a52'); log(`${who} sofreu o impacto do golpe!`); break;
        case 'seed': floater('SEMENTE', x, ty, '#8ac25a', 1.1, 11); log(`Uma semente foi plantada em ${who}!`); break;
        case 'seedDrain': {
          floater(`-${e.amount}`, x, y, '#8ac25a');
          if (e.healed > 0) floater(`+${e.healed}`, posOf(e.by), y, '#8ac25a');
          log(`A semente sugou a energia de ${who}!`);
          break;
        }
        case 'residual': {
          floater(`-${e.amount}`, x, y, G.STATUS[e.status].color);
          log(`${who} sofre com ${e.status === 'queimadura' ? 'a queimadura' : 'o veneno'}!`);
          break;
        }
        case 'faint': log(`${who} desmaiou!`); break;
      }
    }
  }

  /** Executa a próxima ação da fila. Devolve o tempo até a próxima. */
  function nextAction() {
    if (!sim.queue.length) {
      if (needsChoice()) { sim.round = (sim.round || 0) + 1; openChoice('moves'); return 0.1; }
      startRound();
    }
    const act = sim.queue.shift();
    let events;
    if (act.end) {
      events = [...G.weatherTick(sim.field, [sim.bl, sim.bw]), ...G.endOfTurn(sim.bl, sim.bw), ...G.endOfTurn(sim.bw, sim.bl)];
      if (!events.length) return 0.15;
    } else {
      const [att, def] = act.who === 'lead' ? [sim.bl, sim.bw] : [sim.bw, sim.bl];
      if (att.c.hp <= 0 || def.c.hp <= 0) return 0;
      if (act.item) { // remédio do treinador: sai da mochila dele
        const i = (sim.trainerItems || []).indexOf(act.item);
        if (i < 0) return 0;
        sim.trainerItems.splice(i, 1);
        events = G.trainerUseItem(att, act.item);
      } else events = G.useMove(att, def, act.move);
    }
    showEvents(events);
    const lead = G.getLead(state);
    if (lead.hp <= 0) faint();
    else if (sim.wild.hp <= 0) win();
    return 0.95;
  }

  function win() {
    const lead = G.getLead(state);
    const res = G.rewardWin(state, sim.wild, Math.random, { manual: turnBased(), deferEvolve: true, trainer: !!sim.gym }); // por turnos: XP padrão
    queuePendingEvolutions(); // evolui depois da luta, com a animação (o bicho só muda nela)
    sim.lastReward = res;
    sim.xpGain = res.xp;
    sim.xpGainT = 3; // "+XP" ao lado da barra de EXP
    bubble('lead', `+${res.xp.toLocaleString('pt-BR')} EXP`, { accent: '#e0a040', color: '#e0a040', life: 2, y: 34 });
    const td = G.today(state);
    td.xp += res.xp;
    if (res.tm) td.items++;
    if (res.drop) td.items++;
    if (res.tm) toast(`Achou a ${res.tm.toUpperCase()}: ${G.MOVES[G.TMS[res.tm].move].name}! (exclusiva)`, 4.5);
    if (res.drop) toast(`O ${G.SPECIES[sim.wild.species].name} deixou cair: ${G.SHOP[res.drop].name}!`, 3);
    handleXpEvents(res.events, lead);
    for (const p of G.pickupFinds(state)) toast(`${name(p.c)} achou ${(G.SHOP[p.item] || G.HELD[p.item]).name} (Pickup)!`, 3); // Pickup
    sim.defeated = true; // já ganhou XP; daqui pra frente é só a captura
    sim.catchTries = 0;
    log(`${name(sim.wild)} foi derrotado!`);
    if (sim.gym) gymAdvance(); // bicho de líder: não tem captura
    else afterDefeat();
    save();
    sync();
  }

  // ---------- Captura depois de derrotar ----------
  // Derrotado, o selvagem fica caído uns segundos. Conforme o modo: lança sozinho, pergunta
  // ("Capturar?") ou espera um clique (manual). Se escapar da cápsula: tenta de novo (auto),
  // pergunta "Tentar outra?" ou deixa ir. Depois de escapar ele ainda pode fugir.
  const AUTO_TRIES = 3;
  const PROMPT_S = 10; // sem resposta, deixa ir
  const PROMPT_LEGEND_S = 30; // lendário: mais tempo pra responder
  const DOWN_S = 3;    // janela do modo manual pra clicar no caído

  function afterDefeat() {
    const w = sim.wild;
    const mode = state.settings.catchMode;
    if ((mode === 'all' || mode === 'new') && G.wantsCatch(state, w)) {
      if (pickCapsule(w)) return autoThrow();
      toast('Sem cápsulas pra capturar!');
      return setPhase('win');
    }
    if (mode === 'ask' || w.legendary) return openPrompt('catch'); // lendário: pergunta até no manual (não passa batido)
    setPhase('down'); // manual: clique no caído pra lançar
  }

  function autoThrow() {
    const item = pickCapsule(sim.wild);
    if (!item) { toast('Acabaram as cápsulas!'); setPhase('win'); return; }
    sim.catchTries++;
    throwCapsule(item);
  }

  function openPrompt(kind) {
    sim.prompt = kind;
    if (state.settings.collapsed) state.settings.collapsed = false; // recolhida: abre pra perguntar
    setPhase('prompt');
    sync();
  }

  function answerCatch(yes) {
    if (!sim.wild || sim.phase !== 'prompt') return;
    sim.prompt = null;
    if (!yes) { log(`Você deixou ${name(sim.wild)} ir.`); setPhase('win'); sync(); return; }
    if (!pickCapsule(sim.wild)) { toast('Sem cápsulas! Compre no painel.'); setPhase('win'); sync(); return; }
    autoThrow();
  }

  /** Evoluções por nível adiadas (state.pendingEvo) entram na fila da animação; o bicho muda só nela. */
  function queuePendingEvolutions() {
    for (const p of state.pendingEvo || []) {
      if (sim.evoQueue.some((q) => q.uid === p.uid) || (sim.evoAnim && sim.evoAnim.uid === p.uid)) continue;
      const c = [...state.team, ...state.box].find((x) => x.uid === p.uid);
      if (c) sim.evoQueue.push({ uid: p.uid, from: p.from, to: p.to, shiny: c.shiny, apply: true });
    }
  }

  function handleXpEvents(events, c) {
    for (const e of events) {
      if (e.type === 'levelup') toast(`${G.SPECIES[c.species].name} subiu pro nível ${e.level}!`);
      if (e.type === 'learn') {
        toast(e.replaced
          ? `${G.SPECIES[c.species].name} esqueceu ${G.MOVES[e.replaced].name} e aprendeu ${G.MOVES[e.move].name}!`
          : `${G.SPECIES[c.species].name} aprendeu ${G.MOVES[e.move].name}!`, 3.5);
      }
      if (e.type === 'learnLater') toast(`${G.SPECIES[c.species].name} pode aprender ${G.MOVES[e.move].name}! Troque no painel.`, 3.5);
      if (e.type === 'evolve') {
        // anima na faixa, no lugar do líder (o "evoluiu" sai no fim), esteja na equipe ou no Baú.
        // Transformação temporária (mega, na luta) não para a luta: só avisa.
        if (e.temporary) toast(`${G.SPECIES[e.from].name} se transformou em ${G.SPECIES[e.to].name}!`, 3, { kind: 'success' });
        else sim.evoQueue.push({ uid: c.uid, from: e.from, to: e.to, shiny: c.shiny });
      }
    }
  }

  function faint(gaveUp = false) {
    if (sim.gym) { // ginásio: o próximo de pé entra (por turnos, você escolhe); ninguém de pé = derrota
      const mates = aliveMates();
      if (gaveUp || !mates.length) { loseGym(gaveUp); return; }
      if (!turnBased()) {
        log(`${name(G.getLead(state))} desmaiou!`);
        switchIn(mates[0], true);
        sync();
        return;
      }
    }
    if (!gaveUp && turnBased() && aliveMates().length) { // por turnos: escolhe quem entra
      sim.queue = [];
      log(`${name(G.getLead(state))} desmaiou! Quem vai agora?`);
      openChoice('faint');
      return;
    }
    toast(`${name(G.getLead(state))} desmaiou… descansando`);
    sim.queue = [];
    state.stats.battles++;
    setPhase('rest');
    sync();
  }

  /**
   * Cápsula a lançar: a principal (seletor no card da direita). Acabou? Usa outra, da mais barata pra
   * mais cara, sem nunca gastar a Mestra sozinho.
   */
  function pickCapsule() {
    const bought = G.autoBuyCapsules(state);
    if (bought) toast(`Comprou ${bought} cápsulas sozinho`);
    const main = state.settings.ball;
    if ((state.items[main] || 0) > 0) return main;
    const other = G.BALLS.filter((id) => !G.SHOP[id].master && (state.items[id] || 0) > 0)
      .sort((a, b) => G.SHOP[a].price - G.SHOP[b].price)[0] || null;
    if (other && sim.ballWarned !== main) { sim.ballWarned = main; toast(`Acabou a ${G.SHOP[main].name}; usando ${G.SHOP[other].name}`); }
    return other;
  }

  function throwCapsule(item) {
    sim.choosing = null; // por turnos: a cápsula gasta a vez
    state.items[item]--;
    const sure = sim.wild.forceCatch || state.settings.debugCatch; // console: spawn / catch on
    sim.capsule = { item, success: sure || Math.random() < G.catchChance(sim.wild, item, { fightSeconds: sim.fightT, zone: state.zone, caught: !!state.dex.caught[sim.wild.species], leadLevel: (G.getLead(state) || {}).level }) };
    setPhase('throw');
    sync();
  }

  function finishCapture() {
    const w = sim.wild;
    if (sim.capsule.success) {
      if (!sim.defeated) { // capturou no meio da luta (clique): ainda não tinha ganhado a XP
        const res = G.rewardWin(state, w, Math.random, { manual: turnBased(), deferEvolve: true });
        queuePendingEvolutions();
        sim.lastReward = res;
        handleXpEvents(res.events, G.getLead(state));
        if (res.tm) toast(`Achou a ${res.tm.toUpperCase()}: ${G.MOVES[G.TMS[res.tm].move].name}! (exclusiva)`, 4.5);
        if (res.drop) toast(`Encontrou: ${G.SHOP[res.drop].name}!`, 3);
      }
      if (G.SHOP[sim.capsule.item] && G.SHOP[sim.capsule.item].heal) { w.hp = G.maxHp(w); w.status = null; } // Cápsula Cura
      G.addCaught(state, w);
      G.today(state).caught++;
      if (!sim.defeated && sim.lastReward) G.today(state).xp += sim.lastReward.xp;
      bubble('cap', 'PEGOU!', { accent: '#e0a040', color: '#e0a040', life: 2 });
      const r = sim.lastReward;
      const sub = [r ? `+${r.xp} EXP` : '', r ? `+${r.coins} moedas` : '', state.box.includes(w) ? 'foi pra caixa' : 'registrado na Dex'].filter(Boolean).join(' · ');
      toast(`Oba! ${G.SPECIES[w.species].name.toUpperCase()}${w.shiny ? ' ✦' : ''} foi capturado!`, 4.5, { sub, kind: 'success' });
      if (w.held) toast(`${G.SPECIES[w.species].name} estava segurando ${G.HELD[w.held].name}!`, 3);
      setPhase('caught');
    } else if (sim.defeated) {
      log(`${name(w)} escapou da cápsula!`);
      bubble('cap', 'ESCAPOU!', { accent: '#c0402e', color: '#e06a52', life: 1.3 });
      // depois de escapar, às vezes foge de vez
      if (Math.random() < (G.SPECIES[w.species].legendary ? 0.25 : 0.1)) {
        log(`${name(w)} fugiu!`);
        bubble('wild', 'FUGIU!', { accent: '#6a6f66', color: '#a8b0a8', life: 1.4, y: 92 });
        sim.fled = true; // sai correndo pra direita
        setPhase('win');
      } else {
        const mode = state.settings.catchMode;
        const auto = mode === 'all' || mode === 'new';
        if (auto && (w.legendary || sim.catchTries < AUTO_TRIES) && pickCapsule(w)) setPhase('retry'); // lendário: tenta enquanto tiver cápsula
        else if (auto) { toast(`${name(w)} escapou, desisti depois de ${sim.catchTries} tentativa(s)`, 3); setPhase('win'); }
        else openPrompt('retry');
      }
    } else {
      bubble('cap', 'ESCAPOU!', { accent: '#c0402e', color: '#e06a52', life: 1.3 });
      log(`${name(w)} escapou da cápsula!`);
      // jogar a cápsula gastou o turno do líder: só o selvagem age nesta rodada
      sim.queue = [{ who: 'wild', move: G.chooseMove(sim.bw, sim.bl) }, { end: true }];
      sim.turnT = 0.4;
      setPhase('fight');
    }
    save();
    sync();
  }

  // ---------- Atualização ----------
  function update(dt) {
    // mensagens
    if (!sim.toast && sim.toasts.length) sim.toast = { ...sim.toasts.shift(), t: 0 };
    if (sim.toast && (sim.toast.t += dt) > sim.toast.seconds) sim.toast = null;
    sim.floaters = sim.floaters.filter((f) => (f.t += dt) < f.life);
    for (const [who, b] of Object.entries(sim.bubbles)) if ((b.t += dt) > b.life) delete sim.bubbles[who];
    if (sim.lunge && (sim.lunge.t += dt) > 0.25) sim.lunge = null;
    if (sim.glow && (sim.glow.t += dt) > 0.5) sim.glow = null;
    if (sim.tfFx && (sim.tfFx.t += dt) > 0.6) sim.tfFx = null;
    if (sim.trainerFx) sim.trainerFx.t += dt;
    if (sim.hit && (sim.hit.t += dt) > 0.3) sim.hit = null;
    if (sim.moveFx.length) sim.moveFx = sim.moveFx.filter((f) => !moveFxDone(f) && (f.t += dt, true));
    for (const who of Object.keys(sim.statFx)) if ((sim.statFx[who].t += dt) > STAT_FX_S) delete sim.statFx[who];
    sim.flash = Math.max(0, sim.flash - dt * 0.8);
    sim.alertT = Math.max(0, sim.alertT - dt);
    sim.xpGainT = Math.max(0, sim.xpGainT - dt);
    if (sim.badgeFx && (sim.badgeFx.t += dt) >= BADGE_S) sim.badgeFx = null;
    if (sim.phase !== 'rest') sim.anim += dt;
    if (sim.areaBanner && (sim.areaBanner.t += dt) > 3) sim.areaBanner = null; // plaquinha do lugar

    const lead = G.getLead(state);
    if (!lead) return;
    const max = G.maxHp(lead);
    sim.t += dt;
    G.today(state).active += dt;

    // creche e ovos andam com o tempo de jogo
    for (const e of G.tickBreeding(state, dt)) {
      if (e.type === 'egg') toast('A creche achou um ovo! 🥚', 3.5);
      if (e.type === 'hatch') { // animação no lugar do ovo; o aviso sai quando ele estoura
        const hf = { t: 0, c: e.creature, told: false };
        if (state.settings.collapsed) { hatchToast(e.creature); hf.told = true; }
        if (sim.hatchFx) (sim.hatchQueue = sim.hatchQueue || []).push(hf); // um de cada vez
        else sim.hatchFx = hf;
      }
      save();
      sync();
    }

    if (sim.hatchFx) {
      const hf = sim.hatchFx;
      hf.t += dt * 1000;
      if (!hf.told && hf.t >= HATCH.pop) { hf.told = true; hatchToast(hf.c); sim.flash = 0.6; }
      if (hf.t >= HATCH.total) sim.hatchFx = (sim.hatchQueue || []).shift() || null;
    }

    // evolução: começa quando não tem luta acontecendo e segura o resto do jogo até acabar
    if (!sim.evoAnim && sim.evoQueue.length && sim.phase === 'walk') {
      const q = sim.evoQueue.shift();
      const who = [...state.team, ...state.box].find((x) => x.uid === q.uid);
      if (who && (!q.apply || who.species === q.from)) {
        sim.evoAnim = { ...q, t: 0 };
        toast(`O quê? ${G.SPECIES[q.from].name} está evoluindo!`, 3);
      }
    }
    if (sim.evoAnim) {
      const a = sim.evoAnim;
      a.t += dt;
      if (a.t >= EVO_S && !a.done) { // fim da animação: parabéns e o bicho novo fica um pouco à mostra
        a.done = true;
        // evolução adiada (subiu de nível na luta): é aqui que o bicho muda de verdade
        const evs = a.apply ? G.applyPendingEvolution(state, a.uid) : [];
        const c = [...state.team, ...state.box].find((x) => x.uid === a.uid);
        toast(`Parabéns! ${G.SPECIES[a.from].name} evoluiu para ${G.SPECIES[a.to].name}!`, 4, { kind: 'success' });
        if (evs && c) handleXpEvents(evs.filter((e) => e.type !== 'evolve'), c); // golpes novos da forma nova
        save(); sync();
      }
      if (a.t >= EVO_S + EVO_HOLD) { sim.evoAnim = null; sync(); }
      return;
    }

    switch (sim.phase) {
      case 'walk':
        updateZoneWeather(dt);
        sim.walkT += dt;
        lead.steps = (lead.steps || 0) + dt * 2; // ~2 passos por segundo andando
        sim.scroll += dt * 32; // 4 px a cada quadro de 8 fps, como no design
        for (const c of state.team) c.hp = Math.min(G.maxHp(c), c.hp + G.maxHp(c) * 0.15 * dt); // cura entre batalhas (a equipe toda)
        if ((sim.ppT += dt) > 2.5) { // PP volta aos poucos andando
          sim.ppT = 0;
          state.team.forEach((c) => G.restorePp(c, 1));
        }
        checkEvents(); // chegou numa poça (ou outro evento do caminho)?
        if (sim.phase === 'walk' && sim.t >= 1.2 && checkStory()) break; // evento de história do lugar (shared/story.js)
        if (sim.phase === 'walk' && sim.t >= sim.encounterAt) {
          const lg = G.legendaryAt(state, state.zone);
          // lendário com chase (Mew): aparece e some no mato antes da luta; sem selvagens no lugar, é só ele
          if (lg && lg.chase && (!G.hasWild(state.zone) || Math.random() < lg.chance)) startChase(lg);
          else if (G.hasWild(state.zone) && !routeTrainer()) startEncounter(); // cidade: sem selvagens
        }
        break;

      case 'event':
        updateEvent(dt);
        break;

      case 'fly':
        updateFly(dt);
        break;

      case 'appear': {
        const kk = Math.min(1, sim.t / 0.8);
        const from = sim.appearFrom ?? enterX;
        sim.wildX = from + (wildTargetX - from) * (1 - Math.pow(1 - kk, 3));
        if (kk >= 1) {
          sim.bl = G.battler(lead, 'lead', sim.field);
          sim.bw = G.battler(sim.wild, 'wild', sim.field);
          sim.queue = [];
          sim.turnT = 0.4;
          setPhase('fight');
          if (enterField(sim.bw)) { sim.turnT = 0.9; win(); } // o próximo do treinador caiu nas armadilhas
          else {
            // habilidades de entrada: o líder só na luta nova (no desafio, quem entra é o do treinador)
            const fresh = !sim.gym || sim.gym.idx === 0;
            const ev = [...(fresh ? G.entryAbilities(sim.bl, sim.bw) : []), ...G.entryAbilities(sim.bw, sim.bl)];
            if (ev.length) { showEvents(ev); sim.turnT = 1.1; }
          }
        }
        break;
      }

      case 'fight':
        sim.fightT = (sim.fightT || 0) + dt;
        if (sim.choosing) break; // por turnos: esperando você escolher
        sim.turnT -= dt;
        if (sim.turnT <= 0) {
          sim.turnT = nextAction();
          if (sim.phase === 'fight') sync();
        }
        break;

      case 'throw':
        if (sim.t >= 0.55) setPhase('shake');
        break;

      case 'shake': // "·", "· ·", "· · ·" em cima da cápsula
        sim.bubbles.cap = { text: ['·', '· ·', '· · ·'][Math.min(2, Math.floor(sim.t / 0.5))], accent: '#e0a040', color: '#f2ecd8', life: 9, t: 0 };
        if (sim.t >= 1.5) finishCapture();
        break;

      case 'win':
        if (sim.fled) sim.wildX += dt * 128; // foge correndo pra direita
        else sim.wildAlpha = Math.max(0, 1 - sim.t / 0.8);
        if (sim.t >= (sim.fled ? 1.4 : 1)) endBattle();
        break;

      case 'caught':
        if (sim.t >= 1.6) endBattle();
        break;

      case 'gymNext': { // o líder recolhe o caído e manda o próximo (na Liga, às vezes o próximo treinador)
        sim.wildAlpha = Math.max(0, 1 - sim.t / 0.6);
        const gy = sim.gym;
        if (sim.t >= (gy && gy.nextStage ? 2.6 : 1.2)) {
          if (!gy) { endBattle(); break; }
          // o status da equipe continua até o fim do desafio (como no jogo original); endBattle limpa
          if (gy.nextStage) { gy.nextStage = false; gy.stage++; gy.idx = 0; stageIntro(gymStage()); trainerEnters(); save(); } else gy.idx++;
          startEncounter(gymStage().team[gy.idx]);
        }
        break;
      }

      case 'prompt':
        if (sim.t >= (sim.wild && sim.wild.legendary ? PROMPT_LEGEND_S : PROMPT_S)) { sim.prompt = null; log(`${name(sim.wild)} foi embora.`); setPhase('win'); sync(); }
        break;

      case 'down':
        if (sim.t >= DOWN_S) setPhase('win');
        break;

      case 'retry': // pausa curtinha antes de lançar de novo
        if (sim.t >= 0.8) autoThrow();
        break;

      case 'rest':
        sim.wildAlpha = Math.max(0, 1 - sim.t / 0.8);
        lead.hp = Math.max(lead.hp, Math.round(max * Math.min(1, sim.t / 8)));
        if (sim.t >= 8) {
          lead.hp = max;
          G.restorePp(lead);
          endBattle();
          sync();
        }
        break;
    }
  }

  // ---------- Desenho da cena (canvas) ----------
  // A ficha, os cards, os balões e a pergunta são HTML (strip-ui.js). O canvas desenha, dentro do
  // campo, os arbustos e o chão rolando, a fila de bichos, o selvagem, a cápsula, as faíscas e os
  // números de dano. Coordenadas em px do campo (x=0 no início do campo, y em px do design).

  /** Texto do canvas no estilo do design: Silkscreen com contorno de 2 px nas 4 direções. */
  function text(str, x, y, { size = 14, color = '#f2ecd8', align = 'center', font = 'Silkscreen' } = {}) {
    ctx.font = `${size}px ${font}, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    x = Math.round(x); y = Math.round(y);
    unflip(x, () => {
      ctx.fillStyle = '#0a0c0e';
      const o = size <= 10 ? 1 : 2; // texto pequeno: contorno de 1 px (2 px borra)
      for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o], [o, o]]) ctx.fillText(str, x + dx, y + dy);
      ctx.fillStyle = color;
      ctx.fillText(str, x, y);
    });
  }
  /** Com a cena espelhada, desvira o texto em volta de x (senão as letras saem ao contrário). */
  function unflip(x, fn) {
    if (!mirrorText) return fn();
    ctx.save();
    ctx.translate(x, 0); ctx.scale(-1, 1); ctx.translate(-x, 0);
    fn();
    ctx.restore();
  }

  function measure(str, size = 14) {
    ctx.font = `${size}px Silkscreen, monospace`;
    return ctx.measureText(str).width;
  }

  /**
   * Criatura (PNG customizado animado ou pixel art): recortada, em escala inteira, centralizada na
   * caixa de 64 px que começa em x, com os pés em FEET (+dy do pulinho) e sombra no chão.
   * Devolve { w, h } em px do design.
   */
  function sprite(id, shiny, x, { flip = false, alpha = 1, dy = 0, t = sim.anim, filter = null, fx = null, air = 0, shadow = true } = {}) {
    const sheet = A.creature(id, shiny);
    const box = sheetBox(sheet), s = spriteScale(sheet);
    const dw = box.w * s, dh = box.h * s, cx = x + BOX / 2;
    // no ar (voo): a sombra fica no chão e encolhe com a altura
    if (shadow && air < 150) footShadow(cx, FEET, dw * Math.max(0.3, 1 - air / 150), alpha * Math.max(0.2, 1 - air / 150));
    const px = snap(cx - dw / 2), py = snap(FEET + dy - air - dh);
    const sx = A.frameAt(sheet, t) * sheet.fw + box.x;
    ctx.save();
    if (filter) ctx.filter = filter;
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    if (sheet.facesLeft) flip = !flip; // PNG de criatura olha pra esquerda por padrão ("facing": "right" no sprites.json)
    const img = fx ? statTint(sheet.src, sx, box, dw, dh, fx) : null; // efeito de atributo (vermelho/azul)
    if (flip) {
      ctx.translate(px + dw, py); ctx.scale(-1, 1);
      if (img) ctx.drawImage(img, 0, 0, dw, dh); else ctx.drawImage(sheet.src, sx, box.y, box.w, box.h, 0, 0, dw, dh);
    } else if (img) ctx.drawImage(img, px, py, dw, dh);
    else ctx.drawImage(sheet.src, sx, box.y, box.w, box.h, px, py, dw, dh);
    ctx.restore();
    return { w: dw, h: dh };
  }

  /**
   * Sprite pintado de uma cor só (vermelho subindo / azul descendo) com faixas de 1 pixel de arte
   * rolando por cima, só onde o bicho tem pixel. Feito numa tela de rascunho do tamanho do sprite.
   */
  const fxCanvas = document.createElement('canvas');
  function statTint(src, sx, box, dw, dh, fx) {
    const c = fxCanvas;
    if (c.width !== dw || c.height !== dh) { c.width = dw; c.height = dh; }
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, dw, dh);
    g.drawImage(src, sx, box.y, box.w, box.h, 0, 0, dw, dh);
    g.globalCompositeOperation = 'source-atop';
    const k = fx.t / STAT_FX_S;
    const fade = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1; // entra e sai suave
    g.globalAlpha = 0.72 * fade;
    g.fillStyle = fx.up ? '#e83a3a' : '#3a62e8';
    g.fillRect(0, 0, dw, dh);
    // faixas: 2 px (1 pixel de arte) a cada 8, andando 48 px/s pra cima (subiu) ou pra baixo (caiu)
    g.globalAlpha = 0.9 * fade;
    g.fillStyle = fx.up ? '#ffb0a0' : '#a8c4ff';
    const off = snap((fx.t * 48) % 8) * (fx.up ? -1 : 1);
    for (let y = -8 + (((off % 8) + 8) % 8); y < dh; y += 8) g.fillRect(0, y, dw, 2);
    g.globalAlpha = 1;
    return c;
  }

  function itemSprite(id, x, y, size, alpha = 1) {
    const sheet = A.item(id);
    A.drawSheet(ctx, sheet, A.frameAt(sheet, sim.t), Math.round(x), Math.round(y), size, size, { alpha });
  }

  // ---------- Chão no grid de pixel de arte ----------
  // Ajustes do Claude Design: 1 pixel de arte = 2 px do design (a densidade do chao.png/arbustos.png) e
  // a janela tem altura múltipla de 100 px físicos, então cada pixel de arte vira um número INTEIRO de
  // pixels da tela. Tudo é posicionado em números pares do design (snap). Paletas por zona com
  // "hue shift" (luz puxando pro amarelo, sombra pro azul/roxo), trocando as cores das texturas.
  const ZONE_PAL = {
    campina: {
      grama: ['#c8f088', '#98d860', '#68b848', '#4a9440', '#2c5a3a'],
      terra: ['#d0a060', '#a87444', '#7c5236', '#583a32', '#3a2428'],
      pedra: ['#c0c8d0', '#8890a0', '#545c70'],
      fundo: ['#7fb088', '#5e9474', '#44766a'],
    },
    lago: {
      grama: ['#b8ec98', '#88d070', '#5cb060', '#3f8c58', '#24504a'],
      terra: ['#c8a070', '#9c7450', '#72543e', '#4e3a38', '#30242c'],
      pedra: ['#c4d0dc', '#8a9ab0', '#56627c'],
      fundo: ['#80b8a8', '#5e9a90', '#447a7a'],
    },
    caverna: {
      grama: ['#c8c0b4', '#a49c90', '#827a72', '#625a58', '#3c3440'],
      terra: ['#9a8c80', '#766a62', '#564c4a', '#3c3438', '#241e28'],
      pedra: ['#d0d4dc', '#9aa0b0', '#646a80'],
      fundo: ['#6a6478', '#544e64', '#403a52'],
    },
    floresta: { // mata fechada: verdes mais escuros e frios
      grama: ['#8cc870', '#5ea458', '#3e8048', '#2a5e3c', '#173a2a'],
      terra: ['#a88458', '#7c5c3e', '#5a4232', '#3e2e2a', '#241a20'],
      pedra: ['#a8b4b0', '#707e80', '#46525a'],
      fundo: ['#3e6a4c', '#2c5440', '#1e3e32'],
    },
    cidade: { // grama aparada e chão de terra batida/calçamento
      grama: ['#c8f088', '#98d860', '#68b848', '#4a9440', '#2c5a3a'],
      terra: ['#d8c8a8', '#b4a084', '#8a7866', '#64564e', '#403634'],
      pedra: ['#d0d4d8', '#9aa0a8', '#60667a'],
      fundo: ['#8ab894', '#6a9c80', '#4e7e72'],
    },
    vulcao: {
      grama: ['#b48a74', '#8e6a5c', '#6a4c48', '#4a3438', '#2e2028'],
      terra: ['#7a5450', '#5a3c40', '#422c34', '#2e1e28', '#1c121a'],
      pedra: ['#9a8a90', '#6a5a66', '#46384a'],
      fundo: ['#8a5a5c', '#6c4450', '#503444'],
      lava: ['#f8e070', '#f8a040', '#e05830', '#a83028'],
    },
  };
  // cores originais das texturas do design -> posição na rampa da zona
  const SRC_INDEX = {
    '#b4e88a': ['grama', 0], '#8ad06a': ['grama', 1], '#5fae4a': ['grama', 2], '#3f8a38': ['grama', 3], '#2f5a2a': ['grama', 4],
    '#b8854f': ['terra', 0], '#a0703f': ['terra', 1], '#8a5a32': ['terra', 2], '#6e4426': ['terra', 3], '#5a3a20': ['terra', 4],
    '#bcbcae': ['pedra', 0], '#8a8a7e': ['pedra', 1], '#55554c': ['pedra', 2],
    '#7f8a64': ['fundo', 0], '#6a7452': ['fundo', 1], '#58603f': ['fundo', 2],
  };
  const recolorCache = {};
  /** Textura com as cores da zona (feita uma vez e guardada). Substitui o ctx.filter. */
  function zoneTexture(im, zone) {
    if (!im || !im.complete || !im.naturalWidth) return null;
    const key = `${im.src}|${zone}`;
    if (recolorCache[key]) return recolorCache[key];
    const Z = ZONE_PAL[zone] || ZONE_PAL.campina;
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const data = g.getImageData(0, 0, c.width, c.height), d = data.data;
    const hex = (r, gg, b) => `#${[r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const m = SRC_INDEX[hex(d[i], d[i + 1], d[i + 2])];
      const target = m && Z[m[0]] && Z[m[0]][m[1]];
      if (!target) continue;
      d[i] = parseInt(target.slice(1, 3), 16); d[i + 1] = parseInt(target.slice(3, 5), 16); d[i + 2] = parseInt(target.slice(5, 7), 16);
    }
    g.putImageData(data, 0, 0);
    return (recolorCache[key] = c);
  }

  /** Repete uma imagem na horizontal (w×h cada), rolando com `offset`. sy/sh = recorte da origem. */
  function tiled(im, w, h, offset, y, sy = 0, sh = null) {
    if (!im || im.complete === false || !(im.naturalWidth || im.width)) return;
    const iw = im.naturalWidth || im.width, ih = sh ?? (im.naturalHeight || im.height);
    let x = -(((dsnap(offset) % w) + w) % w);
    for (; x < groundW + w; x += w) ctx.drawImage(im, 0, sy, iw, ih, x, y, w, h);
  }

  // Chão de vista lateral (combina com os sprites): arbustos no fundo e terra + grama colada na base.
  const GROUND_Y = 200 - 64;   // topo da textura do chão; os pés (148) ficam 2 pixels de arte dentro da grama
  let groundTop = GROUND_Y, backBase = GROUND_Y + 12; // topo do chão desenhado e base dos enfeites do fundo
  function drawGround() {
    const bio = G.biomeOf(state.zone);
    const bg = A.tile([state.zone, bio], 'bg'), gr = A.tile([state.zone, bio], 'ground');
    const Z = ZONE_PAL[bio] || ZONE_PAL.campina;
    // chão da pasta de sprites: pixel art em 2 px do design por px de arte, de ponta a ponta. Colado na base,
    // ou com "feet" (sprites.json) = linha do PNG onde ficam os pés da equipe
    const gs = gr && (gr.cfg.scale || 2);
    groundTop = !gr ? GROUND_Y : snap(gr.cfg.feet != null ? FEET - gr.cfg.feet * gs : 200 - gr.img.height * gs);
    backBase = gr ? groundTop + 10 : GROUND_Y + 12; // tile: as 4 linhas de cima são tufos, a base pisa logo abaixo
    const hz = horizonAtlas(gr);
    if (hz) { // elementos do horizonte (horizonte/<nome>.png): substituem os arbustos e os enfeites do fundo
      if (hz.wall) { ctx.fillStyle = hz.wall.cor; ctx.fillRect(0, groundTop + 8 - hz.wall.h * 2, groundW, hz.wall.h * 2); }
      for (const layer of HZ_LAYERS) drawHorizon(hz, layer);
    } else {
      // o fundo encosta no topo do chão (as linhas de cima do tile, tufos do horizonte, ficam por cima dele)
      if (bg) { const sc = bg.cfg.scale || 40 / bg.img.height; tiled(bg.img, bg.img.width * sc, bg.img.height * sc, sim.scroll * (bg.cfg.speed ?? 0.4), groundTop + 8 - bg.img.height * sc); }
      else tiled(zoneTexture(TEX.arbustos, bio), 128, 40, sim.scroll * 0.4, groundTop - 34);
      drawProps('back'); // árvores, cercas, estalagmites... (o chão cobre a base delas)
    }
    if (gr) {
      const im = gr.cfg.tint ? tinted(gr.img, gr.cfg.tint) : gr.img;
      const w = gr.img.width * gs, sp = gr.cfg.speed ?? 1;
      // "faixas": [[linhas, velocidade], ...] = parallax dentro do chão (de trás pra frente)
      const bands = Array.isArray(gr.cfg.faixas) ? gr.cfg.faixas : [[gr.img.height, 1]];
      let sy = 0;
      for (const [h, speed] of bands) {
        if (sy >= gr.img.height) break;
        const hh = Math.min(h, gr.img.height - sy);
        tiled(im, w, hh * gs, sim.scroll * sp * speed, groundTop + sy * gs, sy, hh);
        sy += hh;
      }
      if (gr.cfg.sombras) drawCanopyShade(Number(gr.cfg.sombras) || 0.35, gs);
      return;
    }
    tiled(zoneTexture(TEX.chao, bio), 128, 64, sim.scroll, GROUND_Y);
    // contato entre os arbustos e a grama: uma linha chapada de sombra fria
    ctx.fillStyle = Z.fundo[2];
    ctx.fillRect(0, GROUND_Y + 6, groundW, 2);
    if (Z.lava) {
      ctx.fillStyle = Z.lava[2]; ctx.fillRect(0, 196, groundW, 4);
      ctx.fillStyle = Z.lava[0]; ctx.fillRect(0, 196, groundW, 2);
    }
  }
  /** Pontas da grama por cima dos pés (desenhado depois dos bichos): "planta" eles no chão. */
  function drawFrontTufts() {
    const bio = G.biomeOf(state.zone);
    if (A.tile([state.zone, bio], 'ground')) return;
    tiled(zoneTexture(TEX.chao, bio), 128, 8, sim.scroll, FEET - 6, 0, 4);
  }

  // ---------- Horizonte (horizonte/<nome>.png + recortes no sprites.json) ----------
  // Não é tile: o caminho é dividido em células e cada célula sorteia (ou não) um elemento do atlas, com
  // deslocamento e espelho próprios. O sorteio sai do índice da célula + lugar, então o mesmo trecho mostra
  // sempre a mesma coisa e nunca repete o mesmo elemento duas vezes seguidas. Três camadas, de trás pra
  // frente: longe (colinas na névoa), perto (árvores, pedras, ruínas) e sebe (cerca-viva que cobre a base).
  // O chão vem depois: os tufos do topo dele cobrem a base dos elementos e eles parecem plantados.
  // Cidade: fundo (fileira de trás, mais clara) e frente (quarteirões de 256 px colados), com fumaça
  // animada nas chaminés (cada elemento traz "chamines": [[x, y], ...] e o atlas, "fumaca": [quadros]).
  const HZ_LAYERS = ['longe', 'fundo', 'perto', 'frente', 'sebe'];
  // célula (px de arte), chance de vazio, deslocamento máx., velocidade, linha da base (px de arte, no
  // grid do tile de chão com o topo em 58), seed. "camadas" no sprites.json troca qualquer um.
  const HZ_CFG = {
    longe: { celula: 110, vazio: 0.05, jitter: 24, speed: 0.4, base: 62, seed: 202 },
    perto: { celula: 74, vazio: 0.12, jitter: 16, speed: 0.7, base: 63, seed: 101 },
    sebe: { celula: 46, vazio: 0.22, jitter: 10, speed: 0.7, base: 63, seed: 303 },
    fundo: { celula: 256, vazio: 0, jitter: 0, speed: 0.55, base: 59, seed: 404, espelha: false, fumaca: 0.7 },
    frente: { celula: 256, vazio: 0, jitter: 0, speed: 0.7, base: 63, seed: 505, espelha: false, fumaca: 1 },
  };
  const HZ_SMOKE_FPS = 8;
  // fachadas com luz de um lado só (ou placa): nunca espelhadas
  const HZ_NOFLIP = /^(muro|arco|colunata|casa|centro|loja|placa|correio|sobrado|chale|torre|mansarda|predio|celeiro|quarteirao|fundo)/;
  const hzCache = new Map();
  /** Atlas do horizonte do lugar: horizonte/<zona>.png, o "horizonte" do tile de chão, ou o do bioma. */
  function horizonAtlas(gr) {
    const bio = G.biomeOf(state.zone);
    const h = A.horizon && A.horizon([state.zone, gr && gr.cfg.horizonte, bio]);
    if (!h || !h.img.complete || !h.img.naturalWidth) return null;
    const key = `${h.key}:${A.version}`;
    if (hzCache.has(key)) return hzCache.get(key);
    const c = h.cfg, frames = {};
    for (const [n, f] of Object.entries(c.frames || {})) {
      const [x, y, w, hh] = Array.isArray(f) ? f : [f.x, f.y, f.w, f.h];
      if (w > 0 && hh > 0) frames[n] = { x, y, w, h: hh };
    }
    const layers = {};
    for (const L of HZ_LAYERS) {
      const list = (Array.isArray(c[L]) ? c[L] : [])
        .map((e) => (Array.isArray(e) ? { n: e[0], peso: e[1] ?? 1, ch: e[2] } : { n: e.n, peso: e.peso ?? 1, ch: e.chamines }))
        .map((e) => ({ ...e, ch: Array.isArray(e.ch) ? e.ch.filter((q) => Array.isArray(q) && q.length >= 2) : [] }))
        .filter((e) => frames[e.n] && e.peso > 0);
      if (!list.length) continue;
      const tint = typeof c.tint === 'string' ? c.tint : c.tint && c.tint[L];
      const maxW = Math.max(...list.map((e) => frames[e.n].w));
      layers[L] = { list, maxW, tot: list.reduce((a, e) => a + e.peso, 0), cfg: { ...HZ_CFG[L], ...((c.camadas || {})[L] || {}) }, img: tint ? tinted(h.img, tint) : h.img };
    }
    // "fundo": { "cor": "#rrggbb", "altura": px de arte } = parede chapada atrás das camadas (mata fechada)
    const wall = c.fundo && c.fundo.cor ? { cor: c.fundo.cor, h: Number(c.fundo.altura) || 20 } : null;
    const smoke = (Array.isArray(c.fumaca) ? c.fumaca : []).filter((n) => frames[n]);
    const out = Object.keys(layers).length ? { frames, layers, wall, smoke, img: h.img } : null;
    hzCache.clear(); hzCache.set(key, out);
    return out;
  }
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const zoneHash = (z) => [...String(z)].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);
  /** Elemento da célula i (ou null): { k, jit, flip }, nunca igual ao da célula anterior. */
  function hzPick(L, i, salt) {
    const pick = (j) => {
      const rn = mulberry32(j * 7919 + L.cfg.seed + salt);
      if (rn() < L.cfg.vazio) return null;
      let v = rn() * L.tot, k = 0;
      for (; k < L.list.length - 1; k++) { v -= L.list[k].peso; if (v < 0) break; }
      return { k, jit: Math.trunc((rn() - 0.5) * 2 * L.cfg.jitter), flip: rn() < 0.5 };
    };
    const p = pick(i);
    if (!p) return null;
    const prev = pick(i - 1);
    if (prev && prev.k === p.k && L.list.length > 1) p.k = (p.k + 1) % L.list.length;
    return p;
  }
  function drawHorizon(hz, layer) {
    const L = hz.layers[layer];
    if (!L) return;
    const P = 2, cfg = L.cfg, salt = zoneHash(state.zone);
    const offD = dsnap(sim.scroll * cfg.speed), off = offD / P, viewW = groundW / P; // off em px de arte (fracionário)
    const i0 = Math.floor((off - L.maxW - cfg.jitter) / cfg.celula), i1 = Math.floor((off + viewW + cfg.jitter) / cfg.celula);
    const base = groundTop / P + (cfg.base - 58); // linha da base em px de arte
    // a fumaça anda pelo relógio (não pela rolagem): a rua nunca fica congelada com a equipe descansando
    const tick = Math.floor((performance.now() / 1000) * HZ_SMOKE_FPS);
    for (let i = i0; i <= i1; i++) {
      const s = hzPick(L, i, salt);
      if (!s) continue;
      const e = L.list[s.k], f = hz.frames[e.n];
      const ay = base - f.h + 1; // px de arte
      const x = (i * cfg.celula + s.jit) * P - offD, y = ay * P, w = f.w * P, h = f.h * P;
      if (x > groundW || x + w < 0) continue;
      if (s.flip && cfg.espelha !== false && !HZ_NOFLIP.test(e.n)) {
        ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1);
        ctx.drawImage(L.img, f.x, f.y, f.w, f.h, 0, 0, w, h);
        ctx.restore();
      } else ctx.drawImage(L.img, f.x, f.y, f.w, f.h, x, y, w, h);
      if (!hz.smoke.length || !e.ch.length) continue;
      ctx.globalAlpha = cfg.fumaca ?? 1;
      e.ch.forEach(([cx, cy], k) => { // cada chaminé numa fase
        const fr = hz.frames[hz.smoke[(((tick + k * 2 + i) % hz.smoke.length) + hz.smoke.length) % hz.smoke.length]];
        const fx = x + (Math.trunc(cx) - (fr.w >> 1) + 1) * P, fy = ay + Math.trunc(cy) - fr.h + 1;
        ctx.drawImage(hz.img, fr.x, fr.y, fr.w, fr.h, fx, fy * P, fr.w * P, fr.h * P);
      });
      ctx.globalAlpha = 1;
    }
  }
  const tintCache = new Map();
  /** A imagem multiplicada por uma cor (#rrggbb), cacheada: o verde escuro da floresta, por exemplo. */
  function tinted(img, color) {
    if (!img.complete || !img.naturalWidth) return img;
    const key = `${img.src}|${color}|${A.version}`;
    if (tintCache.has(key)) return tintCache.get(key);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0); // devolve a transparência
    if (tintCache.size > 40) tintCache.clear();
    tintCache.set(key, c);
    return c;
  }
  /**
   * Sombras da copa ("sombras" no tile de chão, 0-1): a faixa escura que a mata projeta no começo do chão
   * e manchas de sombra e de luz que rolam com o chão, em pixel art (linhas de 2 px).
   */
  function drawCanopyShade(k, gs) {
    const top = groundTop + 4 * gs; // começo da superfície (abaixo dos tufos)
    ctx.fillStyle = `rgba(8,28,16,${(0.55 * k).toFixed(3)})`; ctx.fillRect(0, top, groundW, 6);
    ctx.fillStyle = `rgba(8,28,16,${(0.32 * k).toFixed(3)})`; ctx.fillRect(0, top + 6, groundW, 6);
    ctx.fillStyle = `rgba(8,28,16,${(0.16 * k).toFixed(3)})`; ctx.fillRect(0, top + 12, groundW, 4);
    const CELL = 96, off = sim.scroll, salt = zoneHash(state.zone);
    for (let i = Math.floor((off - 160) / CELL); i <= Math.floor((off + groundW + 160) / CELL); i++) {
      const r = mulberry32(i * 2654435761 + salt);
      const wx = snap(i * CELL + r() * CELL), cy = snap(top + 16 + r() * 30); // posição no mundo
      const rx = snap(24 + r() * 40), ry = snap(4 + r() * 4);
      const dark = r() < 0.7, lit = r() < 0.45, ldx = snap((r() - 0.5) * CELL), ly = snap(top + 18 + r() * 26), lr = snap(10 + r() * 12);
      subpx(wx - off, (cx) => {
        if (dark) pixelEllipse(cx, cy, rx, ry, `rgba(8,28,16,${(0.38 * k).toFixed(3)})`);
        if (lit) pixelEllipse(cx + ldx, ly, lr, 4, `rgba(255,250,200,${(0.22 * k).toFixed(3)})`); // raio de sol furando a copa
      });
    }
  }

  // ---------- Mundo procedural (shared/world.js) ----------
  // O caminho é dividido em chunks gerados pela semente do save + zona. A camada de fundo rola a 40%
  // (junto com os arbustos), a do chão rola junto com a terra. Coordenada de mundo -> tela: x - scroll.
  const WLD = window.World, PR = window.Props;
  const BACK_SPEED = 0.4;
  const BASE = { get back() { return backBase; }, behind: FEET - 1, front: FEET + 8 }; // linha da base de cada camada
  const propCache = {};
  /** Canvas do prop (PNG de props/<id>.png ou a pixel art), cacheado por versão dos sprites. */
  function propImg(id) {
    const key = `${id}:${A.version}`;
    if (propCache[key]) return propCache[key];
    const custom = A.prop && A.prop(id);
    let c;
    if (custom) c = custom.img;
    else {
      const def = PR.PROPS[id];
      if (!def) return null;
      c = document.createElement('canvas');
      c.width = def.rows[0].length; c.height = def.rows.length;
      const g = c.getContext('2d');
      def.rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && def.pal[ch]) { g.fillStyle = def.pal[ch]; g.fillRect(x, y, 1, 1); } }));
    }
    return (propCache[key] = c);
  }
  function drawProp(p, sx, baseY) {
    const im = propImg(p.id);
    if (!im) return;
    const w = (im.naturalWidth || im.width) * 2, h = (im.naturalHeight || im.height) * 2;
    const x = snap(sx), y = snap(baseY - h);
    ctx.save();
    if (p.flip) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); } else ctx.drawImage(im, x, y, w, h);
    ctx.restore();
    const def = PR.PROPS[p.id] || {};
    if (def.smoke) { // fumacinha subindo do respiradouro
      for (let i = 0; i < 3; i++) {
        const k = ((sim.anim * 0.6 + i / 3 + p.v) % 1);
        ctx.globalAlpha = 0.5 * (1 - k);
        ctx.fillStyle = '#c8b8b0';
        ctx.fillRect(snap(x + w / 2 - 2 + Math.sin((k + i) * 6) * 4), snap(y - 4 - k * 30), 4, 4);
      }
      ctx.globalAlpha = 1;
    }
    if (def.glow && Math.floor(sim.anim * 3 + p.v * 6) % 2) { // brasa piscando
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#f8a040';
      ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
      ctx.globalAlpha = 1;
    }
  }
  const worldSeed = () => (state.world && state.world.seed) || 1;
  /** Props visíveis de uma camada, com a posição na tela. */
  function visible(layer) {
    const scroll = layer === 'back' ? sim.scroll * BACK_SPEED : sim.scroll;
    const lay = layer === 'back' ? 'back' : 'front';
    const out = [];
    for (const ch of WLD.chunksIn(worldSeed(), state.zone, lay, scroll - 64, scroll + groundW + 64, G.biomeOf(state.zone))) {
      for (const p of ch.props) if (p.layer === layer) out.push({ p, sx: p.x - scroll });
    }
    return out;
  }
  /** Eventos (poças...) visíveis no chão. */
  function visibleEvents() {
    const out = [];
    for (const ch of WLD.chunksIn(worldSeed(), state.zone, 'front', sim.scroll - 128, sim.scroll + groundW + 128, G.biomeOf(state.zone))) {
      for (const e of ch.events) out.push({ e, sx: e.x - sim.scroll });
    }
    return out;
  }
  const drawProps = (layer) => { for (const { p, sx } of visible(layer)) subpx(sx, (x) => drawProp(p, x, BASE[layer])); };

  /** Poça de pixel (água ou lava): elipse achatada com borda, brilho que corre e bolhas na lava. */
  // Poça em pixel art (linhas de 2 px = 1 pixel de arte), vista um pouco de cima: elipse achatada.
  // Água: margem de terra e grama, borda molhada, fundo mais escuro no meio, faixa clara atrás (o céu
  // refletido), linhas de reflexo que balançam devagar, cintilações e às vezes uma vitória-régia.
  // Lava: crosta escura, borda incandescente, centro mais quente, veios brilhando e bolhas estourando.
  const POND_Y = FEET + 6;
  const POND_PAL = {
    agua: { shore: '#5a4630', grass: '#4a9440', wet: '#24406a', base: '#3f70b8', deep: '#2f5a9c', sky: '#7aa8e6', hi: '#d8eeff' },
    lava: { shore: '#2a1614', grass: '#4a2a24', wet: '#a83028', base: '#e05830', deep: '#f8a040', sky: '#c43c22', hi: '#fff0a0' },
  };
  /** Preenche uma elipse em linhas de 2 px; rowFn(y, half) pode trocar a cor de cada linha. */
  function pixelEllipse(cx, cy, rx, ry, color, rowFn = null) {
    for (let y = -ry; y < ry; y += 2) {
      const yy = y + 1; // meio da linha
      const half = snap(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      if (half <= 0) continue;
      ctx.fillStyle = rowFn ? rowFn(y, half) || color : color;
      ctx.fillRect(snap(cx - half), cy + y, half * 2, 2);
    }
  }
  /** Meia largura da água na linha y (pra os reflexos não saírem da poça). */
  const pondHalf = (rx, ry, y) => rx * Math.sqrt(Math.max(0, 1 - ((y + 1) * (y + 1)) / (ry * ry)));
  function drawPond(e, sx) {
    const lava = e.liquid === 'lava';
    const C = POND_PAL[lava ? 'lava' : 'agua'];
    const rx = snap(e.w / 2), ry = 8, cx = snap(sx + rx), cy = POND_Y;
    const t = sim.anim, seed = e.roll || 0.5;
    // margem: terra com uns tufos de grama em cima, depois a borda molhada
    pixelEllipse(cx, cy, rx + 6, ry + 4, C.shore);
    ctx.fillStyle = lava ? C.grass : (ZONE_PAL[G.biomeOf(state.zone)] || ZONE_PAL.campina).grama[2]; // tufos na cor do chão do lugar
    for (let k = 0; k < 5; k++) {
      const gx = snap(cx - rx + ((k * 37 + seed * 50) % (rx * 2)));
      ctx.fillRect(gx, cy - ry - 4, 4, 2); ctx.fillRect(gx + 2, cy - ry - 6, 2, 2);
    }
    pixelEllipse(cx, cy, rx + 2, ry + 2, C.wet);
    // água: faixa clara atrás (céu refletido), fundo escuro no meio
    pixelEllipse(cx, cy, rx, ry, C.base, (y) => (y < -ry + 4 ? C.sky : null));
    pixelEllipse(cx, cy + 2, snap(rx * 0.62), ry - 4, C.deep);
    if (!lava) {
      // linhas de reflexo balançando (claras, finas, em alturas diferentes)
      ctx.fillStyle = C.hi;
      for (let k = 0; k < 4; k++) {
        const y = -ry + 4 + k * 3 - (k * 3) % 2; // linhas pares
        const half = pondHalf(rx, ry, y) - 6;
        if (half < 6) continue;
        const len = snap(6 + ((k * 5 + seed * 9) % 3) * 4);
        const off = Math.sin(t * 0.9 + k * 1.9 + seed * 6) * (half - len / 2);
        ctx.globalAlpha = 0.35 + 0.25 * ((Math.sin(t * 1.7 + k) + 1) / 2);
        ctx.fillRect(snap(cx + off - len / 2), cy + y, len, 2);
      }
      ctx.globalAlpha = 1;
      // cintilação: um pixel branco que pisca em lugares diferentes
      const tw = Math.floor(t * 1.5 + seed * 10);
      if (tw % 3 !== 2) {
        const r = ((tw * 9301 + 49297) % 233280) / 233280;
        const y = snap(-ry + 4 + r * (ry * 2 - 8));
        const half = pondHalf(rx, ry, y) - 4;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(snap(cx + (r * 2 - 1) * half), cy + y, 2, 2);
      }
      // vitória-régia (em metade das poças), boiando de leve, com florzinha às vezes
      if (seed < 0.5) {
        const lx = snap(cx + (seed < 0.25 ? -1 : 1) * rx * 0.45), ly = snap(cy + 2 + Math.sin(t * 1.2 + seed * 7) * 1);
        ctx.fillStyle = '#3f8a3a'; ctx.fillRect(lx - 4, ly, 10, 2); ctx.fillRect(lx - 2, ly - 2, 6, 2);
        ctx.fillStyle = '#6ab84a'; ctx.fillRect(lx - 2, ly, 4, 2);
        ctx.fillStyle = C.base; ctx.fillRect(lx + 2, ly - 2, 2, 2); // a fenda da folha
        if (seed < 0.2) { ctx.fillStyle = '#f0a0c0'; ctx.fillRect(lx, ly - 4, 2, 2); }
      }
    } else {
      // veios brilhando que andam devagar
      ctx.fillStyle = C.hi;
      for (let k = 0; k < 3; k++) {
        const y = -ry + 6 + k * 4;
        const half = pondHalf(rx, ry, y) - 6;
        if (half < 4) continue;
        const off = Math.sin(t * 0.6 + k * 2.3 + seed * 5) * half * 0.7;
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 2 + k);
        ctx.fillRect(snap(cx + off - 4), cy + y, 8, 2);
      }
      ctx.globalAlpha = 1;
      // bolhas: crescem e estouram em pontos diferentes
      for (let k = 0; k < 2; k++) {
        const ph = (t * 0.7 + k * 0.5 + seed) % 1;
        const n = Math.floor(t * 0.7 + k * 0.5 + seed);
        const r = ((n * 7919 + k * 104729) % 1000) / 1000;
        const bx = snap(cx + (r * 2 - 1) * rx * 0.55), by = snap(cy - 2 + r * 4);
        ctx.fillStyle = '#fff0a0';
        if (ph < 0.6) ctx.fillRect(bx, by, ph < 0.3 ? 2 : 4, ph < 0.3 ? 2 : 4);
        else if (ph < 0.8) { ctx.fillRect(bx - 2, by, 2, 2); ctx.fillRect(bx + 4, by, 2, 2); ctx.fillRect(bx + 2, by - 2, 2, 2); }
      }
      // calor: um brilho fraquinho em cima da poça
      ctx.globalAlpha = 0.1 + 0.04 * Math.sin(t * 3);
      pixelEllipse(cx, cy - ry - 2, snap(rx * 0.8), 6, '#f8a040');
      ctx.globalAlpha = 1;
    }
  }
  const drawPonds = () => { for (const { e, sx } of visibleEvents()) if (e.kind === 'pond') subpx(sx, (x) => drawPond(e, x)); };

  /** Item no chão: a cápsula de item (com um brilho) ou, se escondido, só um brilho piscando. */
  const ITEM_Y = FEET + 2; // base do item no chão
  function drawGroundItem(e, sx, lift = 0, alpha = 1) {
    const cx = snap(sx + e.w / 2);
    const tw = Math.floor(sim.anim * 2.5 + e.roll * 4) % 4; // brilho piscando
    if (!e.hidden) {
      const sheet = A.item(G.DEFAULT_BALL), box = sheetBox(sheet);
      const kk = box.h <= 7 ? 2 : 14 / box.h; // ~14 px de altura (pixel art pequena: 2 px por pixel de arte)
      const w = box.w * kk, h = box.h * kk;
      const x = snap(cx - w / 2), y = snap(ITEM_Y - h - lift);
      if (!lift) { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 2, ITEM_Y - 2, w - 4, 2); } // sombra
      ctx.globalAlpha = alpha;
      ctx.drawImage(sheet.src, box.x, box.y, box.w, box.h, x, y, w, h);
      ctx.globalAlpha = 1;
      if (!lift && tw === 0) { ctx.fillStyle = '#fffbe0'; ctx.fillRect(x + 4, y + 2, 2, 2); ctx.fillRect(x + 2, y + 4, 6, 2); ctx.fillRect(x + 4, y + 6, 2, 2); }
      return;
    }
    if (lift) return;
    // escondido: brilho em cruz que pisca (maior/menor)
    const y = ITEM_Y - 6;
    ctx.fillStyle = tw === 2 ? '#f8e070' : '#fffbe0';
    if (tw === 1 || tw === 3) ctx.fillRect(cx - 1, y - 1, 2, 2);
    else { ctx.fillRect(cx - 1, y - 5, 2, 10); ctx.fillRect(cx - 5, y - 1, 10, 2); }
  }
  /** Itens do chão que ainda não foram pegos (o que está sendo pego anima no drawEventFx). */
  const drawGroundItems = () => {
    for (const { e, sx } of visibleEvents()) if (e.kind === 'item' && !sim.doneEvents.has(e.key)) subpx(sx, (x) => drawGroundItem(e, x));
  };

  /** Dá um item do loot ([id, peso]) e devolve o nome. 'coins' = moedas pelo nível da zona. */
  function grantLoot(loot, mult = 1) {
    const ok = (loot || []).filter(([id]) => id === 'coins' || G.SHOP[id] || G.HELD[id]);
    const id = ok.length ? WLD.pickLoot(Math.random, ok) : 'coins';
    if (id === 'coins') {
      const zone = G.ZONES.find((z) => z.id === state.zone) || G.ZONES[0];
      const coins = Math.round(((zone.levels[0] + zone.levels[1]) * 2 + Math.random() * 20) * mult);
      state.coins += coins;
      return `${coins} moedas`;
    }
    const real = G.itemAlias(id); // pedra daqui -> a do banco (db/), quando o banco tem
    state.items[real] = (state.items[real] || 0) + 1;
    G.today(state).items++;
    return (G.SHOP[real] || G.HELD[real]).name;
  }

  // ---------- Eventos do caminho ----------
  // Quando a frente do líder chega num evento, a caminhada para e o evento roda (fase 'event').
  // Pescaria: lança a linha na poça, espera, fisga e sai um bicho (luta), um item ou nada.
  // Item no chão: o líder para, pega (a cápsula sobe e some) e ganha um item do loot da zona.
  function checkEvents() {
    if (!state.starterChosen) return;
    for (const { e, sx } of visibleEvents()) {
      if (sim.doneEvents.has(e.key)) continue;
      const front = leadX + BOX - 6;
      if (sx <= front && sx > front - 24) { sim.doneEvents.add(e.key); startEvent(e); return; }
    }
  }
  function startEvent(e) {
    if (e.kind === 'pond') {
      sim.event = { ...e, t: 0, biteAt: 2 + Math.random() * 3, done: false };
      setPhase('event');
      bubble('lead', '· · ·', { accent: '#3a6a9a', color: '#c8e4ff', life: 99 });
      log(`${name(G.getLead(state))} achou uma poça de ${e.liquid === 'lava' ? 'lava' : 'água'} e jogou a linha.`);
    } else if (e.kind === 'item') {
      sim.event = { ...e, t: 0, done: false };
      setPhase('event');
      bubble('lead', e.hidden ? '?' : '!', { accent: '#e0a040', color: '#f8e070', life: 0.5 });
    }
  }
  // ---------- Eventos de história (shared/story.js) ----------
  // A equipe para, as falas aparecem uma de cada vez (como avisos) e o item aparece girando no fim.
  function checkStory() {
    if (!state.starterChosen || sim.gym || sim.wild) return false;
    const st = G.storyAt(state, state.zone);
    if (!st) return false;
    if (state.settings.collapsed) state.settings.collapsed = false;
    sim.event = { kind: 'story', story: st, t: 0, line: -1, done: false };
    setPhase('event');
    sync();
    return true;
  }
  function updateStory(ev) {
    const st = ev.story;
    if (!ev.done && !sim.toasts.length && !sim.toast) { // a fala anterior já saiu da tela
      ev.line++;
      const l = st.lines[ev.line];
      if (l) {
        toast(l.who ? `${l.who}: “${l.text}”` : l.text, 2.6, { kind: l.who ? 'info' : 'alert' });
        log(l.who ? `${l.who}: ${l.text}` : l.text);
      } else {
        ev.done = true;
        const r = G.finishStory(state, st.id);
        ev.endAt = ev.t + 0.4;
        if (r && r.item) {
          const it = G.SHOP[r.item] || G.HELD[r.item];
          sim.badgeFx = { item: r.item, t: 0 };
          toast(`Você recebeu: ${it.name}!`, 4, { kind: 'success', sub: st.got || '' });
          log(`Você recebeu: ${it.name}!`);
          ev.endAt = ev.t + BADGE_S;
        }
        save(); sync();
      }
    }
    if (ev.done && ev.t >= ev.endAt) { sim.event = null; setPhase('walk'); sim.encounterAt = nextEncounter(); }
  }

  // ---------- Lendário que se esconde (chase no regions.js, ex.: o Mew na Faraway Island) ----------
  // Aparece no mato, olha pra equipe e foge; depois de `chase` vezes, aceita a luta. O bicho é sorteado na
  // primeira aparição (o brilho já vale desde ali) e a contagem recomeça se ele escapar da luta.
  const CHASE_S = 2.2;
  function startChase(lg) {
    if (!sim.chase || sim.chase.zone !== state.zone) sim.chase = { zone: state.zone, n: 0, wild: null };
    if (!sim.chase.wild || sim.chase.wild.species !== lg.species) sim.chase.wild = G.legendWild(state, state.zone);
    const w = sim.chase.wild;
    sim.event = { kind: 'chase', species: w.species, shiny: w.shiny, t: 0, n: sim.chase.n, last: sim.chase.n >= lg.chase, x: snap(wildTargetX + (Math.random() * 60 - 20)) };
    setPhase('event');
    bubble('lead', '?', { accent: '#6a6f66', color: '#f2ecd8', life: 0.6 });
  }
  function updateChase(ev) {
    const nm = name(sim.chase.wild);
    if (!ev.said && ev.t >= 0.45) {
      ev.said = true;
      bubble('lead', '!', { accent: '#c0402e', color: '#e06a52', life: 0.8 });
      if (ev.last) { toast(`${nm} cansou de se esconder!`, 2.4, { kind: 'alert' }); log(`${nm} parou de fugir.`); }
      else if (ev.n === 0) { toast('Algo se mexeu no mato alto…', 3, { kind: 'alert', sub: `Era um ${nm}! Ele sumiu de novo` }); log(`Um ${nm} apareceu e sumiu no mato!`); }
      else { toast(`${nm} apareceu e se escondeu de novo!`, 2.4); log(`${nm} apareceu e se escondeu de novo.`); }
      sync();
    }
    if (ev.last && ev.t >= 1.1) { // agora vai: a luta começa de onde ele está
      const w = sim.chase.wild;
      sim.chase.n = 0; sim.chase.wild = null;
      sim.event = null;
      startEncounter(w, ev.x);
      return;
    }
    if (!ev.last && ev.t >= CHASE_S) { sim.chase.n++; sim.event = null; setPhase('walk'); sim.encounterAt = nextEncounter(); }
  }
  function drawChase(ev) {
    const t = ev.t;
    let x = ev.x, alpha = 1, dy = (Math.floor(t * 4) % 2) ? -2 : 0, flip = true;
    if (t < 0.5) { alpha = t / 0.5; dy = -Math.round(Math.sin((Math.PI * t) / 0.5) * 12); } // pula do mato
    else if (!ev.last && t >= 1.4) { // foge pro outro lado, quicando, e some
      const k = Math.min(1, (t - 1.4) / 0.6);
      x += k * 220; alpha = 1 - k; flip = false; dy = -Math.round(Math.abs(Math.sin(k * Math.PI * 3)) * 10);
    }
    sprite(ev.species, ev.shiny, snap(x), { flip, dy, alpha });
  }

  function updateEvent(dt) {
    const ev = sim.event;
    if (!ev) { setPhase('walk'); return; }
    ev.t += dt;
    if (ev.kind === 'story') return updateStory(ev);
    if (ev.kind === 'chase') return updateChase(ev);
    if (ev.kind === 'item') {
      if (!ev.done && ev.t >= 0.8) {
        ev.done = true;
        const msg = grantLoot(ev.loot, ev.hidden ? 2 : 1);
        bubble('lead', 'ACHOU!', { accent: '#e0a040', color: '#e0a040', life: 1.2 });
        toast(`${ev.hidden ? 'Achou escondido' : 'Achou'}: ${msg}!`, 3, { kind: 'success' });
        log(`${name(G.getLead(state))} achou ${msg}.`);
        save(); sync();
      }
      if (ev.t >= 1.8) { sim.event = null; setPhase('walk'); }
      return;
    }
    if (!ev.bit && ev.t >= ev.biteAt) { ev.bit = true; bubble('lead', '!', { accent: '#c0402e', color: '#e06a52', life: 0.7 }); }
    if (ev.bit && !ev.done && ev.t >= ev.biteAt + 0.6) {
      ev.done = true;
      const r = Math.random();
      if (r < 0.55) { // fisgou um bicho: ele sai da poça pra lutar
        const wild = G.rollFish(state, ev.liquid);
        const pondX = ev.x - sim.scroll + ev.w / 2 - BOX / 2;
        sim.event = null;
        delete sim.bubbles.lead;
        startEncounter(wild, pondX);
        return;
      }
      if (r < 0.85) { // um item (loot da poça em shared/world.js)
        const msg = grantLoot(ev.loot);
        bubble('lead', 'PESCOU!', { accent: '#e0a040', color: '#e0a040', life: 1.4 });
        toast(`Pescou: ${msg}!`, 3, { kind: 'success' });
      } else {
        bubble('lead', 'NADA…', { accent: '#6a6f66', color: '#a8b0a8', life: 1.4 });
      }
      ev.endAt = ev.t + 1.4;
      save(); sync();
    }
    if (ev.done && ev.t >= ev.endAt) { sim.event = null; setPhase('walk'); }
  }
  /** Desenho do evento por cima dos bichos: a cápsula subindo ao pegar o item, ou a vara de pesca. */
  function drawEventFx() {
    const ev = sim.event;
    if (ev && ev.kind === 'chase') drawChase(ev);
    if (ev && ev.kind === 'item' && ev.t >= 0.35 && ev.t < 0.9) {
      const k = (ev.t - 0.35) / 0.55;
      drawGroundItem({ ...ev, hidden: false }, ev.x - sim.scroll, snap(k * 28), 1 - k * k);
    }
    drawFishing();
  }
  /** Vara e linha da pescaria. */
  function drawFishing() {
    const ev = sim.event;
    if (!ev || ev.kind !== 'pond') return;
    const tipX = leadX + BOX + 4, tipY = FEET - 40;
    ctx.fillStyle = '#7c5236'; // vara
    for (let i = 0; i < 6; i++) ctx.fillRect(snap(leadX + BOX - 12 + i * 3), snap(FEET - 22 - i * 3), 2, 2);
    const pondCx = ev.x - sim.scroll + ev.w / 2;
    const cast = Math.min(1, ev.t / 0.5);
    let bx = tipX + (pondCx - 10 - tipX) * cast, by = tipY + (POND_Y - 4 - tipY) * cast - Math.sin(Math.PI * cast) * 24;
    if (cast >= 1) by += ev.bit && !ev.done ? 4 : (Math.floor(sim.anim * 3) % 2) * 2; // boia mexendo; afunda quando morde
    ctx.fillStyle = 'rgba(240,240,240,.8)'; // linha (pontinhos de 2 px)
    const n = 10;
    for (let i = 1; i < n; i++) {
      const k = i / n;
      ctx.fillRect(snap(tipX + (bx - tipX) * k), snap(tipY + (by - tipY) * k + Math.sin(Math.PI * k) * 6), 2, 2);
    }
    if (cast >= 1 && ev.liquid !== 'lava') { // ondinhas saindo da boia
      ctx.fillStyle = '#d8eeff';
      for (let k = 0; k < 2; k++) {
        const ph = (sim.anim * 0.8 + k * 0.5) % 1, r = 4 + ph * 14;
        ctx.globalAlpha = 0.6 * (1 - ph);
        ctx.fillRect(snap(bx + 2 - r), snap(POND_Y - 2), 4, 2); ctx.fillRect(snap(bx + 2 + r - 4), snap(POND_Y - 2), 4, 2);
        ctx.fillRect(snap(bx + 2 - r * 0.6), snap(POND_Y + 0), 4, 2); ctx.fillRect(snap(bx + 2 + r * 0.6 - 4), snap(POND_Y + 0), 4, 2);
      }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = '#e83a3a'; ctx.fillRect(snap(bx), snap(by - 2), 4, 2); // boia
    ctx.fillStyle = '#f5f5f4'; ctx.fillRect(snap(bx), snap(by), 4, 2);
  }

  // ---------- Voo entre lugares (como o Voar dos portáteis da 3ª geração) ----------
  // Saída: os outros da equipe voltam pra cápsula; a ave sai da cápsula do líder pequena e cresce subindo
  // num arco, acelerando, até sumir no alto; volta num mergulho de trás pra frente, o líder pula e monta
  // no ponto mais baixo e os dois somem no alto à frente, entrando no clarão branco (o lugar troca ali).
  // Chegada: a ave entra mergulhando de trás com o líder montado; no ponto mais baixo ele pula no chão e
  // ela segue e some à frente; aí ela volta do alto num arco, freando e encolhendo, pra dentro da cápsula,
  // e a equipe reaparece. Depois vem a plaquinha com o nome do lugar. Os arcos, velocidades, escala e
  // giro vêm do original (espelhados: lá a ave vai pra esquerda, aqui pra frente). Sem faixa visível
  // (recolhida/sem inicial) troca na hora.
  // A ave: ui/fly.png na pasta de sprites (quadros lado a lado ou um embaixo do outro; sprites.json:
  // frames, fps, scale, facing, dive = quadro do mergulho, flap = quadros batendo asa, mount = pés de quem
  // monta no quadro) ou a pixel art abaixo.
  const FLY = {
    recall: 0.1,                     // os outros voltam pra cápsula
    pose: [0, 0.25],                 // pulinho do líder (pose do golpe)
    leave: [0.3, 0.75],              // ave sai da cápsula e sobe
    swoop: [0.85, 1.75],             // mergulho que pega o líder
    hopAt: 0.25, attachAt: 18 / 32,  // (fração do mergulho) pulo do líder e hora de montar
    fadeIn: 1.35, swap: 1.75, fadeOut: 1.9, fadeLen: 0.5,
    swoopIn: [1.9, 2.8],             // chegada montado
    releaseAt: 17 / 32, hopLen: 0.3, // (fração) solta o líder; pulo até o chão
    ret: [2.95, 3.45],               // ave volta pra cápsula
    end: 3.7,
  };
  // Ave gordinha, 20×14 (desenho próprio): o contorno, corpo azul-marinho, asa, barriga, olho e bico.
  const BIRD_PAL = { o: '#0c0e1a', B: '#222a52', M: '#2e3a70', L: '#4a5c9c', b: '#3a4880', w: '#f2f0e6', k: '#0c0e1a', y: '#e8a030', Y: '#b06a20' };
  const BIRD_ROWS = [
    [ // asas pra cima
      '......oo............',
      '.....oLMo...........',
      '....oLMMo...........',
      '....oMMMo.....ooo...',
      '...oLMMMo....oBBBo..',
      '...oMMMMo...oBBwkBo.',
      '..oLMMMooooBBBBBBoyy',
      '.oBMMMoBBBBBBBBBBoYy',
      'oBBBBBBBBBBBBBBBBo..',
      'oBBbbbbbbbbbbbBBo...',
      '.oBBbbbbbbbbbBBo....',
      '..ooBBBBBBBBBoo.....',
      '....oooooooo........',
      '....yy...yy.........',
    ],
    [ // asas pra baixo
      '....................',
      '....................',
      '....................',
      '.............ooo....',
      '............oBBBo...',
      '...........oBBwkBo..',
      '.....ooooooBBBBBBoyy',
      '...ooBBBBBBBBBBBBoYy',
      '..oBBBBBBBBBBBBBBo..',
      '.oBLMMMMbbbbbbBBo...',
      'oLMMMMMoobbbbBBo....',
      'oMMMMMo..ooBBBo.....',
      '.oMMMo....oooo......',
      '..ooo....yy.yy......',
    ],
  ];
  const birdArt = BIRD_ROWS.map((rows) => {
    const c = document.createElement('canvas');
    c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext('2d');
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (!BIRD_PAL[ch]) return;
      g.fillStyle = BIRD_PAL[ch];
      g.fillRect(x, y, 1, 1);
    }));
    return c;
  });
  /** Folha da ave: quadros, escala, lado pra onde olha, quadro de mergulho e de bater asa, montaria. */
  function birdSheet() {
    const custom = A.image('ui/fly.png');
    if (!custom) return { src: null, n: 2, fw: 20, fh: 14, k: 4, left: false, flap: [0, 1], dive: null, fps: 10, mount: null };
    const cfg = A.cfgOf('ui/fly.png');
    const vert = custom.height > custom.width;
    const auto = vert ? Math.round(custom.height / custom.width) : Math.round(custom.width / custom.height);
    const n = Math.max(1, cfg.frames || auto);
    const fw = vert ? custom.width : Math.floor(custom.width / n), fh = vert ? Math.floor(custom.height / n) : custom.height;
    const all = [...Array(n).keys()];
    const dive = Number.isInteger(cfg.dive) ? cfg.dive : null;
    const flap = Array.isArray(cfg.flap) && cfg.flap.length ? cfg.flap : all.filter((i) => i !== dive);
    return { src: custom, vert, n, fw, fh, k: cfg.scale || 2, left: cfg.facing === 'left', flap, dive, fps: cfg.fps || 10, mount: cfg.mount || null };
  }
  /**
   * Desenha a ave com o centro em (cx, cy), olhando pra frente. frame: 'flap' | 'dive'; s = escala extra;
   * rot = giro (radianos, negativo = bico pra cima). Com rider, quem monta vai nas costas (mount).
   */
  function drawBird(cx, cy, { frame = 'flap', s = 1, rot = 0, rider = null } = {}) {
    const B = birdSheet();
    let fi = B.flap[Math.floor(sim.anim * B.fps) % B.flap.length];
    if (frame === 'dive') {
      if (B.dive != null) fi = B.dive;
      else rot += Math.PI / 2; // sem quadro de mergulho: bico pra baixo
    }
    const src = B.src || birdArt[fi % birdArt.length];
    const sx = B.src && !B.vert ? fi * B.fw : 0, sy = B.src && B.vert ? fi * B.fh : 0;
    const w = B.fw * B.k * s, h = B.fh * B.k * s;
    if (w < 1) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(snap(cx), snap(cy));
    if (rot) ctx.rotate(rot);
    if (B.left) ctx.scale(-1, 1); // desenhada olhando pra esquerda: espelha pra olhar pra frente
    ctx.drawImage(src, sx, sy, B.fw, B.fh, Math.round(-w / 2), Math.round(-h / 2), Math.round(w), Math.round(h));
    ctx.restore();
    if (rider) { // pés no ponto de montaria (ou no meio das costas, sem mount)
      const m = Array.isArray(B.mount) ? (Array.isArray(B.mount[0]) ? B.mount[fi % B.mount.length] : B.mount) : [B.fw / 2, B.fh * 0.3];
      const mx = cx + (B.left ? B.fw / 2 - m[0] : m[0] - B.fw / 2) * B.k * s, my = cy + (m[1] - B.fh / 2) * B.k * s;
      sprite(rider.species, rider.shiny, mx - BOX / 2, { dy: my - FEET, shadow: false });
    }
  }
  /** Distância (y) do centro da ave até os pés de quem monta. */
  function birdMountDy() {
    const B = birdSheet();
    const m = Array.isArray(B.mount) ? (Array.isArray(B.mount[0]) ? B.mount[0] : B.mount) : [B.fw / 2, B.fh * 0.3];
    return (m[1] - B.fh / 2) * B.k;
  }
  // Clarão da janela inteira (HTML por cima de tudo, até do card).
  const flashEl = document.createElement('div');
  flashEl.style.cssText = 'position:fixed;inset:0;background:#fbfaf2;opacity:0;pointer-events:none;z-index:2147483647';
  document.body.appendChild(flashEl);

  function startFly(to) {
    const z = G.zoneById(to);
    if (!z) return;
    if (!state.starterChosen || state.settings.collapsed) { arrive(to); return; }
    sim.fly = { to, t: 0, swapped: false };
    setPhase('fly');
    log(`${name(G.getLead(state))} voou para ${z.name}.`);
    sync();
  }
  /** Troca de lugar de verdade (no meio do clarão). */
  function arrive(to) {
    state.zone = to;
    sim.scroll = 0;
    sim.doneEvents.clear();
    sim.event = null;
    sim.chase = null; // lendário que se esconde: a contagem é por visita
    sim.areaBanner = { name: G.zoneById(to).name, t: 0 };
    sim.encounterAt = nextEncounter();
    save(); sync();
  }
  function updateFly(dt) {
    const f = sim.fly;
    if (!f) { setPhase('walk'); flashEl.style.opacity = 0; return; }
    f.t += dt;
    if (!f.swapped && f.t >= FLY.swap) { f.swapped = true; arrive(f.to); }
    const t = f.t;
    flashEl.style.opacity = t < FLY.fadeIn ? 0 : t < FLY.swap ? (t - FLY.fadeIn) / (FLY.swap - FLY.fadeIn)
      : t < FLY.fadeOut ? 1 : t < FLY.fadeOut + FLY.fadeLen ? 1 - (t - FLY.fadeOut) / FLY.fadeLen : 0;
    if (t >= FLY.end) { sim.fly = null; flashEl.style.opacity = 0; setPhase('walk'); sim.encounterAt = nextEncounter(); }
  }
  const inSpan = (t, [a, b]) => t >= a && t < b;
  const spanK = (t, [a, b]) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  /** Os outros da equipe ficam na cápsula do começo do voo até a ave voltar pra ela. */
  const flyMatesHidden = () => sim.phase === 'fly' && sim.fly && sim.fly.t >= FLY.recall && sim.fly.t < FLY.ret[1];
  /** Líder no voo: { hidden } quando está montado (ou fora da tela), ou { dy } do pulo; null fora do voo. */
  function flyLead() {
    const f = sim.phase === 'fly' && sim.fly;
    if (!f) return null;
    const t = f.t, S = FLY.swoop, I = FLY.swoopIn;
    const attach = S[0] + FLY.attachAt * (S[1] - S[0]), release = I[0] + FLY.releaseAt * (I[1] - I[0]);
    if (t >= attach && t < release) return { hidden: true };
    if (inSpan(t, FLY.pose)) return { dy: -Math.round(Math.sin(spanK(t, FLY.pose) * Math.PI) * 10) };
    const hop0 = S[0] + FLY.hopAt * (S[1] - S[0]);
    if (t >= hop0 && t < attach) return { dy: -Math.round(Math.sin(((t - hop0) / (attach - hop0)) * Math.PI / 2) * FLY_HOP) }; // pula até a ave
    if (t >= release && t < release + FLY.hopLen) { // pula pra fora: sobe um pouco e cai no chão
      const u = (t - release) / FLY.hopLen;
      return { dy: Math.round(-FLY_HOP - 36 * u + (FLY_HOP + 36) * u * u) };
    }
    return { dy: 0 };
  }
  const FLY_HOP = 32; // altura dos pés de quem monta no ponto mais baixo (a barriga da ave não raspa no chão)
  /**
   * Mergulho do original: meia elipse de trás (alto) até o líder e pra frente (alto). Aqui as pontas saem da
   * tela dos dois lados e o ponto de montar (frac do caminho) cai bem em cima do líder, à altura feetY.
   */
  function swoopPos(k, frac, feetY) {
    const home = leadX + BOX / 2;
    const th = k * Math.PI, ta = frac * Math.PI, ca = Math.cos(ta);
    const rb = (home - fieldX0 + 50) / (1 - ca), ra = (DW + 70 - home) / (1 + ca); // de trás: logo atrás do card
    const r = rb + (ra - rb) * (1 - Math.cos(th)) / 2;
    const yTop = -34, ya = feetY - birdMountDy();
    const depth = (ya - yTop) / Math.sin(ta);
    return { x: home - r * (Math.cos(th) - ca), y: yTop + depth * Math.sin(th) };
  }
  /** Onde está a ave e como: { x, y (centro), frame, s, rot, rider } ou null fora da tela. */
  function birdState(f) {
    const t = f.t, lead = G.getLead(state);
    const px = leadX + BOX / 2, py = FEET - 24; // centro do líder (de onde sai a cápsula)
    if (inSpan(t, FLY.leave)) { // sai da cápsula: pequena, crescendo, bico pra cima, acelerando num arco (raio 120)
      const k = spanK(t, FLY.leave), a = (90 + 92 * k * k) * Math.PI / 180;
      return { x: px - 230 * Math.cos(a), y: py - (py + 46) * (1 - Math.sin(a)), s: Math.min(1.5, 0.08 + 1.6 * k), rot: -42 * Math.PI / 180 };
    }
    const S = FLY.swoop;
    if (inSpan(t, S)) {
      const k = spanK(t, S);
      return { ...swoopPos(k, FLY.attachAt, FEET - FLY_HOP), rider: k >= FLY.attachAt ? lead : null };
    }
    const I = FLY.swoopIn;
    if (inSpan(t, I)) {
      const k = spanK(t, I);
      return { ...swoopPos(k, FLY.releaseAt, FEET - FLY_HOP), rider: k < FLY.releaseAt ? lead : null };
    }
    if (inSpan(t, FLY.ret)) { // volta pra cápsula: do alto, arco estreito, freando e encolhendo, de bico pra baixo
      const k = spanK(t, FLY.ret), e = 1 - Math.pow(1 - k, 2.5);
      const a = (337.5 + 84.4 * e) * Math.PI / 180;
      return { x: px + (26 - 32 * Math.cos(a)) * 1.5, y: py + (-112 + 120 * Math.sin(a)) * 1.15, frame: 'dive', s: Math.max(0.14, 1 - k * 1.1) };
    }
    return null;
  }
  /** Puf (troca bicho <-> ave), ave com a sombra, e a plaquinha com o nome do lugar. */
  function drawFlyFx(team) {
    const f = sim.fly;
    if (f && sim.phase === 'fly') {
      const b = birdState(f);
      if (b) {
        const near = Math.max(0, 1 - (FEET - b.y) / 140) * Math.min(1, b.s ?? 1); // sombra no chão, menor quanto mais alto
        if (near > 0.05) footShadow(b.x, FEET, 56 * near, near);
        drawBird(b.x, b.y, b);
      }
      // puf (cápsula abrindo/fechando): os outros saindo e voltando, a ave saindo e voltando
      const mx = team.map(({ x }) => x + BOX / 2), lx = leadX + BOX / 2;
      for (const [at, xs] of [[FLY.recall - 0.05, mx], [FLY.leave[0] - 0.05, [lx]], [FLY.ret[1] - 0.05, [lx, ...mx]]]) {
        const k = (f.t - at) / 0.3;
        if (k < 0 || k > 1) continue;
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = '#f5f2e8';
        for (const cx of xs) {
          const cy = FEET - 22, r = 10 + k * 20;
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            const sz = snap(8 - k * 4);
            ctx.fillRect(snap(cx + Math.cos(ang) * r - sz / 2), snap(cy + Math.sin(ang) * r * 0.7 - sz / 2), sz, sz);
          }
        }
        ctx.globalAlpha = 1;
      }
    }
    // plaquinha do lugar (entra descendo, fica e sai), como a placa de área dos portáteis
    const bn = sim.areaBanner;
    if (bn) {
      const k = bn.t < 0.25 ? bn.t / 0.25 : bn.t > 2.6 ? Math.max(0, 1 - (bn.t - 2.6) / 0.3) : 1;
      if (k > 0) {
        const label = bn.name.toUpperCase();
        const w = snap(measure(label, 12) + 24), h = 22;
        const x = snap((fieldX0 + DW) / 2 - w / 2), y = snap(GROUND_Y - 64 - (1 - k) * 12);
        ctx.globalAlpha = k;
        ctx.fillStyle = '#0a0c0e'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
        ctx.fillStyle = '#12161a'; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#e0a040'; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + h - 2, w, 2);
        text(label, x + w / 2, y + 5, { size: 12, color: '#ead9b0' });
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---------- Sprites: recortados, nunca reduzidos, em escala inteira ----------
  const trimCache = new WeakMap();
  /** Caixa útil (sem margem transparente) da folha: a maior entre os quadros, pra não "pular". */
  function sheetBox(sheet) {
    const hit = trimCache.get(sheet.src);
    if (hit) return hit;
    const fw = sheet.fw, fh = sheet.fh, frames = sheet.frames || 1;
    let box = { x: 0, y: 0, w: fw, h: fh };
    try {
      const c = document.createElement('canvas');
      c.width = fw; c.height = fh;
      const g = c.getContext('2d', { willReadFrequently: true });
      let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
      for (let f = 0; f < frames; f++) {
        g.clearRect(0, 0, fw, fh);
        g.drawImage(sheet.src, f * fw, 0, fw, fh, 0, 0, fw, fh);
        const d = g.getImageData(0, 0, fw, fh).data;
        for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
          if (d[(y * fw + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
      }
      if (x1 >= 0) box = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    } catch { /* imagem ainda carregando: usa a folha inteira */ return box; }
    trimCache.set(sheet.src, box);
    return box;
  }
  /**
   * Tamanho na tela (px do design) de um pixel do sprite: 2 por pixel de arte, nunca menor que 1.
   * Conta pela altura do quadro inteiro (não do recorte), pra todos os bichos do mesmo tamanho de
   * folha saírem na mesma escala (um bicho baixinho não pode virar gigante).
   */
  function spriteScale(sheet) {
    const art = Math.max(1, Math.floor(24 / sheet.fh));     // folha 12 px -> 2 pixels de arte por pixel
    return Math.max(1, Math.round(art * (sheet.size || 1))) * 2;
  }

  /** Sombra de pixel embaixo do bicho: elipse de 4 linhas, azulada e translúcida. */
  function footShadow(cx, feetY, spriteW, alpha = 1) {
    const P = 2, hw = Math.max(6, snap(spriteW * 0.36)), x = snap(cx), y = snap(feetY) - P;
    ctx.fillStyle = `rgba(28,36,60,${(0.3 * alpha).toFixed(2)})`;
    ctx.fillRect(x - hw + 2 * P, y, hw * 2 - 4 * P, P);
    ctx.fillRect(x - hw, y + P, hw * 2, 2 * P);
    ctx.fillRect(x - hw + 2 * P, y + 3 * P, hw * 2 - 4 * P, P);
  }

  /** Quem anda atrás do líder (e onde), conforme "só o líder" / "equipe toda". */
  // ---------- Ovos na equipe e eclosão (ui/hatch.png: quadros 32×32 lado a lado) ----------
  // Sequência do hatch.json: [quadro, ms]. Pode trocar no sprites.json ("ui/hatch.png": { "sequencia": [...] }).
  const HATCH_SEQ = [[0,700],[1,110],[0,110],[2,110],[0,110],[1,110],[0,110],[2,110],[0,110],[0,500],[3,120],[4,100],[3,100],[5,100],[3,100],[4,100],[3,100],[5,100],[3,100],[3,450],[6,120],[7,80],[6,80],[8,80],[6,80],[7,80],[6,80],[8,80],[6,80],[7,80],[6,80],[8,80],[6,80],[6,300],[9,60],[6,60],[10,60],[6,60],[9,60],[6,60],[10,60],[6,60],[6,200],[16,70],[11,200],[14,50],[11,50],[15,50],[11,50],[14,50],[11,50],[15,50],[11,50],[14,50],[11,50],[15,50],[11,50],[14,50],[11,50],[15,50],[11,50],[16,50],[11,50],[16,50],[17,70],[18,70],[17,50],[18,90],[19,70],[20,70],[21,70],[22,70],[23,90],[24,90]];
  const HATCH_POP_FRAME = 19; // 'estouro0': os cacos saem e o filhote aparece
  const HATCH = (() => {
    const total = HATCH_SEQ.reduce((a, [, ms]) => a + ms, 0);
    let pop = 0;
    for (const [f, ms] of HATCH_SEQ) { if (f === HATCH_POP_FRAME) break; pop += ms; }
    return { total, pop };
  })();
  const EGG_STAGE = [0, 3, 6, 11]; // ovo inteiro -> rachaduras (cada um com _esq e _dir logo depois)
  const hatchToast = (c) => toast(`O ovo chocou! Nasceu um ${name(c)}${c.gender ? (c.gender === 'F' ? ' ♀' : ' ♂') : ''}!`, 4);
  /** Desenha o quadro f do hatch.png com a caixa de 64 px começando em x (o pé do ovo no chão). */
  function hatchFrame(f, x) {
    const im = A.image('ui/hatch.png');
    if (im && im.complete !== false && (im.naturalWidth || im.width)) {
      ctx.drawImage(im, f * 32, 0, 32, 32, snap(x), FEET - 56, 64, 64);
      return;
    }
    const eg = A.image('creatures/0egg.png'); // sem a tira: o ovo parado
    if (eg && f < HATCH_POP_FRAME && (eg.naturalWidth || eg.width)) {
      const [cx, cy, cw, ch] = (A.cfgOf('creatures/0egg.png').crop) || [0, 0, eg.width, eg.height];
      ctx.drawImage(eg, cx, cy, cw, ch, snap(x + 32 - cw), FEET - ch * 2, cw * 2, ch * 2);
    }
  }
  /** Ovos levados na equipe: vão no fim da fila, pulando junto, mais rachados quanto mais perto de chocar. */
  function drawTeamEggs(walking, tick) {
    if (state.settings.showTeam === false) return;
    const eggs = G.teamEggs(state);
    const n0 = state.team.length; // posição na fila logo depois do último bicho
    eggs.forEach((e, j) => {
      const x = leadX - GAP * (n0 + j) - (n0 + j === 1 ? 2 : 0);
      if (x < -BOX) return;
      const st = Math.min(3, Math.floor((e.progress / e.need) * 4));
      const period = 3.2 - st * 0.7, ph = (sim.anim + j * 0.9) % period;
      const f = EGG_STAGE[st] + (ph < 0.11 ? 1 : ph >= 0.22 && ph < 0.33 ? 2 : 0); // balança de vez em quando
      footShadow(x + BOX / 2, FEET, 26);
      ctx.save();
      if (walking && (tick + j) % 2 === 0) ctx.translate(0, -2);
      hatchFrame(f, x);
      ctx.restore();
    });
  }
  /** A eclosão: o ovo balança, racha, brilha e estoura; o filhote aparece no estouro, com os cacos por cima. */
  function drawHatchFx(team) {
    const hf = sim.hatchFx;
    if (!hf) return;
    for (const q of sim.hatchQueue || []) { // na fila: ovo rachado esperando a vez
      const m = team.find((t) => t.c.uid === q.c.uid);
      if (m && m.x > -BOX) { footShadow(m.x + BOX / 2, FEET, 26); hatchFrame(EGG_STAGE[3], m.x); }
    }
    const seq = (A.cfgOf('ui/hatch.png').sequencia) || HATCH_SEQ;
    let acc = 0, f = null;
    for (const [fr, ms] of seq) { acc += ms; if (hf.t < acc) { f = fr; break; } }
    if (f == null) return;
    const m = team.find((t) => t.c.uid === hf.c.uid);
    const x = m ? m.x : leadX - GAP * Math.max(1, state.team.length - 1);
    if (x < -BOX) return;
    if (hf.t < HATCH.pop) footShadow(x + BOX / 2, FEET, 26);
    hatchFrame(f, x);
  }

  function mates(lead) {
    if (state.settings.showTeam === false) return [];
    return state.team.filter((c) => c !== lead).map((c, i) => ({ c, x: leadX - GAP * (i + 1) - (i === 0 ? 2 : 0) })).filter((m) => m.x > -BOX);
  }

  const HP_FILL = (r) => (r < 0.25 ? ['#c84038', '#f88868'] : r < 0.5 ? ['#d89838', '#f8d070'] : ['#48a850', '#98e070']);

  /** Faísca em "+" de 4 px (captura). */
  function spark(x, y) {
    ctx.fillStyle = '#fff6a8';
    for (const [dx, dy] of [[0, 0], [0, -4], [0, 4], [-4, 0], [4, 0]]) ctx.fillRect(Math.round(x + dx), Math.round(y + dy), 4, 4);
  }

  // avanço no ataque: o líder vai 20 px pra frente, o selvagem 16 px pra trás (pro lado do líder)
  // ---------- Alça de largura: o rolo do mapa ----------
  // A faixa é o mapa desenrolado (como o Town Map do FireRed): na borda aberta fica o rolo, um tubo roxo
  // com tampas e pinos dourados e a beirada do papel saindo dele. Mouse em cima: clareia; arrastando, as
  // listras giram como se o rolo estivesse enrolando/desenrolando. Pixel art em 2 unidades por pixel.
  const ROLL_W = 24; // largura do rolo (e da área de pegar), em unidades do design
  const ROLL = {
    out: '#20182e', dark: '#3a2c74', mid: '#5846ac', light: '#8674dc', hl: '#beb2f6',
    gold: '#d8a828', goldHi: '#f8e070', goldLo: '#9a7016', goldOut: '#4e3a0e',
    paper: '#efdfb6', paperLo: '#c4aa7c',
  };
  function drawGrip() {
    if (!state.starterChosen) return;
    const P = 2, on = sim.gripHover || resizing;
    const x0 = groundW - ROLL_W, top = snap(FEET - 74), bot = 168;
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x0 + x * P, y, w * P, h); };
    ctx.save();
    // beirada do papel (o mapa entrando no rolo) e a sombra dele
    px(0, top + 8, 1, bot - top - 16, ROLL.paper);
    px(1, top + 8, 1, bot - top - 16, ROLL.paperLo);
    // tubo: colunas de sombreado (contorno, escuro, médio, claro, brilho...)
    const cols = [ROLL.out, ROLL.dark, ROLL.mid, ROLL.light, on ? '#e6e0ff' : ROLL.hl, ROLL.light, ROLL.mid, ROLL.dark, ROLL.out];
    cols.forEach((c, i) => px(2 + i, top + 6, 1, bot - top - 12, c));
    // listras do papel enrolado: giram enquanto arrasta
    const phase = resizing ? Math.floor(sim.anim * 24) % 6 : 0;
    ctx.globalAlpha = 0.35;
    for (let y = top + 8 + phase * P; y < bot - 8; y += 12) px(3, y, 7, 2, ROLL.out);
    ctx.globalAlpha = 1;
    // tampas douradas (em cima e embaixo) e os pinos
    for (const [cy, knobY] of [[top + 2, top - 2], [bot - 8, bot - 2]]) {
      px(4, knobY, 5, 4, ROLL.goldOut);
      px(5, knobY + (knobY < cy ? 0 : 0), 3, 2, on ? ROLL.goldHi : ROLL.gold);
      px(1, cy, 11, 6, ROLL.goldOut);
      px(2, cy + 1 * 1, 9, 4, ROLL.gold);
      px(2, cy + 1, 9, 1, ROLL.goldHi);
      px(3, cy + 4, 7, 1, ROLL.goldLo);
      if (on) px(5, cy + 1, 2, 1, '#fffbe0');
    }
    ctx.restore();
  }

  // ---------- Clima ----------
  // Clima natural do lugar (G.rollZoneWeather): sorteado ao chegar e de 3 a 6 minutos depois, andando. A
  // luta começa com ele; golpes e habilidades mudam o da luta (sim.field.weather). Desenhado por cima da cena.
  const WEATHER_COLOR = { chuva: '#8ab8f0', sol: '#f8c050', areia: '#d8b070', granizo: '#d8ecff' };
  function updateZoneWeather(dt) {
    if (sim.weatherZone !== state.zone || (sim.weatherT -= dt) <= 0) {
      const before = sim.zoneWeather;
      sim.zoneWeather = G.rollZoneWeather(state.zone);
      if (sim.weatherZone === state.zone && sim.zoneWeather !== before)
        log(sim.zoneWeather ? G.WEATHER[sim.zoneWeather].start : before ? G.WEATHER[before].end : '');
      sim.weatherZone = state.zone;
      sim.weatherT = G.rand(Math.random, 180, 360);
    }
  }
  function activeWeather() {
    if (sim.field && sim.bl) return sim.field.weather ? sim.field.weather.kind : null;
    return sim.phase === 'fly' ? null : sim.zoneWeather || null;
  }
  // partícula i: posição que se repete (sem guardar estado), andando com o tempo
  const wrap = (v, m) => ((v % m) + m) % m;
  function drawWeather() {
    const k = activeWeather();
    if (!k) return;
    const t = sim.anim, W = DW + 80, Hh = 250, top = -40;
    ctx.save();
    // só por cima do que já foi desenhado (a faixa é transparente em volta: o clima não pinta a área de trabalho)
    ctx.globalCompositeOperation = 'source-atop';
    const tint = { chuva: 'rgba(30,40,80,0.2)', sol: 'rgba(255,175,50,0.17)', areia: 'rgba(190,135,60,0.36)', granizo: 'rgba(190,215,245,0.16)' }[k];
    ctx.fillStyle = tint;
    ctx.fillRect(-40, top, W, Hh);
    if (k === 'chuva') {
      ctx.fillStyle = 'rgba(200,220,255,0.7)';
      for (let i = 0; i < 110; i++) {
        const x = wrap(i * 137.5 - t * 120, W) - 40, y = wrap(i * 53.3 + t * 520, Hh) + top;
        ctx.fillRect(snap(x), snap(y), 2, 10);
        ctx.fillRect(snap(x) - 2, snap(y) + 10, 2, 4);
      }
    } else if (k === 'granizo') {
      for (let i = 0; i < 45; i++) {
        const x = wrap(i * 151.7 - t * 60, W) - 40, y = wrap(i * 71.9 + t * 360, Hh) + top;
        ctx.fillStyle = 'rgba(120,150,200,0.7)'; ctx.fillRect(snap(x) - 2, snap(y) - 2, 8, 8);
        ctx.fillStyle = 'rgba(245,250,255,0.95)'; ctx.fillRect(snap(x), snap(y), 4, 4);
      }
    } else if (k === 'areia') {
      // faixas de poeira passando e rajadas de areia
      for (let j = 0; j < 3; j++) {
        const by = wrap(j * 83 + t * 9, Hh) + top;
        ctx.fillStyle = 'rgba(215,170,100,0.18)';
        ctx.fillRect(-40, snap(by), W, 22 + j * 6);
      }
      for (let i = 0; i < 200; i++) {
        const x = wrap(i * 97.3 - t * (340 + (i % 5) * 40), W) - 40, y = wrap(i * 41.7, Hh) + top + Math.sin(t * 3 + i) * 6;
        ctx.fillStyle = i % 4 ? 'rgba(245,215,155,0.95)' : 'rgba(140,100,50,0.85)';
        ctx.fillRect(snap(x), snap(y), i % 3 ? 10 : 6, 2);
      }
    } else if (k === 'sol') {
      // brilho descendo do alto e umas faíscas subindo devagar
      for (let j = 0; j < 5; j++) {
        ctx.fillStyle = `rgba(255,235,160,${0.09 - j * 0.015})`;
        ctx.fillRect(-40, top, W, 70 + j * 30);
      }
      ctx.fillStyle = 'rgba(255,240,180,0.7)';
      for (let i = 0; i < 18; i++) {
        const x = wrap(i * 173.1 + t * 10, W) - 40, y = Hh + top - wrap(i * 37.7 + t * 18, Hh);
        if ((Math.floor(t * 4) + i) % 3) ctx.fillRect(snap(x), snap(y), 2, 2);
      }
    }
    ctx.restore();
  }

  // ---------- Treinador na faixa ----------
  // Quem desafia (líder, Liga, treinador de rota) entra andando pelo lado aberto até ficar atrás do bicho
  // dele, com um "!" em cima, e fica de lado olhando pra equipe durante a luta. Acabou: ele fica no chão
  // e vai ficando pra trás quando a equipe volta a andar. Sprite: trainers/<nome>.png (tira de quadros
  // 16×32 do mapa: 0 frente, 1 costas, 2 de lado olhando pra esquerda, 7-8 andando de lado).
  const TRAINER_WALK_S = 0.9;
  function trainerEnters() {
    const sg = gymStage();
    sim.trainerFx = sg ? { names: sg.sprite || [], t: 0, out: null } : null;
  }
  function trainerSheet(names) {
    for (const n of names || []) {
      const img = A.image(`trainers/${n}.png`);
      if (img && img.width) return img;
    }
    return null;
  }
  function drawTrainer() {
    const fx = sim.trainerFx;
    if (!fx) return;
    const img = trainerSheet(fx.names);
    if (!img) return;
    if (!sim.gym && !fx.out) fx.out = { scroll: drawScroll }; // acabou: fica parado no chão do mundo
    const base = wildTargetX + BOX + 26; // longe o bastante pros selos de tipo do bicho não cobrirem a cabeça
    let x = base, walking = false;
    if (fx.out) {
      x = base - (drawScroll - fx.out.scroll);
      if (x < -48 || sim.phase === 'fly') { sim.trainerFx = null; return; }
    } else if (fx.t < TRAINER_WALK_S) {
      const kk = fx.t / TRAINER_WALK_S;
      x = enterX + (base - enterX) * kk;
      walking = true;
    }
    // largura do quadro: a tira tem 9 ou 10 quadros (3 nos líderes) de 16 ou de 32 px (bicicleta, prancha...)
    const fh = img.height, n16 = img.width / 16, n32 = img.width / 32;
    const fw = [9, 10].includes(n16) ? 16 : [9, 10].includes(n32) ? 32 : [1, 2, 3].includes(n16) ? 16 : fh;
    const frames = Math.max(1, Math.floor(img.width / fw));
    // andando: 7, 2, 8, 2 (quando a tira tem os passos); parado: 2 (de lado); tira curta: o último que tiver
    const side = Math.min(2, frames - 1);
    const step = Math.floor(fx.t * 8) % 4;
    const f = walking && frames >= 9 ? [7, side, 8, side][step] : side;
    const dw = fw * 2, dh = fh * 2;
    const px = snap(x + 16 - dw / 2), py = snap(FEET - dh + (walking && frames < 9 && step % 2 ? -2 : 0)); // centrado (quadro de 32 = moto)
    footShadow(px + dw / 2, FEET, dw);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, f * fw, 0, fw, fh, px, py, dw, dh);
    ctx.restore();
    // "!" de quem viu você (logo depois de chegar)
    if (!fx.out && fx.t >= TRAINER_WALK_S && fx.t < TRAINER_WALK_S + 1.2) {
      const bx = px + dw / 2 - 6, by = py - 18;
      ctx.fillStyle = '#0a0c0e'; ctx.fillRect(bx - 2, by - 2, 16, 18);
      ctx.fillStyle = '#f2ecd8'; ctx.fillRect(bx, by, 12, 14);
      ctx.fillStyle = '#c0402e'; ctx.fillRect(bx + 4, by + 2, 4, 6); ctx.fillRect(bx + 4, by + 10, 4, 2);
    }
  }

  // ---------- Transform e armadilhas do chão ----------
  // Transformado (Ditto/Mew com Transform): desenha o sprite do alvo meio transparente, pulsando de leve
  // e um pouco lavado, pra dar pra ver que é uma cópia. Logo depois do golpe, pisca entre as duas formas.
  const TF_FILTER = 'saturate(0.7) brightness(1.12)';
  const tfBattler = (c) => [sim.bl, sim.bw].find((b) => b && b.tf && b.c.uid === c.uid) || null;
  function tfAlpha(who) {
    const b = who === 'lead' ? sim.bl : sim.bw, c = who === 'lead' ? G.getLead(state) : sim.wild;
    if (!b || !b.tf || !c || b.c.uid !== c.uid) return 1;
    const fx = sim.tfFx && sim.tfFx.who === who && sim.tfFx.t < 0.6 ? sim.tfFx : null;
    if (fx) return 0.25 + 0.75 * (fx.t / 0.6); // aparece aos poucos
    return 0.74 + 0.08 * Math.sin(sim.anim * 3);
  }
  const ROCK_ART = ['..##..', '.#ab#.', '#abbc#', '#bbcc#', '.#cc#.', '..##..'];
  const ROCK_COL = { '#': '#2a2418', a: '#efe2c0', b: '#b0a07a', c: '#6e5e42' };
  /** Teia (Sticky Web) vista de lado: raios e anéis numa elipse achatada, com sombra pra destacar do chão. */
  function drawWeb(cx, cy) {
    const pts = new Set();
    const put = (u, v) => pts.add(`${snap(cx + u * 40)},${snap(cy + v * 7)}`);
    for (let k = 0; k < 8; k++) { // raios
      const ang = (k / 8) * Math.PI * 2;
      for (let r = 0.12; r <= 1.001; r += 0.08) put(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    for (const r of [0.35, 0.68, 1]) // anéis
      for (let k = 0; k < 64; k++) { const ang = (k / 64) * Math.PI * 2; put(Math.cos(ang) * r, Math.sin(ang) * r); }
    const list = [...pts].map((p) => p.split(',').map(Number));
    ctx.fillStyle = 'rgba(20, 18, 30, 0.45)';
    for (const [x, y] of list) ctx.fillRect(x, y + 2, 2, 2);
    ctx.fillStyle = 'rgba(248, 246, 236, 0.9)';
    for (const [x, y] of list) ctx.fillRect(x, y, 2, 2);
  }
  /** Espinhos no chão (uma fileira por camada) e pedras pontudas flutuando em volta de cada lado armado. */
  function drawHazards() {
    if (!sim.field || !sim.bl) return;
    for (const who of ['lead', 'wild']) {
      const hz = sim.field[who];
      if (!G.hasHazards(hz)) continue;
      const x0 = snap(who === 'lead' ? leadX : sim.wildX);
      for (let l = 0; l < hz.spikes; l++) {
        for (let i = 0; i < 4; i++) {
          const sx = x0 + 6 + i * 14 + (l % 2) * 7, sy = FEET + 4 + l * 4;
          ctx.fillStyle = '#3a3e38';
          ctx.fillRect(sx - 1, sy - 6, 8, 2); ctx.fillRect(sx, sy - 8, 6, 2); ctx.fillRect(sx + 1, sy - 10, 4, 2); ctx.fillRect(sx + 2, sy - 12, 2, 2);
          ctx.fillStyle = '#a8aca2';
          ctx.fillRect(sx + 1, sy - 8, 4, 2); ctx.fillRect(sx + 2, sy - 10, 2, 2);
        }
      }
      if (hz.web) drawWeb(x0 + BOX / 2, FEET + 3); // teia achatada no chão, embaixo dos espinhos
      for (let l = 0; l < (hz.toxic || 0); l++) { // espinhos venenosos: roxos, entre os comuns
        for (let i = 0; i < 3; i++) {
          const sx = x0 + 13 + i * 14 + (l % 2) * 7, sy = FEET + 6 + l * 4;
          ctx.fillStyle = '#2e1838';
          ctx.fillRect(sx, sy - 6, 6, 2); ctx.fillRect(sx + 1, sy - 8, 4, 2); ctx.fillRect(sx + 2, sy - 10, 2, 2);
          ctx.fillStyle = '#b060d0';
          ctx.fillRect(sx + 2, sy - 8, 2, 2);
          ctx.fillStyle = '#e0a0f0';
          ctx.fillRect(sx + 2, sy - 6, 2, 2);
        }
      }
      if (hz.rocks) { // lascas de pedra flutuando em volta, subindo e descendo devagar
        const spots = [[-10, 40], [60, 54], [-2, 70], [52, 30]];
        spots.forEach(([dx, h], i) => {
          const rx = x0 + dx, ry = snap(FEET - h + Math.sin(sim.anim * 2 + i * 1.7) * 3);
          ROCK_ART.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) {
            const col = ROCK_COL[row[xx]];
            if (col) { ctx.fillStyle = col; ctx.fillRect(rx + xx * 2, ry + yy * 2, 2, 2); }
          } });
        });
      }
    }
  }

  function lungeOffset(who) {
    if (!sim.lunge || sim.lunge.who !== who) return 0;
    return snap(Math.sin((Math.PI * sim.lunge.t) / 0.25) * (who === 'lead' ? 20 : 16));
  }
  const hurt = (who) => sim.hit && sim.hit.who === who && sim.hit.t < 0.25;

  /**
   * Tem luta acontecendo? Do encontro até o fim da captura/fuga (enquanto há selvagem em campo).
   * Evolução só fora dela, a não ser a que tiver inBattle: true no species.js (megas).
   */
  const inBattle = () => !!sim.wild;

  /** Evolução manual ligada e já dá pra evoluir esse bicho (por nível + condições)? */
  const canEvolve = (c) => state.settings.autoEvolve === false && G.availableEvolutions(c, { zone: state.zone }).length > 0;
  /** Avisa uma vez quando alguém da equipe pode evoluir (evolução manual). */
  function noticeEvolutions() {
    for (const c of state.team) {
      if (!canEvolve(c)) continue;
      const key = `${c.uid}:${c.species}`;
      if (sim.evoReady[key]) continue;
      sim.evoReady[key] = true;
      toast(`${G.SPECIES[c.species].name} pode evoluir! Abra o STATUS pra evoluir.`, 4, { kind: 'success' });
    }
  }

  // ---------- Animação de evolução (estilo dos portáteis antigos) ----------
  // 0–0,9 s: o bicho vai ficando branco · 0,9–3,9 s: silhuetas da forma antiga e da nova alternando
  // cada vez mais rápido · 3,9–4,4 s: clarão · 4,4–5,4 s: a forma nova aparece saindo do branco.
  // Bolinhas de luz giram em volta num plano inclinado (as de trás passam atrás do bicho, as da frente
  // na frente, maiores e mais claras: um 3D de mentira) e explodem pra fora no clarão.
  const EVO_S = 5.4;
  const EVO_HOLD = 3; // depois da animação, o bicho evoluído fica no lugar do líder mais um tempo
  const evoCanvas = document.createElement('canvas');
  /** Quadro 0 da folha pintado de branco (amount 0..1) numa tela de rascunho; devolve { img, w, h }. */
  function whiteSprite(sheet, amount) {
    const box = sheetBox(sheet), s = spriteScale(sheet);
    const w = box.w * s, h = box.h * s;
    const c = evoCanvas;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.drawImage(sheet.src, box.x, box.y, box.w, box.h, 0, 0, w, h);
    if (amount > 0) {
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = Math.min(1, amount);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    }
    return { img: c, w, h, flip: !!sheet.facesLeft };
  }
  function drawWhite(sheet, cx, amount) {
    const r = whiteSprite(sheet, amount);
    const px = snap(cx - r.w / 2), py = snap(FEET - r.h);
    ctx.save();
    if (r.flip) { ctx.translate(px + r.w, py); ctx.scale(-1, 1); ctx.drawImage(r.img, 0, 0); } else ctx.drawImage(r.img, px, py);
    ctx.restore();
    return r;
  }
  /** Disco de pixel (linhas de 2 px), pro clarão. */
  function pixelDisc(cx, cy, r, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    for (let y = -r; y <= r; y += 2) {
      const w = snap(Math.sqrt(Math.max(0, r * r - y * y)));
      ctx.fillRect(snap(cx - w), snap(cy + y), w * 2, 2);
    }
    ctx.restore();
  }

  function drawEvolution(x, anim) {
    const t = anim.t, cx = x + BOX / 2;
    const from = A.creature(anim.from, anim.shiny), to = A.creature(anim.to, anim.shiny);
    const hFrom = sheetBox(from).h * spriteScale(from), hTo = sheetBox(to).h * spriteScale(to);
    const cy = FEET - Math.max(hFrom, hTo) / 2;
    // cena escurece em volta (entra e sai suave)
    const env = t < 0.5 ? t / 0.5 : t > EVO_S - 0.4 ? (EVO_S - t) / 0.4 : 1;
    ctx.fillStyle = `rgba(12,10,30,${(0.5 * env).toFixed(3)})`;
    ctx.fillRect(0, -SCENE_DY, groundW, 200 + SCENE_DY);
    // bolinhas: ângulo, raio, altura e profundidade
    const N = 24, orbs = [];
    if (t < 4.4) {
      const u = Math.max(0, t - 0.9);
      for (let i = 0; i < N; i++) {
        const th = (i / N) * Math.PI * 2 + t * 2.2 + u * u * 0.5;
        let R, yo, fade = 1;
        if (t < 0.9) { R = 80 - 46 * (t / 0.9); yo = ((i % 4) - 1.5) * 8; fade = t / 0.9; }
        else if (t < 3.9) { R = 34 + 4 * Math.sin(t * 6 + i); yo = ((t * 28 + i * 13) % 56) - 28; }
        else { const k = (t - 3.9) / 0.5; R = 34 + k * 110; yo = ((i % 4) - 1.5) * 10 * (1 + k); fade = 1 - k; }
        const z = Math.sin(th);
        orbs.push({ x: cx + R * Math.cos(th), y: cy + yo + z * 6, z, a: (0.5 + 0.5 * (z + 1) / 2) * fade });
      }
    }
    const drawOrbs = (front) => {
      for (const o of orbs) {
        if ((o.z >= 0) !== front) continue;
        const sz = o.z > 0.4 ? 6 : o.z > -0.4 ? 4 : 2; // mais perto = maior
        ctx.globalAlpha = Math.max(0, o.a);
        ctx.fillStyle = front ? '#fff6c8' : '#c8d8ff';
        ctx.fillRect(snap(o.x - sz / 2), snap(o.y - sz / 2), sz, sz);
      }
      ctx.globalAlpha = 1;
    };
    drawOrbs(false);
    if (t < 0.9) drawWhite(from, cx, t / 0.9);
    else if (t < 3.9) {
      const u = t - 0.9, f0 = 2.2, f1 = 14;
      const phase = f0 * u + ((f1 - f0) * u * u) / (2 * 3.0); // a troca acelera
      drawWhite(Math.floor(phase) % 2 ? to : from, cx, 1);
    } else if (t < 4.4) {
      const k = (t - 3.9) / 0.5;
      drawWhite(to, cx, 1);
      pixelDisc(cx, cy, snap(10 + k * 70), '#ffffff', 0.85 * (1 - k * 0.6));
    } else {
      const k = (t - 4.4) / (EVO_S - 4.4);
      drawWhite(to, cx, 1 - k);
      if (Math.floor(t / 0.2) % 2 === 0) { spark(cx - 22, cy - 10); spark(cx + 18, cy - 18); }
      else { spark(cx + 24, cy + 4); spark(cx - 14, cy - 24); }
    }
    drawOrbs(true);
  }

  /** Setinha ▲ piscando em cima de quem pode evoluir (evolução manual). */
  function upArrow(cx, topY) {
    if (Math.floor(sim.anim * 3) % 2) return;
    const x = snap(cx - 3), y = snap(topY - 10 - (Math.floor(sim.anim * 6) % 2) * 2);
    ctx.fillStyle = '#1c2030';
    ctx.fillRect(x + 2, y - 2, 4, 2); ctx.fillRect(x, y, 8, 2); ctx.fillRect(x - 2, y + 2, 12, 2); ctx.fillRect(x + 2, y + 4, 4, 4);
    ctx.fillStyle = '#e0a040';
    ctx.fillRect(x + 2, y, 4, 2); ctx.fillRect(x, y + 2, 8, 2); ctx.fillRect(x + 2, y + 4, 4, 2);
  }

  /** Posição da cápsula (px do campo) agora, ou null. */
  function capsulePos() {
    if (!sim.capsule) return null;
    const rest = { x: wildTargetX + BOX / 2 - 12, y: FEET - 24 };
    if (sim.phase === 'throw') {
      const kk = Math.min(1, sim.t / 0.55);
      const x0 = leadX + 40, y0 = 110;
      return { x: x0 + (rest.x - x0) * kk, y: y0 + (rest.y - y0) * kk - Math.sin(Math.PI * kk) * 56 };
    }
    if (['shake', 'caught'].includes(sim.phase) || (sim.phase === 'retry' && sim.t < 0.3)) {
      const wob = sim.phase === 'shake' && Math.floor(sim.t / 0.25) % 2 === 1 ? (Math.floor(sim.t * 8) % 2 ? -3 : 3) : 0;
      return { x: rest.x + wob, y: rest.y };
    }
    return null;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (cursor) hover(cursor.x, cursor.y); // a cena muda embaixo do cursor parado (ex.: a pergunta aparece)
    layout();
    const lead = G.getLead(state);
    StripUI.update(view(lead));
    if (!state.starterChosen || !lead || state.settings.collapsed) return;

    ctx.setTransform(kd, 0, 0, kd, kd * FX, Math.round(canvas.height - 200 * kd) + kd * SCENE_DY);
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (sceneFlip) { ctx.translate(axis, 0); ctx.scale(-1, 1); } // card à direita: andam pra esquerda
    mirrorText = sceneFlip;
    drawGround();
    drawPonds();          // poças (eventos)
    drawGroundItems();    // itens no chão (eventos)
    drawProps('behind');  // enfeites atrás dos pés
    if (sim.hit && sim.hit.crit) ctx.translate(snap(Math.sin(sim.hit.t * 90) * 2), 0); // tremidinha no crítico

    // a equipe anda em fila atrás do líder (8 quadros por segundo, como no design)
    const walking = sim.phase === 'walk';
    const tick = Math.floor(sim.anim * 8);
    const resting = sim.phase === 'rest';
    const team = mates(lead);
    const anim = sim.evoAnim;
    let animX = null;
    team.forEach(({ c, x }, i) => {
      if (anim && anim.uid === c.uid) return; // está evoluindo no lugar do líder
      if (sim.hatchFx && sim.hatchFx.c.uid === c.uid && sim.hatchFx.t < HATCH.pop) return; // ainda no ovo
      if ((sim.hatchQueue || []).some((h) => h.c.uid === c.uid)) return; // na fila pra chocar
      if (flyMatesHidden()) return; // voltaram pra cápsula durante o voo
      const still = A.creature(c.species, c.shiny).frames > 1;
      const dy = still ? 0 : walking ? ((tick + i + 1) % 2 === 0 ? -2 : 0) : (((tick >> 2) + i + 1) % 2 === 0 ? -2 : 0);
      const sz = sprite(c.species, c.shiny, x, { dy, alpha: c.hp <= 0 ? 0.45 : 1 });
      if (canEvolve(c)) upArrow(x + BOX / 2, FEET - sz.h);
    });
    if (!flyMatesHidden()) { drawTeamEggs(walking, tick); drawHatchFx(team); }
    const ltf = sim.bl && sim.bl.tf && sim.bl.c.uid === lead.uid ? sim.bl.tf : null; // transformado: o sprite do alvo, meio transparente
    const lsp = ltf ? ltf.species : lead.species, lsh = ltf ? ltf.shiny : lead.shiny;
    const animated = A.creature(lsp, lsh).frames > 1;
    const bob = animated || resting ? 0 : walking || sim.phase === 'caught' ? (tick % 2 === 0 ? -2 : 0) : ((tick >> 2) % 2 === 0 ? -2 : 0);
    // quem está evoluindo vira o "líder" na faixa durante a animação (o líder de verdade some até acabar)
    const fl = flyLead();
    if (anim) animX = leadX;
    else if (!fl || !fl.hidden) sprite(lsp, lsh, leadX + lungeOffset('lead'), {
      dy: fl ? fl.dy : bob, alpha: (resting ? 0.45 : hurt('lead') && tick % 2 === 0 ? 0.35 : 1) * tfAlpha('lead'), fx: sim.statFx.lead, filter: ltf ? TF_FILTER : null,
    });
    if (resting) text('Z', leadX + BOX - 4 + Math.sin(sim.t * 3) * 2, 104 - ((sim.t * 6) % 10), { size: 11, color: '#e8ecff' });
    if (sim.flash > 0) {
      ctx.globalAlpha = sim.flash;
      ctx.fillStyle = '#fff';
      ctx.fillRect(leadX + 6, FEET - BOX_H - 2, BOX - 12, BOX_H + 4);
      ctx.globalAlpha = 1;
    }

    drawTrainer(); // o treinador fica atrás do bicho dele
    // selvagem (olha pra esquerda; foge virado pra direita)
    const w = sim.wild;
    if (w && sim.phase !== 'shake' && sim.phase !== 'caught') {
      const wx = snap(sim.wildX) - lungeOffset('wild');
      const wbob = sim.phase === 'fight' && !sim.defeated && ((tick >> 1) % 2 === 0) ? -2 : 0;
      const flash = hurt('wild') && tick % 2 === 0;
      const wtf = sim.bw && sim.bw.tf && sim.bw.c.uid === w.uid ? sim.bw.tf : null;
      sprite(wtf ? wtf.species : w.species, wtf ? wtf.shiny : w.shiny, wx, {
        flip: !sim.fled, dy: wbob, t: sim.defeated ? 0 : sim.anim,
        alpha: (sim.defeated && !sim.fled ? 0.6 : 1) * sim.wildAlpha * tfAlpha('wild'),
        filter: flash ? 'brightness(2.4)' : sim.phase === 'throw' && sim.t > 0.4 ? 'brightness(3)' : wtf ? TF_FILTER : null, fx: sim.statFx.wild,
      });
    }
    drawHazards();

    drawMoveFx();
    if (sim.gym && w) drawGymBar(w);
    drawProps('front');   // enfeites na frente dos pés
    drawFrontTufts();
    drawEventFx();
    drawFlyFx(team);
    drawWeather();
    drawGrip();
    if (anim && animX != null) {
      if (anim.t < EVO_S) drawEvolution(animX, anim);
      else { // mostrando o bicho evoluído, com umas faíscas no começo
        const evolved = [...state.team, ...state.box].find((x) => x.uid === anim.uid);
        if (evolved) sprite(evolved.species, evolved.shiny, animX, { dy: (tick >> 2) % 2 === 0 ? -2 : 0 });
        const k = anim.t - EVO_S;
        if (k < 1.2 && Math.floor(k * 6) % 2 === 0) { spark(animX + 6, FEET - 52); spark(animX + BOX - 10, FEET - 40); spark(animX + BOX / 2, FEET - 64); }
      }
    }

    // cápsula voando / balançando no chão / faíscas da captura
    const cp = capsulePos();
    if (cp) itemSprite(sim.capsule.item, snap(cp.x), snap(cp.y), 24);
    if (cp && sim.phase === 'caught' && Math.floor(sim.t / 0.25) % 2 === 0) {
      spark(cp.x - 12, cp.y - 8);
      spark(cp.x + 22, cp.y - 14);
      spark(cp.x + 6, cp.y - 22);
    }

    // números subindo (3 px a cada quadro de 8 fps)
    for (const f of sim.floaters) {
      ctx.globalAlpha = Math.min(1, 3 * (1 - f.t / f.life));
      const half = measure(f.text, f.size) / 2 + 3;
      text(f.text, Math.min(DW - half, Math.max(fieldX0 + half, f.x)), f.y - f.t * 24, { size: f.size, color: f.color });
      ctx.globalAlpha = 1;
    }
    if (sim.badgeFx) drawBadgeFx(sim.badgeFx);
    ctx.restore();
    mirrorText = false;

    if (debug && debug.on) {
      const hit = cursor ? hitTest(cursor.x, cursor.y) : null;
      const lines = [
        `mouse ${cursor ? `${Math.round(cursor.x)},${Math.round(cursor.y)}` : '—'} ${hit || '-'} · ${clickThrough ? 'atravessa' : 'PEGA'} · dpr ${dpr}`,
        `sistema ${debug.pt ? `${debug.pt.x - debug.b.x},${debug.pt.y - debug.b.y}` : '—'} · botão ${debug.reader ? 'lido' : 'SEM leitor'} · clique ${debug.lastClick || '—'}`,
      ];
      ctx.fillStyle = 'rgba(18,22,26,0.92)';
      ctx.fillRect(0, 176, fieldW, 24);
      lines.forEach((l, i) => text(l, 4, 178 + i * 11, { size: 9, font: '"Pixelify Sans"', align: 'left', color: '#cdf5dc' }));
    }
  }

  // ---------- Ginásio ----------
  const BADGE_S = 3.2; // insígnia na tela depois da primeira vitória
  const badgeSheet = (g) => A.badge(g.id, G.TYPE_COLOR[g.type] || '#e8c040');
  /** Em cima do bicho do líder: o nome dele e uma bolinha por bicho do time (apagada = já caiu). */
  function drawGymBar(w) {
    const gy = sim.gym, sg = gymStage();
    if (!sg || gy.nextStage || !['appear', 'fight', 'throw', 'down', 'gymNext'].includes(sim.phase)) return;
    const cx = snap(sim.wildX) + BOX / 2, n = sg.team.length, step = 10;
    const down = gy.idx + (sim.defeated || sim.phase === 'gymNext' ? 1 : 0); // quantos já caíram
    text(gy.kind === 'league' ? `${sg.leader.toUpperCase()} ${gy.stage + 1}/${gy.stages.length}` : sg.leader.toUpperCase(), cx, 12, { size: 9, color: '#e0a040' });
    for (let i = 0; i < n; i++) {
      const x = snap(cx - (n * step) / 2 + i * step + 2), y = 24;
      ctx.fillStyle = '#0a0c0e';
      ctx.fillRect(x, y, 8, 8);
      ctx.fillStyle = i < down ? '#4a4f56' : '#e06a52';
      ctx.fillRect(x + 2, y + 2, 4, 2);
      ctx.fillStyle = i < down ? '#6a6f66' : '#f2ecd8';
      ctx.fillRect(x + 2, y + 4, 4, 2);
    }
  }
  /** Primeira vitória: a insígnia sobe girando no meio do campo, brilha e some. */
  function drawBadgeFx(fx) {
    const g = fx.item ? { id: fx.item, badge: (G.SHOP[fx.item] || G.HELD[fx.item]).name, sheet: A.item(fx.item) } // item de evento (ticket)
      : fx.gym === 'liga' ? (G.LEAGUE && { id: 'liga', type: null, badge: `CAMPEÃO DA ${G.LEAGUE.name}` }) : G.gymById(fx.gym);
    if (!g) return;
    const t = fx.t, inK = Math.min(1, t / 0.5), out = Math.max(0, (t - (BADGE_S - 0.5)) / 0.5);
    const size = snap(16 + 32 * (1 - (1 - inK) ** 3)); // cresce de 16 pra 48
    const cx = snap(wildTargetX + BOX / 2), cy = 50 - (1 - inK) * 16; // no lugar do adversário (que já saiu)
    ctx.save();
    ctx.globalAlpha = 1 - out;
    const turn = Math.cos(Math.min(1, t / 0.9) * Math.PI * 4); // gira (achata e volta) no começo
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.scale(t < 0.9 ? Math.max(0.15, Math.abs(turn)) : 1, 1);
    A.drawSheet(ctx, g.sheet || badgeSheet(g), 0, -size / 2, -size / 2, size, size);
    ctx.restore();
    if (t > 0.9 && t < 2 && Math.floor(t * 8) % 2 === 0) { spark(cx - size / 2 - 4, cy - size / 2); spark(cx + size / 2 - 4, cy - 6); }
    ctx.globalAlpha = 1 - out;
    if (t > 0.5) text(g.badge.toUpperCase(), cx, cy + size / 2 + 6, { size: 11, color: '#e0a040' });
    ctx.globalAlpha = 1;
  }

  /** Bichos da zona pro card "Na área": até 4, lendários só depois de vistos. */
  function areaMons() {
    const zone = G.zoneById(state.zone) || G.ZONES[0];
    const ids = Object.entries(zone.pool).sort((a, b) => b[1] - a[1]).map(([id]) => id)
      .filter((id) => !G.SPECIES[id].legendary || state.dex.seen[id]).slice(0, 4);
    const mons = ids.map((id) => ({
      species: id, name: G.SPECIES[id].name, seen: true,
      state: state.dex.caught[id] ? 'caught' : state.dex.seen[id] ? 'seen' : 'unk',
    }));
    const L = G.leagueAt(zone.id), g = !L && G.gymAt(zone.id), champ = G.isChampion(state);
    const league = L && { id: 'liga', title: L.name.toUpperCase(), leader: `${L.members.length} LUTAS SEGUIDAS`, badge: champ ? `Campeão (${state.league.wins}×)` : `${G.badgeCount(state)}/${L.need} insígnias`,
      has: champ, can: !G.leagueBlock(state), need: G.leagueBlock(state) ? L.need : 0, busy: !!sim.gym || sim.phase !== 'walk' };
    const gym = league || g && { id: g.id, leader: g.leader.toUpperCase(), badge: g.badge, has: G.hasBadge(state, g.id), can: !G.gymBlock(state, g), need: !G.hasBadge(state, g.id) && G.gymBlock(state, g) ? g.need : 0, busy: !!sim.gym || sim.phase !== 'walk' };
    return {
      gym,
      city: !G.hasWild(zone), quiet: zone.kind !== 'cidade' && !G.hasWild(zone),
      note: zone.legend ? (G.legendCaught(state, zone.legend.species) ? 'A ilha ficou em silêncio.' : 'Algo se esconde no mato alto…') : zone.desc || '',
      range: G.hasWild(zone) ? `${zone.levels[0]}–${zone.levels[1]}` : '—', zone: zone.name.toUpperCase(), mons,
      caught: mons.filter((m) => m.state === 'caught').length, total: mons.length,
      weather: activeWeather(), // clima agora (o da luta, se mudou; senão o do lugar)
    };
  }

  function eggInfo() {
    const eggs = state.eggs || [];
    const e = [...eggs].filter((x) => x.inTeam).sort((a, b) => b.progress / b.need - a.progress / a.need)[0];
    const [a, b] = (state.daycare && state.daycare.mons) || [];
    const hint = eggs.length ? 'Ovo guardado: leve na equipe (creche) pra chocar.'
      : G.breedChance(a, b) > 0 ? 'Casal na creche: logo vem um ovo.' : a && b ? 'Esse par não põe ovo.' : 'Deixe um casal na creche.';
    return {
      egg: e ? { pct: Math.floor((e.progress / e.need) * 100), left: Math.ceil((e.need - e.progress) * 2) } : null, // ~2 passos por segundo
      eggs: eggs.length, eggsMax: G.EGGS_MAX, daycareHint: hint,
    };
  }

  /** Texto do modo recolhido (o que está acontecendo agora). */
  function miniLine(zoneTxt) {
    const w = sim.wild, nm = w ? G.SPECIES[w.species].name.toUpperCase() : '';
    const gold = '#e0a040', gray = '#a8b0a8', red = '#e06a52';
    switch (sim.phase) {
      case 'appear': return { text: `! ${nm} NV${w.level}`, color: red, alert: Math.floor(sim.t * 4) % 2 === 0 };
      case 'fight': return sim.choosing ? { text: `SUA VEZ · ${nm}`, color: red, alert: Math.floor(sim.t * 4) % 2 === 0 } : { text: `LUTANDO · ${nm}`, color: gray };
      case 'down': case 'prompt': return { text: `? ${nm} NV${w.level}`, color: red, alert: Math.floor(sim.t * 4) % 2 === 0 };
      case 'throw': case 'shake': case 'retry': return { text: 'CÁPSULA · · ·', color: gold };
      case 'caught': return { text: 'PEGOU!', color: gold };
      case 'gymNext': return { text: sim.gym && sim.gym.kind === 'trainer' ? 'O TREINADOR MANDA O PRÓXIMO…' : 'O LÍDER MANDA O PRÓXIMO…', color: gold };
      case 'win':
        if (sim.fled) return { text: `${nm} FUGIU`, color: gray };
        if (sim.ranAway) return { text: 'FUGIU DA LUTA', color: gray };
        return sim.lastReward ? { text: `${nm} · +${sim.lastReward.xp} EXP`, color: gold } : { text: nm, color: gray };
      case 'rest': return { text: 'DESCANSANDO…', color: gray };
    }
    if (sim.toast) return { text: sim.toast.text.toUpperCase(), color: sim.toast.kind === 'success' ? gold : gray };
    return { text: zoneTxt, color: gray };
  }

  /** Efetividade de um golpe no selvagem (linha colorida da dica). */
  function effLine(mv, foe) {
    if (mv.cat === 'status') return ['GOLPE DE STATUS', '#a8c8e8'];
    const mult = mv.typeless ? 1 : G.typeMult(mv.type, G.typesOf(foe));
    if (mult === 0) return ['NÃO AFETA ×0', '#8a8f86'];
    if (mv.fixed) return ['DANO FIXO', '#d8dcd6'];
    if (mult >= 4) return ['EXTREMAMENTE EFETIVO ×4', '#8ac86a'];
    if (mult > 1) return ['SUPER EFETIVO ×2', '#8ac86a'];
    if (mult <= 0.25) return ['QUASE NADA ×¼', '#e06a52'];
    if (mult < 1) return ['POUCO EFETIVO ×½', '#e06a52'];
    return ['NORMAL ×1', '#d8dcd6'];
  }
  const ppColors = (r) => (r <= 0.25 ? ['#e06a52', '#e06a52'] : ['#6f9a4a', '#a8b0a8']); // [barra, texto]

  /**
   * Menu da luta por turnos (Turno H): painel GOLPES no lado aberto do campo (linhas com barra de PP e,
   * embaixo, o golpe apontado com tipo e efetividade) e as ações em botões com nome embaixo, ao lado dele.
   */
  function battleMenu(lead, fxp, over) {
    const w = sim.wild;
    // lado aberto (longe do card, onde não tem bicho): com a cena espelhada o líder fica à direita
    const side = sceneFlip ? 'left' : 'right';
    const wildL = Math.min(fxp(sim.wildX), fxp(sim.wildX + BOX)), wildR = Math.max(fxp(sim.wildX), fxp(sim.wildX + BOX));
    const free = side === 'left' ? wildL : fieldW - wildR; // espaço livre até o selvagem
    const m = { side, actsAt: free >= 430 ? 'bottom' : 'top', rows: [], acts: [], info: null };
    const backAct = { hit: 'bt:back', icon: 'back', label: 'VOLTAR', tip: { title: 'VOLTAR', stats: 'ESCOLHER OUTRA AÇÃO' } };
    if (sim.choosing === 'moves') {
      m.title = 'GOLPES';
      m.turn = `TURNO ${sim.round || 1}`;
      const fc = sim.bl ? sim.bl.c : lead; // transformado: os golpes copiados (5 PP)
      const moves = fc.moves.filter((id) => G.MOVES[id]);
      const usable = moves.filter((id) => (fc.pp[id] ?? 0) > 0);
      m.rows = (usable.length ? moves : ['debater']).map((id, i) => {
        const mv = G.MOVES[id], chip = typeChip(mv.type);
        const max = fc !== lead && sim.bl.tf ? Math.min(5, mv.pp) : mv.pp;
        const pp = id === 'debater' ? null : fc.pp[id] ?? 0, r = pp == null ? 1 : pp / max, [fill, ppc] = ppColors(r);
        const [eff, effColor] = effLine(mv, sim.bw ? sim.bw.c : w);
        const pow = mv.cat === 'status' ? '' : mv.fixed ? 'DANO FIXO · ' : mv.power > 1 ? `POD ${mv.power} · ` : 'POD VARIÁVEL · ';
        return {
          hit: `bt:mv:${id}`, n: i + 1, name: mv.name, color: chip.base, off: pp === 0,
          bar: { pct: Math.round(r * 100), fill }, right: pp == null ? '—' : `${pp}/${max}`, rightColor: ppc,
          info: { title: mv.name.toUpperCase(), chip, eff: mv.cat === 'status' ? eff : `${pow}${eff}`, effColor },
        };
      });
      const meds = Object.entries(G.SHOP).filter(([id, it]) => it.med && (state.items[id] || 0) > 0 && G.medUseful(lead, it.med));
      const mates = aliveMates();
      const ball = (state.items[state.settings.ball] || 0) > 0 ? state.settings.ball : pickCapsuleQuiet();
      const chance = ball ? Math.round(100 * G.catchChance(w, ball, { fightSeconds: sim.fightT, zone: state.zone, caught: !!state.dex.caught[w.species], leadLevel: lead.level })) : 0;
      const flee = Math.round(100 * G.fleeChance(sim.bl, sim.bw, sim.fleeTries));
      m.acts = [
        sim.gym
          ? { hit: 'bt:ball', icon: 'ball', label: 'CÁPSULA', off: true, tip: { title: 'CÁPSULA', stats: 'É DO LÍDER', desc: 'Não dá pra capturar o bicho de um treinador.' } }
          : { hit: 'bt:ball', icon: 'ball', label: 'CÁPSULA', off: !ball, tip: { title: 'CÁPSULA', stats: ball ? `${G.ballCount(state)} CÁPSULAS · CHANCE ~${chance}%` : 'SEM CÁPSULAS', desc: 'Joga uma cápsula. A chance sobe com o HP do alvo baixo.' } },
        { hit: 'bt:item', icon: 'bag', label: 'ITEM', tip: { title: 'ITEM', stats: meds.length ? meds.slice(0, 2).map(([id, it]) => `${it.name.toUpperCase()} ×${state.items[id]}`).join(' · ') : 'NADA QUE AJUDE AGORA', desc: 'Usa um remédio da mochila. Gasta o turno.' } },
        { hit: 'bt:swap', icon: 'swap', label: 'TROCAR', off: !mates.length || !!(sim.bl && (sim.bl.meanLooked || G.trappedBy(sim.bl, sim.bw))), tip: { title: 'TROCAR', stats: mates.length ? `${mates.length} ${mates.length > 1 ? 'BICHOS' : 'BICHO'} NA RESERVA` : 'NINGUÉM DE PÉ NA RESERVA', desc: `Chama outro bicho. ${G.SPECIES[w.species].name} ataca quem entrar.` } },
        sim.gym
          ? { hit: 'bt:run', icon: 'run', label: 'DESISTIR', tip: { title: 'DESISTIR', stats: sim.gym.kind === 'league' ? 'A LIGA RECOMEÇA' : 'SEM INSÍGNIA', desc: 'Desiste do desafio. Dá pra tentar de novo depois.' } }
          : { hit: 'bt:run', icon: 'run', label: 'FUGIR', tip: { title: 'FUGIR', stats: `CHANCE ~${flee}% · SEM EXP`, desc: 'Sai da luta e volta a andar.' } },
      ];
    } else if (sim.choosing === 'ball') {
      m.title = 'CÁPSULAS';
      m.turn = `TURNO ${sim.round || 1}`;
      const main = state.settings.ball;
      const owned = G.BALLS.filter((id) => (state.items[id] || 0) > 0)
        .sort((a, b) => (b === main) - (a === main) || G.SHOP[a].price - G.SHOP[b].price); // a principal primeiro
      const withInfo = owned.length <= 4; // o painel cabe 4 linhas + a descrição, ou 5 sem ela
      m.rows = owned.slice(0, withInfo ? 4 : 5).map((id, i) => {
        const pct = Math.round(100 * G.catchChance(w, id, { fightSeconds: sim.fightT, zone: state.zone, caught: !!state.dex.caught[w.species], leadLevel: lead.level }));
        return {
          hit: `bt:bl:${id}`, n: i + 1, icon: ballIconUrl(id), name: G.SHOP[id].name, color: id === main ? '#e0a040' : '#6a6f66',
          bar: { pct, fill: pct >= 60 ? '#6f9a4a' : pct >= 25 ? '#e0a040' : '#c0402e' }, right: `×${state.items[id]} · ~${pct}%`, rightColor: '#a8b0a8',
          info: withInfo ? { title: `${G.SHOP[id].name.toUpperCase()} · ~${pct}%`, eff: G.ballText(id).toUpperCase(), effColor: '#d8dcd6' } : null,
        };
      });
      if (owned.length > 5) m.turn = `${owned.length} TIPOS`;
      m.acts = [backAct];
    } else if (sim.choosing === 'item') {
      m.title = 'MOCHILA';
      m.turn = `TURNO ${sim.round || 1}`;
      const meds = Object.entries(G.SHOP).filter(([id, it]) => it.med && (state.items[id] || 0) > 0 && G.medUseful(lead, it.med));
      m.rows = meds.slice(0, 5).map(([id, it], i) => ({
        hit: `bt:it:${id}`, n: i + 1, name: it.name, color: '#8ac25a', sub: G.medText(it.med).toUpperCase(), right: `×${state.items[id]}`, rightColor: '#a8b0a8',
      }));
      if (!meds.length) m.empty = 'Nenhum remédio que ajude agora.';
      m.acts = [backAct];
    } else { // swap / faint
      const faint = sim.choosing === 'faint';
      m.title = faint ? 'QUEM VAI?' : 'TROCAR POR';
      m.turn = faint ? `${G.SPECIES[lead.species].name.toUpperCase()} K.O.` : `TURNO ${sim.round || 1}`;
      m.rows = state.team.filter((c) => c.uid !== lead.uid).slice(0, 5).map((c, i) => {
        const r = G.clamp(c.hp / G.maxHp(c), 0, 1);
        return {
          hit: `bt:sw:${c.uid}`, n: i + 1, name: G.SPECIES[c.species].name + (c.shiny ? ' ✦' : ''), color: typeChip(G.typesOf(c)[0]).base, off: c.hp <= 0,
          bar: { pct: Math.round(r * 100), fill: r < 0.25 ? '#c0402e' : r < 0.5 ? '#e0a040' : '#4cb848' },
          right: c.hp > 0 ? `NV${c.level} · ${Math.ceil(c.hp)}/${G.maxHp(c)}` : 'K.O.', rightColor: c.hp > 0 ? '#a8b0a8' : '#e06a52',
        };
      });
      m.acts = faint
        ? [{ hit: 'bt:run', icon: 'run', label: 'DESISTIR', tip: sim.gym ? { title: 'DESISTIR', stats: sim.gym.kind === 'league' ? 'A LIGA RECOMEÇA' : 'SEM INSÍGNIA', desc: 'Desiste do desafio. A equipe descansa.' } : { title: 'DESISTIR', stats: 'O LÍDER DESCANSA', desc: 'Sai da luta. O desmaiado descansa até se recuperar.' } }]
        : [backAct];
    }
    // linha escolhida: a do mouse; sem mouse, a última apontada. Ação sob o mouse: dica em cima dos botões
    const hovRow = over && m.rows.find((r) => r.hit === over);
    const sel = hovRow || m.rows.find((r) => r.hit === sim.selHit) || m.rows.find((r) => !r.off) || m.rows[0];
    for (const r of m.rows) r.sel = r === sel;
    if (sel && sel.info) m.info = sel.info;
    const hovAct = over && m.acts.find((a) => a.hit === over);
    m.tip = hovAct ? hovAct.tip : null;
    m.ballIcon = ballIconUrl(state.settings.ball);
    return m;
  }
  /** Cápsula que seria usada, sem comprar nem avisar (pra dica do menu). */
  const pickCapsuleQuiet = () => G.BALLS.filter((id) => !G.SHOP[id].master && (state.items[id] || 0) > 0).sort((a, b) => G.SHOP[a].price - G.SHOP[b].price)[0] || null;

  /** O que a camada HTML mostra agora. */
  function view(lead) {
    const st = state.settings;
    const caps = G.ballCount(state);
    const over = cursor && hitTest(cursor.x, cursor.y);
    const v = {
      width: W, height: 200 * k, starter: !state.starterChosen || !lead, collapsed: st.collapsed, cardClosed: st.cardClosed,
      card: st.card, fieldW, caps, auto: G.isAuto(state), turn: turnBased(), menu: null, ball: st.ball, ballIcon: ballIconUrl(st.ball),
      balls: sim.ballsOpen ? G.BALLS.filter((id) => (state.items[id] || 0) > 0 || id === st.ball).map((id) => ({ id, name: G.SHOP[id].name, qty: state.items[id] || 0, icon: ballIconUrl(id), on: id === st.ball, hint: G.ballText(id) })) : null, hot: over && !['lead', 'wild', 'drag', 'none'].includes(over) && !over.startsWith('mon:') ? over : null,
      tag: null, bubbles: [], prompt: null, toast: null, mirror, fieldX0: mirror ? fieldX0 : 0,
    };
    // x lógico da cena -> x dentro da parte visível do chão (camada HTML, que nunca espelha)
    const fxp = (x) => (sceneFlip ? axis - x : x - fieldX0);
    if (v.starter) return v;
    const tick = Math.floor(sim.anim * 8);
    v.lead = {
      species: lead.species, shiny: lead.shiny, name: G.SPECIES[lead.species].name + (lead.shiny ? ' ✦' : ''), g: lead.gender,
      lv: lead.level, hp: lead.hp, max: G.maxHp(lead), xp: G.clamp(lead.xp / G.xpToNext(lead.level), 0, 1),
      st: lead.status ? G.STATUS[lead.status] : null, xpGain: sim.xpGainT > 0 ? sim.xpGain : 0,
      blink: hurt('lead') && tick % 2 === 0, resting: sim.phase === 'rest',
    };
    const area = areaMons();
    if (st.collapsed) {
      const wx = area.weather ? `${G.WEATHER[area.weather].name.toUpperCase()} · ` : '';
      v.mini = { ...miniLine(`${wx}${area.city ? area.zone : `${area.zone} NV${area.range}`}`), dy: sim.phase === 'walk' && tick % 2 === 0 ? -2 : 0, gx: -(Math.floor(sim.scroll / 2) % 64) };
      return v;
    }
    v.area = area;
    Object.assign(v, eggInfo());
    v.eggDx = tick % 24 < 4 ? (tick % 2 === 0 ? 1 : -1) : 0;
    const td = G.today(state), mins = Math.floor(td.active / 60);
    v.today = { active: `${Math.floor(mins / 60)}H${String(mins % 60).padStart(2, '0')}`, caught: td.caught, xp: td.xp, items: td.items };

    const w = sim.wild;
    // etiquetas espelhadas: a informação fica virada pro adversário e os selos de tipo pra fora
    const tagOf = (c, x, chipsOut, withXp) => {
      const r = G.clamp(c.hp / G.maxHp(c), 0, 1), [base, hi] = HP_FILL(r);
      const st = c.status && G.STATUS[c.status];
      return {
        x: Math.round(fxp(snap(x) + BOX / 2)), y: 80 + SCENE_DY,
        name: G.SPECIES[c.species].name.toUpperCase(), lv: c.level, hp: { r, base, hi },
        xp: withXp ? G.clamp(c.xp / G.xpToNext(c.level), 0, 1) : null,
        st: st ? { short: st.short.slice(0, 3).toUpperCase(), color: st.color } : null,
        types: G.typesOf(tfBattler(c) ? tfBattler(c).c : c).map(typeChip), chips: chipsOut, // transformado: os tipos copiados
      };
    };
    // na tela o líder fica à esquerda do selvagem (andando pra direita) ou à direita (cena espelhada)
    const evoShow = sim.evoAnim && sim.evoAnim.t >= EVO_S && [...state.team, ...state.box].find((x) => x.uid === sim.evoAnim.uid);
    v.ltag = evoShow ? tagOf(evoShow, leadX, sceneFlip ? 'right' : 'left', true) : sim.evoAnim || (sim.phase === 'fly' && flyLead() && (flyLead().hidden || flyLead().dy < -4)) ? null : tagOf(lead, leadX + lungeOffset('lead'), sceneFlip ? 'right' : 'left', true);
    if (v.ltag) v.ltag.up = canEvolve(lead);
    if (w && !sim.defeated && ['fight', 'throw'].includes(sim.phase)) {
      v.tag = tagOf(w, sim.wildX - lungeOffset('wild'), sceneFlip ? 'left' : 'right', false);
    }
    const cp = capsulePos();
    for (const [who, b] of Object.entries(sim.bubbles)) {
      if (who === 'wild' && !w) continue;
      if (who === 'lead' && sim.phase === 'prompt') continue; // a pergunta fica por cima dele
      const x = who === 'lead' ? leadX + 24 : who === 'cap' ? (cp ? cp.x + 12 : wildTargetX + BOX / 2) : sim.wildX + 28;
      v.bubbles.push({ id: who, text: b.text, accent: b.accent, color: b.color, x: fxp(x), y: (b.y ?? BUBBLE_Y[who]) + SCENE_DY });
    }
    if (sim.phase === 'fight' && sim.choosing && w) v.menu = battleMenu(lead, fxp, over);
    if (v.menu) { /* o menu fica no lugar do aviso */ } else if (sim.phase === 'prompt' && w) {
      v.prompt = {
        x: fxp(sim.wildX + 28), y: 12 + SCENE_DY,
        q: sim.prompt === 'retry' ? 'Tentar outra?' : 'Capturar?',
        ball: ballIconUrl((state.items[state.settings.ball] || 0) > 0 ? state.settings.ball : pickCapsuleQuiet() || state.settings.ball), // a cápsula que vai ser lançada
        who: `${G.SPECIES[w.species].name.toUpperCase()} NV${w.level}`,
        frac: Math.max(0, 1 - sim.t / (sim.wild && sim.wild.legendary ? PROMPT_LEGEND_S : PROMPT_S)),
      };
    } else if (sim.toast) {
      v.toast = { text: sim.toast.text, sub: sim.toast.sub, kind: sim.toast.kind, x: Math.round(fieldW / 2) };
    }
    return v;
  }

  // ---------- Mouse ----------
  // A janela ignora o mouse (cliques passam pra barra de tarefas), exceto em cima do HUD
  // e das criaturas. O Electron continua mandando mousemove pra gente decidir isso.
  let clickThrough = true;

  function hitTest(x, y) {
    const ui = StripUI.hit(x, y); // ficha, cards e botões HTML (data-hit)
    if (ui) return ui;
    if (!state.starterChosen || state.settings.collapsed) return null;
    // bichos no campo; o chão e os arbustos servem pra arrastar; o céu deixa o clique passar
    let fx = x / k - FX;
    const fy = (y - oy) / k - SCENE_DY;
    if (sceneFlip) fx = axis - fx;
    if (fx < 0 || fx > groundW) return null;
    // alça de largura: a borda aberta da faixa (do chão pra cima, na altura da cena)
    if (fx >= groundW - ROLL_W && fy >= FEET - 78) return 'resize';
    if (fy >= FEET - BOX_H - 14 && fy <= FEET + 4) { // bicho + barrinhas em cima dele
      if (fx >= leadX + 8 && fx <= leadX + BOX - 8) return 'lead';
      if (sim.wild && !sim.gym && ['fight', 'down'].includes(sim.phase) && fx >= sim.wildX + 6 && fx <= sim.wildX + BOX - 6) return 'wild';
      const lead = G.getLead(state);
      const m = lead && mates(lead).find((mm) => fx >= mm.x + 10 && fx <= mm.x + BOX - 10);
      if (m) return `mon:${m.c.uid}`;
    }
    return fy >= GROUND_Y - 34 ? 'drag' : null; // arbustos e chão servem pra arrastar
  }
  // onde dá pra arrastar a faixa: ficha do líder (e a barrinha recolhida) e o chão
  const DRAG_HITS = new Set(['hud', 'drag']);
  // clicar num bicho abre os painéis com ele escolhido (o STATUS mostra ele)
  function openWith(uid) {
    try { localStorage.setItem('taskmon-sel', JSON.stringify(uid)); } catch { /* sem storage */ }
    if (bridge.selectCreature) bridge.selectCreature(uid);
    bridge.openPanel('trio');
  }

  // Liga/desliga o "clique atravessa" conforme o que está embaixo do cursor.
  // A posição vem SÓ do mousemove da página (coordenadas exatas). A posição do sistema que o main
  // consulta pode vir deslocada com escala de DPI, e misturar as duas fazia o clique atravessar.
  let dragging = false, dragFrom = null; // arrastando a faixa (ver startDrag)
  // Cursor de captura: o sprite da cápsula principal (items/<id>.png da pasta de sprites, ou a pixel art),
  // recortado e ampliado em pixel, com a ponta no meio dele. Ícones das cápsulas pra camada HTML.
  const ballImg = (id) => {
    const sheet = A.item(id), box = sheetBox(sheet);
    const k = Math.max(1, Math.floor(28 / Math.max(box.w, box.h)));
    const c = document.createElement('canvas');
    c.width = box.w * k; c.height = box.h * k;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(sheet.src, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
    return c;
  };
  const ballIcons = {};
  function ballIconUrl(id) {
    const key = `${id}:${A.version}`;
    return ballIcons[key] || (ballIcons[key] = ballImg(id).toDataURL());
  }
  let capCursor = null, capCursorKey = '';
  function captureCursor() {
    const key = `${state.settings.ball}:${A.version}`;
    if (capCursor && capCursorKey === key) return capCursor;
    const c = ballImg(state.settings.ball);
    capCursorKey = key;
    return (capCursor = `url(${c.toDataURL()}) ${Math.floor(c.width / 2)} ${Math.floor(c.height / 2)}, pointer`);
  }
  let cursor = null; // último mousemove (pra reavaliar quando a cena muda embaixo do mouse parado)
  let lastMove = 0;
  function hover(x, y) {
    cursor = x == null ? null : { x, y };
    const hit = cursor ? hitTest(x, y) : null;
    // cursor normal em tudo; só em cima do selvagem que dá pra capturar vira a cápsula
    document.body.style.cursor = hit === 'wild' ? captureCursor() : hit === 'resize' || resizing ? 'ew-resize' : 'default';
    sim.gripHover = hit === 'resize';
    if (hit && /^bt:(mv|it|sw|bl):/.test(hit)) sim.selHit = hit; // Turno B: o golpe apontado fica escolhido
    if (!!hit === clickThrough) {
      clickThrough = !hit;
      bridge.setClickThrough(clickThrough);
    }
  }

  window.addEventListener('mousemove', (e) => { lastMove = performance.now(); hover(e.clientX, e.clientY); });

  // Não dá pra confiar no 'mouseleave': no Windows ele dispara à toa quando a janela troca o modo
  // de ignorar o mouse ou é reposicionada no topo. Quem avisa que o mouse saiu é o main (null),
  // e só vale se não houve mousemove recente (o mousemove sempre tem a palavra final).
  bridge.onCursor((p) => { if (!p && performance.now() - lastMove > 300) hover(null); });
  if (bridge.isFallback) document.addEventListener('mouseleave', () => hover(null));

  // Diagnóstico (bandeja → "Diagnóstico do mouse"): mostra na faixa o que ela está vendo.
  let debug = null;
  bridge.onDebug((d) => { debug = d; });

  // O mesmo clique pode chegar duas vezes: pelo main (botão lido do Windows) e pela janela.
  // Só o primeiro vale.
  let lastAction = 0;
  function act(x, y, source) {
    const hit = hitTest(x, y);
    if (debug) debug.lastClick = `${Math.round(x)},${Math.round(y)} ${hit || '-'} (${source})`;
    if (!hit) { sim.ballsOpen = false; return; }
    const now = performance.now();
    if (now - lastAction < 400) return;
    lastAction = now;
    const st = state.settings;
    if (hit === 'hud') bridge.openPanel(state.starterChosen ? 'trio' : undefined);
    if (hit === 'lead') openWith(state.lead);
    if (hit.startsWith('mon:')) openWith(hit.slice(4));
    if (hit.startsWith('menu:')) bridge.openPanel(hit.slice(5));
    if (hit.startsWith('gym:')) startGym(hit.slice(4));
    if (hit === 'collapse' || hit === 'expand') st.collapsed = hit === 'collapse';
    if (hit === 'card:close' || hit === 'card:open') st.cardClosed = hit === 'card:close';
    if (hit === 'card:next') st.card = { bichos: 'ovo', ovo: 'hoje', hoje: 'bichos' }[st.card] || 'bichos';
    if (hit === 'auto') G.toggleAuto(state);
    if (hit === 'battle') {
      if (leaderFight()) { toast('Contra líderes a luta é sempre por turnos', 2.5); return; }
      G.toggleBattle(state);
      toast(G.isTurnBased(state) ? 'Luta por turnos: você escolhe cada ação' : 'Luta automática', 2.5);
      if (!G.isTurnBased(state) && sim.choosing) { sim.choosing = null; sim.turnT = 0.2; } // desligou no meio: segue sozinho
    }
    if (hit.startsWith('bt:')) chooseAction(hit);
    // seletor de cápsula: clicar no ícone abre a lista; escolher define a principal
    if (hit === 'balls') sim.ballsOpen = !sim.ballsOpen;
    else if (hit.startsWith('ball:')) { st.ball = hit.slice(5); sim.ballsOpen = false; sim.ballWarned = null; }
    else if (sim.ballsOpen) sim.ballsOpen = false;
    if (['collapse', 'expand', 'card:close', 'card:open', 'card:next', 'auto', 'battle'].includes(hit) || hit.startsWith('ball:')) { save(); sync(); }
    if (hit === 'askYes') answerCatch(true);
    if (hit === 'askNo') answerCatch(false);
    if (hit === 'wild' && sim.choosing !== 'faint') {
      const item = pickCapsule(sim.wild);
      if (!item) toast('Sem cápsulas! Compre no painel.');
      else if (sim.phase === 'down') autoThrow();
      else throwCapsule(item);
    }
  }
  // Ficha e chão: apertar começa a arrastar (o main move a janela); soltar sem ter movido vale
  // como clique. Os outros alvos agem no clique normal.
  function startDrag(x, y) {
    if (dragging) return;
    dragging = true;
    dragFrom = { x, y };
    bridge.dragStart();
  }
  bridge.onDragEnd((r) => {
    const from = dragFrom;
    dragging = false;
    dragFrom = null;
    if (from && !r.moved) act(from.x, from.y, 'clique');
    if (cursor) hover(cursor.x, cursor.y);
  });
  // alça de largura: apertou, o main segue o cursor e muda a largura da janela até soltar
  function startResize() {
    if (resizing || dragging) return;
    resizing = true;
    if (bridge.resizeStart) bridge.resizeStart();
  }
  if (bridge.onResizeEnd) bridge.onResizeEnd(() => { resizing = false; layout(); if (cursor) hover(cursor.x, cursor.y); });
  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const h = hitTest(e.clientX, e.clientY);
    if (h === 'resize') startResize();
    else if (DRAG_HITS.has(h)) startDrag(e.clientX, e.clientY);
  });
  window.addEventListener('mouseup', () => {
    if (resizing && bridge.resizeEnd) bridge.resizeEnd();
    if (dragging) bridge.dragEnd();
  });
  window.addEventListener('click', (e) => { const h = hitTest(e.clientX, e.clientY); if (!DRAG_HITS.has(h) && h !== 'resize') act(e.clientX, e.clientY, 'janela'); });
  // Ctrl + roda do mouse em cima da faixa: muda o tamanho
  window.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    bridge.stripScale(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  // só leitura, pra diagnóstico/testes: o que está embaixo de um ponto da faixa
  window.__taskmon = { hit: (x, y) => hitTest(x, y), side: () => (mirror ? 'card à esquerda' : 'card à direita'), statFx: () => JSON.stringify(sim.statFx), moveFx: () => sim.moveFx.map((f) => `${f.type}@${f.who}`), evo: () => (sim.evoAnim ? sim.evoAnim.t : null), phase: () => sim.phase, drawScroll: () => drawScroll, flyT: () => (sim.fly ? sim.fly.t : null), log: () => (sim.log || []).slice(), field: () => JSON.stringify(sim.field || null), tf: () => JSON.stringify({ lead: sim.bl && sim.bl.tf, wild: sim.bw && sim.bw.tf }), gym: (id) => startGym(id), cmd: (line) => { runConsole(line); return (state.consoleLog || []).slice(-8).join('\n'); } };
  bridge.onPress((p) => {
    const h = hitTest(p.x, p.y);
    if (h === 'resize') startResize();
    else if (DRAG_HITS.has(h)) startDrag(p.x, p.y);
    else act(p.x, p.y, 'windows');
  });

  // ---------- Comandos do painel ----------
  // ---------- Console de testes (Ajustes > modo debug, ou __taskmon.cmd('...') no devtools) ----------
  // A saída fica em state.consoleLog (as últimas linhas), que o painel mostra.
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s._'-]/g, '');
  const findIn = (ids, nameOf, q) => {
    const n = norm(q);
    return ids.find((id) => norm(id) === n) || ids.find((id) => norm(nameOf(id)) === n)
      || ids.find((id) => norm(id).startsWith(n) || norm(nameOf(id)).startsWith(n)) || null;
  };
  const findSpecies = (q) => findIn(G.SPECIES_ORDER, (id) => G.SPECIES[id].name, q);
  const findItem = (q) => findIn([...Object.keys(G.SHOP), ...Object.keys(G.HELD)], (id) => (G.SHOP[id] || G.HELD[id]).name, q);
  const findMove = (q) => findIn(Object.keys(G.MOVES), (id) => G.MOVES[id].name, q);
  const CONSOLE_HELP = [
    'add <bicho> [nv] [shiny] [equipe]  - coloca no Baú (ou na equipe)',
    'spawn <bicho> [nv] [shiny]  - selvagem agora, captura garantida',
    'lendario  - o lendário do lugar aparece agora (Seafoam, Power Plant, Mt. Ember, Cerulean, Faraway Island)',
    'historia [reset]  - eventos de história (feitos ou não); reset faz acontecerem de novo',
    'ovo [bicho] | ovo chocar [n]  - um ovo na equipe (do casal da creche, ou do bicho); chocar (ou egg hatch) = os ovos da equipe chocam em n passos (padrão 5)',
    'treinador [id] [combo]  - um treinador da rota desafia agora (id do banco, ex.: YOUNGSTER_BEN; combo no último bicho, ex.: endeavor)',
    'clima chuva|sol|areia|granizo|nenhum  - muda o clima do lugar agora',
    'catch on|off  - toda captura sai 100%',
    'item <item> [qtd]  - ex.: item ultra-ball 10',
    'level <nv>  - nível do líder (aprende os golpes até lá)',
    'move <golpe> [1-4]  - ensina ao líder (no lugar do slot)',
    'moves  - golpes do líder',
    'heal  - cura a equipe',
    'coins <qtd>  - dá moedas',
    'zone <lugar>  - voa pra lá (mesmo bloqueado)',
    'find <texto>  - procura bichos, itens, golpes e lugares',
    'check  - problemas encontrados no species.js',
    'clear  - limpa o console',
  ];
  function runConsole(line) {
    const out = [];
    const say = (t) => out.push(t);
    const [cmdName, ...args] = String(line || '').trim().split(/\s+/);
    const c = (cmdName || '').toLowerCase();
    const lead = G.getLead(state);
    const flags = (list) => ({ shiny: list.some((a) => /^(shiny|brilhante)$/i.test(a)), team: list.some((a) => /^(equipe|team)$/i.test(a)), num: list.map(Number).find((v) => Number.isFinite(v)) });
    try {
      switch (c) {
        case '': break;
        case 'help': case 'ajuda': case '?': CONSOLE_HELP.forEach(say); break;
        case 'clear': state.consoleLog = []; return;
        case 'add': {
          const sp = findSpecies(args[0]);
          if (!sp) { say(`Bicho não encontrado: ${args[0] || '(vazio)'}`); break; }
          const f = flags(args.slice(1));
          const cr = G.createCreature(sp, Math.max(1, Math.min(100, f.num || 5)));
          cr.shiny = f.shiny || cr.shiny;
          G.stampMet(cr, 'console', state.zone);
          const toTeam = f.team && G.teamRoom(state) > 0;
          (toTeam ? state.team : state.box).push(cr);
          state.dex.seen[sp] = true; state.dex.caught[sp] = true;
          say(`${name(cr)} nv ${cr.level} foi pro ${toTeam ? 'time' : 'Baú'}.`);
          break;
        }
        case 'historia': case 'story': {
          if (args[0] === 'reset') { state.story = {}; say('Eventos de história zerados (acontecem de novo ao chegar no lugar).'); break; }
          G.STORY.forEach((e) => say(`${G.storyDone(state, e.id) ? '✓' : '·'} ${e.id} em ${G.zoneById(e.zone).name}${e.give ? ` (dá ${(G.SHOP[e.give] || G.HELD[e.give]).name})` : ''}`));
          break;
        }
        case 'ovo': case 'egg': {
          if (args[0] === 'chocar' || args[0] === 'hatch') {
            // ~2 passos por segundo de caminhada (o painel mostra (need - progress) * 2).
            const passos = Math.max(1, parseInt(args[1], 10) || 5);
            const eggs = G.teamEggs(state);
            eggs.forEach((e) => { e.progress = Math.max(e.progress, e.need - passos / 2); });
            say(eggs.length ? `${eggs.length} ovo(s) chocam em ${passos} passos.` : 'Nenhum ovo na equipe.');
            break;
          }
          if ((state.eggs || []).length >= G.EGGS_MAX) { say(`Já tem ${G.EGGS_MAX} ovos.`); break; }
          const [pa, pb] = (state.daycare && state.daycare.mons) || [];
          let egg;
          if (args[0]) {
            const sp = findSpecies(args[0]);
            if (!sp) { say(`Bicho não encontrado: ${args[0]}`); break; }
            const p1 = G.createCreature(sp, 10), p2 = G.createCreature(sp, 10);
            p1.gender = 'F'; p2.gender = 'M';
            egg = G.makeEgg(p1, p2); egg.species = G.SPECIES[sp] ? sp : egg.species;
          } else if (G.breedChance(pa, pb) > 0) egg = G.makeEgg(pa, pb);
          else { say('Sem casal na creche: use "ovo <bicho>".'); break; }
          egg.inTeam = G.teamRoom(state) > 0;
          state.eggs.push(egg);
          say(`Ovo ${egg.inTeam ? 'na equipe' : 'guardado (equipe cheia)'}: vai sair ${name({ species: egg.species })}.`);
          break;
        }
        case 'lendario': case 'legend': { // o lendário do lugar, como se tivesse aparecido sozinho
          if (!state.starterChosen || !lead) { say('Escolha o inicial primeiro.'); break; }
          const lg = G.legendaryAt(state, state.zone);
          if (!lg) { say(G.zoneById(state.zone).legend ? 'O lendário daqui já foi capturado.' : `Nenhum lendário mora aqui. Lendários: ${G.LEGENDS.map((l) => `${l.species} (${l.zone})`).join(', ')}`); break; }
          if (lead.hp <= 0) lead.hp = G.maxHp(lead);
          sim.event = null; sim.fly = null;
          endBattle();
          startEncounter(G.legendWild(state, state.zone));
          say(`${name(sim.wild)} nv ${sim.wild.level} apareceu.`);
          break;
        }
        case 'clima': case 'weather': {
          const k = args[0] && args[0] !== 'nenhum' && args[0] !== 'off' ? args[0] : null;
          if (k && !G.WEATHER[k]) { say(`Clima não existe: ${k} (${Object.keys(G.WEATHER).join(', ')}, nenhum)`); break; }
          sim.zoneWeather = k; sim.weatherZone = state.zone; sim.weatherT = 600;
          if (sim.field) sim.field.weather = k ? { kind: k, turns: Infinity, natural: true } : null;
          say(k ? `${G.WEATHER[k].name} (por 10 minutos)` : 'Sem clima');
          break;
        }
        case 'treinador': case 'trainer': {
          if (!state.starterChosen || !lead) { say('Escolha o inicial primeiro.'); break; }
          const id = args[0] ? String(args[0]).toUpperCase().replace(/^TRAINER_/, '') : null;
          if (id && !G.ROUTE_TRAINERS.some((t) => t.id === id)) { say(`Treinador de rota não encontrado: ${id}`); break; }
          state.team.forEach((c) => { if (c.hp <= 0) c.hp = G.maxHp(c); });
          sim.event = null; sim.fly = null;
          endBattle();
          if (args[1] && !G.TRAINER_SETS[args[1]]) { say(`Combo não existe: ${args[1]} (${Object.keys(G.TRAINER_SETS).join(', ')})`); break; }
          const t = id || G.pickRouteTrainer(state).id;
          routeTrainer(t, args[1] || null);
          say(`${G.ROUTE_TRAINERS.find((x) => x.id === t).name} (${t}) desafiou.`);
          break;
        }
        case 'spawn': {
          const sp = findSpecies(args[0]);
          if (!sp) { say(`Bicho não encontrado: ${args[0] || '(vazio)'}`); break; }
          if (!state.starterChosen || !lead) { say('Escolha o inicial primeiro.'); break; }
          const f = flags(args.slice(1));
          const w = G.createCreature(sp, Math.max(1, Math.min(100, f.num || lead.level)));
          w.shiny = f.shiny;
          w.forceCatch = true;
          state.dex.seen[sp] = true;
          if (lead.hp <= 0) lead.hp = G.maxHp(lead);
          sim.event = null; sim.fly = null;
          endBattle();
          startEncounter(w);
          say(`${name(w)} nv ${w.level} apareceu (captura garantida).`);
          break;
        }
        case 'catch': {
          const on = !/^(off|0|nao|não)$/i.test(args[0] || 'on');
          state.settings.debugCatch = on;
          say(`Captura 100%: ${on ? 'LIGADA' : 'desligada'}.`);
          break;
        }
        case 'item': {
          const id = findItem(args[0]);
          if (!id) { say(`Item não encontrado: ${args[0] || '(vazio)'}`); break; }
          const q = Math.max(1, Math.min(999, Number(args[1]) || 1));
          state.items[id] = (state.items[id] || 0) + q;
          say(`+${q}× ${(G.SHOP[id] || G.HELD[id]).name}`);
          break;
        }
        case 'level': case 'nivel': {
          if (!lead) { say('Sem líder.'); break; }
          const lv = Math.max(1, Math.min(100, Number(args[0]) || lead.level));
          lead.level = lv; lead.xp = 0;
          G.ensureMoves(lead);
          const latest = G.movesUpTo(lead.species, lv).slice(-4); // como um bicho novo nesse nível
          if (latest.length) G.setMoves(lead, latest);
          G.restorePp(lead);
          lead.hp = G.maxHp(lead);
          say(`${name(lead)} agora está no nv ${lv}: ${lead.moves.map((m) => G.MOVES[m].name).join(', ')}`);
          break;
        }
        case 'move': case 'golpe': {
          if (!lead) { say('Sem líder.'); break; }
          const id = findMove(args[0]);
          if (!id) { say(`Golpe não encontrado: ${args[0] || '(vazio)'}`); break; }
          G.ensureMoves(lead);
          if (!lead.known.includes(id)) lead.known.push(id);
          if (!lead.moves.includes(id)) {
            const slot = Number(args[1]);
            if (lead.moves.length < 4 && !slot) lead.moves.push(id);
            else lead.moves[Math.max(0, Math.min(3, (slot || 4) - 1))] = id;
          }
          G.setMoves(lead, lead.moves);
          G.restorePp(lead);
          say(`${name(lead)}: ${lead.moves.map((m) => G.MOVES[m].name).join(', ')}`);
          break;
        }
        case 'moves': case 'golpes':
          if (lead) lead.moves.forEach((m, i) => say(`${i + 1}. ${G.MOVES[m].name} (${m}) · PP ${lead.pp[m]}/${G.MOVES[m].pp}`));
          break;
        case 'heal': case 'curar':
          state.team.forEach((cr) => { cr.hp = G.maxHp(cr); G.afterBattle(cr); G.restorePp(cr); });
          say('Equipe curada.');
          break;
        case 'coins': case 'moedas': {
          const q = Math.round(Number(args[0]) || 1000);
          state.coins = Math.max(0, state.coins + q);
          say(`Moedas: ${state.coins}`);
          break;
        }
        case 'zone': case 'lugar': {
          const z = G.ZONES.find((zz) => norm(zz.id) === norm(args.join(' ')) || norm(zz.name) === norm(args.join(' ')));
          if (!z) { say(`Lugar não encontrado: ${args.join(' ')}`); break; }
          endBattle();
          startFly(z.id);
          say(`Voando pra ${z.name}.`);
          break;
        }
        case 'check': case 'validar':
          if (!G.SPECIES_WARNINGS.length) say('species.js sem problemas.');
          else { say(`${G.SPECIES_WARNINGS.length} aviso(s) no species.js:`); G.SPECIES_WARNINGS.forEach((w) => say(`- ${w}`)); }
          break;
        case 'find': case 'buscar': {
          const n = norm(args.join(' '));
          if (!n) { say('Use: find <texto>'); break; }
          const hit = (id, nm) => norm(id).includes(n) || norm(nm).includes(n);
          const list = (label, ids, nameOf) => {
            const f = ids.filter((id) => hit(id, nameOf(id))).slice(0, 8);
            if (f.length) say(`${label}: ${f.map((id) => `${id}${norm(nameOf(id)) !== norm(id) ? ` (${nameOf(id)})` : ''}`).join(', ')}`);
          };
          list('Bichos', G.SPECIES_ORDER, (id) => G.SPECIES[id].name);
          list('Itens', [...Object.keys(G.SHOP), ...Object.keys(G.HELD)], (id) => (G.SHOP[id] || G.HELD[id]).name);
          list('Golpes', Object.keys(G.MOVES), (id) => G.MOVES[id].name);
          list('Lugares', G.ZONES.map((z) => z.id), (id) => G.zoneById(id).name);
          if (!out.length) say('Nada encontrado.');
          break;
        }
        default: say(`Comando desconhecido: ${c}. Digite help.`);
      }
    } catch (err) {
      say(`Erro: ${err.message}`);
    }
    state.consoleLog = [...(state.consoleLog || []), `> ${line}`, ...out].slice(-60);
    save(); sync();
  }

  bridge.onCommand((cmd) => {
    switch (cmd.type) {
      case 'console': runConsole(cmd.line); break;
      case 'chooseStarter':
        if (G.chooseStarter(state, cmd.species)) {
          toast(`${G.SPECIES[cmd.species].name}, eu escolho você!`, 3);
          endBattle();
          sim.encounterAt = 3;
        }
        break;
      case 'setLead':
        if (sim.gym) { toast('No ginásio, troque pelo menu da luta (TROCAR)', 3); break; }
        if (state.team.some((c) => c.uid === cmd.uid) && state.lead !== cmd.uid) {
          state.lead = cmd.uid;
          if (sim.wild) toast('Trocou de líder, o selvagem fugiu');
          endBattle();
        }
        break;
      case 'place': { // arrastar e soltar nos painéis (EQUIPE e BAÚ)
        if (sim.gym && (cmd.to === 'box' || !state.team.some((c) => c.uid === cmd.uid))) { toast('No meio do desafio não dá pra mexer na equipe', 3); break; }
        const r = G.placeCreature(state, cmd.uid, cmd.to, cmd.index);
        if (!r.ok) { if (r.msg) toast(r.msg); break; }
        if (r.leadChanged && sim.wild) { toast('Trocou de líder, o selvagem fugiu'); endBattle(); }
        layout(); // a fila atrás do líder muda de tamanho/ordem
        break;
      }
      case 'move':
        if (!G.moveCreature(state, cmd.uid, cmd.to)) toast(cmd.to === 'team' ? 'Equipe cheia (máx. 6)' : 'Precisa ter alguém na equipe');
        break;
      case 'gym':
        startGym(cmd.id);
        break;
      case 'zone':
        if (sim.gym) { toast('Termine (ou desista do) desafio antes de viajar', 3); break; }
        if (G.unlockedZones(state).some((z) => z.id === cmd.id) && state.zone !== cmd.id && sim.phase !== 'fly') {
          endBattle();
          startFly(cmd.id);
        }
        break;
      case 'buy':
        if (G.buy(state, cmd.item, cmd.qty)) toast(`Comprou ${cmd.qty}× ${(G.SHOP[cmd.item] || G.HELD[cmd.item]).name}`);
        else toast('Moedas insuficientes');
        break;
      case 'catchMode':
        if (G.CATCH_MODES[cmd.value]) state.settings.catchMode = cmd.value;
        break;
      case 'battleMode':
        if (G.BATTLE_MODES[cmd.value]) state.settings.battleMode = cmd.value;
        if (cmd.value === 'auto' && sim.choosing) { sim.choosing = null; sim.turnT = 0.2; }
        break;
      case 'palette':
        if (A.PALETTES[cmd.value]) { state.settings.palette = cmd.value; A.setPalette(cmd.value); }
        break;
      case 'autoBuy':
        state.settings.autoBuy = !!cmd.value;
        break;
      case 'toggleAuto':
        G.toggleAuto(state);
        break;
      case 'stripUi': // recolher/expandir a faixa, fechar o card, trocar o card
        if ('collapsed' in cmd) state.settings.collapsed = !!cmd.collapsed;
        if ('cardClosed' in cmd) state.settings.cardClosed = !!cmd.cardClosed;
        if (['bichos', 'ovo', 'hoje'].includes(cmd.card)) state.settings.card = cmd.card;
        if ('showTeam' in cmd) state.settings.showTeam = !!cmd.showTeam;
        break;
      case 'catchAnswer':
        answerCatch(cmd.yes);
        break;
      case 'throw': // botão CAPTURAR do painel: no meio da luta arrisca; derrotado, lança
        if (!sim.wild) break;
        if (sim.phase === 'prompt') answerCatch(true);
        else if (sim.phase === 'down') { if (pickCapsule(sim.wild)) autoThrow(); }
        else if (sim.phase === 'fight') { const it = pickCapsule(sim.wild); if (it) throwCapsule(it); else toast('Sem cápsulas!'); }
        break;
      case 'release': {
        const r = G.releaseCreatures(state, cmd.uids || []);
        if (r.count) {
          const items = Object.entries(r.items).map(([id, n]) => `${n}× ${G.SHOP[id].name}`).join(', ');
          toast(`Soltou ${r.count}: +${r.coins} 🪙${items ? ` e ${items}` : ''}`, 4);
        }
        break;
      }
      case 'lock':
        G.toggleLock(state, cmd.uid);
        break;
      case 'buyTm':
        if (G.buyTm(state, cmd.tm)) toast(`Comprou a ${cmd.tm.toUpperCase()}: ${G.MOVES[G.TMS[cmd.tm].move].name}`);
        else toast('Não deu pra comprar essa MT');
        break;
      case 'teachTm': {
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        const r = c && G.teachTm(state, c, cmd.tm, cmd.replace || null);
        const nm = c && G.SPECIES[c.species].name;
        if (!r) toast('Não deu pra ensinar essa MT');
        else if (r.replaced) toast(`${nm} esqueceu ${G.MOVES[r.replaced].name} e aprendeu ${G.MOVES[r.move].name}!`, 3.5);
        else if (r.active) toast(`${nm} aprendeu ${G.MOVES[r.move].name}!`, 3);
        else toast(`${nm} aprendeu ${G.MOVES[r.move].name} (guardado, troque em Golpes)`, 3.5);
        break;
      }
      case 'daycarePut': {
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        if (c && G.daycarePut(state, cmd.uid)) {
          toast(`${G.SPECIES[c.species].name} foi pra creche`);
          if (!G.getLead(state) || sim.wild) endBattle();
        } else toast('A creche está cheia (ou a equipe ficaria vazia)');
        break;
      }
      case 'daycareTake':
        if (G.daycareTake(state, cmd.uid)) toast('Buscou na creche');
        break;
      case 'eggMove':
        if (G.eggMove(state, cmd.id, cmd.toTeam)) toast(cmd.toTeam ? 'O ovo foi pra equipe: choca enquanto vocês andam' : 'Ovo guardado (para de chocar)');
        else if (cmd.toTeam) toast('A equipe está cheia (o ovo ocupa uma vaga)');
        break;
      case 'hold': {
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        if (c && G.hold(state, c, cmd.item || null)) {
          toast(cmd.item ? `${G.SPECIES[c.species].name} está segurando ${G.HELD[cmd.item].name}` : `Tirou o item de ${G.SPECIES[c.species].name}`);
        }
        break;
      }
      case 'grit': {
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        const used = c && G.useGrit(state, c, cmd.stat);
        if (used) toast(`${G.SPECIES[c.species].name}: ${G.STAT_LABEL[cmd.stat] || 'HP'} subiu pro nível de esforço ${c.effort[cmd.stat]}!`);
        else toast('Sem o item de esforço certo pra esse nível');
        break;
      }
      case 'autoMoves':
        state.settings.autoMoves = !!cmd.value;
        break;
      case 'evolve': { // evolução manual (botão EVOLUIR no STATUS/EQUIPE)
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        const entry = c && G.SPECIES[c.species].evolutions.find((x) => x.to === cmd.to);
        if (c && inBattle() && !(entry && entry.inBattle)) { toast('Não dá pra evoluir durante a luta. Termine a batalha primeiro.'); break; }
        if (entry && entry.temporary && !inBattle()) { toast('Essa transformação só funciona durante a luta'); break; }
        const evs = c && G.evolveTo(state, c, cmd.to, { force: state.settings.debug && cmd.force ? 'any' : false });
        if (evs) handleXpEvents(evs, c);
        else toast('Ainda não dá pra evoluir');
        break;
      }
      case 'debugLevel': { // Doce Raro (modo debug)
        const c = state.settings.debug && [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        if (c && inBattle()) { toast('Doce Raro só fora da luta'); break; }
        if (c) handleXpEvents(G.rareCandy(state, c), c);
        break;
      }
      case 'setBall': // cápsula principal escolhida na mochila
        if (G.SHOP[cmd.id] && G.SHOP[cmd.id].ball) { state.settings.ball = cmd.id; sim.ballWarned = null; }
        break;
      case 'evoSettings':
        if ('autoEvolve' in cmd) state.settings.autoEvolve = !!cmd.autoEvolve;
        if ('battleFx' in cmd) { state.settings.battleFx = !!cmd.battleFx; if (!cmd.battleFx) sim.moveFx = []; }
        if ('debug' in cmd) state.settings.debug = !!cmd.debug;
        if ([1, 2, 5, 10, 100].includes(cmd.xpMult)) state.settings.xpMult = cmd.xpMult;
        break;
      case 'useEvoItem': { // item de evolução usado na EQUIPE
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        const entry = c && G.itemEvolution(c, cmd.item, { zone: state.zone });
        if (entry && inBattle() && !entry.inBattle) { toast('Não dá pra evoluir durante a luta. A pedra continua na mochila.'); break; }
        if (entry && entry.temporary && !inBattle()) { toast('Essa transformação só funciona durante a luta'); break; }
        const evs = c && G.evolveWithItem(state, c, cmd.item);
        if (evs) handleXpEvents(evs, c);
        else toast('Esse item não serve pra esse bicho');
        break;
      }
      case 'useItem': { // remédio, éter, doce, vitamina (mochila da EQUIPE)
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        if (c && inBattle() && c === G.getLead(state)) { toast('Não dá pra usar no líder durante a luta'); break; }
        const r = c && G.useItem(state, c, cmd.item);
        if (!r) { toast('Esse item não faz nada nesse bicho agora'); break; }
        toast(`${G.SHOP[cmd.item].name} em ${G.SPECIES[c.species].name}: ${r.text}`, 3);
        if (r.events.length) handleXpEvents(r.events, c);
        save(); sync();
        break;
      }
      case 'setMoves': {
        const c = [...state.team, ...state.box].find((x) => x.uid === cmd.uid);
        if (c && G.setMoves(c, cmd.moves)) toast(`Golpes de ${G.SPECIES[c.species].name} atualizados`);
        break;
      }
      case 'reset':
        state = G.newGame();
        endBattle();
        bridge.openPanel();
        break;
    }
    save();
    sync();
  });

  bridge.onStateRequest(sync);

  // ---------- Loop ----------
  let last = performance.now();
  let syncTimer = 0, saveTimer = 0;

  // A lógica roda num timer próprio (30×/s) e o desenho no requestAnimationFrame. Se o sistema
  // parar de desenhar a janela por um tempo, o jogo e as mensagens continuam andando.
  // Rolagem suave: a lógica anda a 30×/s e o desenho a 60 (ou mais), então entre dois passos da lógica o
  // desenho projeta a rolagem pela velocidade do último passo. Sem isso o chão e as camadas do fundo
  // (cada uma na sua velocidade) andam aos trancos em quadros irregulares e a cidade parece tremer.
  let scrollRate = 0, tickAt = performance.now(), drawScroll = 0;
  function tick() {
    const now = performance.now();
    const real = Math.min((now - last) / 1000, 0.25);
    last = now;
    if (!(real > 0)) return;
    const dt = real * SPEED;
    const s0 = sim.scroll;
    update(dt);
    const rate = (sim.scroll - s0) / real;
    scrollRate = rate > 0 && rate < 400 ? rate : 0; // parou, trocou de lugar ou deu um salto: sem projeção
    tickAt = now;
    if ((syncTimer += real) > 1) { syncTimer = 0; sync(); noticeEvolutions(); }
    if ((saveTimer += real) > 10) { saveTimer = 0; save(); }
  }
  function frame() {
    const s0 = sim.scroll;
    sim.scroll = s0 + scrollRate * Math.min(performance.now() - tickAt, 34) / 1000;
    drawScroll = sim.scroll;
    try { draw(); } catch (err) { console.error(err); }
    sim.scroll = s0;
    requestAnimationFrame(frame);
  }

  window.addEventListener('beforeunload', save);
  sync();
  setInterval(() => { try { tick(); } catch (err) { console.error(err); } }, 33);
  requestAnimationFrame(frame);
})();
