// Camada HTML da faixa B2 (design "Taskmon · interface retrô", Layout B): botões,
// card da direita (bichos da área / ovo / hoje), etiqueta de HP do selvagem, balões, pergunta de
// captura e o modo recolhido. Chão e bichos ficam no canvas (strip.js).
// Tudo em px do design (800×200); o #ui é ampliado com zoom = altura da janela / 200.
// update(view) só mexe no DOM quando algo muda.

(function (root) {
  'use strict';
  const A = root.Assets;

  const svg = (w, vb, d, extra = '') => `<svg width="${w[0]}" height="${w[1]}" viewBox="${vb}" shape-rendering="crispEdges" fill="currentColor" fill-rule="evenodd" aria-hidden="true" ${extra}><path d="${d}"/></svg>`;
  const ICON = {
    down: svg([14, 14], '0 0 7 7', 'M0 2h1v1h1v1h1v1h1V4h1V3h1V2h1v1H6v1H5v1H4v1H3V5H2V4H1V3H0z'),
    up: svg([12, 12], '0 0 7 7', 'M3 1h1v1h1v1h1v1h1v1H6V4H5V3H4V2H3v1H2v1H1v1H0V4h1V3h1V2h1z'),
    grid: svg([16, 16], '0 0 8 8', 'M0 0h3v3H0zM5 0h3v3H5zM0 5h3v3H0zM5 5h3v3H5z'),
    bag: svg([16, 16], '0 0 10 10', 'M3 0h4v1H3zM2 1h1v2H2zM7 1h1v2H7zM1 3h8v7H1zM4 5h2v2H4z'),
    right: svg([6, 10], '0 0 3 5', 'M0 0h1v1h1v1h1v1H2v1H1v1H0z'),
    left: svg([6, 10], '0 0 3 5', 'M2 0h1v5H2V4H1V3H0V2h1V1h1z'),
    dex: svg([16, 16], '0 0 10 10', 'M0 1h10v8H0zM1 2h3v6H1zM6 2h3v6H6z', 'style="color:#ead9b0"'),
    sword: svg([12, 12], '0 0 8 8', 'M6 0h2v2H7v1H6v1H5v1H4V4H3V3h1V2h1V1h1zM1 4h1v1h1v1h1v1H3v1H2V7H1v1H0V7h1V6H0V5h1z'),
    bag2: svg([12, 12], '0 0 10 10', 'M3 0h4v1H3zM2 1h1v2H2zM7 1h1v2H7zM1 3h8v7H1zM4 5h2v2H4z', 'style="color:#e0a040"'),
    swap: svg([12, 12], '0 0 8 8', 'M5 0h1v1h1v1h1v1H7v1H6v1H5V3H0V2h5zM2 3h1v2h5v1H3v2H2V7H1V6H0V5h1V4h1z', 'style="color:#a8c8e8"'),
    run: svg([12, 12], '0 0 8 8', 'M0 0h4v1H1v6h3v1H0zM5 2h1v1h1v1h1v1H7v1H6v1H5V5H2V3h3z', 'style="color:#e06a52"'),
    back: svg([12, 12], '0 0 8 8', 'M3 1h1v1H3v1h5v2H3v1h1v1H3V6H2V5H1V3h1V2h1z', 'style="color:#ead9b0"'),
    clock: svg([16, 16], '0 0 8 8', 'M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1zM2 1v1H1v4h1v1h4V6h1V2H6V1zM3 2h1v2h2v1H3z', 'style="color:#ead9b0"'),
  };

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (n) => Math.round(n).toLocaleString('pt-BR');
  const hpColor = (r) => (r < 0.25 ? '#c0402e' : r < 0.5 ? '#e0a040' : '#6f9a4a');

  let ui, els = {}, last = {}, capIcon = '';

  function init(parent) {
    ui = document.createElement('div');
    ui.id = 'ui';
    ui.innerHTML = `
      <div id="full">
        <div id="field">
          <div id="tag" class="tagbox hide"></div>
          <div id="ltag" class="tagbox hide"></div>
          <div id="bubbles"></div>
          <div id="toast" class="bubble wide hide"><span id="ts-t"></span><small id="ts-s"></small></div>
          <div id="prompt" class="hide" role="group">
            <div style="display:flex;align-items:center;gap:6px"><img class="px" id="p-ball" width="16" height="16" alt="" style="object-fit:contain;flex-shrink:0"><span class="q" id="p-q"></span><span class="who ss" id="p-who"></span></div>
            <div style="display:flex;gap:6px"><div class="yn yes ss" data-hit="askYes">SIM</div><div class="yn no ss" data-hit="askNo">NÃO</div></div>
            <div class="tm"><i id="p-tm"></i></div>
            <span class="tail" id="p-tail"></span>
          </div>
          <section id="bmenu" class="hide" aria-label="Golpes"></section>
          <div id="bacts" class="hide" role="group" aria-label="Ações"></div>
          <div id="btip" class="hide" role="tooltip"><span class="ti ss"></span><span class="st ss"></span><span class="ds"></span></div>
        </div>
        <div id="tools">
          <div class="tool lmode ss" data-hit="battle" id="t-battle" title="Modo de luta: automática ou por turnos"></div>
          <div class="tool" data-hit="collapse" title="Recolher">${ICON.down}</div>
          <div class="tool" data-hit="menu:panels" title="Painéis">${ICON.grid}</div>
          <div class="tool" data-hit="menu:bag" title="Mochila">${ICON.bag}</div>
        </div>
        <section id="card">
          <div id="card-close" data-hit="card:close" title="Recolher card">${ICON.right}</div>
          <div id="card-body" data-hit="card:next" title="Trocar card (bichos · ovo · hoje)"></div>
          <div style="display:flex;align-items:center;gap:6px">
            <span class="capico pick" data-hit="balls" title="Escolher a cápsula principal"></span><span class="big13 ss sh" id="c-caps"></span>
            <div class="auto ss" data-hit="auto" id="c-auto" title="Captura automática"></div>
          </div>
        </section>
        <div id="balls" class="hide"></div>
        <section id="card-mini">
          <div class="cbtn" data-hit="card:open" title="Expandir card">${ICON.left}</div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:4px"><span id="cm-ico"></span><span class="ss" id="cm-txt" style="font-size:9px;color:#ead9b0;line-height:1"></span></div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:3px"><span class="capico sm pick" data-hit="balls" title="Escolher a cápsula principal"></span><span class="ss" id="cm-caps" style="font-size:8px;line-height:1"></span></div>
          <div data-hit="auto" id="cm-auto" style="width:24px;height:14px;box-sizing:border-box;border:2px solid #0a0c0e"></div>
        </section>
      </div>
      <div id="mini" data-hit="hud" title="Equipe">
        <div class="gnd" id="m-gnd"></div>
        <div style="width:34px;height:30px;flex-shrink:0;display:flex;align-items:flex-end;justify-content:center"><canvas id="m-portrait" class="px" width="32" height="24"></canvas></div>
        <div style="width:64px;flex-shrink:0;display:flex;flex-direction:column;gap:4px"><span class="ss" id="m-name" style="font-size:8px;color:#ead9b0;line-height:1;white-space:nowrap;overflow:hidden"></span><div class="bar4"><i id="m-hp"></i></div></div>
        <span id="mini-txt" class="ss" role="status"></span>
        <span class="seeds ss"><span class="capico sm"></span><span id="m-caps"></span></span>
        <div class="exp" data-hit="expand" title="Expandir">${ICON.up}</div>
      </div>
      <div id="starter" data-hit="hud">Clique aqui pra escolher seu parceiro!</div>`;
    parent.appendChild(ui);
    ui.querySelectorAll('[id]').forEach((el) => { els[el.id] = el; });
    els.ui = ui;
    icons();
    return ui;
  }

  /** Ícone da cápsula principal (sprite da pasta de sprites ou pixel art), nos três lugares. */
  function setCapIcon(url) {
    if (!url || url === capIcon) return;
    capIcon = url;
    ui.querySelectorAll('.capico').forEach((el) => {
      const sm = el.classList.contains('sm');
      el.innerHTML = `<img class="px" src="${url}" width="${sm ? 10 : 15}" height="${sm ? 10 : 15}" style="object-fit:contain" alt="Cápsula principal">`;
    });
  }
  function icons() {
    capIcon = '';
    last.portrait = last.mportrait = last.area = last.balls = null; // redesenha (pode ter sprite novo)
  }

  const set = (id, key, value, fn) => {
    if (last[key] === value) return;
    last[key] = value;
    fn(els[id], value);
  };
  const text = (id, key, v) => set(id, key, v, (el, x) => { el.textContent = x; });
  const show = (id, key, on) => set(id, key, !!on, (el, x) => el.classList.toggle('hide', !x));
  const bar = (id, key, r, color) => set(id, key, `${Math.round(r * 1000)}:${color}`, (el) => { el.style.width = `${(r * 100).toFixed(1)}%`; el.style.background = color; });

  function drawSprite(canvas, species, shiny, w, h, opts = {}) {
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save();
    if (opts.dark) { c.filter = 'brightness(0)'; c.globalAlpha = 0.55; }
    A.drawSheet(c, A.creature(species, shiny), 0, (canvas.width - w) / 2, canvas.height - h, w, h);
    c.restore();
  }

  // ---------- partes ----------
  function mini(v) {
    const L = v.lead;
    text('m-name', 'mn', L.name.toUpperCase());
    bar('m-hp', 'mhp', L.max ? L.hp / L.max : 0, '#6f9a4a');
    set('m-portrait', 'mportrait', `${L.species}:${L.shiny}:${A.version}`, (el) => drawSprite(el, L.species, L.shiny, 32, 24));
    set('m-portrait', 'mdy', v.mini.dy, (el, x) => { el.style.transform = `translateY(${x}px)`; });
    text('mini-txt', 'mt', v.mini.text);
    set('mini-txt', 'mc', v.mini.color, (el, x) => { el.style.color = x; });
    set('mini', 'mb', v.mini.alert ? '#c0402e' : '#1c2030', (el, x) => el.style.setProperty('--mb', x));
    set('m-gnd', 'mg', v.mini.gx, (el, x) => { el.style.backgroundPositionX = `${x}px`; });
    text('m-caps', 'mcaps', fmt(v.caps));
    setCapIcon(v.ballIcon);
  }

  function cardBody(v) {
    if (v.card === 'ovo') {
      const E = v.egg;
      if (!E) {
        return `<div style="display:flex;flex-direction:column;gap:7px">
          <div class="row"><span class="k9 ss">OVO</span><span class="v9 ss">${v.eggs}/${v.eggsMax}</span></div>
          <div style="display:flex;align-items:center;gap:8px"><div class="egg-box" style="opacity:.45;filter:grayscale(1)">${A.eggIcon(3)}</div>
          <span style="font-size:11px;line-height:1.15;color:#a8b0a8">${esc(v.daycareHint)}</span></div></div>`;
      }
      return `<div style="display:flex;flex-direction:column;gap:7px">
        <div style="display:flex;align-items:center;gap:8px">
          <div class="egg-box">${A.eggIcon(3, 'id="egg-img"')}</div>
          <div style="display:flex;flex-direction:column;gap:4px">
            <span class="k9 ss">OVO${v.eggs > 1 ? ` <span style="color:#e0a040">×${v.eggs}</span>` : ''}</span>
            <span class="ss" style="font-size:8px;color:#a8b0a8;line-height:1">FALTAM</span>
            <span class="ss sh" style="font-size:14px;color:#f2ecd8;line-height:1">${fmt(E.left)}</span>
            <span class="ss" style="font-size:8px;color:#a8b0a8;line-height:1">PASSOS</span>
          </div>
        </div>
        <div class="eggbar" role="img" aria-label="Ovo ${E.pct}% chocado"><i style="width:${E.pct}%"></i></div></div>`;
    }
    if (v.card === 'hoje') {
      const T = v.today;
      return `<div style="display:flex;flex-direction:column;gap:6px">
        <div class="row"><span class="k9 ss">HOJE</span><span class="ss" style="font-size:9px;color:#e0a040;line-height:1">${esc(T.active)} ATIVO</span></div>
        <dl class="today ss"><dt>CAPTURAS</dt><dd>${fmt(T.caught)}</dd><dt>EXP</dt><dd>+${fmt(T.xp)}</dd><dt>ITENS</dt><dd>${fmt(T.items)}</dd></dl></div>`;
    }
    const Ar = v.area;
    if (Ar.gym) { // lugar com ginásio: o desafio no lugar do resto
      return `<div style="display:flex;flex-direction:column;gap:5px">
      <div class="row"><span class="k9 ss" style="overflow:hidden;text-overflow:ellipsis">${esc(Ar.gym.title || 'GINÁSIO')} · ${esc(Ar.zone)}</span>${Ar.weather ? wxIcon(Ar.weather) : ''}</div>
      ${gymRow(Ar.gym)}</div>`;
    }
    if (Ar.city) { // cidade: sem selvagens
      return `<div style="display:flex;flex-direction:column;gap:7px">
      <div class="row"><span class="k9 ss">${Ar.quiet ? 'SEM SELVAGENS' : 'CIDADE'}</span></div>
      <span style="font-size:12px;color:#a8b0a8;line-height:1.2">${Ar.quiet && Ar.note ? esc(Ar.note) : 'A equipe passeia e descansa. Viaje pelo MAPA pra lutar.'}</span>
      <div class="row"><span class="ss" style="font-size:9px;color:#ead9b0;line-height:1;white-space:nowrap;overflow:hidden">${esc(Ar.zone)}</span>${wxChip(Ar.weather)}</div></div>`;
    }
    return `<div style="display:flex;flex-direction:column;gap:7px">
      <div class="row"><span class="k9 ss">NA ÁREA</span><span class="v9 ss"><span class="dot"></span>NV ${Ar.range}</span></div>
      <div class="mons">${Ar.mons.map((m, i) => `<span class="mon${m.state === 'unk' ? ' unk' : ''}" title="${m.state === 'unk' ? '???' : esc(m.name)}"><canvas class="px" data-mon="${i}" width="24" height="24" style="margin:0 -2px"></canvas>${m.state === 'caught' ? '<span class="got"></span>' : ''}</span>`).join('')}</div>
      <div class="row"><span class="ss" style="font-size:10px;color:#ead9b0;line-height:1">DEX ${Ar.caught}/${Ar.total}</span><span class="ss" style="font-size:9px;color:#a8b0a8;line-height:1;white-space:nowrap;overflow:hidden">${esc(Ar.zone)}</span></div>
      ${Ar.weather ? `<div class="row">${wxChip(Ar.weather)}</div>` : ''}</div>`;
  }

  // Ícone do clima (pixel art 8×8 em SVG) e o nome, pro card
  const WX = {
    chuva: { name: 'CHUVA', color: '#8ab8f0', px: [[2,1,4,1,'#c8ccd4'],[1,2,6,2,'#c8ccd4'],[1,5,1,2,'#6aa0f0'],[4,5,1,2,'#6aa0f0'],[6,6,1,2,'#6aa0f0'],[3,7,1,1,'#6aa0f0']] },
    sol: { name: 'SOL', color: '#f8c050', px: [[2,2,4,4,'#f8c050'],[3,0,2,1,'#f8d878'],[3,7,2,1,'#f8d878'],[0,3,1,2,'#f8d878'],[7,3,1,2,'#f8d878'],[1,1,1,1,'#f8d878'],[6,1,1,1,'#f8d878'],[1,6,1,1,'#f8d878'],[6,6,1,1,'#f8d878']] },
    areia: { name: 'AREIA', color: '#d8b070', px: [[0,1,5,1,'#e8c890'],[2,3,6,1,'#d8b070'],[0,5,4,1,'#e8c890'],[3,7,5,1,'#b89050'],[6,1,1,1,'#b89050']] },
    granizo: { name: 'GRANIZO', color: '#d8ecff', px: [[2,0,4,1,'#c8ccd4'],[1,1,6,2,'#c8ccd4'],[1,4,1,1,'#e8f6ff'],[4,4,1,1,'#e8f6ff'],[6,5,1,1,'#e8f6ff'],[2,6,1,1,'#e8f6ff'],[5,7,1,1,'#e8f6ff']] },
  };
  function wxIcon(k, size = 10) {
    const w = WX[k];
    if (!w) return '';
    return `<svg width="${size}" height="${size}" viewBox="0 0 8 8" shape-rendering="crispEdges" style="flex-shrink:0">${w.px.map(([x, y, ww, hh, c]) => `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="${c}"/>`).join('')}</svg>`;
  }
  /** Chip do clima: ícone + nome (some sem clima). */
  const wxChip = (k) => (WX[k] ? `<span class="ss" title="Clima: ${WX[k].name.toLowerCase()}" style="display:inline-flex;align-items:center;gap:3px;font-size:9px;line-height:1;color:${WX[k].color};white-space:nowrap">${wxIcon(k)}${WX[k].name}</span>` : '');

  /** Ginásio no card: líder, insígnia e o botão de desafiar (ou "vencido", se não tem revanche). */
  function gymRow(G) {
    const label = G.has ? 'REVANCHE' : 'DESAFIAR';
    const btn = G.can
      ? `<div class="yn yes ss gymbtn${G.busy ? ' off' : ''}" data-hit="${G.busy ? 'none' : `gym:${esc(G.id)}`}" title="${esc(G.busy ? 'Espere a equipe terminar o que está fazendo' : `${label} ${G.leader}`)}">${label}</div>`
      : G.need ? `<span class="ss" style="font-size:9px;color:#a8b0a8;line-height:1">🔒 ${G.need} INSÍGNIAS</span>`
      : '<span class="ss" style="font-size:9px;color:#e0a040;line-height:1">✓ VENCIDO</span>';
    return `<span style="display:flex;flex-direction:column;gap:4px;min-width:0">
        <span class="ss" style="font-size:10px;color:#f2ecd8;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(G.leader)}</span>
        <span style="font-size:11px;color:${G.has ? '#e0a040' : '#a8b0a8'};line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${G.has ? '★ ' : ''}${esc(G.badge)}</span></span>${btn}`;
  }

  function card(v) {
    const key = v.card === 'ovo' ? `ovo:${v.egg ? `${v.egg.left}:${v.egg.pct}` : v.daycareHint}:${v.eggs}`
      : v.card === 'hoje' ? `hoje:${JSON.stringify(v.today)}`
      : `bichos:${JSON.stringify(v.area)}:${A.version}`;
    set('card-body', 'area', key, (el) => {
      el.innerHTML = cardBody(v);
      el.querySelectorAll('canvas[data-mon]').forEach((c) => {
        const m = v.area.mons[c.dataset.mon];
        if (m.state !== 'unk' || m.seen) drawSprite(c, m.species, false, 24, 24, { dark: m.state === 'unk' });
      });
    });
    const egg = els['card-body'].querySelector('#egg-img');
    if (egg) egg.style.transform = `translateX(${v.eggDx}px)`;
    text('c-caps', 'ccaps', fmt(v.caps));
    setCapIcon(v.ballIcon);
    // seletor de cápsula (abre em cima do card)
    show('balls', 'ballss', v.balls);
    if (v.balls) {
      set('balls', 'balls', JSON.stringify(v.balls.map((b) => [b.id, b.qty, b.on, b.icon.length])), (el) => {
        el.innerHTML = `<div class="k9 ss" style="padding:0 2px 4px">CÁPSULA PRINCIPAL</div>` + v.balls.map((b) => `<div class="ballrow${b.on ? ' on' : ''}" data-hit="ball:${b.id}" title="${esc(b.hint)}">
          <img class="px" src="${b.icon}" width="16" height="16" style="object-fit:contain" alt=""><span class="nm">${esc(b.name)}</span><span class="qt ss">${fmt(b.qty)}</span></div>`).join('');
      });
    }
    set('t-battle', 'tbattle', v.turn, (el, on) => {
      el.innerHTML = `${ICON.sword}<span>${on ? 'TURNO' : 'AUTO'}</span>`;
      el.className = `tool lmode ss ${on ? 'm-turn' : 'm-auto'}`; // não usar .auto: é a classe do AUTO da captura
      el.title = on ? 'Luta por turnos (clique pra luta automática)' : 'Luta automática (clique pra luta por turnos)';
    });
    set('c-auto', 'cauto', v.auto, (el, on) => { el.textContent = on ? 'AUTO ON' : 'AUTO OFF'; el.className = `auto ss ${on ? 'on' : 'off'}`; });
    set('cm-auto', 'cmauto', v.auto, (el, on) => { el.style.background = on ? '#6f9a4a' : '#262c32'; el.title = on ? 'AUTO ON' : 'AUTO OFF'; });
    text('cm-caps', 'cmcaps', fmt(v.caps));
    set('cm-ico', 'cmico', v.card, (el, c) => { el.innerHTML = c === 'ovo' ? A.eggIcon(2) : c === 'hoje' ? ICON.clock : ICON.dex; });
    text('cm-txt', 'cmtxt', v.card === 'ovo' ? (v.egg ? `${v.egg.pct}%` : '—') : v.card === 'hoje' ? `${v.today.caught}x` : `${v.area.caught}/${v.area.total}`);
  }

  /** Balões (um por "dono"): cria/remove conforme a lista e prende dentro do campo. */
  function bubbles(list, fieldW) {
    const host = els.bubbles;
    const seen = new Set();
    for (const b of list) {
      seen.add(b.id);
      let el = host.querySelector(`[data-id="${b.id}"]`);
      if (!el) {
        el = document.createElement('div');
        el.className = 'bubble ss';
        el.dataset.id = b.id;
        el.innerHTML = '<span class="t"></span><span class="tail"></span>';
        host.appendChild(el);
      }
      if (el.dataset.text !== b.text) { el.dataset.text = b.text; el.firstChild.textContent = b.text; el.dataset.w = ''; }
      el.style.setProperty('--acc', b.accent);
      el.style.setProperty('--col', b.color);
      const w = Number(el.dataset.w) || (el.dataset.w = el.offsetWidth) || 40;
      const left = Math.round(Math.max(2, Math.min(fieldW - w - 2, b.x - w / 2)));
      el.style.left = `${left}px`;
      el.style.top = `${Math.round(b.y)}px`;
      el.lastChild.style.left = `${Math.round(Math.max(4, Math.min(w - 14, b.x - left - 5)))}px`;
    }
    for (const el of [...host.children]) if (!seen.has(el.dataset.id)) el.remove();
  }

  /**
   * Etiqueta de um bicho (selvagem ou líder): nome, NV, status, HP (e EXP do líder) e os selos de
   * tipo de um lado. T = { x, y, name, lv, st, hp: { r, base, hi }, xp, types, chips: 'left'|'right' }.
   */
  function tagBox(id, T) {
    show(id, `${id}s`, T);
    if (!T) return;
    const el = els[id];
    set(id, `${id}pos`, `${T.x},${T.y}`, () => { el.style.left = `${T.x}px`; el.style.top = `${T.y}px`; });
    set(id, `${id}side`, T.chips, (e, side) => e.classList.toggle('chips-left', side === 'left'));
    const key = `${T.name}|${T.st ? T.st.short : ''}|${T.xp != null}|${T.up ? 1 : 0}|${T.types.map((t) => t.label).join('/')}`;
    set(id, `${id}html`, key, (e) => {
      e.innerHTML = `<div class="main"><div class="row ss"><span class="nm">${esc(T.name)}</span>${T.up ? '<span class="up" title="Pode evoluir">▲</span>' : ''}<span class="lv"></span>${T.st ? `<span class="stc" style="background:${T.st.color}">${esc(T.st.short)}</span>` : ''}</div>
        <div class="pbar hp"><i></i></div>${T.xp != null ? '<div class="pbar xp"><i></i></div>' : ''}</div>
        <div class="types ss">${T.types.map((t) => `<span class="tchip" style="--b:${t.base};--l:${t.light};--d:${t.dark}">${esc(t.label)}</span>`).join('')}</div>`;
      last[`${id}lv`] = last[`${id}hp`] = last[`${id}xp`] = null;
    });
    set(id, `${id}lv`, T.lv, (e, lv) => { e.querySelector('.lv').textContent = `NV${lv}`; });
    set(id, `${id}hp`, `${Math.round(T.hp.r * 100)}:${T.hp.base}`, () => {
      const i = el.querySelector('.hp > i');
      i.style.width = `${(T.hp.r * 100).toFixed(1)}%`;
      i.style.setProperty('--b', T.hp.base); i.style.setProperty('--l', T.hp.hi);
    });
    if (T.xp != null) set(id, `${id}xp`, Math.round(T.xp * 100), (e, x) => { el.querySelector('.xp > i').style.width = `${x}%`; });
  }

  /**
   * view = { width, height, starter, collapsed, cardClosed, card, fieldW, lead, tag, bubbles, prompt,
   *          toast, area, egg, eggs, eggsMax, daycareHint, today, caps, auto, mini, hot }
   */
  function update(v) {
    if (!ui) return;
    const k = v.height / 200;
    set('ui', 'zoom', k, (el, x) => { el.style.zoom = x; });
    const dw = Math.round(v.width / k);
    set('ui', 'w', dw, (el, x) => { el.style.width = `${x}px`; el.style.height = '200px'; });

    const mode = v.starter ? 'starter' : v.collapsed ? 'mini' : 'full';
    set('ui', 'mode', mode, (el, m) => {
      els.full.classList.toggle('hide', m !== 'full');
      els.mini.classList.toggle('hide', m !== 'mini');
      els.starter.classList.toggle('hide', m !== 'starter');
    });
    set('mini', 'mx', Math.round((dw - 300) / 2), (el, x) => { el.style.left = `${x}px`; });
    if (mode === 'starter') return;

    if (mode === 'mini') { mini(v); hot(v.hot); return; }

    set('field', 'fw', v.fieldW, (el, x) => { el.style.width = `${x}px`; });
    set('field', 'fl', v.fieldX0 || 0, (el, x) => { el.style.left = `${x}px`; });
    set('ui', 'mir', !!v.mirror, (el, x) => el.classList.toggle('mirror', x));
    show('card', 'cardo', !v.cardClosed);
    show('card-mini', 'cardc', v.cardClosed);
    card(v);

    tagBox('tag', v.tag);   // selvagem (só na luta)
    tagBox('ltag', v.ltag); // líder (sempre)
    bubbles(v.bubbles, v.fieldW);

    show('prompt', 'ps', v.prompt);
    if (v.prompt) {
      const P = v.prompt;
      text('p-q', 'pq', P.q);
      set('p-ball', 'pball', P.ball || '', (el, url) => { el.src = url; el.classList.toggle('hide', !url); });
      text('p-who', 'pwho', P.who);
      const pw = els.prompt.offsetWidth || 156;
      const left = Math.round(Math.max(2, Math.min(v.fieldW - pw - 2, P.x - 96)));
      set('prompt', 'ppos', `${left},${P.y}`, (el) => { el.style.left = `${left}px`; el.style.top = `${P.y}px`; });
      set('p-tail', 'ptail', `${P.x - left - 5}:${pw}`, (el) => { el.style.left = `${Math.max(6, Math.min(pw - 16, P.x - left - 5))}px`; });
      set('p-tm', 'ptm', Math.round(P.frac * 100), (el, x) => { el.style.width = `${x}%`; });
    }

    battleMenu(v.menu, v.fieldW);

    show('toast', 'tos', v.toast && !v.prompt && !v.menu);
    if (v.toast) {
      const T = v.toast;
      text('ts-t', 'tst', T.text);
      text('ts-s', 'tss', T.sub || '');
      show('ts-s', 'tsss', T.sub);
      set('toast', 'tsk', T.kind, (el, kd) => el.style.setProperty('--acc', kd === 'success' ? '#e0a040' : kd === 'alert' ? '#c0402e' : '#6a6f66'));
      set('toast', 'tsmax', v.fieldW, (el, x) => { el.style.maxWidth = `${Math.min(360, x - 8)}px`; });
      const el = els.toast;
      const w = el.offsetWidth;
      set('toast', 'tspos', `${w}:${v.fieldW}:${T.x}`, () => { el.style.left = `${Math.round(Math.max(4, Math.min(v.fieldW - w - 4, T.x - w / 2)))}px`; el.style.top = '6px'; });
    }
    hot(v.hot);
  }

  /**
   * Menu da luta por turnos (Turno H): painel GOLPES num lado do campo e as ações em botões embaixo, ao lado.
   * M = { side: 'left'|'right', actsAt: 'bottom'|'top', title, turn, rows: [{ hit, n, name, color, off, sel, bar?, sub?, right, rightColor }],
   *       info: { title, chip, eff, effColor } | null, empty?, acts: [{ hit, icon, label, off }], tip: { title, stats, desc? } | null, ballIcon }
   */
  function battleMenu(M, fieldW) {
    show('bmenu', 'bms', M);
    show('bacts', 'bas', M);
    show('btip', 'bts', M && M.tip);
    if (!M) return;
    const el = els.bmenu, ac = els.bacts;
    set('bmenu', 'bmhtml', JSON.stringify([M.title, M.turn, M.rows.map((r) => [r.hit, r.n, r.icon ? r.icon.length : 0, r.name, r.off, r.bar, r.sub, r.right, r.rightColor, r.color]), M.empty, M.rows.some((r) => r.info)]), () => {
      const row = (r) => `<div class="brow${r.off ? ' off' : ''}" data-hit="${r.off ? 'none' : esc(r.hit)}" style="--c:${r.color}" aria-label="${esc(`${r.n}, ${r.name}, ${r.right}`)}">
          <span class="l1"><span class="n ss">${r.n}</span>${r.icon ? `<img class="px ico" src="${r.icon}" width="10" height="10" alt="">` : ''}<span class="nm">${esc(r.name)}</span><span class="rt ss" style="color:${r.rightColor}">${esc(r.right)}</span></span>
          ${r.bar ? `<span class="pp"><i style="width:${r.bar.pct}%;background:${r.bar.fill}"></i></span>` : `<span class="sb ss">${esc(r.sub || '')}</span>`}
        </div>`;
      el.innerHTML = `<div class="hd"><span class="tt ss">${esc(M.title)}</span><span class="tn ss">${esc(M.turn || '')}</span></div>
        <div class="rows">${M.rows.map(row).join('')}${M.empty ? `<span class="empty">${esc(M.empty)}</span>` : ''}</div>
        ${M.rows.some((r) => r.info) ? '<div class="info"><div class="ih"><span class="it ss"></span><span class="tchip flat"></span></div><span class="ie ss"></span></div>' : ''}`;
      last.bmsel = last.bminfo = last.bmpos = null;
      last.hot = undefined; // as linhas foram refeitas
    });
    set('bmenu', 'bmsel', M.rows.map((r) => (r.sel ? 1 : 0)).join(''), () => {
      el.querySelectorAll('.brow').forEach((b, i) => b.classList.toggle('sel', !!(M.rows[i] && M.rows[i].sel)));
    });
    if (M.info) {
      const I = M.info;
      set('bmenu', 'bminfo', `${I.title}|${I.chip ? I.chip.label : ''}|${I.eff}|${I.effColor}`, () => {
        el.querySelector('.it').textContent = I.title;
        const ch = el.querySelector('.info .tchip');
        ch.classList.toggle('hide', !I.chip);
        if (I.chip) { ch.textContent = I.chip.label; ch.style.background = I.chip.base; }
        const ie = el.querySelector('.ie');
        ie.textContent = I.eff; ie.style.color = I.effColor;
      });
    }
    // ações: botões com ícone e nome
    const iconHtml = (b) => (b.icon === 'ball' ? `<img class="px" src="${M.ballIcon}" width="18" height="18" style="object-fit:contain" alt="">` : ICON[b.icon === 'bag' ? 'bag2' : b.icon] || '');
    set('bacts', 'bahtml', JSON.stringify([M.acts.map((a) => [a.hit, a.label, a.off]), M.ballIcon.length]), () => {
      ac.innerHTML = M.acts.map((b) => `<div class="btool${b.off ? ' off' : ''}" data-hit="${b.off ? 'none' : esc(b.hit)}" aria-label="${esc(b.label)}"><span class="ic">${iconHtml(b)}</span><span class="lb ss">${esc(b.label)}</span></div>`).join('');
      last.bapos = null;
      last.hot = undefined;
    });
    // posições: painel colado no lado aberto; ações ao lado dele, embaixo (ou em cima, se o selvagem estiver perto)
    const pw = el.offsetWidth || 192, aw = ac.offsetWidth || 204, ah = ac.offsetHeight || 42;
    const px = M.side === 'left' ? 14 : fieldW - pw - 14;
    const ax = M.side === 'left' ? px + pw + 10 : px - aw - 10;
    const ay = M.actsAt === 'bottom' ? 200 - 12 - ah : 14;
    set('bmenu', 'bmpos', `${px}:${pw}`, () => { el.style.left = `${px}px`; el.style.top = '14px'; });
    set('bacts', 'bapos', `${ax}:${ay}`, () => { ac.style.left = `${ax}px`; ac.style.top = `${ay}px`; });
    const T = M.tip;
    if (!T) return;
    const tip = els.btip;
    set('btip', 'btc', `${T.title}|${T.stats}|${T.desc || ''}|${M.side}`, () => {
      tip.querySelector('.ti').textContent = T.title;
      tip.querySelector('.st').textContent = T.stats || '';
      const ds = tip.querySelector('.ds');
      ds.textContent = T.desc || ''; ds.classList.toggle('hide', !T.desc);
      tip.classList.toggle('right', M.side === 'left'); // alinhado pela borda de fora dos botões
      last.btpos = null;
    });
    const tw = tip.offsetWidth || 186, th = tip.offsetHeight || 50;
    const tx = M.side === 'left' ? ax + aw - tw : ax;
    const ty = M.actsAt === 'bottom' ? ay - th - 6 : ay + ah + 6;
    set('btip', 'btpos', `${tx}:${ty}`, () => { tip.style.left = `${Math.max(4, tx)}px`; tip.style.top = `${ty}px`; });
  }

  function hot(h) {
    if (last.hot === h) return;
    if (last.hotEl) last.hotEl.classList.remove('hot');
    last.hot = h;
    last.hotEl = h ? ui.querySelector(`[data-hit="${h}"]`) : null;
    if (last.hotEl) last.hotEl.classList.add('hot');
  }

  /** Alvo de clique (data-hit) num ponto, ou null. */
  function hit(x, y) {
    const el = document.elementFromPoint(x, y);
    const h = el && el.closest && el.closest('[data-hit]');
    return h && ui.contains(h) && h.offsetParent !== null ? h.dataset.hit : null;
  }

  root.StripUI = { init, update, hit, icons, esc };
})(typeof window !== 'undefined' ? window : globalThis);
