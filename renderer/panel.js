// Painéis do Layout B (design "Taskmon · interface retrô", TbhDesktopB). Cada janela mostra um tipo,
// vindo de panel.html?w=<tipo>: status, equipe, mapa, caixa (Baú), creche, loja, dex, ajustes ou
// topbar (moedas, cápsulas e atalhos). Não guarda estado do jogo: recebe cópias da faixa e devolve
// comandos. O bicho escolhido (EQUIPE/Baú) é compartilhado entre as janelas.

(async () => {
  'use strict';
  const G = window.Game;
  const A = window.Assets;
  const DX = window.DexInfo;
  const bridge = window.bridge;
  const $ = (id) => document.getElementById(id);
  const KIND = new URLSearchParams(location.search).get('w') || 'equipe';
  const body = $('body'), hdr = $('hdr'), modal = $('modal');

  const META = {
    status: ['Nº01', 'STATUS'], equipe: ['Nº02', 'EQUIPE'], mapa: ['Nº03', 'MAPA'], caixa: ['Nº04', 'BAÚ'],
    creche: ['Nº05', 'CRECHE'], loja: ['Nº06', 'LOJA'], dex: ['Nº07', 'DEX'], ajustes: ['Nº08', 'AJUSTES'],
  };
  document.title = `Taskmon · ${(META[KIND] || ['', 'Painel'])[1]}`;

  let state = null, lastKey = '', pinned = false;
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage */ } },
  };
  // preferências desta janela (aba, vista, seleção do mapa/dex...)
  let ui = { bag: 'tudo', view: 'list', genes: false, move: null, zone: null, shop: 'itens', dexSel: 0, dexTab: 'reg', dexFilter: 'all', mark: false, ...store.get(`taskmon-ui-${KIND}`, {}) };
  const saveUi = () => store.set(`taskmon-ui-${KIND}`, ui);
  let sel = store.get('taskmon-sel', null); // uid do bicho escolhido (compartilhado)
  let boxFilter = { species: '', nature: '', natureNot: '', minIv: '', maxIv: '', shiny: '', gender: '' };
  let boxSort = 'recent';
  const marked = new Set(); // marcados pra soltar
  let modalState = null;

  const send = (cmd) => bridge.sendCommand(cmd);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
  const zoneOf = (id) => G.ZONES.find((z) => z.id === id) || G.ZONES[0];
  const all = () => [...state.team, ...state.box];
  const byUid = (u) => (state ? all().find((c) => c.uid === u) || null : null);
  const dexNo = (sp) => `Nº${String(G.SPECIES_ORDER.indexOf(sp) + 1).padStart(3, '0')}`;
  const naZona = (id) => { const n = zoneOf(id).name; return `${/a$/i.test(n) ? 'na' : 'no'} ${n}`; };
  const caps = () => G.ballCount(state);
  const hpColor = (r) => (r < 0.25 ? '#c0402e' : r < 0.5 ? '#e0a040' : '#6f9a4a');
  const pct = (r) => `${(G.clamp(r, 0, 1) * 100).toFixed(1)}%`;

  /** Evolução manual: evoluções por nível que já dá pra fazer agora (vazio com "evoluir sozinho" ligado). */
  const readyEvos = (c) => (c && state.settings.autoEvolve === false ? G.availableEvolutions(c, { zone: state.zone }) : []);
  // durante a luta (selvagem em campo) só evolui o que tiver inBattle: true (megas)
  const fighting = () => !!(state && state.battle);
  const evoAllowed = (e) => !fighting() || !!(e && e.inBattle);
  const evoBtn = (c, label = '▲ EVOLUIR') => {
    const r = readyEvos(c);
    if (!r.length) return '';
    const ok = r.some(evoAllowed);
    return `<button class="pk sm on${ok ? ' pulse' : ''}" data-cmd="evolveStart" data-uid="${c.uid}" ${ok ? '' : 'disabled'} title="${ok ? 'Evoluir agora' : 'Só fora da luta'}">${label}</button>`;
  };

  /** O bicho escolhido (ou o líder). */
  function current() {
    const c = byUid(sel);
    return c || G.getLead(state) || state.team[0] || null;
  }
  function select(uid) {
    sel = uid;
    store.set('taskmon-sel', uid);
    bridge.selectCreature(uid);
    rerender();
  }

  // ---------- peças visuais ----------
  // cor de cada tipo nos selos e cartões (as clássicas, escurecidas pro fundo escuro do painel)
  const TYPE_BASE = {
    normal: '#a8a878', fogo: '#f08030', agua: '#6890f0', planta: '#78c850', eletrico: '#f8d030', gelo: '#98d8d8',
    lutador: '#c03028', veneno: '#a040a0', terra: '#e0c068', voador: '#a890f0', psiquico: '#f85888', inseto: '#a8b820',
    pedra: '#b8a038', fantasma: '#705898', dragao: '#7038f8', sombrio: '#705848', aco: '#b8b8d0', fada: '#ee99ac', misterio: '#68a090',
  };
  const darken = (hex, f) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - f)).toString(16).padStart(2, '0')).join('')}`;
  const TYPE_B = Object.fromEntries(Object.entries(TYPE_BASE).map(([t, c]) => [t, darken(c, 0.38)]));
  const typeBadge = (t) => `<span class="tb" style="background:${TYPE_B[t]}">${(G.TYPE_LABEL[t] || String(t)).toUpperCase()}</span>`;
  /** Um ou dois selos de tipo da espécie (o segundo tipo é opcional, como no original). */
  const typeBadges = (sp) => G.typesOf(sp).map(typeBadge).join('');
  const gender = (c, size = 15) => (c && c.gender ? `<span class="g-${c.gender === 'F' ? 'f' : 'm'}" style="font-size:${size}px;line-height:1">${c.gender === 'F' ? '♀' : '♂'}</span>` : '');
  const statusTag = (st) => (st ? `<span class="st" style="background:${G.STATUS[st].color}">${G.STATUS[st].short}</span>` : '');

  // ícones de pixel do design: [caminho, viewBox]
  const ICON = {
    x: ['M0 0h2v1h1v1h2V1h1V0h2v2H7v1H6v2h1v1h1v2H6V7H5V6H3v1H2v1H0V6h1V5h1V3H1V2H0z', '0 0 8 8'],
    swap: ['M5 0h1v1h1v1h1v1H7v1H6v1H5V3H0V2h5zM2 3h1v2h5v1H3v2H2V7H1V6H0V5h1V4h1z', '0 0 8 8'],
    gear: ['M3 0h2v1h1v1h1v1h1v2H7v1H6v1H5v1H3V7H2V6H1V5H0V3h1V2h1V1h1zM3 3v2h2V3z', '0 0 8 8'],
    chest: ['M1 1h6v1h1v6H0V2h1zM1 4v3h6V4zM3 3h2v2H3z', '0 0 8 8'],
    sword: ['M6 0h2v2H7v1H6v1H5v1H4v1H3v1H2v1H0V6h1V5h1V4h1V3h1V2h1V1h1z', '0 0 8 8'],
    dex: ['M0 1h10v8H0zM1 2h3v6H1zM6 2h3v6H6z', '0 0 10 10'],
    map: ['M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1zM4 2h1v2H4zM3 4h1v2H3z', '0 0 8 8'],
    cart: ['M0 0h2v1h6v3H2v1h5v1H1V1H0zM2 7h1v1H2zM5 7h1v1H5z', '0 0 8 8'],
    pin: ['M2 0h4v1H5v3h2v1H1V4h2V1H2zM3 5h2v1H4v2H3V6H3z', '0 0 8 8'],
    sound: ['M0 3h2v2H0zM2 2h1v4H2zM3 1h1v6H3zM5 2h1v1H5zM6 1h1v1H6zM5 5h1v1H5zM6 6h1v1H6zM6 3h2v2H6z', '0 0 8 8'],
    mute: ['M0 3h2v2H0zM2 2h1v4H2zM3 1h1v6H3zM5 2h1v1H5zM7 2h1v1H7zM6 3h1v2H6zM5 5h1v1H5zM7 5h1v1H7z', '0 0 8 8'],
    exit: ['M3 0h2v4H3zM1 1h1v1H1zM6 1h1v1H6zM0 2h1v4H0zM7 2h1v4H7zM1 6h1v1H1zM6 6h1v1H6zM2 7h4v1H2z', '0 0 8 8'],
    zoom: ['M1 0h3v1h1v3H4v1H1V4H0V1h1zM1 1v3h3V1zM5 5h1v1h1v1h1v1H7V7H6V6H5z', '0 0 8 8'],
    grid: ['M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM4 4h3v3H4z', '0 0 7 7'],
    list: ['M0 0h1v1H0zM2 0h5v1H2zM0 3h1v1H0zM2 3h5v1H2zM0 6h1v1H0zM2 6h5v1H2z', '0 0 7 7'],
    left: ['M3 0h1v6H3zM2 1h1v4H2zM1 2h1v2H1z', '0 0 6 6'],
    right: ['M2 0h1v6H2zM3 1h1v4H3zM4 2h1v2H4z', '0 0 6 6'],
  };
  const svg = (name, size = 16) => {
    const [d, vb] = ICON[name];
    const [, , w, h] = vb.split(' ').map(Number);
    return `<svg width="${size}" height="${Math.round((size * h) / w)}" viewBox="${vb}" shape-rendering="crispEdges" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${d}"/></svg>`;
  };
  const COIN = '../assets/b/moeda.png';

  /** Folha de sprite como <span> (anima com CSS em degraus). */
  function spr(id, { size = 48, shiny = false, silhouette = false, flip = false, item = false, cls = '' } = {}) {
    const sheet = item ? A.item(id) : A.creature(id, shiny);
    const k = (size / Math.max(sheet.fw, sheet.fh)) * (item ? 1 : sheet.size);
    const w = Math.round(sheet.fw * k), h = Math.round(sheet.fh * k);
    const url = silhouette ? A.silhouetteUrl(id) : A.sheetUrl(sheet);
    const n = silhouette ? 1 : sheet.frames;
    const style = `width:${w}px;height:${h}px;--n:${n};--dur:${(n / sheet.fps).toFixed(3)}s;background-image:url(${url})`;
    return `<span class="spr-box ${cls}" style="width:${size}px;height:${size}px"><i class="spr${n > 1 ? ' anim' : ''}${flip ? ' flip' : ''}" style="${style}"></i></span>`;
  }
  // ícone da cápsula principal (sprite da pasta de sprites ou pixel art)
  const capIcon = (w = 16, h = 20) => spr((state && state.settings.ball) || G.DEFAULT_BALL, { item: true, size: Math.max(w, h) });

  /** Retrato do design: céu, faixa, chão, sombra e o bicho; `foot` é a barrinha de baixo. */
  function portrait(species, { shiny = false, dark = false, foot = '', width = 168 } = {}) {
    return `<div class="portrait" style="width:${width}px;height:100%">
      <div class="band"></div><div class="gnd"></div><div class="shd"></div>
      <div class="who">${spr(species, { shiny, size: 96, silhouette: dark, cls: dark ? '' : 'bob' })}</div>
      <span class="cnr" style="left:4px;top:4px;border-left-width:2px;border-top-width:2px"></span>
      <span class="cnr" style="right:4px;top:4px;border-right-width:2px;border-top-width:2px"></span>
      ${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;
  }

  // ---------- cabeçalho ----------
  function header() {
    if (KIND === 'topbar') return;
    const [no, title] = META[KIND] || ['', 'PAINEL'];
    const extra = KIND === 'equipe'
      ? `<button class="hb hb-s" data-cmd="next" title="Trocar bicho" aria-label="Trocar bicho" style="left:0">${svg('swap')}</button>
         <button class="hb hb-s" data-cmd="open" data-to="ajustes" title="Ajustes" aria-label="Ajustes" style="right:44px">${svg('gear')}</button>`
      : `<span class="tag ss" aria-hidden="true">${no}</span>`;
    hdr.innerHTML = `<div class="rail" aria-hidden="true"></div>${extra}
      <div class="plo"><div class="pli"><h2>${title}</h2></div></div>
      <button class="hb hb-x" data-cmd="close" title="Fechar" aria-label="Fechar ${title.toLowerCase()}">${svg('x', 14)}</button>`;
  }

  /** Linha HABILIDADE da ficha (descrição no tooltip e embaixo, pequena). */
  function abilityRow(c) {
    const ab = G.abilityInfo(G.abilityOf(c));
    if (!ab) return '';
    return `<span class="ss" style="font-size:10px;color:#8a8f86">HABILIDADE</span><span style="font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(ab.desc)}${ab.en && ab.desc !== ab.en ? ` (${esc(ab.en)})` : ''}">${esc(ab.name)} <span class="muted" style="font-size:11px;font-weight:400;cursor:help">ⓘ</span></span>`;
  }

  // ---------- STATUS ----------
  function viewStatus() {
    const c = current();
    if (!c) return '<p class="muted">Escolha um parceiro primeiro.</p>';
    const sp = G.SPECIES[c.species], st = G.stats(c), max = G.maxHp(c), need = G.xpToNext(c.level);
    const nat = G.NATURES[c.nature] || {};
    let sheet;
    if (ui.genes) {
      sheet = `<div style="height:24px;display:flex;align-items:center;gap:8px"><span class="ss" style="font-size:10px;color:#5a4a36">NATUREZA</span>
          <b style="font-size:15px">${esc(nat.name || '—')}</b>${nat.up ? `<span style="font-size:13px;color:#5a4a36">+${esc(G.STAT_LABEL[nat.up])} −${esc(G.STAT_LABEL[nat.down])}</span>` : ''}
          <span class="ss" style="margin-left:auto;font-size:10px;color:#5a4a36">IV ${G.ivPercent(c)}%</span></div>
        ${G.STAT_KEYS.map((k) => {
          const iv = c.ivs[k], ef = c.effort[k], item = G.gritFor(ef), have = item ? state.items[item] || 0 : 0;
          const r = iv >= 31 ? 5 : iv >= 30 ? 4 : iv >= 26 ? 3 : iv >= 16 ? 2 : iv >= 1 ? 1 : 0;
          const mark = nat.up === k ? '<span class="up">▲</span>' : nat.down === k ? '<span class="down">▼</span>' : '';
          return `<div class="gene"><span class="k">${esc(G.STAT_LABEL[k].toUpperCase().slice(0, 9))}${mark}</span><span class="v">${st[k]}</span>
            <span class="iv r${r}" title="IV ${iv}/31">${esc(G.ivRating(iv))}</span>
            <span class="pips" title="Esforço ${ef}/${G.EFFORT_MAX}">${Array.from({ length: G.EFFORT_MAX }, (_, i) => `<i class="${i < ef ? 'on' : ''}"></i>`).join('')}</span>
            <button class="grit" data-cmd="grit" data-uid="${c.uid}" data-stat="${k}" ${item && have ? '' : 'disabled'} title="${item ? `Usar ${esc(G.SHOP[item].name)} (tem ${have})` : 'Esforço no máximo'}">+</button></div>`;
        }).join('')}`;
    } else {
      const S = (l, v) => `<dt>${l}</dt><dd>${v}</dd>`;
      sheet = `<dl>${S('HP', `${Math.ceil(c.hp)}/${max}`)}${S('ATAQUE', st.atk)}${S('DEFESA', st.def)}${S('VELOC.', st.spd)}${S('MAGIA', st.mag)}${S('RESIST.', st.res)}</dl>`;
    }
    const moves = Array.from({ length: 4 }, (_, i) => c.moves[i] || null);
    if (!c.moves.includes(ui.move)) ui.move = c.moves[0] || null;
    const m = ui.move && G.MOVES[ui.move];
    const ppColor = (id) => { const mm = G.MOVES[id], left = c.pp?.[id] ?? mm.pp; return left / mm.pp < 0.25 ? '#c0402e' : left / mm.pp < 0.5 ? '#e0a040' : '#a8b0a8'; };
    // aprende em breve: próximos golpes por nível (e a evolução)
    const ls = G.LEARNSETS[c.species] || {};
    const soon = [];
    Object.keys(ls).map(Number).filter((l) => l > c.level).sort((a, b) => a - b)
      .forEach((l) => ls[l].forEach((id) => { if (!c.known.includes(id)) soon.push({ l, id }); }));
    // evoluções possíveis (por nível ainda não alcançado, ou por item/condição)
    const ready = readyEvos(c).map((e) => e.to);
    const evo = sp.evolutions.filter((e) => G.SPECIES[e.to] && (ready.includes(e.to) || e.item || e.level == null || c.level < e.level || e.gender || e.held || e.zone || e.time)).slice(0, 2)
      .map((e) => `<div class="soon"><span class="ss gold" style="min-width:40px;font-size:11px;white-space:nowrap">${esc(e.item ? 'ITEM' : e.level != null ? `NV${e.level}` : '—')}</span><span class="grow" style="font-size:14px;font-weight:600;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(G.SPECIES[e.to].name)} <span class="muted" style="font-size:12px">${esc(G.evoText(e).replace(/^NV\d+( · )?/, ''))}</span></span>${ready.includes(e.to) ? `<button class="pk sm on${evoAllowed(e) ? ' pulse' : ''}" data-cmd="evolve" data-uid="${c.uid}" data-to="${e.to}" ${evoAllowed(e) ? '' : 'disabled'} title="${evoAllowed(e) ? 'Evoluir agora' : 'Só fora da luta'}">EVOLUIR</button>` : `<span style="display:flex;gap:4px">${typeBadges(e.to)}</span>`}</div>`).join('');
    const fresh = c.known.length - c.moves.length;
    return `
      <div class="sheet" style="flex-shrink:0;position:relative;padding:0 16px 0 48px">
        <div style="height:24px;display:flex;align-items:center;gap:6px"><span style="font-size:19px;font-weight:700;line-height:1">${esc(sp.name)}${c.shiny ? ' ✦' : ''}</span>${gender(c)}${statusTag(c.status)}${ready.length ? '<span style="color:#b06a10;font-weight:700" title="Pode evoluir">▲</span>' : ''}
          <span class="ss" style="margin-left:auto;font-size:13px;line-height:1">NV${c.level}</span></div>
        <div style="height:24px;display:flex;align-items:center;gap:8px"><span class="ss" style="font-size:10px;color:#5a4a36;width:30px">EXP</span>
          <div style="flex:1;height:8px;box-sizing:border-box;border:1px solid #2a251c;background:#c4baa2"><div style="width:${pct(c.xp / need)};height:100%;background:#3a6a9a"></div></div>
          <span style="font-size:13px;font-weight:600">${fmt(c.xp)} / ${fmt(need)}</span></div>
        ${sheet}
        <button data-cmd="genes" title="${ui.genes ? 'Ver atributos' : 'Ver genes (IV, esforço, natureza)'}" aria-label="Detalhes" style="position:absolute;left:4px;top:2px;width:26px;height:26px;padding:0;background:${ui.genes ? '#e0a040' : '#262c32'};border:2px solid #0a0c0e;color:${ui.genes ? '#1b1608' : '#e0a040'};display:flex;align-items:center;justify-content:center">${svg('zoom', 14)}</button>
      </div>
      <div class="inset" style="height:34px;flex-shrink:0;display:flex;align-items:center;justify-content:space-between;padding:0 6px 0 12px">
        <h3 class="h3">GOLPES</h3><button class="pk sm" data-cmd="editMoves" data-uid="${c.uid}">TROCAR${fresh > 0 ? ` · ${fresh} NOVO${fresh > 1 ? 'S' : ''}` : ''}</button></div>
      <div style="height:156px;flex-shrink:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:8px">
        ${moves.map((id) => {
          if (!id) return '<div class="mv empty ss" style="font-size:10px">—</div>';
          const mm = G.MOVES[id];
          return `<button class="mv${id === ui.move ? ' on' : ''}" style="--t:${TYPE_B[mm.type]}" data-cmd="mv" data-move="${id}" title="${id === ui.move ? 'Clique de novo pra ver tudo' : esc(mm.name)}">
            <span class="sh" style="font-size:18px;font-weight:600;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%">${esc(mm.name)}</span>
            <span style="display:flex;align-items:center;gap:8px;width:100%">${typeBadge(mm.type)}
              <span class="ss" style="font-size:10px;color:#a8b0a8">${mm.cat === 'status' ? 'STATUS' : `POD ${mm.power}`}</span>
              <span class="ss" style="margin-left:auto;font-size:11px;color:${ppColor(id)}">PP ${c.pp?.[id] ?? mm.pp}</span></span></button>`;
        }).join('')}
      </div>
      <div class="inset" style="height:74px;flex-shrink:0;padding:9px 12px;display:flex;flex-direction:column;gap:6px;overflow:hidden">
        ${m ? `<span class="ss gold" style="font-size:11px;line-height:1">${esc(m.name.toUpperCase())} · ${esc((G.TYPE_LABEL[m.type] || String(m.type)).toUpperCase())} · ${m.cat === 'status' ? 'STATUS' : `POD ${m.power}`} · PREC ${m.acc == null ? '—' : `${m.acc}%`}</span>
          <p class="prose" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(G.describeMove(ui.move).join(' · '))}</p>` : '<span class="muted">Sem golpes.</span>'}
      </div>
      <div class="inset" style="flex:1;min-height:0;padding:8px 12px;display:flex;flex-direction:column;gap:2px;overflow:hidden">
        <span class="ss" style="font-size:11px;letter-spacing:1px;color:#a8b0a8;line-height:16px">APRENDE EM BREVE</span>
        ${soon.slice(0, Math.max(1, 4 - (evo.match(/class="soon"/g) || []).length)).map(({ l, id }) => {
          const mm = G.MOVES[id];
          return `<div class="soon"><span class="ss gold" style="width:40px;font-size:11px">NV${l}</span><span class="grow" style="font-size:15px;font-weight:600">${esc(mm.name)}</span>${typeBadge(mm.type)}
            <span class="ss" style="width:52px;text-align:right;font-size:10px;color:#a8b0a8">${mm.cat === 'status' ? '—' : `POD ${mm.power}`}</span></div>`;
        }).join('')}${evo}
        ${!soon.length && !evo ? '<span class="muted" style="font-size:14px;padding-top:6px">Nada novo por nível. Ensine golpes com MTs (Loja).</span>' : ''}
      </div>`;
  }

  // ---------- EQUIPE ----------
  function viewStarters() {
    return `<div class="inset" style="padding:10px 12px"><h3 class="h3">ESCOLHA SEU PARCEIRO</h3><p class="prose muted" style="margin-top:6px">Ele anda logo acima da barra de tarefas e luta sozinho.</p></div>
      <div class="starters">${G.STARTERS.map((id) => {
        const sp = G.SPECIES[id];
        return `<div class="rowp starter"><div style="height:120px">${portrait(id, { width: 140 })}</div>
          <div class="grow" style="display:flex;flex-direction:column;gap:8px"><span class="sh" style="font-size:20px;font-weight:600;color:#f2ecd8">${esc(sp.name)}</span>
          <div style="display:flex;gap:6px">${typeBadges(id)}</div><span class="muted" style="font-size:13px">${esc(DX.INFO[id]?.cat || '')}</span>
          <button class="tab tab-on" style="height:34px;align-self:flex-start" data-cmd="starter" data-species="${id}">ESCOLHER</button></div></div>`;
      }).join('')}</div>`;
  }

  // Mochila em bolsos: TUDO, CÁPSULAS, REMÉDIOS, FRUTAS, EVOLUÇÃO, ESFORÇO, SEGURAR, CHAVE e MTs.
  const BAG_ORDER = ['capsulas', 'remedios', 'frutas', 'evolucao', 'esforco', 'segurar', 'chave'];
  const BAG_LABEL = { tudo: 'TUDO', ...G.ITEM_CATS, chave: 'CHAVE', mts: 'MTs' };
  const bagKey = () => (!ui.bag || ui.bag === 'itens' ? 'tudo' : ui.bag); // 'itens' = saves antigos
  function bagDebug(c) {
    return state.settings.debug ? [
      { id: 'debug_candy', kind: 'debug', name: 'Doce Raro (debug)', qty: '∞', desc: fighting() ? 'Só fora da luta' : c ? `Sobe ${G.SPECIES[c.species].name} 1 nível` : 'Sobe 1 nível', icon: '<span class="ss" style="font-size:9px;color:#fff">+1</span>', bg: '#7a2a5a', hi: '#f0a0d0', cmd: 'debugLevel' },
      { id: 'debug_evo', kind: 'debug', name: 'Pedra Coringa (debug)', qty: '∞', desc: fighting() ? 'Só fora da luta' : c && G.SPECIES[c.species].evolutions.some((e) => G.SPECIES[e.to]) ? `Força a evolução de ${G.SPECIES[c.species].name}` : 'Força a evolução (esse bicho não evolui)', icon: '<span class="ss" style="font-size:10px;color:#fff">▲</span>', bg: '#5a4a1a', hi: '#f0d080', cmd: 'debugEvolve' },
    ] : [];
  }
  /** Tudo da mochila, por bolso. SEGURAR lista tudo que dá pra segurar (frutas inclusas). */
  function bagPockets(c) {
    const own = (id) => (state.items[id] || 0) > 0;
    const out = Object.fromEntries([...BAG_ORDER, 'mts'].map((k) => [k, []]));
    for (const id of Object.keys(G.SHOP)) if (own(id) && !G.SHOP[id].hidden) out[G.itemCategory(id)].push(shopEntry(id, c));
    for (const id of Object.keys(G.HELD)) {
      if (!own(id) && c?.held !== id) continue;
      out.segurar.push(heldEntry(id, c));
      const cat = G.itemCategory(id);
      if (!G.SHOP[id] && cat !== 'segurar' && own(id)) out[cat].push(heldEntry(id, c)); // ex.: baga_vida em FRUTAS
    }
    out.mts = Object.keys(G.TMS).filter((t) => G.hasTm(state, t)).map((t) => {
      const m = G.MOVES[G.TMS[t].move];
      return { id: t, kind: 'tm', name: `${t.toUpperCase()} · ${m.name}`, desc: `${G.TYPE_LABEL[m.type]} · ${m.cat === 'status' ? 'status' : `poder ${m.power}`} · ensine pra quem puder`, qty: '∞', icon: `<span class="ss" style="font-size:10px;color:#f2ecd8">MT</span>`, bg: TYPE_B[m.type], hi: 'rgba(255,255,255,.3)', cmd: 'tmInfo' };
    });
    return out;
  }
  /** Itens do bolso escolhido. Em TUDO vêm agrupados, com { sep: 'NOME' } antes de cada grupo. */
  function bagItems(c, pockets = bagPockets(c)) {
    const k = bagKey();
    if (k !== 'tudo') return pockets[k] || [];
    const out = [...bagDebug(c)];
    for (const cat of BAG_ORDER) {
      // em TUDO, SEGURAR só mostra o que não aparece em outro bolso
      const list = cat === 'segurar' ? pockets.segurar.filter((e) => !G.SHOP[e.id] && G.itemCategory(e.id) === 'segurar' && e.qty > 0) : pockets[cat];
      if (list.length) out.push({ sep: BAG_LABEL[cat] }, ...list);
    }
    return out;
  }
  function heldEntry(id, c) {
    const it = G.HELD[id];
    return { id, kind: 'held', name: it.name, desc: it.desc, qty: state.items[id] || 0, held: c?.held === id,
      icon: spr(id, { item: true, size: 28 }), bg: '#52401a', hi: '#e0a040', cmd: 'hold' };
  }
  function shopEntry(id, c) {
    const it = G.SHOP[id];
    if (it.key && !it.evo) // item de história (ticket): só fica guardado
      return { id, kind: 'key', name: it.name, qty: '∞', icon: spr(id, { item: true, size: 28 }), bg: '#4a3a1a', hi: '#e8c060', cmd: 'keyItem', key: true, desc: it.desc || 'Item-chave' };
    if (it.evo) {
      const ok = c && G.itemEvolution(c, id, { zone: state.zone });
      const who = G.evoItemTargets(id).map((t) => `${G.SPECIES[t.from].name} → ${state.dex.seen[t.to] ? G.SPECIES[t.to].name : '???'}`).join(', ');
      const needs = it.trade && c && !ok && G.SPECIES[c.species].evolutions.find((e) => e.trade && e.held && c.held !== e.held);
      return { id, kind: 'evo', name: it.name, qty: it.key ? '∞' : state.items[id], icon: spr(id, { item: true, size: 28 }), bg: it.key ? '#4a3a1a' : '#3a2a4a', hi: it.key ? '#e8c060' : '#c0a0f0', cmd: 'evoItem', key: !!it.key,
        desc: ok && !evoAllowed(ok) ? 'Só dá pra usar fora da luta' : ok ? `Usar em ${G.SPECIES[c.species].name}: evolui pra ${G.SPECIES[ok.to].name}`
          : needs ? `${G.SPECIES[c.species].name} precisa segurar ${G.HELD[needs.held] ? G.HELD[needs.held].name : needs.held} pra evoluir na troca`
          : who ? `Evolui: ${who}` : 'Nenhum bicho evolui com ele (ainda)', ready: !!ok && evoAllowed(ok) };
    }
    if (it.med) {
      const ok = c && G.medUseful(c, it.med);
      return { id, kind: 'med', name: it.name, qty: state.items[id], icon: spr(id, { item: true, size: 28 }), bg: '#2a4a3a', hi: '#8ac25a', cmd: 'useMed',
        desc: `${G.medText(it.med)}${c ? (ok ? ` · usar em ${G.SPECIES[c.species].name}` : ` · nada a fazer em ${G.SPECIES[c.species].name}`) : ''}${G.HELD[id] ? ' · dá pra segurar (aba SEGURAR)' : ''}`, ready: !!ok };
    }
    if (it.ball) {
      const main = state.settings.ball === id;
      return { id, kind: 'ball', name: it.name, qty: state.items[id], icon: spr(id, { item: true, size: 28 }), bg: '#2a4048', hi: '#6fc0c0',
        desc: `${G.ballText(id)}${main ? '' : ' · clique pra usar como principal'}`, cmd: 'setBall', main };
    }
    return {
      id, kind: 'grit', name: it.name, qty: state.items[id],
      desc: `Esforço nível ${it.grit[0]}${it.grit[1] !== it.grit[0] ? `–${it.grit[1]}` : ''} → +1 (use no STATUS)`,
      icon: spr(id, { item: true, size: 28 }), bg: '#3a4a5a', hi: '#8ab8e8', cmd: 'gritOpen',
    };
  }

  /**
   * Os 6 slots da equipe. Arrastar um slot pra outro muda a ordem (a fila atrás do líder na faixa); no
   * BAÚ, dá pra soltar bicho do Baú num slot (vazio: entra; ocupado com a equipe cheia: troca).
   */
  function partyRow(selUid, cls = '') {
    const lead = G.getLead(state);
    const eggs = G.teamEggs(state);
    return `<div class="party${cls}">${Array.from({ length: G.TEAM_MAX }, (_, i) => {
      const m = state.team[i];
      const egg = !m && eggs[i - state.team.length];
      if (egg) { // ovo levado na equipe: ocupa a vaga e choca enquanto anda
        const k = egg.progress / egg.need;
        return `<button class="slot egg-slot" data-cmd="open" data-to="creche" title="Ovo · ${Math.floor(k * 100)}% chocado (creche)">${A.eggIcon(2)}<span class="hp"><i style="width:${pct(k)};background:#e0c060"></i></span></button>`;
      }
      if (!m) return `<div class="slot empty" data-drop="team:${i}"></div>`;
      const rr = m.hp / G.maxHp(m);
      return `<button class="slot${m.uid === lead?.uid ? ' lead' : ''}${m.uid === selUid ? ' on pulse' : ''}" data-cmd="select" data-uid="${m.uid}" draggable="true" data-drag="team:${m.uid}" data-drop="team:${i}" title="${esc(G.SPECIES[m.species].name)} NV${m.level} · arraste pra mudar a ordem">
        ${m.uid === lead?.uid ? '<span class="crown">★</span>' : ''}${readyEvos(m).length ? '<span class="evoup" title="Pode evoluir">▲</span>' : ''}${spr(m.species, { shiny: m.shiny, size: 32 })}
        <span class="hp"><i style="width:${pct(rr)};background:${hpColor(rr)}"></i></span></button>`;
    }).join('')}</div>`;
  }

  function viewEquipe() {
    if (!state.starterChosen) return viewStarters();
    const c = current();
    const lead = G.getLead(state);
    const sp = G.SPECIES[c.species];
    const max = G.maxHp(c), r = c.hp / max;
    const inTeam = state.team.includes(c);
    const nat = G.NATURES[c.nature] || {};
    const held = c.held && G.HELD[c.held];
    const pockets = bagPockets(c), bk = bagKey();
    const items = bagItems(c, pockets);
    const cats = ['tudo', ...BAG_ORDER, 'mts'].filter((k) => k === 'tudo' || k === bk || pockets[k].length);
    const actions = evoBtn(c) + (inTeam
      ? `${c.uid !== lead?.uid ? `<button class="pk sm" data-cmd="setLead" data-uid="${c.uid}" title="Definir como líder">★ LÍDER</button>` : '<span class="pk sm on" style="display:inline-flex;align-items:center">★ LÍDER</span>'}
         <button class="pk sm" data-cmd="toBox" data-uid="${c.uid}" ${state.team.length <= 1 ? 'disabled' : ''} title="Mandar pro Baú">BAÚ</button>`
      : `<button class="pk sm green" data-cmd="toTeam" data-uid="${c.uid}" ${G.teamRoom(state) <= 0 ? 'disabled' : ''}>→ EQUIPE</button>`);
    return `
      <div class="show">
        ${portrait(c.species, { shiny: c.shiny, foot: `<span class="ss gold" style="font-size:12px;line-height:1">NV${c.level}</span><div class="bar grow"><i style="width:${pct(r)};background:${hpColor(r)}"></i></div><span class="ss" style="font-size:10px;line-height:1">HP</span>` })}
        <div class="grow" style="display:flex;flex-direction:column;justify-content:space-between">
          <div style="display:flex;align-items:baseline;gap:6px"><span class="sh" style="font-size:20px;font-weight:600;color:#f2ecd8;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sp.name)}${c.shiny ? ' ✦' : ''}</span>${gender(c)}</div>
          <div style="display:flex;gap:6px;align-items:center">${typeBadges(c.species)}${statusTag(c.status)}<span class="grow"></span>${actions}</div>
          <div style="display:grid;grid-template-columns:82px minmax(0,1fr);row-gap:4px;align-items:baseline">
            <span class="ss" style="font-size:10px;color:#8a8f86">NATUREZA</span><span style="font-size:15px;font-weight:600">${esc(nat.name || '—')}${nat.up ? ` <span class="muted" style="font-size:12px">+${esc(G.STAT_LABEL[nat.up].slice(0, 3))} −${esc(G.STAT_LABEL[nat.down].slice(0, 3))}</span>` : ''}</span>
            ${abilityRow(c)}
            <span class="ss" style="font-size:10px;color:#8a8f86">GENES</span><span style="font-size:15px;font-weight:600">IV ${G.ivPercent(c)}%${c.locked ? ' · 🔒' : ''} <span style="font-size:12px;letter-spacing:1px;color:#e06a8a;margin-left:6px" title="Carinho ${c.friendship ?? 70}/255 (evolui por carinho a partir de 220)">${'♥'.repeat(Math.round((c.friendship ?? 70) / 51))}<span style="color:#3a3a44">${'♥'.repeat(5 - Math.round((c.friendship ?? 70) / 51))}</span></span></span>
          </div>
          <div class="held">
            <button class="ico${held ? '' : ' none'}" data-cmd="heldPick" data-uid="${c.uid}" title="Trocar item segurado">${held ? spr(c.held, { item: true, size: 32 }) : '<span class="ss muted" style="font-size:16px">+</span>'}</button>
            <span style="display:flex;flex-direction:column;gap:3px;min-width:0">
              <span class="ss" style="font-size:9px;letter-spacing:1px;color:#8a8f86;line-height:1">ITEM SEGURADO</span>
              <span style="font-size:15px;font-weight:600;color:#f2ecd8;line-height:1">${held ? esc(held.name) : 'Nenhum'}</span>
              <span class="ss gold" style="font-size:9px;line-height:1.1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${held ? esc(held.desc.toUpperCase()) : 'CLIQUE PRA DAR UM ITEM'}</span></span>
          </div>
        </div>
      </div>
      ${partyRow(c.uid)}
      <div class="bagbar">
        <div class="bagcats" role="tablist">${cats.map((k) => `<button class="pk sm${bk === k ? ' on' : ''}" role="tab" data-cmd="bag" data-bag="${k}" aria-pressed="${bk === k}">${BAG_LABEL[k]}${k === 'tudo' || bk === k ? '' : `<i>${pockets[k].length}</i>`}</button>`).join('')}</div>
        <button class="vt${ui.view === 'grid' ? ' on' : ''}" data-cmd="view" data-view="grid" aria-label="Ver em grade">${svg('grid', 14)}</button>
        <button class="vt${ui.view === 'list' ? ' on' : ''}" data-cmd="view" data-view="list" aria-label="Ver em lista">${svg('list', 14)}</button>
      </div>
      <div class="inset scroll" style="flex:1;min-height:0;padding:2px">
        ${!items.length ? `<p class="muted" style="margin:10px;font-size:14px">${bk === 'mts' ? 'Nenhuma MT ainda. Compre na Loja ou ache em batalha.' : bk === 'segurar' ? 'Nenhum item de segurar. Tem na Loja.' : bk === 'tudo' ? 'Mochila vazia. Compre cápsulas na Loja.' : `Nada em ${BAG_LABEL[bk]}. Tem na Loja.`}</p>`
          : ui.view === 'grid'
            ? `<div class="bagcells">${items.map((b) => b.sep ? `<span class="bagsep lbl">${b.sep}</span>` : `<button class="cell" style="background:${b.bg};box-shadow:inset 0 3px 0 ${b.hi},inset -2px -2px 0 rgba(0,0,0,.4)${b.held ? ';outline:2px solid #e0a040' : ''}" data-cmd="${b.cmd}" data-id="${b.id}" data-uid="${c.uid}" title="${esc(b.name)} — ${esc(b.desc)}">${b.icon}<span class="qty">${b.qty}</span></button>`).join('')}</div>`
            : `<ul style="margin:0;padding:0;list-style:none">${items.map((b) => b.sep ? `<li class="bagsep lbl">${b.sep}</li>` : `<li><button class="lrow" data-cmd="${b.cmd}" data-id="${b.id}" data-uid="${c.uid}">
                <span class="ico" style="background:${b.bg};box-shadow:inset 0 3px 0 ${b.hi},inset -2px -2px 0 rgba(0,0,0,.4)">${b.icon}</span>
                <span class="grow" style="display:flex;flex-direction:column;gap:3px"><span style="display:flex;align-items:center;gap:6px"><span class="nm">${esc(b.name)}</span>${b.held ? '<span class="ss" style="font-size:9px;color:#1b1608;background:#e0a040;padding:1px 4px;line-height:1.2">SEGURADO</span>' : ''}${b.key ? '<span class="ss" style="font-size:9px;color:#1b1608;background:#e8c060;padding:1px 4px;line-height:1.2">CHAVE</span>' : ''}${b.ready ? `<span class="ss" style="font-size:9px;color:#1b1608;background:${b.kind === 'med' ? '#8ac25a' : '#c0a0f0'};padding:1px 4px;line-height:1.2">${b.kind === 'med' ? 'PODE USAR' : 'PODE EVOLUIR'}</span>` : ''}${b.main ? '<span class="ss" style="font-size:9px;color:#1b1608;background:#6fc0c0;padding:1px 4px;line-height:1.2">PRINCIPAL</span>' : ''}</span>
                <span class="ds">${esc(b.desc)}</span></span><span class="ss" style="font-size:13px;color:#d8dcd6">${b.qty}</span></button></li>`).join('')}</ul>`}
      </div>
      <nav class="menu" aria-label="Menu">
        <button class="sq" data-cmd="open" data-to="caixa" title="Baú (${state.box.length})" aria-label="Baú">${svg('chest', 24)}</button>
        <button class="sq" data-cmd="open" data-to="creche" title="Creche" aria-label="Creche">${A.eggIcon(2)}</button>
        <button class="sq" data-cmd="open" data-to="status" title="Golpes e status" aria-label="Golpes">${svg('sword', 24)}</button>
        <button class="sq" data-cmd="open" data-to="dex" title="Dex" aria-label="Dex">${svg('dex', 24)}</button>
        <button class="sq" data-cmd="open" data-to="mapa" title="Mapa" aria-label="Mapa">${svg('map', 24)}</button>
        <button class="sq" data-cmd="open" data-to="loja" title="Loja" aria-label="Loja">${svg('cart', 24)}</button>
      </nav>`;
  }

  // ---------- MAPA ----------
  // Um mapa só (o mundo), vindo do shared/regions.js: cada lugar tem at: [coluna, linha] global e cada
  // região é um retângulo do mapa. O seletor de cima dá zoom numa região (ou mostra o mundo todo).
  // Ligações viram caminhos (horizontal e depois vertical). Cidade = quadrado.
  const MAP_W = 438, MAP_H = 350;
  const KIND_LABEL = { cidade: 'Cidade', rota: 'Rota', caverna: 'Caverna', floresta: 'Floresta', agua: 'Água', lugar: 'Lugar' };
  const KIND_COLOR = { cidade: '#c0402e', rota: '#6f9a4a', caverna: '#8a7a6a', floresta: '#3e7a44', agua: '#3a8ad0', lugar: '#e0a040' };
  /** Dificuldade pelo nível máximo dos selvagens. */
  function diffOf(z) {
    if (!G.hasWild(z) && z.kind !== 'cidade') return z.legend ? ['LENDÁRIO', '#c89a30'] : ['SEM SELVAGENS', '#8a9098']; // ex.: a ilha do Mew
    if (!G.hasWild(z)) return ['CIDADE', '#6fc0c0'];
    const m = z.levels[1];
    return m <= 12 ? ['FÁCIL', '#6f9a4a'] : m <= 26 ? ['MÉDIO', '#e0a040'] : m <= 40 ? ['DIFÍCIL', '#d0743a'] : ['PERIGOSO', '#c0402e'];
  }
  function areaOf(z) {
    return Object.entries(z.pool).sort((a, b) => b[1] - a[1]).map(([id]) => id)
      .filter((id) => !G.SPECIES[id].legendary || state.dex.seen[id]).slice(0, 4);
  }
  /**
   * Enquadramento: retângulo em células -> escala (px por célula) que cabe tudo, com o centro. Por cima,
   * o zoom (ui.mapZoom, ×) e o arrasto (ui.mapPan, em células) dos botões/mouse.
   */
  const MAP_S_MIN = 3, MAP_S_MAX = 40;
  let lastMapFrame = null; // pro arrasto e a roda do mouse
  function mapFrame(b) {
    const w = Math.max(1, b[2] - b[0]), h = Math.max(1, b[3] - b[1]);
    const base = Math.min(16, MAP_W / w, MAP_H / h);
    const s = Math.max(MAP_S_MIN, Math.min(MAP_S_MAX, base * (ui.mapZoom || 1)));
    const pan = ui.mapPan || [0, 0];
    const cx = (b[0] + b[2]) / 2 + pan[0], cy = (b[1] + b[3]) / 2 + pan[1];
    return (lastMapFrame = { s, base, cx, cy, bcx: (b[0] + b[2]) / 2, bcy: (b[1] + b[3]) / 2, ox: MAP_W / 2 - cx * s, oy: MAP_H / 2 - cy * s });
  }
  /** Zoom pra escala s mantendo o ponto (mx, my) do mapa parado. */
  function mapZoomAt(s, mx = MAP_W / 2, my = MAP_H / 2) {
    const F = lastMapFrame;
    if (!F) return null;
    s = Math.max(MAP_S_MIN, Math.min(MAP_S_MAX, s));
    const wx = (mx - F.ox) / F.s, wy = (my - F.oy) / F.s; // célula embaixo do ponto
    const ox = mx - wx * s, oy = my - wy * s;
    return { mapZoom: s / F.base, mapPan: [(MAP_W / 2 - ox) / s - F.bcx, (MAP_H / 2 - oy) / s - F.bcy] };
  }
  // Imagem de fundo da região: region.image = 'maps/<arquivo>.png' da pasta de sprites,
  // esticada no retângulo imageArea (ou na area da região). Vira blob: URL uma vez por imagem carregada.
  // Não depende do A.version: ele sobe a cada sprite que termina de carregar nesta janela (os bichos da
  // área, por exemplo), e refazer o blob a cada vez tirava o fundo do mapa por uns quadros (piscava).
  const mapImg = {}; // r.image -> { img, url } (url null enquanto o blob sai; mostra o anterior)
  function regionImage(r) {
    if (!r.image) return null;
    const img = A.image(r.image);
    const cur = mapImg[r.image];
    if (!img) return cur ? cur.url : null;
    if (cur && cur.img === img) return cur.url || cur.prev || null;
    if (!img.complete || !img.naturalWidth) return cur ? cur.url || cur.prev || null : null; // ainda baixando (sob demanda): volta no A.onChange
    const entry = mapImg[r.image] = { img, url: null, prev: cur ? cur.url || cur.prev : null };
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    c.toBlob((b) => {
      if (mapImg[r.image] !== entry) return;
      if (!b) { delete mapImg[r.image]; return; }
      entry.url = URL.createObjectURL(b);
      if (entry.prev) setTimeout(() => URL.revokeObjectURL(entry.prev), 5000);
      entry.prev = null;
      rerender();
    });
    return entry.prev;
  }
  // Insígnias: ícone (badges/<id>.png ou a pixel art na cor do tipo), cinza enquanto não ganhou.
  const badgeUrls = {};
  function badgeUrl(g, got) {
    const key = `${g.id}:${got}:${A.version}`;
    if (badgeUrls[key]) return badgeUrls[key];
    const sheet = A.badge(g.id, G.TYPE_COLOR[g.type] || '#e0a040');
    const c = document.createElement('canvas');
    c.width = sheet.fw; c.height = sheet.fh;
    const x = c.getContext('2d');
    x.drawImage(sheet.src, 0, 0, sheet.fw, sheet.fh, 0, 0, sheet.fw, sheet.fh);
    if (!got) { // silhueta escura: dá pra ver a forma, não a cor
      x.globalCompositeOperation = 'source-in';
      x.fillStyle = '#4a4f56';
      x.fillRect(0, 0, c.width, c.height);
    }
    return (badgeUrls[key] = c.toDataURL());
  }
  const badgeIcon = (g, size = 20) => {
    const got = G.hasBadge(state, g.id);
    return `<img class="px" src="${badgeUrl(g, got)}" width="${size}" height="${size}" alt="" style="image-rendering:pixelated;object-fit:contain">`;
  };
  /** Fileira de insígnias (na ordem dos ginásios), em cima do mapa. */
  function badgeRow() {
    if (!G.GYMS.length) return '';
    return `<span class="badgerow" aria-label="Insígnias: ${G.badgeCount(state)} de ${G.GYMS.length}">${G.GYMS.map((g) => {
      const got = G.hasBadge(state, g.id), z = G.zoneById(g.zone);
      return `<button class="bslot${got ? ' got' : ''}" data-cmd="zsel" data-id="${esc(g.zone)}" title="${esc(`${g.badge}${got ? '' : ' (falta)'} · ${g.leader}${z ? `, ${z.name}` : ''}`)}">${badgeIcon(g, 16)}</button>`;
    }).join('')}</span>`;
  }
  /** Quadro do ginásio no MAPA: insígnia, líder e o time (o que já viu na Dex aparece). */
  function gymBox(g) {
    const got = G.hasBadge(state, g.id);
    return `<div style="display:flex;flex-direction:column;gap:5px;min-width:0"><span class="lbl">GINÁSIO · ${esc(g.badge.toUpperCase())}${got ? ' · GANHA' : ''}</span>
      <div style="display:flex;gap:6px;align-items:center">${badgeIcon(g, 32)}${g.team.map((m) => {
        const sn = state.dex.seen[m.species];
        return `<span class="acell" style="background:${sn ? '#9fb8b8' : '#20262b'}" title="${sn ? `${esc(G.SPECIES[m.species].name)} NV${m.level}` : `??? NV${m.level}`}">${spr(m.species, { size: 32, silhouette: !sn })}</span>`;
      }).join('')}</div></div>`;
  }
  /** Quadro da Liga no MAPA: o ás de cada membro (o último do time), na ordem das lutas. */
  function leagueBox() {
    const L = G.LEAGUE, roster = G.leagueRoster(state), champ = G.isChampion(state);
    return `<div style="display:flex;flex-direction:column;gap:5px;min-width:0"><span class="lbl">${esc(L.name.toUpperCase())} · ${champ ? `CAMPEÃO ${state.league.wins}×` : `${roster.length} LUTAS SEGUIDAS`}</span>
      <div style="display:flex;gap:6px;align-items:center">${roster.map((r) => {
        const ace = r.team[r.team.length - 1], sn = state.dex.seen[ace.species];
        return `<span class="acell" style="background:${sn ? '#9fb8b8' : '#20262b'}" title="${esc(`${r.title} ${r.leader} · ${r.team.length} bichos até o NV ${Math.max(...r.team.map((m) => m.level))}`)}">${spr(ace.species, { size: 32, silhouette: !sn })}</span>`;
      }).join('')}</div></div>`;
  }
  function leagueBtn() {
    const block = G.leagueBlock(state), champ = G.isChampion(state);
    return `<button class="tab tab-on" data-cmd="gym" data-id="liga" ${block ? 'disabled' : ''} style="margin-left:auto;height:44px;padding:0 14px;flex-direction:column;gap:3px">
      <span style="font-size:14px;line-height:1">${champ ? 'REVANCHE' : 'DESAFIAR'}</span><span style="font-family:'Pixelify Sans',monospace;font-size:11px;letter-spacing:0;line-height:1">${block ? `${G.LEAGUE.need} insígnias` : 'a Liga'}</span></button>`;
  }
  function gymBtn(g) {
    const got = G.hasBadge(state, g.id), block = G.gymBlock(state, g), can = !block;
    return `<button class="tab tab-on" data-cmd="gym" data-id="${esc(g.id)}" ${can ? '' : 'disabled'} style="margin-left:auto;height:44px;padding:0 14px;flex-direction:column;gap:3px">
      <span style="font-size:14px;line-height:1">${got ? 'REVANCHE' : 'DESAFIAR'}</span><span style="font-family:'Pixelify Sans',monospace;font-size:11px;letter-spacing:0;line-height:1">${can ? esc(g.leader) : got ? 'insígnia ganha' : `${g.need} insígnias`}</span></button>`;
  }

  function viewMapa() {
    const open = G.unlockedZones(state).map((z) => z.id);
    const zsel = zoneOf(ui.zone || state.zone);
    const here0 = G.zoneById(state.zone);
    // regiões sem lugares e sem area ficam fora do mapa e do seletor
    const areas = Object.fromEntries(G.REGIONS.map((r) => [r.id, G.regionArea(r)]).filter(([, a]) => a));
    const regs = G.REGIONS.filter((r) => areas[r.id]);
    const viewId = ui.mapView || (here0 ? here0.region : regs[0] && regs[0].id);
    const vreg = regs.find((r) => r.id === viewId) || null; // null = mundo todo
    const all = Object.values(areas);
    const bounds = vreg ? [areas[vreg.id][0] - 2, areas[vreg.id][1] - 2.5, areas[vreg.id][2] + 2, areas[vreg.id][3] + 2] : [Math.min(...all.map((a) => a[0])) - 1, Math.min(...all.map((a) => a[1])) - 1, Math.max(...all.map((a) => a[2])) + 1, Math.max(...all.map((a) => a[3])) + 1];
    const F = mapFrame(bounds);
    const P = (x, y) => [Math.round(F.ox + x * F.s), Math.round(F.oy + y * F.s)];
    // Caminho com as quinas arredondadas (como nos mapas dos portáteis): em cada curva os dois trechos
    // encurtam até CORNER px e entra um arco (curva quadrática com o canto como controle).
    const CORNER = Math.max(3, Math.min(16, F.s * 0.75));
    // jStart/jEnd: encontro com outra rota nessa ponta ({ p1, c, m }): a rota desenha só a metade dela da curva.
    const f1 = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
    function roundPath(pts, jStart = null, jEnd = null) {
      const q = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]); // sem pontos repetidos
      if (q.length < 2) return '';
      let d = jStart ? `M${f1(jStart.m)}Q${f1(jStart.c)} ${f1(jStart.p1)}` : `M${q[0][0]} ${q[0][1]}`;
      for (let i = 1; i < q.length - 1; i++) {
        const [ax, ay] = q[i - 1], [bx, by] = q[i], [cx, cy] = q[i + 1];
        const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by);
        const r = Math.min(CORNER, l1 / 2, l2 / 2);
        if (!r) { d += `L${bx} ${by}`; continue; }
        const p1 = [bx - ((bx - ax) / l1) * r, by - ((by - ay) / l1) * r];
        const p2 = [bx + ((cx - bx) / l2) * r, by + ((cy - by) / l2) * r];
        d += `L${p1[0].toFixed(1)} ${p1[1].toFixed(1)}Q${bx} ${by} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }
      const z = q[q.length - 1];
      return d + (jEnd ? `L${f1(jEnd.p1)}Q${f1(jEnd.c)} ${f1(jEnd.m)}` : `L${z[0]} ${z[1]}`);
    }
    // Encontros entre rotas: ponta de uma rota no mesmo ponto da ponta de outra, fazendo canto, sem
    // nenhum lugar (cidade, caverna...) ali. A curva é dividida no meio: cada rota desenha a sua metade.
    const junctions = new Map(); // `${zoneId}:start|end` -> { p1, c, m }
    {
      const ends = new Map();
      const keyOf = (q) => `${q[0]},${q[1]}`;
      const occupied = new Set(G.ZONES.filter((z) => !z.path).map((z) => keyOf(z.at)));
      for (const z of G.ZONES) {
        if (!z.path) continue;
        const n = z.path.length;
        for (const [side, i, j] of [['start', 0, 1], ['end', n - 1, n - 2]]) {
          const k = keyOf(z.path[i]);
          if (occupied.has(k)) continue;
          if (!ends.has(k)) ends.set(k, []);
          ends.get(k).push({ z, side, at: z.path[i], next: z.path[j] });
        }
      }
      for (const list of ends.values()) {
        if (list.length !== 2) continue;
        const [a, b] = list;
        const E = P(...a.at), A = P(...a.next), B = P(...b.next);
        const la = Math.hypot(A[0] - E[0], A[1] - E[1]), lb = Math.hypot(B[0] - E[0], B[1] - E[1]);
        if (!la || !lb) continue;
        const cross = (A[0] - E[0]) * (B[1] - E[1]) - (A[1] - E[1]) * (B[0] - E[0]);
        if (Math.abs(cross) < 1e-6) continue; // em linha reta: nada pra arredondar
        const r = Math.min(CORNER, la / 2, lb / 2);
        const pa = [E[0] + ((A[0] - E[0]) / la) * r, E[1] + ((A[1] - E[1]) / la) * r];
        const pb = [E[0] + ((B[0] - E[0]) / lb) * r, E[1] + ((B[1] - E[1]) / lb) * r];
        const m = [0.25 * pa[0] + 0.5 * E[0] + 0.25 * pb[0], 0.25 * pa[1] + 0.5 * E[1] + 0.25 * pb[1]];
        junctions.set(`${a.z.id}:${a.side}`, { p1: pa, c: [(pa[0] + E[0]) / 2, (pa[1] + E[1]) / 2], m });
        junctions.set(`${b.z.id}:${b.side}`, { p1: pb, c: [(pb[0] + E[0]) / 2, (pb[1] + E[1]) / 2], m });
      }
    }
    const regLocked = (z) => G.regionOf(z).locked;
    const here = state.zone === zsel.id, locked = !open.includes(zsel.id);
    const wild = G.hasWild(zsel);
    const league = G.leagueAt(zsel.id), gym = !league && G.gymAt(zsel.id);
    const legend = zsel.legend; // lendário do lugar (1 captura por jogo)
    const ids = legend ? areaOf(zsel).slice(0, 3) : areaOf(zsel);
    const caught = ids.filter((id) => state.dex.caught[id]).length;
    const legendCell = () => {
      const sp = legend.species, sn = state.dex.seen[sp], got = G.legendCaught(state, sp);
      const tip = got ? `${G.SPECIES[sp].name} (lendário): já capturado` : sn ? `${G.SPECIES[sp].name} (lendário): aparece de vez em quando, 1 captura por jogo` : 'Dizem que um lendário vive aqui…';
      return `<span class="acell legend" style="background:${sn ? '#d8c890' : '#20262b'}" title="${esc(tip)}">${spr(sp, { size: 32, silhouette: !sn })}${got ? '<span class="got"></span>' : ''}<span class="lstar">★</span></span>`;
    };
    const legendTxt = legend ? (G.legendCaught(state, legend.species) ? ` · ★ ${G.SPECIES[legend.species].name} já capturado`
      : state.dex.seen[legend.species] ? ` · ★ ${G.SPECIES[legend.species].name} aparece de vez em quando` : ' · ★ dizem que um lendário vive aqui') : '';
    const [dName, dColor] = diffOf(zsel);
    const showLabels = F.s >= 11; // afastado demais: só os pontos
    // regiões (retângulos de terra), grade e nomes
    const regionsSvg = regs.map((r) => {
      const a = areas[r.id];
      const [x0, y0] = P(a[0], a[1]), [x1, y1] = P(a[2], a[3]);
      const refUrl = regionImage(r);
      const ia = Array.isArray(r.imageArea) && r.imageArea.length === 4 ? r.imageArea : a;
      const [ix0, iy0] = P(ia[0], ia[1]), [ix1, iy1] = P(ia[2], ia[3]);
      const ref = refUrl ? `<image data-keep="ref:${esc(r.id)}" href="${refUrl}" x="${ix0}" y="${iy0}" width="${ix1 - ix0}" height="${iy1 - iy0}" preserveAspectRatio="none" opacity="${r.imageOpacity ?? 0.5}" pointer-events="none"/>` : '';
      const lines = [];
      if (F.s >= 8) {
        for (let c = Math.ceil(a[0]); c <= a[2]; c++) { const [x] = P(c, 0); lines.push(`M${x} ${y0}V${y1}`); }
        for (let rr = Math.ceil(a[1]); rr <= a[3]; rr++) { const [, y] = P(0, rr); lines.push(`M${x0} ${y}H${x1}`); }
      }
      const fill = r.locked ? 'url(#locked)' : '#cfc8ad';
      return `<g ${vreg ? '' : `data-cmd="mview" data-id="${r.id}"`} style="cursor:${vreg ? 'inherit' : 'zoom-in'}"><rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="${fill}" stroke="#6a6048" stroke-width="2"/>
        ${ref}<path d="${lines.join('')}" stroke="${r.locked ? '#a0a098' : '#c2ba9c'}" stroke-width="1" shape-rendering="crispEdges" opacity="${ref ? 0.5 : 1}"/>
        <text x="${x0 + 6}" y="${y0 + 14}" font-family="Silkscreen, monospace" font-size="${vreg ? 11 : 10}" fill="${r.locked ? '#5a5a54' : '#8a8066'}" letter-spacing="${vreg ? 2 : 1}">${r.locked ? '🔒 ' : ''}${esc(r.name.toUpperCase())}${r.locked && vreg ? ' · BLOQUEADA' : ''}</text></g>`;
    }).join('');
    // caminhos (todos; o que sai da tela é cortado)
    const seen = new Set();
    let roads = '', water = '';
    for (const z of G.ZONES) {
      for (const l of z.links) {
        const t = G.zoneById(l.to);
        if (!t) continue;
        const key = [z.id, t.id].sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        // via: pontos no meio (cada trecho reto); sem via: reto, ou em L (bend 'v' = vertical primeiro)
        const pts = [z.at, ...(Array.isArray(l.via) ? l.via : []), t.at].map((q) => P(...q));
        let line = pts;
        if (!l.via && pts[0][0] !== pts[1][0] && pts[0][1] !== pts[1][1]) // em L
          line = [pts[0], l.bend === 'v' ? [pts[0][0], pts[1][1]] : [pts[1][0], pts[0][1]], pts[1]];
        const d = roundPath(line);
        if (l.water) water += d; else roads += d;
      }
    }
    // Caminhos: linha vermelha fina (cinza se ainda bloqueado). Rota com path ganha um selo redondo com o
    // número (badge do regions.js ou o número do nome: "Route 21" -> 21) no meio do caminho.
    const RED = '#e8424a', RED_DARK = '#9a2228', GRAY = '#a8a49a';
    const rw = Math.max(2, Math.min(5, Math.round(F.s * 0.22))); // largura da linha
    const badgeOf = (z) => (z.badge != null ? String(z.badge) : ((z.name || '').match(/\d+/) || [''])[0]);
    const br = Math.max(8, Math.min(13, Math.round(F.s * 0.65))); // raio do selo
    const routeSvg = G.ZONES.filter((z) => z.path).map((z) => {
      const d = roundPath(z.path.map((q) => P(...q)), junctions.get(`${z.id}:start`), junctions.get(`${z.id}:end`));
      const ok = open.includes(z.id), on = z.id === zsel.id;
      return `<g data-cmd="zsel" data-id="${z.id}" data-tip="${z.id}" style="cursor:pointer">
        ${on ? `<path d="${d}" stroke="#f8d040" stroke-width="${rw + 6}" stroke-opacity=".9"/>` : ''}
        <path d="${d}" stroke="${ok ? RED : GRAY}" stroke-width="${rw}"${z.kind === 'agua' ? ` stroke-dasharray="${rw * 3} ${rw * 1.5}"` : ''}/>
        <path d="${d}" stroke="rgba(0,0,0,0)" stroke-width="16" pointer-events="stroke"/></g>`;
    }).join('');
    const badgeSvg = G.ZONES.filter((z) => z.path && badgeOf(z)).map((z) => {
      const [x, y] = P(...z.at), txt = badgeOf(z);
      const ok = open.includes(z.id), on = z.id === zsel.id;
      const r = txt.length > 2 ? br + 3 : br;
      return `<g data-cmd="zsel" data-id="${z.id}" data-tip="${z.id}" style="cursor:pointer">
        <circle cx="${x}" cy="${y}" r="${r + (on ? 3 : 1)}" fill="${on ? '#f8d040' : '#fff'}"/>
        <circle cx="${x}" cy="${y}" r="${r}" fill="${ok ? RED : GRAY}" stroke="${ok ? RED_DARK : '#6a6a64'}" stroke-width="1"/>
        <text x="${x}" y="${y + Math.round(r * 0.38)}" text-anchor="middle" font-family="Silkscreen, monospace" font-size="${Math.max(9, Math.round(r * (txt.length > 2 ? 0.85 : 1.15)))}" fill="#fff">${esc(txt)}</text></g>`;
    }).join('');
    // números da grade no modo debug (a cada N células, pra não embolar)
    let axis = '';
    if (state.settings.debug) {
      const step = Math.max(1, Math.ceil(18 / F.s));
      const cx0 = Math.ceil(-F.ox / F.s), cx1 = Math.floor((MAP_W - F.ox) / F.s);
      const cy0 = Math.ceil(-F.oy / F.s), cy1 = Math.floor((MAP_H - F.oy) / F.s);
      for (let c = Math.ceil(cx0 / step) * step; c <= cx1; c += step) axis += `<text x="${P(c, 0)[0]}" y="8" text-anchor="middle" font-family="Silkscreen, monospace" font-size="7" fill="#3a3428">${c}</text>`;
      for (let rr = Math.ceil(cy0 / step) * step; rr <= cy1; rr += step) axis += `<text x="2" y="${P(0, rr)[1] + 3}" font-family="Silkscreen, monospace" font-size="7" fill="#3a3428">${rr}</text>`;
    }
    const labelOf = (z, x, y) => {
      // rota com path: nome em cima (caminho deitado) ou do lado (caminho em pé); rota-ponto: sem nome
      const lying = z.path && Math.abs(z.path[z.path.length - 1][0] - z.path[0][0]) >= Math.abs(z.path[z.path.length - 1][1] - z.path[0][1]);
      const pos = z.label || (z.path ? (badgeOf(z) ? 'none' : lying ? 'up' : 'right') : z.kind === 'rota' ? 'none' : 'right'); // com selo, o nome fica na dica
      if (!showLabels || pos === 'none') return '';
      const ok = open.includes(z.id);
      const lk = !ok && !regLocked(z) ? `🔒 ${esc(G.lockText(state, z).toUpperCase())}` : '';
      const sub = G.hasWild(z) ? `<span>${ok ? `NV ${z.levels[0]}–${z.levels[1]}` : lk || '🔒'}</span>` : lk ? `<span>${lk}</span>` : G.leagueAt(z.id) ? `<span>${G.isChampion(state) ? '★ ' : ''}${esc(G.LEAGUE.name.toUpperCase())}</span>` : G.gymAt(z.id) ? `<span>${G.hasBadge(state, G.gymAt(z.id).id) ? '★ ' : ''}GINÁSIO</span>` : '';
      const st = pos === 'left' ? `right:${MAP_W - x + 12}px;width:auto;top:${y - 7}px;align-items:flex-end`
        : pos === 'up' ? `left:${x - 75}px;top:${y - (sub ? 34 : 22)}px;align-items:center`
        : pos === 'down' ? `left:${x - 75}px;top:${y + 12}px;align-items:center`
        : `left:${x + 12}px;top:${y - 7}px;align-items:flex-start`;
      return `<span class="mlbl" style="${st}"><b>${esc(z.name.toUpperCase())}</b>${sub}</span>`;
    };
    const nodes = G.ZONES.map((z) => {
      const [x, y] = P(...z.at);
      if (z.path) return labelOf(z, x, y); // a rota é o próprio caminho
      if (x < -20 || y < -20 || x > MAP_W + 20 || y > MAP_H + 20) return '';
      const ok = open.includes(z.id), on = z.id === zsel.id, city = z.kind === 'cidade';
      const sz = Math.round(Math.max(8, Math.min(city ? 16 : 14, F.s * (city ? 0.95 : 0.8))) / 2) * 2;
      return `<button class="node${on ? ' pulse' : ''}" data-cmd="zsel" data-id="${z.id}" data-tip="${z.id}" aria-label="${esc(z.name)}" style="left:${x - sz / 2}px;top:${y - sz / 2}px;width:${sz}px;height:${sz}px;background:${ok ? KIND_COLOR[z.kind] || KIND_COLOR.lugar : '#8a8f86'};${city ? '' : 'border-radius:50%;'}${sz < 12 ? 'border-width:1px;' : ''}"></button>${labelOf(z, x, y)}`;
    }).join('');
    const flag = here0 ? (() => { const [x, y] = P(...here0.at); return `<svg width="22" height="26" viewBox="0 0 13 15" shape-rendering="crispEdges" aria-label="Você está aqui" style="position:absolute;left:${x - 4}px;top:${y - 30}px;pointer-events:none"><rect x="1" y="0" width="2" height="15" fill="#0a0c0e"/><rect x="3" y="1" width="9" height="6" fill="#0a0c0e"/><rect x="3" y="2" width="8" height="4" fill="#c0402e"/><rect x="3" y="2" width="8" height="1" fill="#e06a52"/></svg>`; })() : '';
    // seletor (dropdown): Mundo + regiões
    const optName = (r) => (r ? r.name.toUpperCase() : 'MUNDO');
    const optSub = (r) => {
      const zs = r ? G.ZONES.filter((z) => z.region === r.id) : G.ZONES;
      return r && r.locked ? '🔒 BLOQUEADA' : `${zs.filter((z) => open.includes(z.id)).length}/${zs.length} LUGARES`;
    };
    const menu = ui.mapMenu ? `<div class="mapmenu inset">${[null, ...regs].map((r) => `<button class="mm${(r ? r.id : 'mundo') === (vreg ? vreg.id : 'mundo') ? ' on' : ''}" data-cmd="mview" data-id="${r ? r.id : 'mundo'}"><span class="ss">${esc(optName(r))}</span><span>${optSub(r)}</span></button>`).join('')}</div>` : '';
    return `
      <div class="inset legend" style="display:flex;gap:10px;align-items:center;position:relative;z-index:5">
        <button class="tab tab-off" data-cmd="mmenu" style="height:40px;min-width:200px;justify-content:space-between;padding:0 12px" aria-haspopup="listbox" aria-expanded="${!!ui.mapMenu}">
          <span style="display:flex;flex-direction:column;gap:3px;align-items:flex-start"><span style="font-size:13px;line-height:1;color:#ead9b0">${esc(optName(vreg))}</span><span style="font-family:'Pixelify Sans',monospace;font-size:11px;letter-spacing:0;line-height:1">${optSub(vreg)}</span></span>
          <span style="font-size:12px;color:#e0a040">${ui.mapMenu ? '▲' : '▼'}</span></button>
        ${badgeRow()}
        ${G.GYMS.length ? '' : `<span style="margin-left:auto;font-size:12px;color:#8a8f86;line-height:1.2;text-align:right">Arraste pra mover<br>${vreg ? 'Roda do mouse: zoom' : 'Clique numa região pra aproximar'}</span>`}
        ${menu}
      </div>
      <div class="inset map"><div style="position:absolute;left:0;top:0;width:${MAP_W}px;height:${MAP_H}px;overflow:hidden">
        <svg width="${MAP_W}" height="${MAP_H}" viewBox="0 0 ${MAP_W} ${MAP_H}" role="img" aria-label="Mapa" style="position:absolute;left:0;top:0;display:block">
          <defs><pattern id="locked" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#b4b2a8"/><path d="M0 8L8 0" stroke="#a09e94" stroke-width="2"/></pattern>
            <pattern id="sea" width="24" height="12" patternUnits="userSpaceOnUse"><rect width="24" height="12" fill="#8fb4ba"/><rect x="4" y="4" width="6" height="2" fill="#a4c6ca"/><rect x="16" y="10" width="6" height="2" fill="#a4c6ca"/></pattern></defs>
          <rect width="${MAP_W}" height="${MAP_H}" fill="url(#sea)"/>
          ${regionsSvg}
          <g fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">
            <path d="${water}" stroke="${RED}" stroke-width="${rw}" stroke-dasharray="${rw * 3} ${rw * 1.5}"/>
            <path d="${roads}" stroke="${RED}" stroke-width="${rw}"/>
          </g>
          <g fill="none" stroke-linecap="round" stroke-linejoin="round">${routeSvg}</g>
          <g>${badgeSvg}</g>
          ${axis}
          <g transform="translate(414 318)" pointer-events="none"><path d="M0 -16L5 0L0 -3L-5 0Z" fill="#8a2e24"/><path d="M0 16L5 0L0 3L-5 0Z" fill="#3a3428"/><text x="-4" y="-20" font-family="Silkscreen, monospace" font-size="10" fill="#3a3428">N</text></g>
        </svg>
        ${nodes}${flag}
      </div>
      <div class="mapzoom"><button class="sq" data-cmd="mzoom" data-z="in" title="Aproximar" aria-label="Aproximar">+</button><button class="sq" data-cmd="mzoom" data-z="out" title="Afastar" aria-label="Afastar">−</button><button class="sq" data-cmd="mzoom" data-z="fit" title="Enquadrar tudo" aria-label="Enquadrar tudo"><svg width="14" height="14" viewBox="0 0 7 7" shape-rendering="crispEdges"><path d="M0 0h3v1H1v2H0zM4 0h3v3H6V1H4zM0 4h1v2h2v1H0zM6 4h1v3H4V6h2z" fill="currentColor"/></svg></button></div>${vreg && vreg.locked ? '<div style="position:absolute;left:0;right:0;top:150px;text-align:center;pointer-events:none"><span class="ss" style="background:#0a0c0e;color:#ead9b0;font-size:15px;letter-spacing:2px;padding:6px 12px">🔒 REGIÃO BLOQUEADA</span></div>' : ''}</div>
      <div class="inset zinfo">
        <div style="display:flex;align-items:center;gap:8px"><h3 class="ss sh" style="margin:0;font-size:15px;font-weight:400;letter-spacing:1px;color:#ead9b0">${esc(zsel.name.toUpperCase())}</h3>
          <span class="diff" style="background:${dColor}">${dName}</span>${wild ? `<span class="ss gold" style="margin-left:auto;font-size:13px">NV ${zsel.levels[0]}–${zsel.levels[1]}</span>` : ''}</div>
        <span style="font-size:13px;color:#a8b0a8;line-height:1.2">${here && !gym && !league ? 'Você está aqui.' : regLocked(zsel) ? 'Essa região ainda está bloqueada.' : locked ? esc(G.lockText(state, zsel, true)) : league ? `${here ? 'Você está aqui. ' : ''}${esc(league.name)}: ${G.leagueRoster(state).map((r) => esc(r.leader)).join(', ')}. Sem descanso entre as lutas.${state.hallOfFame && state.hallOfFame.length ? ' Hall da Fama: ' + esc(state.hallOfFame[state.hallOfFame.length - 1].team.map((m) => G.SPECIES[m.species] ? G.SPECIES[m.species].name : m.species).join(', ')) + '.' : ''}` : gym ? `${here ? 'Você está aqui. ' : ''}Ginásio de ${esc(gym.leader)}${gym.type ? ` (tipo ${esc(G.TYPE_LABEL[gym.type] || gym.type)})` : ''} · ${gym.team.length} ${gym.team.length > 1 ? 'bichos' : 'bicho'} até o NV ${gym.top}.` : wild ? `${KIND_LABEL[zsel.kind] || 'Lugar'} · ${Object.keys(zsel.pool).length} espécies por aqui${esc(legendTxt)}` : zsel.kind !== 'cidade' ? esc(`${zsel.desc || 'Sem bichos selvagens por aqui.'}${legend && state.dex.seen[legend.species] ? legendTxt.replace(/^ · /, ' ') : ''}`) : 'Cidade: sem bichos selvagens, a equipe só passeia e descansa.'}</span>
        <div style="display:flex;align-items:flex-end;gap:8px;margin-top:auto">
          ${wild ? `<div style="display:flex;flex-direction:column;gap:5px"><span class="lbl">BICHOS DA ÁREA · DEX ${caught}/${ids.length}</span>
            <div style="display:flex;gap:6px">${ids.map((id) => {
              const sn = state.dex.seen[id];
              return `<span class="acell" style="background:${sn ? '#9fb8b8' : '#20262b'}" title="${sn ? esc(G.SPECIES[id].name) : '???'}">${spr(id, { size: 32, silhouette: !sn })}${state.dex.caught[id] ? '<span class="got"></span>' : ''}</span>`;
            }).join('')}${legend ? legendCell() : ''}</div></div>` : legend ? `<div style="display:flex;flex-direction:column;gap:5px"><span class="lbl">QUEM MORA AQUI</span><div style="display:flex;gap:6px">${legendCell()}</div></div>` : league ? leagueBox() : gym ? gymBox(gym) : `<span class="lbl">${esc(G.regionOf(zsel).name.toUpperCase())}</span>`}
          ${league && here ? leagueBtn() : gym && here ? gymBtn(gym) : `<button class="tab tab-on" data-cmd="zone" data-id="${zsel.id}" ${here || locked ? 'disabled' : ''} style="margin-left:auto;height:44px;padding:0 14px;flex-direction:column;gap:3px">
            <span style="font-size:14px;line-height:1">VIAJAR</span><span style="font-family:'Pixelify Sans',monospace;font-size:11px;letter-spacing:0;line-height:1">${here ? 'você está aqui' : locked ? 'bloqueado' : gym ? 'pra desafiar o líder' : league ? 'pra desafiar a Liga' : 'vai agora mesmo'}</span></button>`}
        </div>
      </div>`;
  }

  // ---------- BAÚ ----------
  function viewCaixa() {
    const box = state.box;
    for (const u of [...marked]) if (!box.some((c) => c.uid === u)) marked.delete(u);
    const list = box.filter((c) => G.matchesFilter(c, boxFilter));
    const sorters = {
      recent: (a, b) => box.indexOf(b) - box.indexOf(a),
      species: (a, b) => G.SPECIES_ORDER.indexOf(a.species) - G.SPECIES_ORDER.indexOf(b.species) || b.level - a.level,
      level: (a, b) => b.level - a.level,
      iv: (a, b) => G.ivPercent(b) - G.ivPercent(a),
    };
    list.sort(sorters[boxSort] || sorters.recent);
    const opt = (v, l, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`;
    const species = [...new Set(box.map((c) => c.species))].sort((a, b) => G.SPECIES_ORDER.indexOf(a) - G.SPECIES_ORDER.indexOf(b));
    const releasable = list.filter((c) => !c.locked).length;
    const c = byUid(sel);
    const inBox = c && box.includes(c);
    return `
      <div class="filters">
        <select data-f="species">${opt('', 'Espécie', boxFilter.species)}${species.map((s) => opt(s, esc(G.SPECIES[s].name), boxFilter.species)).join('')}</select>
        <select data-f="natureNot">${opt('', 'Nat. é', boxFilter.natureNot)}${opt('1', 'Nat. não é', boxFilter.natureNot)}</select>
        <select data-f="nature">${opt('', 'qualquer', boxFilter.nature)}${opt('_neutral', 'neutra', boxFilter.nature)}${Object.entries(G.NATURES).filter(([, n]) => n.up).map(([id, n]) => opt(id, esc(n.name), boxFilter.nature)).join('')}</select>
        <select data-f="shiny">${opt('', '✦ tanto faz', boxFilter.shiny)}${opt('only', 'só ✦', boxFilter.shiny)}${opt('no', 'sem ✦', boxFilter.shiny)}</select>
        IV <input type="number" min="0" max="100" placeholder="0" data-f="minIv" value="${esc(boxFilter.minIv)}"> A <input type="number" min="0" max="100" placeholder="100" data-f="maxIv" value="${esc(boxFilter.maxIv)}">
        <select data-sort>${opt('recent', 'Recentes', boxSort)}${opt('species', 'Espécie', boxSort)}${opt('level', 'Nível', boxSort)}${opt('iv', 'IV', boxSort)}</select>
      </div>
      <div class="inset boxteam"><span class="lbl">EQUIPE ${G.TEAM_MAX - G.teamRoom(state)}/${G.TEAM_MAX} · ARRASTE ENTRE A EQUIPE E O BAÚ</span>${partyRow(sel, ' sm')}</div>
      <div class="inset scroll" style="flex:1;min-height:0" data-drop="box">
        ${list.length ? `<div class="boxgrid">${list.slice(0, 280).map((m) => `<button class="cell${marked.has(m.uid) ? ' sel' : ''}${m.uid === sel ? ' on' : ''}" data-cmd="boxCell" data-uid="${m.uid}" draggable="true" data-drag="box:${m.uid}" title="${esc(G.SPECIES[m.species].name)} NV${m.level} · IV ${G.ivPercent(m)}%${m.locked ? ' · trancado' : ''}">
            <span class="lv">${m.level}</span>${spr(m.species, { shiny: m.shiny, size: 32 })}<span class="mk">${m.locked ? '🔒' : marked.has(m.uid) ? '✓' : ''}</span></button>`).join('')}</div>`
          : `<p class="muted" style="margin:12px;font-size:14px">${box.length ? 'Nada passa nesse filtro.' : 'O Baú está vazio. Quando a equipe enche, as capturas vêm pra cá.'}</p>`}
      </div>
      <div class="inset" style="padding:8px 10px;display:flex;align-items:center;gap:8px;flex-shrink:0;min-height:52px">
        ${inBox ? `${spr(c.species, { shiny: c.shiny, size: 32 })}<span class="grow" style="display:flex;flex-direction:column;gap:3px"><b style="font-size:15px;color:#f2ecd8">${esc(G.SPECIES[c.species].name)}${c.shiny ? ' ✦' : ''} ${gender(c, 13)}</b><span class="ss muted" style="font-size:9px">NV${c.level} · IV ${G.ivPercent(c)}% · ${esc(G.NATURES[c.nature]?.name || '')}</span></span>
          <button class="pk sm" data-cmd="lock" data-uid="${c.uid}">${c.locked ? 'DESTRANCAR' : 'TRANCAR'}</button>
          <button class="pk sm green" data-cmd="toTeam" data-uid="${c.uid}" ${G.teamRoom(state) <= 0 ? 'disabled' : ''}>→ EQUIPE</button>
          <button class="pk sm" data-cmd="open" data-to="status">STATUS</button>`
          : '<span class="muted grow" style="font-size:13px">Clique num bicho pra ver. Arraste pra equipe (ou de lá pra cá) pra mover. MARCAR escolhe quem soltar.</span>'}
      </div>
      <div class="foot">
        <span class="ss muted grow" style="font-size:10px">${marked.size} ✓ · ${list.length} NO FILTRO · ${box.length} NO BAÚ</span>
        <button class="pk sm${ui.mark ? ' on' : ''}" data-cmd="markMode" aria-pressed="${ui.mark}">MARCAR</button>
        <button class="pk sm" data-cmd="markFiltered">MARCAR FILTRO</button>
        <button class="pk sm red" data-cmd="release" ${marked.size || releasable ? '' : 'disabled'}>SOLTAR${marked.size ? ` (${marked.size})` : ''}</button>
      </div>`;
  }

  // ---------- CRECHE ----------
  function viewCreche() {
    const dc = state.daycare || { mons: [] };
    const eggs = state.eggs || [];
    const [a, b] = dc.mons;
    const ch = G.breedChance(a, b);
    const full = dc.mons.length >= G.DAYCARE_MAX;
    const slot = (c) => (c ? `<div class="rowp dcslot">${spr(c.species, { shiny: c.shiny, size: 48 })}<b style="font-size:15px;color:#f2ecd8">${esc(G.SPECIES[c.species].name)} ${gender(c, 13)}</b><span class="ss muted" style="font-size:9px">NV${c.level}${c.held ? ` · ${esc(G.HELD[c.held].name.toUpperCase())}` : ''}</span>
        <button class="pk sm" data-cmd="daycareTake" data-uid="${c.uid}">BUSCAR</button></div>` : '<div class="rowp dcslot empty">VAGA LIVRE</div>');
    return `
      <div class="dcslots">${slot(a)}<span class="heart${ch ? ' on' : ''}">${ch >= 0.5 ? '♥♥' : ch ? '♥' : '·'}</span>${slot(b)}</div>
      <div class="inset" style="padding:8px 12px;flex-shrink:0"><span style="font-size:14px;color:#d8dcd6">${esc(dc.mons.length < 2 ? 'Deixe um casal do mesmo grupo de ovo (macho e fêmea).' : G.breedMood(ch))}</span></div>
      <div class="inset" style="flex-shrink:0;padding:4px 4px">
        <div style="padding:4px 8px"><span class="lbl">OVOS ${eggs.length}/${G.EGGS_MAX}</span></div>
        ${eggs.length ? eggs.map((e) => {
          const k = e.progress / e.need, room = G.teamRoom(state) > 0;
          const mood = !e.inTeam ? 'guardado: leve na equipe pra chocar' : k > 0.85 ? 'quase chocando!' : k > 0.5 ? 'se mexendo…' : 'vai demorar';
          return `<div class="egg"${e.inTeam ? '' : ' style="opacity:.7"'}>${A.eggIcon(2)}
            <span class="grow" style="display:flex;flex-direction:column;gap:4px"><span style="font-size:14px;font-weight:600;color:#f2ecd8">Ovo${e.inTeam ? ' <span class="ss" style="font-size:9px;color:#1b1608;background:#8ac25a;padding:1px 4px">NA EQUIPE</span>' : ''} <span class="muted" style="font-size:12px">${mood}</span></span>
            <span class="eggbar"><i style="width:${Math.round(k * 100)}%"></i></span></span>
            <span class="ss" style="font-size:10px;color:#d8dcd6;text-align:right">FALTAM<br>${fmt(Math.ceil((e.need - e.progress) * 2))} PASSOS</span>
            ${e.inTeam ? `<button class="pk sm" data-cmd="eggMove" data-id="${e.id}" data-to="box" title="Guardar (para de chocar e libera a vaga)">GUARDAR</button>`
              : `<button class="pk sm green" data-cmd="eggMove" data-id="${e.id}" data-to="team" ${room ? '' : 'disabled'} title="${room ? 'Levar na equipe pra chocar' : 'A equipe está cheia'}">LEVAR</button>`}</div>`;
        }).join('') : '<p class="muted" style="margin:4px 8px 8px;font-size:13px">Sem ovos. Eles chocam levados na equipe (ocupam uma vaga), com o tempo de jogo. Do ovo sai qualquer bicho dos grupos de ovo do casal.</p>'}
      </div>
      <div class="inset scroll" style="flex:1;min-height:0;padding:2px">
        <div style="padding:6px 8px"><span class="lbl">DEIXAR NA CRECHE</span></div>
        ${all().map((c) => {
          const fit = a && !b ? G.breedChance(a, c) : null;
          return `<div class="lrow">${spr(c.species, { shiny: c.shiny, size: 28 })}<span class="grow" style="display:flex;flex-direction:column;gap:2px"><span class="nm" style="font-size:15px">${esc(G.SPECIES[c.species].name)} ${gender(c, 13)}</span>
            <span class="ds">NV${c.level}${state.team.includes(c) ? ' · equipe' : ' · baú'}${fit != null ? ` · ${fit >= 0.5 ? '♥♥ se dão muito bem' : fit ? '♥ se dão bem' : '✕ não combinam'}` : ''}</span></span>
            <button class="pk sm" data-cmd="daycarePut" data-uid="${c.uid}" ${full || (state.team.includes(c) && state.team.length <= 1) ? 'disabled' : ''}>DEIXAR</button></div>`;
        }).join('')}
      </div>`;
  }

  // ---------- LOJA ----------
  function viewLoja() {
    const coin = `<img class="px" src="${COIN}" width="16" height="16" alt="moedas">`;
    const row = (id, it, desc, five) => `<div class="lrow"><span class="ico">${spr(id, { item: true, size: 28 })}</span>
      <span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="nm">${esc(it.name)}</span><span class="ds">${esc(desc)}</span></span>
      <span style="display:flex;align-items:center;gap:4px;font-size:15px;font-weight:600;white-space:nowrap">${coin}${fmt(it.price)}</span>
      <button class="pk sm green" data-cmd="buy" data-item="${id}" data-qty="1" ${state.coins < it.price ? 'disabled' : ''}>+1</button>
      ${five ? `<button class="pk sm green" data-cmd="buy" data-item="${id}" data-qty="5" ${state.coins < it.price * 5 ? 'disabled' : ''}>+5</button>` : ''}</div>`;
    const ids = Object.keys(G.TMS);
    const owned = ids.filter((t) => G.hasTm(state, t)).length;
    const tabs = `<div class="tabs"><button class="tab ${ui.shop === 'itens' ? 'tab-on' : 'tab-off'}" data-cmd="shop" data-tab="itens">ITENS</button>
      <button class="tab ${ui.shop === 'mts' ? 'tab-on' : 'tab-off'}" data-cmd="shop" data-tab="mts">MTs ${owned}/${ids.length}</button>
      <span style="margin-left:auto;display:flex;align-items:center;gap:6px;font-size:18px;font-weight:600;color:#f2ecd8">${coin}${fmt(state.coins)}</span></div>`;
    if (ui.shop === 'mts') {
      return `${tabs}<div class="inset scroll" style="flex:1;min-height:0"><div class="tmgrid">${ids.map((t) => {
        const tm = G.TMS[t], m = G.MOVES[tm.move], have = G.hasTm(state, t);
        return `<button class="mv tm${have ? ' have' : ''}" style="--t:${TYPE_B[m.type]}" data-cmd="tmInfo" data-id="${t}">
          <span class="ss gold" style="font-size:10px">${t.toUpperCase()}${have ? ' ✓' : ''}</span><span style="font-size:15px;font-weight:600;line-height:1.1">${esc(m.name)}</span>
          <span style="font-size:11px;color:#a8b0a8;line-height:1.1">${have ? 'Você tem' : tm.price != null ? `${fmt(tm.price)} moedas` : `Exclusiva · ${tm.drop.includes('*') ? 'cai em qualquer lugar' : esc(tm.drop.map((z) => zoneOf(z).name).join(', '))}`}</span></button>`;
      }).join('')}</div></div>
      <span class="muted" style="font-size:13px;flex-shrink:0">MTs não se gastam: compre uma vez, ensine pra todos.</span>`;
    }
    // seções por bolso (as mesmas da mochila); os chips filtram
    const sold = ([, it]) => !it.hidden && it.price != null;
    const secs = Object.fromEntries(BAG_ORDER.map((k) => [k, []]));
    for (const e of Object.entries(G.SHOP).filter(sold)) secs[G.itemCategory(e[0])].push(['shop', ...e]);
    for (const e of Object.entries(G.HELD).filter(sold)) if (!G.SHOP[e[0]]) secs[G.itemCategory(e[0])].push(['held', ...e]);
    const have = (id) => state.items[id] || 0;
    const line = ([src, id, it]) => {
      if (src === 'held') return row(id, it, `${have(id) ? `${have(id)} na mochila · ` : ''}${it.desc}`, G.itemCategory(id) === 'frutas');
      if (it.key) {
        const who = G.evoItemTargets(id).map((t) => (state.dex.seen[t.from] ? G.SPECIES[t.from].name : '???')).join(', ');
        return have(id) ? `<div class="lrow"><span class="ico">${spr(id, { item: true, size: 28 })}</span>
          <span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="nm">${esc(it.name)}</span><span class="ds">${esc(`${it.desc || ''}${who ? ` · evolui ${who}` : ''}`)}</span></span>
          <span class="pk sm on" style="display:inline-flex;align-items:center">VOCÊ TEM</span></div>`
          : row(id, it, `${it.desc || 'Item-chave'}${who ? ` · evolui ${who}` : ''}`, false);
      }
      if (it.ball) return row(id, it, `tem ${have(id)} · ${G.ballText(id)}${state.settings.ball === id ? ' · principal' : ''}`, true);
      if (it.med) return row(id, it, `tem ${have(id)} · ${G.medText(it.med)}`, true);
      if (it.grit) return row(id, it, `tem ${have(id)} · nível ${it.grit[0]}${it.grit[1] !== it.grit[0] ? `–${it.grit[1]}` : ''} → +1`, true);
      const who = G.evoItemTargets(id).map((t) => (state.dex.seen[t.from] ? G.SPECIES[t.from].name : '???')).join(', ');
      return row(id, it, `tem ${have(id)} · ${who ? `evolui ${who}` : 'nenhum bicho usa ainda'}`, false);
    };
    const sk = ui.shopCat && (ui.shopCat === 'tudo' || secs[ui.shopCat]?.length) ? ui.shopCat : 'tudo';
    const cats = ['tudo', ...BAG_ORDER.filter((k) => secs[k].length)];
    const show = sk === 'tudo' ? BAG_ORDER.filter((k) => secs[k].length) : [sk];
    return `${tabs}<div class="bagbar"><div class="bagcats" role="tablist">${cats.map((k) => `<button class="pk sm${sk === k ? ' on' : ''}" role="tab" data-cmd="shopCat" data-cat="${k}" aria-pressed="${sk === k}">${BAG_LABEL[k]}${k === 'tudo' || sk === k ? '' : `<i>${secs[k].length}</i>`}</button>`).join('')}</div></div>
      <div class="inset scroll" style="flex:1;min-height:0;padding:2px">
        ${show.map((k, i) => `<div style="padding:${i ? 10 : 6}px 8px 6px"><span class="lbl">${k === 'segurar' ? 'ITENS DE SEGURAR' : G.ITEM_CATS[k]}</span></div>${secs[k].map(line).join('')}`).join('')}
      </div>
      <span class="muted" style="font-size:13px;flex-shrink:0">${sk === 'chave' ? 'Itens-chave não se gastam: compre uma vez.' : 'Dê itens de segurar na EQUIPE (quadradinho do item).'}</span>`;
  }

  // ---------- DEX ----------
  function viewDex() {
    const ids = G.SPECIES_ORDER;
    if (ui.dexSel >= ids.length) ui.dexSel = 0;
    const id = ids[ui.dexSel];
    const sp = G.SPECIES[id], info = DX.INFO[id] || {};
    const seen = state.dex.seen[id], caught = state.dex.caught[id];
    const nCaught = ids.filter((x) => state.dex.caught[x]).length, nSeen = ids.filter((x) => state.dex.seen[x]).length;
    const shown = ids.filter((x) => (ui.dexFilter === 'caught' ? state.dex.caught[x] : ui.dexFilter === 'seen' ? state.dex.seen[x] : true));
    const firstSeen = state.dex.seenAt?.[id];
    let detail;
    if (!seen) detail = '<p class="prose muted">Ainda não visto. Continue explorando!</p>';
    else if (ui.dexTab === 'area') {
      const evoLines = sp.evolutions.filter((e) => G.SPECIES[e.to]).map((e) => `<span class="muted" style="font-size:13px">Evolui pra ${esc(state.dex.seen[e.to] ? G.SPECIES[e.to].name : '???')}: ${esc(G.evoText(e))}.</span>`).join('');
      const zones = G.ZONES.filter((z) => z.pool[id]);
      detail = zones.length ? zones.map((z) => {
        const total = Object.values(z.pool).reduce((t, w) => t + w, 0);
        return `<div style="display:flex;align-items:center;gap:8px;height:22px"><b style="font-size:15px;color:#f2ecd8">${esc(z.name)}</b><span class="muted" style="font-size:13px">nível ${z.levels[0]}–${z.levels[1]}</span><span class="ss gold" style="margin-left:auto;font-size:11px">${Math.round((z.pool[id] / total) * 100)}%</span></div>`;
      }).join('') + evoLines
        : `<p class="prose muted">Não aparece na natureza. ${G.prevOf(id) ? `Evolui de ${esc(G.SPECIES[G.prevOf(id)].name)}.` : ''}</p>${evoLines}`;
    } else if (ui.dexTab === 'types') {
      // fraquezas e resistências contra cada tipo de golpe (com dois tipos, os multiplicadores se somam)
      const groups = [[4, '4×', '#c0402e'], [2, '2×', '#e0a040'], [0.5, '½×', '#6f9a4a'], [0.25, '¼×', '#3a6a9a'], [0, '0×', '#8a8f86']];
      const rows = groups.map(([v, l, col]) => {
        const ts = Object.keys(G.TYPE_LABEL).filter((t) => Math.abs(G.typeMult(t, G.typesOf(id)) - v) < 1e-9);
        return ts.length ? `<div style="display:flex;align-items:flex-start;gap:6px"><span class="ss" style="flex:0 0 30px;font-size:11px;line-height:17px;color:${col}">${l}</span><div style="display:flex;flex-wrap:wrap;gap:3px">${ts.map(typeBadge).join('')}</div></div>` : '';
      }).join('');
      detail = `<span class="lbl">DANO RECEBIDO POR TIPO DE GOLPE</span>${rows || '<span class="muted" style="font-size:13px">Nenhuma fraqueza nem resistência.</span>'}`;
    } else if (ui.dexTab === 'size') {
      const ref = 1.6, hMax = Math.max(ref, info.height || 1), H = 76;
      detail = `<div style="display:flex;align-items:flex-end;gap:36px;justify-content:center;height:${H + 18}px;border-bottom:2px solid #3a4048">
          <div style="display:flex;flex-direction:column;align-items:center;gap:3px"><div style="width:16px;height:${Math.round((ref / hMax) * H)}px;background:#6a7890"></div><span class="ss muted" style="font-size:9px">VOCÊ</span></div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:3px">${spr(id, { size: Math.max(14, Math.min(H, Math.round(((info.height || 0.5) / hMax) * H))) })}<span class="ss muted" style="font-size:9px">${esc(sp.name.toUpperCase())}</span></div></div>
        <span class="muted" style="font-size:12px">Comparado a uma pessoa de 1,6 m.</span>`;
    } else {
      detail = `<p class="prose" style="display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden">${caught ? esc(info.desc || '') : `Visto${firstSeen ? ` ${esc(naZona(firstSeen))}` : ''}. Capture um pra ler o registro completo.`}</p>`;
    }
    return `
      <div class="show" style="height:168px">
        ${portrait(id, { dark: !seen, foot: `<span class="ss gold" style="font-size:11px;line-height:1">${dexNo(id)}</span><span class="grow"></span><span class="ss" style="font-size:9px;line-height:1">${caught ? 'CAPTURADO' : seen ? 'VISTO' : '???'}</span>` })}
        <div class="grow" style="display:flex;flex-direction:column;gap:7px">
          <span class="sh" style="font-size:22px;font-weight:600;color:#f2ecd8;line-height:1">${seen ? esc(sp.name) : '???'}</span>
          <div style="display:flex;gap:6px">${seen ? typeBadges(id) : ''}</div>
          <span class="muted" style="font-size:13px">${seen ? esc(info.cat || '') : 'Espécie desconhecida'}</span>
          ${seen ? `<div style="display:grid;grid-template-columns:62px 1fr;row-gap:4px;align-items:baseline"><span class="lbl">ALTURA</span><b style="font-size:15px">${DX.height(id)}</b><span class="lbl">PESO</span><b style="font-size:15px">${DX.weight(id)}</b><span class="lbl">HABITAT</span><b style="font-size:14px">${esc(info.habitat || '—')}</b></div>` : ''}
        </div>
      </div>
      <div class="tabs">${[['reg', 'REGISTRO'], ['area', 'ÁREA'], ['types', 'TIPOS'], ['size', 'TAMANHO']].map(([t, l]) => `<button class="pk${ui.dexTab === t ? ' on' : ''}" data-cmd="dexTab" data-tab="${t}">${l}</button>`).join('')}
        <button class="pk" data-cmd="cry" data-species="${id}" ${seen ? '' : 'disabled'} style="margin-left:auto;display:flex;align-items:center;gap:5px">${svg('sound', 12)}OUVIR</button></div>
      <div class="inset${ui.dexTab === 'types' ? ' scroll' : ''}" style="height:112px;flex-shrink:0;padding:8px 12px;display:flex;flex-direction:column;gap:4px;overflow-x:hidden;overflow-y:${ui.dexTab === 'types' ? 'auto' : 'hidden'}">${detail}</div>
      <div class="inset scroll" style="flex:1;min-height:0;padding:2px"><ul style="margin:0;padding:0;list-style:none">
        ${shown.map((x) => {
          const i = ids.indexOf(x), s = state.dex.seen[x], c = state.dex.caught[x];
          return `<li><button class="lrow${i === ui.dexSel ? ' on' : ''}" data-cmd="dexSel" data-i="${i}" style="min-height:36px">
            <span class="ss gold" style="font-size:10px;width:38px">${dexNo(x)}</span>${spr(x, { size: 28, silhouette: !s })}
            <span class="nm grow" style="font-size:15px">${s ? esc(G.SPECIES[x].name) : '???'}</span>${c ? capIcon(10, 12) : s ? '<span class="ss muted" style="font-size:9px">VISTO</span>' : ''}</button></li>`;
        }).join('') || '<li class="muted" style="padding:10px">Nenhum nesse filtro.</li>'}
      </ul></div>
      <div class="foot"><button class="pk sm" data-cmd="dexFilter">FILTRO: ${{ all: 'TODOS', caught: 'CAPTURADOS', seen: 'VISTOS' }[ui.dexFilter]}</button>
        <span class="ss muted grow" style="font-size:10px;text-align:center">${capIcon(8, 10).replace('class="px"', 'class="px" style="display:inline-block;vertical-align:-1px"')} ${nCaught} · VISTOS ${nSeen}</span>
        <button class="vt" data-cmd="dexStep" data-d="-1" aria-label="Anterior">${svg('left', 12)}</button><span class="ss muted" style="font-size:10px">${String(ui.dexSel + 1).padStart(3, '0')}/${String(ids.length).padStart(3, '0')}</span><button class="vt" data-cmd="dexStep" data-d="1" aria-label="Próximo">${svg('right', 12)}</button></div>`;
  }

  // ---------- AJUSTES ----------
  function viewAjustes() {
    const opt = (v, l, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`;
    const tg = (cmd, on) => `<button class="tgl2 ${on ? 'on' : 'off'}" data-cmd="${cmd}" aria-pressed="${!!on}">${on ? 'ON' : 'OFF'}</button>`;
    const s = state.settings;
    // console de testes (só no modo debug): os comandos rodam na faixa, a saída vem em state.consoleLog
    const consoleBox = s.debug ? `<div class="setrow" style="flex-direction:column;align-items:stretch;gap:6px">
          <span class="t"><b>Console</b><small>Testes: add, spawn, catch, item, level, move, heal, zone, find... (digite help)</small></span>
          <div class="conlog" id="conLog">${(state.consoleLog || []).slice(-40).map((l) => `<div class="${l.startsWith('>') ? 'ci' : ''}">${esc(l)}</div>`).join('') || '<div class="ci">digite help e Enter</div>'}</div>
          <div style="display:flex;gap:6px"><input id="conIn" class="conin" type="text" spellcheck="false" autocomplete="off" placeholder="ex.: spawn charmander 5"><button class="tab tab-on" data-cmd="conSend" style="height:30px;padding:0 10px;font-size:12px">ENVIAR</button></div>
        </div>` : '';
    // linhas agrupadas por assunto; título de seção em cima de cada grupo
    const row = (title, desc, ctl = '') => `<div class="setrow"><span class="t"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</span>${ctl}</div>`;
    const sec = (title, rows) => `<div class="sethead ss">${title}</div>${rows.filter(Boolean).join('')}`;
    const st = state.stats;
    return `<div class="inset scroll" style="flex:1;min-height:0">
        ${sec('LUTA', [
          row('Modo de luta', 'Contra líderes é sempre por turnos', `<select id="battleMode">${Object.entries(G.BATTLE_MODES).map(([id, l]) => opt(id, l, s.battleMode || 'auto')).join('')}</select>`),
          row('Efeitos de batalha', 'Animação do tipo do golpe em cima de quem leva', tg('battleFx', s.battleFx !== false)),
        ])}
        ${sec('CAPTURA', [
          row('Captura automática', 'Quem a faixa captura sozinha (AUTO)', `<select id="catchMode">${Object.entries(G.CATCH_MODES).map(([id, l]) => opt(id, l, s.catchMode)).join('')}</select>`),
          row('Comprar cápsulas sozinho', 'Compra 5 quando acabam', tg('autoBuy', s.autoBuy)),
        ])}
        ${sec('EQUIPE', [
          row('Aprender golpes sozinho', 'Troca o mais fraco por um melhor', tg('autoMoves', s.autoMoves !== false)),
          row('Evoluir sozinho', 'Desligado: fica na forma atual com ▲ e você evolui no STATUS', tg('autoEvolve', s.autoEvolve !== false)),
        ])}
        ${sec('FAIXA', [
          stripCfg && row('Tamanho', 'Pixels da tela por pixel de arte (Ctrl + roda do mouse na faixa também muda)', `<select id="stripSize">${stripCfg.sizes.map((z) => opt(String(z.n), `${z.name} (${z.n * 100} px)`, String(stripCfg.pixelN))).join('')}</select>`),
          row('Equipe toda na faixa', 'Desligado: só o líder anda', tg('showTeam', s.showTeam !== false)),
          row('Mover e largura', 'Arraste a faixa pelo chão pra mover; pela borda aberta (longe do card) pra mudar a largura'),
        ])}
        ${sec('SPRITES', [
          row('Sprites e tiles', `${A.list().length} arquivo(s) customizado(s)`, '<button class="pk sm" data-cmd="openSprites">PASTA</button><button class="pk sm" data-cmd="reloadSprites">RECARREGAR</button>'),
        ])}
        ${sec('PROGRESSO', [
          row('Estatísticas', `${st.wins} vitórias · ${st.battles} batalhas · ${st.caught} capturas${st.hatched ? ` · ${st.hatched} ovos` : ''}`),
          row('Recomeçar', 'Apaga todo o progresso', '<button class="pk sm red" data-cmd="reset">RECOMEÇAR</button>'),
        ])}
        ${s.debugUnlocked || s.debug ? sec('DEBUG', [
          row('Modo debug', `Doce Raro e Pedra Coringa infinitos na mochila${s.debug ? '' : ', multiplicador de XP, diagnóstico do mouse e console de testes'}`, tg('debug', s.debug)),
          s.debug && row('XP ganho', 'Multiplica a experiência das batalhas', `<select id="xpMult">${[1, 2, 5, 10, 100].map((m) => opt(String(m), `${m}×`, String(s.xpMult))).join('')}</select>`),
          s.debug && stripCfg && row('Diagnóstico do mouse', 'Mostra na faixa onde o mouse está e o que ela recebe', tg('debugMouse', stripCfg.debugMouse)),
          consoleBox,
          row('Esconder o DEBUG', 'Digite o código de novo (↑ ↑ ↓ ↓ ← → ← → B A) em qualquer painel'),
        ]) : ''}
      </div>`;
  }

  // ---------- barra de cima ----------
  function viewTopbar() {
    const muted = store.get('taskmon-mute', false);
    return `<div class="bar-wrap">
      <div class="pill" style="padding:0 12px 0 6px;gap:8px"><img class="px" src="${COIN}" width="24" height="24" alt="Moedas"><span class="num sh">${fmt(state.coins)}</span>
        <span style="width:2px;height:18px;background:#3a4048"></span>${capIcon(16, 20)}<span class="num sh">${fmt(caps())}</span></div>
      <div class="pill" style="padding:0 3px;gap:2px">
        <button class="tbi${pinned ? ' on' : ''}" data-cmd="pin" title="${pinned ? 'Soltar janelas' : 'Fixar janelas no topo'}" aria-pressed="${pinned}">${svg('pin')}</button>
        <button class="tbi${muted ? '' : ' on'}" data-cmd="mute" title="${muted ? 'Ligar som' : 'Desligar som'}" aria-pressed="${!muted}">${svg(muted ? 'mute' : 'sound')}</button>
        <button class="tbi" data-cmd="open" data-to="dex" title="Dex">${svg('dex')}</button>
        <button class="tbi" data-cmd="open" data-to="loja" title="Loja">${svg('cart')}</button>
        <button class="tbi" data-cmd="closeAll" title="Fechar painéis">${svg('exit')}</button>
      </div></div>`;
  }

  // ---------- popup (golpe / MT / trocar golpes / item) ----------
  function moveDetails(id, c = null) {
    const m = G.MOVES[id];
    const tm = Object.keys(G.TMS).find((t) => G.TMS[t].move === id);
    const learners = G.SPECIES_ORDER.map((sp) => {
      const ls = G.LEARNSETS[sp] || {};
      const lv = Object.keys(ls).map(Number).sort((a, b) => a - b).find((l) => ls[l].includes(id));
      return lv == null ? null : `<span class="chip">${state.dex.seen[sp] ? esc(G.SPECIES[sp].name) : '???'} nv${lv}</span>`;
    }).filter(Boolean);
    return `<div class="md-head" style="border-left:8px solid ${TYPE_B[m.type]};padding-left:8px"><h3>${esc(m.name)}</h3>${typeBadge(m.type)}<span class="ss muted" style="font-size:10px">${esc(G.CATEGORY[m.cat].label.toUpperCase())}</span></div>
      <div class="md-stats">
        <div class="inset s"><span class="lbl">PODER</span><b>${m.cat === 'status' ? '—' : m.power}</b></div>
        <div class="inset s"><span class="lbl">PRECISÃO</span><b>${m.acc == null ? 'sempre' : `${m.acc}%`}</b></div>
        <div class="inset s"><span class="lbl">PP</span><b>${c && c.pp?.[id] != null ? `${c.pp[id]}/${m.pp}` : m.pp}</b></div>
        <div class="inset s"><span class="lbl">PRIOR.</span><b>${m.priority ? `+${m.priority}` : '0'}</b></div>
      </div>
      <ul>${G.describeMove(id).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      ${learners.length ? `<div class="chips"><span class="lbl">APRENDEM:</span>${learners.join('')}</div>` : ''}
      ${tm ? `<div class="chips"><span class="lbl">MÁQUINA:</span><button class="chip" data-cmd="tmInfo" data-id="${tm}">${tm.toUpperCase()}${G.hasTm(state, tm) ? ' ✓' : ''}</button></div>` : ''}`;
  }

  function renderModal() {
    if (!modalState || !state) return;
    const close = '<button class="pk" data-cmd="closeModal">FECHAR</button>';
    let html = '';
    if (modalState.kind === 'move') {
      html = `<div class="scroll" style="display:flex;flex-direction:column;gap:10px">${moveDetails(modalState.id, byUid(modalState.uid))}</div><div style="display:flex;justify-content:flex-end">${close}</div>`;
    } else if (modalState.kind === 'moves') {
      const c = byUid(modalState.uid);
      if (!c) { modal.close(); return; }
      const draft = modalState.draft;
      html = `<div class="md-head"><h3>Golpes de ${esc(G.SPECIES[c.species].name)}</h3><span class="ss gold" style="margin-left:auto;font-size:12px">${draft.length}/4</span></div>
        <div class="scroll" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${c.known.map((id) => {
          const m = G.MOVES[id], on = draft.includes(id);
          return `<button class="mv${on ? ' on' : ''}" style="--t:${TYPE_B[m.type]};min-height:58px;gap:4px" data-cmd="pick" data-move="${id}" ${!on && draft.length >= 4 ? 'disabled' : ''}>
            <span style="font-size:15px;font-weight:600">${on ? '✓ ' : ''}${esc(m.name)}</span><span style="display:flex;gap:6px;align-items:center">${typeBadge(m.type)}<span class="ss muted" style="font-size:9px">${m.cat === 'status' ? 'STATUS' : `POD ${m.power}`}</span></span></button>`;
        }).join('')}</div>
        <div style="display:flex;justify-content:flex-end;gap:6px"><button class="pk on" data-cmd="saveMoves" ${draft.length ? '' : 'disabled'}>SALVAR</button>${close}</div>`;
    } else if (modalState.kind === 'evoPick') {
      const c = byUid(modalState.uid);
      if (!c) { modal.close(); return; }
      html = `<div class="md-head"><h3>Evoluir ${esc(G.SPECIES[c.species].name)} pra…</h3></div>
        <div class="inset scroll" style="padding:2px">${modalState.options.map((to) => {
          const e = G.SPECIES[c.species].evolutions.find((x) => x.to === to);
          return `<button class="lrow" data-cmd="evolve" data-uid="${c.uid}" data-to="${to}" data-force="${modalState.force ? 1 : ''}"><span class="ico" style="width:44px;height:44px">${spr(to, { size: 36, shiny: c.shiny, silhouette: !state.dex.seen[to] })}</span>
            <span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="nm">${esc(state.dex.seen[to] ? G.SPECIES[to].name : '???')}</span><span style="display:flex;gap:4px">${state.dex.seen[to] ? typeBadges(to) : ''}</span>
            <span class="ds">${esc(e ? G.evoText(e) : '')}</span></span></button>`;
        }).join('')}</div>
        <div style="display:flex;justify-content:flex-end">${close}</div>`;
    } else if (modalState.kind === 'held') {
      const c = byUid(modalState.uid);
      if (!c) { modal.close(); return; }
      const owned = Object.keys(G.HELD).filter((id) => (state.items[id] || 0) > 0 && id !== c.held);
      html = `<div class="md-head"><h3>Item de ${esc(G.SPECIES[c.species].name)}</h3></div>
        <div class="inset scroll" style="padding:2px">
          ${c.held && G.HELD[c.held] ? `<button class="lrow on" data-cmd="hold" data-id="" data-uid="${c.uid}"><span class="ico">${spr(c.held, { item: true, size: 28 })}</span><span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="nm">Tirar ${esc(G.HELD[c.held].name)}</span><span class="ds">volta pra mochila</span></span></button>` : ''}
          ${owned.map((id) => `<button class="lrow" data-cmd="hold" data-id="${id}" data-uid="${c.uid}"><span class="ico">${spr(id, { item: true, size: 28 })}</span><span class="grow" style="display:flex;flex-direction:column;gap:3px"><span class="nm">${esc(G.HELD[id].name)}</span><span class="ds">${esc(G.HELD[id].desc)}</span></span><span class="ss">${state.items[id]}</span></button>`).join('')}
          ${!owned.length && !c.held ? '<p class="muted" style="margin:10px;font-size:14px">Nenhum item de segurar na mochila. Tem na Loja.</p>' : ''}
        </div>
        <div style="display:flex;justify-content:flex-end;gap:6px"><button class="pk" data-cmd="open" data-to="loja">LOJA</button>${close}</div>`;
    } else {
      const t = modalState.id, tm = G.TMS[t];
      const have = G.hasTm(state, t);
      const fits = all().filter((c) => G.canLearnTm(c, t));
      html = `<div class="md-head"><span class="ss gold" style="font-size:14px">${t.toUpperCase()}</span>
          ${have ? '<span class="pk sm on" style="display:inline-flex;align-items:center">VOCÊ TEM</span>' : tm.price != null ? `<button class="pk sm green" data-cmd="buyTm" data-id="${t}" ${state.coins < tm.price ? 'disabled' : ''}>COMPRAR · ${fmt(tm.price)}</button>` : `<span class="ss muted" style="font-size:10px">EXCLUSIVA · ${tm.drop.includes('*') ? 'CAI EM QUALQUER LUGAR' : esc(tm.drop.map((z) => zoneOf(z).name.toUpperCase()).join(', '))}</span>`}</div>
        <div class="scroll" style="display:flex;flex-direction:column;gap:10px">${moveDetails(tm.move)}
          <span class="lbl">QUEM PODE APRENDER</span>
          ${fits.length ? fits.map((c) => {
            const knows = c.moves.includes(tm.move), teaching = modalState.teaching === c.uid;
            let action;
            if (knows) action = '<span class="ss muted" style="font-size:9px">JÁ SABE</span>';
            else if (!have) action = '<span class="ss muted" style="font-size:9px">PODE APRENDER</span>';
            else if (c.moves.length < 4) action = `<button class="pk sm green" data-cmd="teach" data-id="${t}" data-uid="${c.uid}">ENSINAR</button>`;
            else action = `<button class="pk sm${teaching ? '' : ' green'}" data-cmd="teachPick" data-uid="${c.uid}">${teaching ? 'CANCELAR' : 'ENSINAR…'}</button>`;
            return `<div class="lrow" style="cursor:default">${spr(c.species, { shiny: c.shiny, size: 26 })}<span class="grow nm" style="font-size:15px">${esc(G.SPECIES[c.species].name)} <span class="muted" style="font-size:12px">nv${c.level}</span></span>${action}</div>
              ${teaching ? `<span class="muted" style="font-size:12px">Esquecer qual golpe?</span><div class="chips">${c.moves.map((id) => `<button class="pk sm" data-cmd="teach" data-id="${t}" data-uid="${c.uid}" data-replace="${id}">${esc(G.MOVES[id].name)}</button>`).join('')}
                <button class="pk sm" data-cmd="teach" data-id="${t}" data-uid="${c.uid}">SÓ GUARDAR</button></div>` : ''}`;
          }).join('') : '<p class="muted" style="margin:0;font-size:13px">Ninguém da equipe ou do Baú pode aprender.</p>'}
        </div><div style="display:flex;justify-content:flex-end">${close}</div>`;
    }
    modal.innerHTML = `<div class="md">${html}</div>`;
  }
  function openModal(st) {
    modalState = st;
    renderModal();
    if (!modal.open) modal.showModal();
  }
  modal.addEventListener('close', () => { modalState = null; });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); });

  // grito do bicho no "Ouvir": um piado sintetizado diferente por espécie
  function cry(species) {
    if (store.get('taskmon-mute', false)) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const i = G.SPECIES_ORDER.indexOf(species) + 1;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = ['square', 'sawtooth', 'triangle'][i % 3];
      const f0 = 220 + ((i * 97) % 500);
      o.frequency.setValueAtTime(f0, ac.currentTime);
      o.frequency.linearRampToValueAtTime(f0 * 1.6, ac.currentTime + 0.12);
      o.frequency.linearRampToValueAtTime(f0 * 0.8, ac.currentTime + 0.35);
      g.gain.setValueAtTime(0.08, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.45);
      o.connect(g).connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.5);
    } catch { /* sem áudio */ }
  }

  // ---------- render ----------
  const VIEWS = { status: viewStatus, equipe: viewEquipe, mapa: viewMapa, caixa: viewCaixa, creche: viewCreche, loja: viewLoja, dex: viewDex, ajustes: viewAjustes };
  const rerender = () => { lastKey = ''; if (state) onState(state); };

  function render() {
    if (KIND === 'topbar') { document.body.innerHTML = viewTopbar(); return; }
    // guarda a rolagem das listas (por posição) pra não pular a cada atualização
    const keep = [...body.querySelectorAll('.scroll')].map((el) => el.scrollTop);
    const ci = $('conIn'); // console: não perde o que está sendo digitado
    const conKeep = ci ? { v: ci.value, focus: document.activeElement === ci, a: ci.selectionStart, b: ci.selectionEnd } : null;
    // imagens marcadas com data-keep (a imagem de fundo das regiões no MAPA) passam pro HTML novo já
    // carregadas: um <image> de SVG recriado recarrega sempre e some por uns quadros (o mapa piscava)
    const kept = new Map([...body.querySelectorAll('[data-keep]')].map((el) => [el.dataset.keep, el]));
    // os outros <img> com o mesmo src também (insígnias, bichos da área): um <img> recriado pode sumir
    // por um quadro até decodificar de novo
    const pool = new Map();
    for (const el of body.querySelectorAll('img:not([data-keep])')) {
      const k = el.getAttribute('src');
      if (k && el.complete) (pool.get(k) || pool.set(k, []).get(k)).push(el);
    }
    body.innerHTML = (VIEWS[KIND] || viewEquipe)();
    const reuse = (el, old) => {
      for (const a of [...old.attributes]) if (!el.hasAttribute(a.name)) old.removeAttribute(a.name);
      for (const a of [...el.attributes]) if (old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
      el.replaceWith(old);
    };
    for (const el of body.querySelectorAll('[data-keep]')) {
      const old = kept.get(el.dataset.keep);
      if (old && old.getAttribute('href') === el.getAttribute('href') && old.getAttribute('src') === el.getAttribute('src')) reuse(el, old);
    }
    if (pool.size) for (const el of body.querySelectorAll('img:not([data-keep])')) {
      const old = (pool.get(el.getAttribute('src')) || []).shift();
      if (old) reuse(el, old);
    }
    body.querySelectorAll('.scroll').forEach((el, i) => { if (keep[i]) el.scrollTop = keep[i]; });
    const ci2 = $('conIn');
    if (ci2 && conKeep) { ci2.value = conKeep.v; if (conKeep.focus) { ci2.focus(); ci2.setSelectionRange(conKeep.a, conKeep.b); } }
    const cl = $('conLog');
    if (cl) cl.scrollTop = cl.scrollHeight;
    const cm = $('catchMode');
    if (cm) cm.addEventListener('change', (e) => send({ type: 'catchMode', value: e.target.value }));
    const bm = $('battleMode');
    if (bm) bm.addEventListener('change', (e) => send({ type: 'battleMode', value: e.target.value }));
    const ss = $('stripSize');
    if (ss) ss.addEventListener('change', (e) => bridge.setStripSize && bridge.setStripSize(Number(e.target.value)));
    const xm = $('xpMult');
    if (xm) xm.addEventListener('change', (e) => send({ type: 'evoSettings', xpMult: Number(e.target.value) }));
  }

  let drawnOnce = false;
  let stripCfg = null; // { pixelN, sizes, debugMouse } da janela da faixa (Ajustes)
  let drag = null; // arrastando um bicho (EQUIPE/BAÚ): { from, uid, el }
  function onState(s) {
    state = s;
    // janela escondida (pré-carregada): desenha uma vez pra aquecer e depois só quando aparecer
    if (document.hidden && drawnOnce) { lastKey = ''; return; }
    if (drag) { lastKey = ''; return; } // arrastando: refazer o HTML cancelaria o arrasto; desenha no fim
    drawnOnce = true;
    // só o que a janela mostra: o MAPA não depende de HP/EXP/moedas, que mudam a cada golpe na faixa
    // (refazer o mapa inteiro com a faixa lutando fazia ele piscar)
    const slim = KIND === 'topbar' ? [s.coins, caps(), s.settings.ball, pinned, store.get('taskmon-mute', false), A.version]
      : KIND === 'mapa' ? [s.zone, s.badges, s.league, s.settings, Object.keys(s.dex.seen).length, Object.keys(s.dex.caught).length, G.ZONES.map((z) => G.lockText(s, z)).join('|'), ui, A.version, pinned] : {
      ...s, battle: null, resting: null, lastSaved: null, today: null,
      team: s.team.map((c) => [c.uid, c.species, c.level, c.xp, Math.round(c.hp), c.moves, c.known, c.status, c.effort, c.held, c.locked, c.pp]),
      box: s.box.map((c) => [c.uid, c.level, c.locked, c.held, c.moves]),
      eggs: KIND === 'creche' ? s.eggs : (s.eggs || []).map((e) => (e.inTeam ? Math.floor((e.progress / e.need) * 20) : -1)), // vaga do ovo na equipe
      ui, sel, v: A.version, marked: [...marked], boxFilter, boxSort, pinned, fighting: !!s.battle,
    };
    const key = JSON.stringify(slim);
    if (key === lastKey) return;
    lastKey = key;
    render();
    renderModal();
  }

  // ---------- arrastar e soltar (EQUIPE e BAÚ) ----------
  // data-drag="team:uid" | "box:uid" no que arrasta; data-drop="team:índice" | "box" onde solta.
  const dropOk = (src, dst) => {
    if (!src || !dst) return false;
    if (dst === 'box') return src.from === 'team' && state.team.length > 1;
    return dst.startsWith('team:');
  };
  let dropEl = null;
  const setDrop = (el) => {
    if (dropEl === el) return;
    if (dropEl) dropEl.classList.remove('dropon');
    dropEl = el;
    if (el) el.classList.add('dropon');
  };
  document.addEventListener('dragstart', (e) => {
    const el = e.target.closest && e.target.closest('[data-drag]');
    if (!el) return;
    const [from, uid] = el.dataset.drag.split(':');
    drag = { from, uid, el };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', uid);
    const ic = el.querySelector('.spr-box');
    if (ic) e.dataTransfer.setDragImage(ic, ic.offsetWidth / 2, ic.offsetHeight / 2);
    requestAnimationFrame(() => { el.classList.add('dragsrc'); document.body.classList.add('dragging'); });
  });
  document.addEventListener('dragover', (e) => {
    if (!drag) return;
    const t = e.target.closest && e.target.closest('[data-drop]');
    if (t && dropOk(drag, t.dataset.drop)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDrop(t);
    } else setDrop(null);
  });
  document.addEventListener('drop', (e) => {
    if (!drag) return;
    const t = e.target.closest && e.target.closest('[data-drop]');
    if (!t || !dropOk(drag, t.dataset.drop)) return;
    e.preventDefault();
    const dst = t.dataset.drop;
    if (dst === 'box') send({ type: 'place', uid: drag.uid, to: 'box' });
    else {
      const index = Number(dst.split(':')[1]);
      if (!(drag.from === 'team' && state.team[index] && state.team[index].uid === drag.uid)) send({ type: 'place', uid: drag.uid, to: 'team', index });
    }
  });
  document.addEventListener('dragend', () => {
    if (!drag) return;
    drag.el.classList.remove('dragsrc');
    document.body.classList.remove('dragging');
    setDrop(null);
    drag = null;
    rerender();
  });

  // ---------- eventos ----------
  function onClick(e) {
    const b = e.target.closest('[data-cmd]');
    if (!b || b.disabled) return;
    const d = b.dataset;
    const set = (patch) => { Object.assign(ui, patch); saveUi(); rerender(); };
    switch (d.cmd) {
      case 'close': bridge.windowControl('close'); break;
      case 'closeAll': bridge.windowControl('closeAll'); break;
      case 'pin': bridge.windowControl('pin'); break;
      case 'conSend': sendConsole(); break;
      case 'mute': store.set('taskmon-mute', !store.get('taskmon-mute', false)); rerender(); break;
      case 'open': bridge.openPanel(d.to); if (modal.open) modal.close(); break;
      case 'select': select(d.uid); break;
      case 'next': {
        const c = current(), i = state.team.indexOf(c);
        const n = state.team[(i + 1) % state.team.length];
        if (n) select(n.uid);
        break;
      }
      case 'starter': send({ type: 'chooseStarter', species: d.species }); break;
      case 'setLead': send({ type: 'setLead', uid: d.uid }); break;
      case 'toBox': send({ type: 'move', uid: d.uid, to: 'box' }); break;
      case 'toTeam': send({ type: 'move', uid: d.uid, to: 'team' }); break;
      case 'genes': set({ genes: !ui.genes }); break;
      case 'grit': send({ type: 'grit', uid: d.uid, stat: d.stat }); break;
      case 'gritOpen': bridge.selectCreature(d.uid); bridge.openPanel('status'); break;
      case 'useMed': {
        const c = byUid(d.uid);
        if (c && G.medUseful(c, G.SHOP[d.id].med)) send({ type: 'useItem', uid: c.uid, item: d.id });
        break;
      }
      case 'evoItem': {
        const c = byUid(d.uid);
        const e = c && G.itemEvolution(c, d.id, { zone: state.zone });
        if (!e || !evoAllowed(e)) break; // a linha já diz quem usa (ou que é só fora da luta)
        if (confirm(`Usar ${G.SHOP[d.id].name} em ${G.SPECIES[c.species].name}? Ele vai evoluir pra ${G.SPECIES[e.to].name}.`)) send({ type: 'useEvoItem', uid: c.uid, item: d.id });
        break;
      }
      case 'mv':
        if (ui.move === d.move) openModal({ kind: 'move', id: d.move, uid: current()?.uid });
        else set({ move: d.move });
        break;
      case 'editMoves': { const c = byUid(d.uid); if (c) openModal({ kind: 'moves', uid: c.uid, draft: [...c.moves] }); break; }
      case 'pick': {
        const dr = modalState.draft, id = d.move;
        if (dr.includes(id)) modalState.draft = dr.filter((x) => x !== id);
        else if (dr.length < 4) dr.push(id);
        renderModal();
        break;
      }
      case 'saveMoves': send({ type: 'setMoves', uid: modalState.uid, moves: modalState.draft }); modal.close(); break;
      case 'closeModal': modal.close(); break;
      case 'heldPick': openModal({ kind: 'held', uid: d.uid }); break;
      case 'hold': {
        const c = byUid(d.uid);
        const item = d.id && c && c.held === d.id ? null : d.id || null; // clicar no que já segura tira
        send({ type: 'hold', uid: d.uid, item });
        if (modal.open && modalState?.kind === 'held') modal.close();
        break;
      }
      case 'bag': set({ bag: d.bag }); break;
      case 'shopCat': set({ shopCat: d.cat }); break;
      case 'view': set({ view: d.view }); break;
      case 'tmInfo': openModal({ kind: 'tm', id: d.id, teaching: null }); break;
      case 'buyTm': send({ type: 'buyTm', tm: d.id }); break;
      case 'teachPick': modalState.teaching = modalState.teaching === d.uid ? null : d.uid; renderModal(); break;
      case 'teach': send({ type: 'teachTm', tm: d.id, uid: d.uid, replace: d.replace || null }); modalState.teaching = null; break;
      case 'zsel': if (!mapDragged) set({ zone: d.id, mapMenu: false }); break;
      case 'mview':
        if (mapDragged) break; // foi arrasto, não clique
        set({ mapView: d.id === 'mundo' ? 'mundo' : d.id, mapMenu: false, mapZoom: 1, mapPan: [0, 0] });
        break;
      case 'mzoom': {
        const F = lastMapFrame;
        if (d.z === 'fit' || !F) set({ mapZoom: 1, mapPan: [0, 0] });
        else set(mapZoomAt(d.z === 'in' ? F.s * 1.5 : F.s / 1.5) || {});
        break;
      }
      case 'mmenu': set({ mapMenu: !ui.mapMenu }); break;
      case 'zone': send({ type: 'zone', id: d.id }); break;
      case 'gym': send({ type: 'gym', id: d.id }); break;
      case 'buy': send({ type: 'buy', item: d.item, qty: Number(d.qty) }); break;
      case 'shop': set({ shop: d.tab }); break;
      case 'boxCell':
        if (ui.mark) { if (marked.has(d.uid)) marked.delete(d.uid); else marked.add(d.uid); rerender(); } else select(d.uid);
        break;
      case 'markMode': set({ mark: !ui.mark }); break;
      case 'markFiltered': state.box.filter((c) => G.matchesFilter(c, boxFilter) && !c.locked).forEach((c) => marked.add(c.uid)); rerender(); break;
      case 'lock': send({ type: 'lock', uid: d.uid }); break;
      case 'release': {
        const uids = marked.size ? [...marked].filter((u) => !byUid(u)?.locked)
          : state.box.filter((c) => G.matchesFilter(c, boxFilter) && !c.locked).map((c) => c.uid);
        const shinies = state.box.filter((c) => uids.includes(c.uid) && c.shiny).length;
        if (uids.length && confirm(`Soltar ${uids.length} criatura(s)${shinies ? `, incluindo ${shinies} brilhante(s)` : ''}? Não dá pra desfazer.`)) {
          send({ type: 'release', uids });
          uids.forEach((u) => marked.delete(u));
        }
        break;
      }
      case 'daycarePut': send({ type: 'daycarePut', uid: d.uid }); break;
      case 'daycareTake': send({ type: 'daycareTake', uid: d.uid }); break;
      case 'eggMove': send({ type: 'eggMove', id: d.id, toTeam: d.to === 'team' }); break;
      case 'dexSel': set({ dexSel: Number(d.i) }); break;
      case 'dexTab': set({ dexTab: d.tab }); break;
      case 'dexFilter': set({ dexFilter: { all: 'caught', caught: 'seen', seen: 'all' }[ui.dexFilter] }); break;
      case 'dexStep': {
        const ids = G.SPECIES_ORDER;
        let i = ui.dexSel;
        for (let n = 0; n < ids.length; n++) { // pula os ainda não vistos
          i = (i + Number(d.d) + ids.length) % ids.length;
          if (state.dex.seen[ids[i]]) break;
        }
        set({ dexSel: i });
        break;
      }
      case 'cry': cry(d.species); break;
      case 'autoBuy': send({ type: 'autoBuy', value: !state.settings.autoBuy }); break;
      case 'autoMoves': send({ type: 'autoMoves', value: state.settings.autoMoves === false }); break;
      case 'autoEvolve': send({ type: 'evoSettings', autoEvolve: state.settings.autoEvolve === false }); break;
      case 'battleFx': send({ type: 'evoSettings', battleFx: state.settings.battleFx === false }); break;
      case 'debug': send({ type: 'evoSettings', debug: !state.settings.debug }); break;
      case 'evolveStart': { // botão ▲ EVOLUIR: com mais de um caminho, escolhe
        const c = byUid(d.uid), opts = readyEvos(c).map((e) => e.to);
        if (opts.length === 1) send({ type: 'evolve', uid: c.uid, to: opts[0] });
        else if (opts.length) openModal({ kind: 'evoPick', uid: c.uid, options: opts, force: false });
        break;
      }
      case 'evolve':
        send({ type: 'evolve', uid: d.uid, to: d.to, force: !!d.force });
        if (modal.open) modal.close();
        break;
      case 'setBall': send({ type: 'setBall', id: d.id }); break;
      case 'debugLevel': if (!fighting()) send({ type: 'debugLevel', uid: d.uid }); break;
      case 'debugEvolve': { // Pedra Coringa: qualquer evolução da espécie, sem condição (só fora da luta)
        if (fighting()) break;
        const c = byUid(d.uid);
        const opts = c ? G.SPECIES[c.species].evolutions.map((e) => e.to).filter((to) => G.SPECIES[to]) : [];
        if (opts.length === 1) send({ type: 'evolve', uid: c.uid, to: opts[0], force: true });
        else if (opts.length) openModal({ kind: 'evoPick', uid: c.uid, options: opts, force: true });
        break;
      }
      case 'showTeam': send({ type: 'stripUi', showTeam: state.settings.showTeam === false }); break;
      case 'debugMouse': if (bridge.setDebugMouse && stripCfg) bridge.setDebugMouse(!stripCfg.debugMouse); break;
      case 'openSprites': bridge.openSpritesFolder(); break;
      case 'reloadSprites': bridge.reloadAssets(); break;
      case 'reset': if (confirm('Apagar todo o progresso e começar de novo?')) send({ type: 'reset' }); break;
      default: break;
    }
  }
  document.addEventListener('click', onClick);

  // Console de testes: Enter envia; setas cima/baixo navegam no histórico. window.cmd('...') no devtools também.
  const conHist = [];
  let conPos = 0;
  function sendConsole(line) {
    const el = $('conIn');
    const text = (line ?? (el ? el.value : '')).trim();
    if (!text) return;
    send({ type: 'console', line: text });
    if (conHist[conHist.length - 1] !== text) conHist.push(text);
    conPos = conHist.length;
    if (el && line == null) el.value = '';
  }
  window.cmd = (line) => sendConsole(line);
  // Código Konami (↑ ↑ ↓ ↓ ← → ← → B A) em qualquer painel: libera (ou esconde de novo) o DEBUG dos Ajustes.
  const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  let konamiAt = 0;
  document.addEventListener('keydown', (e) => {
    if (/^(input|select|textarea)$/i.test(e.target.tagName || '')) return; // digitando no console etc.
    const k = String(e.key || '').toLowerCase();
    konamiAt = k === KONAMI[konamiAt] ? konamiAt + 1 : k === KONAMI[0] ? 1 : 0;
    if (konamiAt < KONAMI.length) return;
    konamiAt = 0;
    if (!state) return;
    const on = !(state.settings.debugUnlocked || state.settings.debug);
    send({ type: 'evoSettings', debugUnlocked: on });
    notice(on ? 'MODO DEBUG LIBERADO' : 'MODO DEBUG ESCONDIDO', on ? 'Veja no fim dos Ajustes' : 'O código de novo libera');
  });
  /** Aviso rápido no meio da janela (some sozinho). */
  function notice(title, sub) {
    const el = document.createElement('div');
    el.className = 'notice';
    el.innerHTML = `<b class="ss">${esc(title)}</b><span>${esc(sub)}</span>`;
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 1800);
    setTimeout(() => el.remove(), 2300);
  }
  document.addEventListener('keydown', (e) => {
    if (e.target.id !== 'conIn') return;
    if (e.key === 'Enter') { e.preventDefault(); sendConsole(); }
    else if (e.key === 'ArrowUp' && conHist.length) { e.preventDefault(); conPos = Math.max(0, conPos - 1); e.target.value = conHist[conPos]; }
    else if (e.key === 'ArrowDown' && conHist.length) { e.preventDefault(); conPos = Math.min(conHist.length, conPos + 1); e.target.value = conHist[conPos] || ''; }
  });

  // Mapa: dica ao passar o mouse num lugar (nome, nível e os bichos da área).
  function mapTip(z) {
    const ok = G.unlockedZones(state).some((u) => u.id === z.id);
    const ids = areaOf(z);
    const line = !G.hasWild(z) ? 'Cidade · sem selvagens' : `${KIND_LABEL[z.kind] || 'Lugar'} · NV ${z.levels[0]}–${z.levels[1]}`;
    const gym = G.gymAt(z.id), lg = G.leagueAt(z.id);
    const lock = G.regionOf(z).locked ? '🔒 Região bloqueada' : !ok ? `🔒 ${esc(G.lockText(state, z, true))}` : lg ? `${esc(lg.name)}${G.isChampion(state) ? ' · campeão ✓' : ` · ${lg.need} insígnias`}` : gym ? `Ginásio de ${esc(gym.leader)} · ${esc(gym.badge)}${G.hasBadge(state, gym.id) ? ' ✓' : ''}` : '';
    return `<b class="ss">${esc(z.name.toUpperCase())}</b><span>${line}</span>${lock ? `<span>${lock}</span>` : ''}
      ${ids.length ? `<span class="tipmons">${ids.map((id) => {
        const sn = state.dex.seen[id];
        return `<span class="acell" style="background:${sn ? '#9fb8b8' : '#20262b'};width:32px;height:32px">${spr(id, { size: 24, silhouette: !sn })}${state.dex.caught[id] ? '<span class="got"></span>' : ''}</span>`;
      }).join('')}</span>` : ''}`;
  }
  // Modo debug: mostra [coluna, linha] embaixo do cursor (de meia em meia célula); clique copia.
  const mapCell = (e, m) => {
    const F = lastMapFrame, r = m.getBoundingClientRect();
    const half = (v) => Math.round(v * 2) / 2;
    return [half((e.clientX - r.left - F.ox) / F.s), half((e.clientY - r.top - F.oy) / F.s)];
  };
  document.addEventListener('mousemove', (e) => {
    const m = e.target.closest('.map');
    let rd = document.getElementById('mapcoord');
    if (!m || !lastMapFrame || !state || !state.settings.debug) { if (rd) rd.remove(); return; }
    if (!rd || rd.parentElement !== m) { if (rd) rd.remove(); rd = document.createElement('div'); rd.id = 'mapcoord'; rd.className = 'mapcoord'; m.appendChild(rd); }
    const [c, l] = mapCell(e, m);
    if (!rd.dataset.copied) rd.textContent = `[${c}, ${l}]  · clique copia`;
  });
  document.addEventListener('click', (e) => {
    const m = e.target.closest('.map');
    if (!m || mapDragged || !lastMapFrame || !state || !state.settings.debug || e.target.closest('.node, .mapzoom, g[data-tip]')) return;
    const [c, l] = mapCell(e, m);
    const txt = `[${c}, ${l}]`;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).catch(() => {});
    const rd = document.getElementById('mapcoord');
    if (rd) { rd.textContent = `${txt} copiado!`; rd.dataset.copied = '1'; setTimeout(() => { delete rd.dataset.copied; }, 900); }
  });
  document.addEventListener('mousemove', (e) => {
    const m = e.target.closest('.map');
    let tip = document.getElementById('maptip');
    const el = !mapDrag && m && e.target.closest('[data-tip]');
    const z = el && G.zoneById(el.dataset.tip);
    if (!z) { if (tip) tip.remove(); return; }
    if (!tip || tip.parentElement !== m) {
      if (tip) tip.remove();
      tip = document.createElement('div');
      tip.id = 'maptip';
      tip.className = 'maptip';
      m.appendChild(tip);
    }
    if (tip.dataset.z !== z.id) { tip.dataset.z = z.id; tip.innerHTML = mapTip(z); }
    const r = m.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${Math.max(4, Math.min(r.width - w - 4, x + 14))}px`;
    tip.style.top = `${y + 18 + h > r.height ? Math.max(4, y - h - 12) : y + 18}px`;
  });

  // Mapa: arrastar move (prévia com transform, grava ao soltar); roda do mouse dá zoom no ponto do cursor.
  let mapDrag = null, mapDragged = false;
  document.addEventListener('mousedown', (e) => {
    const m = e.target.closest('.map');
    if (!m || e.button !== 0 || e.target.closest('.mapzoom')) return;
    mapDrag = { x: e.clientX, y: e.clientY, el: m.firstElementChild, moved: false };
    mapDragged = false;
  });
  document.addEventListener('mousemove', (e) => {
    if (!mapDrag) return;
    const dx = e.clientX - mapDrag.x, dy = e.clientY - mapDrag.y;
    if (!mapDrag.moved && Math.hypot(dx, dy) < 4) return;
    mapDrag.moved = true;
    mapDrag.el.style.transform = `translate(${dx}px, ${dy}px)`;
    mapDrag.el.style.cursor = 'grabbing';
  });
  document.addEventListener('mouseup', (e) => {
    if (!mapDrag) return;
    const d = mapDrag;
    mapDrag = null;
    if (!d.moved || !lastMapFrame) return;
    mapDragged = true; // o click que vem logo depois não seleciona nada
    setTimeout(() => { mapDragged = false; }, 0);
    const F = lastMapFrame, pan = ui.mapPan || [0, 0];
    Object.assign(ui, { mapPan: [pan[0] - (e.clientX - d.x) / F.s, pan[1] - (e.clientY - d.y) / F.s] });
    saveUi(); rerender();
  });
  document.addEventListener('wheel', (e) => {
    const m = e.target.closest('.map');
    if (!m || !lastMapFrame) return;
    e.preventDefault();
    const r = m.getBoundingClientRect();
    const z = mapZoomAt(lastMapFrame.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX - r.left, e.clientY - r.top);
    if (z) { Object.assign(ui, z); saveUi(); rerender(); }
  }, { passive: false });
  document.addEventListener('change', (e) => {
    const ds = e.target.dataset || {};
    if (ds.f !== undefined) { boxFilter[ds.f] = e.target.value; rerender(); return; }
    if (ds.sort !== undefined) { boxSort = e.target.value; rerender(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.open && KIND !== 'topbar') bridge.windowControl('close'); });

  // outro painel escolheu um bicho; a faixa (ou a bandeja) pediu uma seção
  bridge.onSelect((uid) => { if (uid !== sel) { sel = uid; rerender(); } });
  if (bridge.onPinned) bridge.onPinned((on) => { pinned = on; rerender(); });
  if (bridge.onGoto) {
    bridge.onGoto((section) => {
      if (KIND === 'loja' && (section === 'tms' || section === 'shop')) { ui.shop = section === 'tms' ? 'mts' : 'itens'; saveUi(); rerender(); }
    });
  }
  // a seleção pode ter mudado com a janela fechada
  window.addEventListener('focus', () => { const s = store.get('taskmon-sel', null); if (s !== sel) { sel = s; rerender(); } });

  if (KIND === 'topbar') document.body.classList.add('topbar');
  document.addEventListener('visibilitychange', () => { if (!document.hidden) rerender(); });
  header();
  A.onChange(rerender);
  await A.load();
  // tamanho da faixa e diagnóstico do mouse vêm do main (a config da janela); muda também pelo Ctrl + roda
  const gotStripCfg = (c) => { stripCfg = c; lastKey = ''; if (state) rerender(); };
  if (bridge.getStripConfig) bridge.getStripConfig().then(gotStripCfg).catch(() => {});
  if (bridge.onStripConfig) bridge.onStripConfig(gotStripCfg);
  bridge.onState(onState);
  bridge.requestState();
})();
