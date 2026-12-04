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
  const EGG = '../assets/b/ovo.png';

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
            <div style="display:flex;align-items:baseline;gap:6px"><span class="q" id="p-q"></span><span class="who ss" id="p-who"></span></div>
            <div style="display:flex;gap:6px"><div class="yn yes ss" data-hit="askYes">SIM</div><div class="yn no ss" data-hit="askNo">NÃO</div></div>
            <div class="tm"><i id="p-tm"></i></div>
            <span class="tail" id="p-tail"></span>
          </div>
        </div>
        <div id="btip" class="hide" role="tooltip"><div class="hd"><span class="ti ss"></span><span class="tchip flat"></span></div><span class="st ss"></span><span class="ef ss"></span><span class="ds"></span><span class="tail"></span></div>
        <section id="bmenu" class="hide" aria-label="Sua vez na luta"></section>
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
          <div style="display:flex;align-items:center;gap:8px"><div class="egg-box" style="opacity:.45"><img class="px" src="${EGG}" width="48" height="56" alt="" style="filter:grayscale(1)"></div>
          <span style="font-size:11px;line-height:1.15;color:#a8b0a8">${esc(v.daycareHint)}</span></div></div>`;
      }
      return `<div style="display:flex;flex-direction:column;gap:7px">
        <div style="display:flex;align-items:center;gap:8px">
          <div class="egg-box"><img class="px" id="egg-img" src="${EGG}" width="48" height="56" alt="Ovo chocando"></div>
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
    if (Ar.city) { // cidade: sem selvagens
      return `<div style="display:flex;flex-direction:column;gap:7px">
      <div class="row"><span class="k9 ss">CIDADE</span></div>
      <span style="font-size:12px;color:#a8b0a8;line-height:1.2">A equipe passeia e descansa. Viaje pelo MAPA pra lutar.</span>
      <div class="row"><span class="ss" style="font-size:9px;color:#ead9b0;line-height:1;white-space:nowrap;overflow:hidden">${esc(Ar.zone)}</span></div></div>`;
    }
    return `<div style="display:flex;flex-direction:column;gap:7px">
      <div class="row"><span class="k9 ss">NA ÁREA</span><span class="v9 ss"><span class="dot"></span>NV ${Ar.range}</span></div>
      <div class="mons">${Ar.mons.map((m, i) => `<span class="mon${m.state === 'unk' ? ' unk' : ''}" title="${m.state === 'unk' ? '???' : esc(m.name)}"><canvas class="px" data-mon="${i}" width="24" height="24" style="margin:0 -2px"></canvas>${m.state === 'caught' ? '<span class="got"></span>' : ''}</span>`).join('')}</div>
      <div class="row"><span class="ss" style="font-size:10px;color:#ead9b0;line-height:1">DEX ${Ar.caught}/${Ar.total}</span><span class="ss" style="font-size:9px;color:#a8b0a8;line-height:1;white-space:nowrap;overflow:hidden">${esc(Ar.zone)}</span></div></div>`;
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
      el.className = `tool lmode ss ${on ? 'turn' : 'auto'}`;
      el.title = on ? 'Luta por turnos (clique pra luta automática)' : 'Luta automática (clique pra luta por turnos)';
    });
    set('c-auto', 'cauto', v.auto, (el, on) => { el.textContent = on ? 'AUTO ON' : 'AUTO OFF'; el.className = `auto ss ${on ? 'on' : 'off'}`; });
    set('cm-auto', 'cmauto', v.auto, (el, on) => { el.style.background = on ? '#6f9a4a' : '#262c32'; el.title = on ? 'AUTO ON' : 'AUTO OFF'; });
    text('cm-caps', 'cmcaps', fmt(v.caps));
    set('cm-ico', 'cmico', v.card, (el, c) => { el.innerHTML = c === 'ovo' ? `<img class="px" src="${EGG}" width="24" height="28" alt="">` : c === 'hoje' ? ICON.clock : ICON.dex; });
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
      text('p-who', 'pwho', P.who);
      const pw = els.prompt.offsetWidth || 156;
      const left = Math.round(Math.max(2, Math.min(v.fieldW - pw - 2, P.x - 96)));
      set('prompt', 'ppos', `${left},${P.y}`, (el) => { el.style.left = `${left}px`; el.style.top = `${P.y}px`; });
      set('p-tail', 'ptail', `${P.x - left - 5}:${pw}`, (el) => { el.style.left = `${Math.max(6, Math.min(pw - 16, P.x - left - 5))}px`; });
      set('p-tm', 'ptm', Math.round(P.frac * 100), (el, x) => { el.style.width = `${x}%`; });
    }

    battleMenu(v.menu, v.fieldW, !!v.mirror);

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
   * Menu da luta por turnos (Turno B: barra única com dica flutuante).
   * M = { x, y, kind, label: [linha1, linha2], buttons: [{ hit, n, name, color, off, sel, bar?: { pct, fill }, sub?, right, rightColor }],
   *       icons: [{ hit, icon, label, off }], tip: { title, chip?, stats?, eff, effColor, desc? }, tipHit, ballIcon, empty? }
   */
  function battleMenu(M, fieldW, mirror) {
    show('bmenu', 'bms', M);
    show('btip', 'bts', M && M.tip);
    if (!M) return;
    const el = els.bmenu;
    const iconHtml = (b) => (b.icon === 'ball' ? `<img class="px" src="${M.ballIcon}" width="14" height="14" style="object-fit:contain" alt="">` : ICON[b.icon === 'bag' ? 'bag2' : b.icon] || '');
    set('bmenu', 'bmhtml', JSON.stringify([M.kind, M.label, M.buttons.map((b) => [b.hit, b.name, b.off, b.bar, b.sub, b.right, b.rightColor, b.color]), M.icons.map((i) => [i.hit, i.off]), M.empty, M.ballIcon.length]), () => {
      const btn = (b) => `<div class="bbtn${b.off ? ' off' : ''}${b.sel ? ' sel' : ''}" data-hit="${b.off ? 'none' : esc(b.hit)}" style="--c:${b.color}" aria-label="${esc(`${b.n}, ${b.name}, ${b.right}`)}">
          <span class="l1"><span class="n ss">${b.n}</span><span class="nm">${esc(b.name)}</span></span>
          <span class="l2">${b.bar ? `<span class="pp"><i style="width:${b.bar.pct}%;background:${b.bar.fill}"></i></span>` : `<span class="sb ss">${esc(b.sub || '')}</span>`}<span class="rt ss" style="color:${b.rightColor}">${esc(b.right)}</span></span>
        </div>`;
      el.className = `k-${M.kind}`;
      el.innerHTML = `<span class="lb ss">${esc(M.label[0])}${M.label[1] ? `<br>${esc(M.label[1])}` : ''}</span>
        ${M.buttons.map(btn).join('')}${M.empty ? `<span class="empty">${esc(M.empty)}</span>` : ''}
        <span class="sep" aria-hidden="true"></span>
        ${M.icons.map((b) => `<div class="bico${b.off ? ' off' : ''}" data-hit="${b.off ? 'none' : esc(b.hit)}" aria-label="${esc(b.label)}">${iconHtml(b)}</div>`).join('')}`;
      last.bmpos = last.btpos = last.bmsel = null;
      last.hot = undefined; // o botão sob o mouse foi refeito
    });
    // escolhido (borda dourada) sem refazer o HTML
    set('bmenu', 'bmsel', M.buttons.map((b) => (b.sel ? 1 : 0)).join(''), () => {
      el.querySelectorAll('.bbtn').forEach((b, i) => b.classList.toggle('sel', !!(M.buttons[i] && M.buttons[i].sel)));
    });
    set('bmenu', 'bmmax', fieldW, (e, w) => { e.style.maxWidth = `${w - 8}px`; e.classList.toggle('narrow', w < 600); });
    const w = el.offsetWidth || 640;
    const bx = Math.round(Math.max(4, Math.min(fieldW - w - 4, M.x - w / 2)));
    set('bmenu', 'bmpos', `${w}:${fieldW}:${bx}:${M.y}`, () => { el.style.left = `${bx}px`; el.style.top = `${M.y}px`; });

    // dica flutuante em cima do botão apontado (a ponta aponta pro meio dele)
    const T = M.tip;
    if (!T) return;
    const tip = els.btip;
    set('btip', 'btc', `${M.tipIcon ? 1 : 0}|${T.title}|${T.chip ? T.chip.label : ''}|${T.stats || ''}|${T.eff}|${T.effColor}|${T.desc || ''}`, () => {
      tip.querySelector('.ti').textContent = T.title;
      const ch = tip.querySelector('.tchip');
      ch.classList.toggle('hide', !T.chip);
      if (T.chip) { ch.textContent = T.chip.label; ch.style.background = T.chip.base; }
      const st = tip.querySelector('.st');
      st.textContent = T.stats || ''; st.classList.toggle('hide', !T.stats);
      const ef = tip.querySelector('.ef');
      ef.textContent = T.eff; ef.style.color = T.effColor;
      const ds = tip.querySelector('.ds');
      ds.textContent = T.desc || ''; ds.classList.toggle('hide', !T.desc);
      tip.style.setProperty('--acc', T.chip ? T.chip.base : T.effColor);
      tip.classList.toggle('act', !!M.tipIcon);
      last.btpos = null;
    });
    const anchor = el.querySelector(`[data-hit="${CSS.escape(M.tipHit)}"]`);
    if (!anchor) return;
    const cx = bx + 2 + anchor.offsetLeft + anchor.offsetWidth / 2; // meio do botão, em px do campo
    const tw = tip.offsetWidth || 210, th = tip.offsetHeight || 46;
    // os botões de cima (luta, recolher, painéis, mochila) passam do card pra dentro do campo: a dica desvia
    const tools = (els.tools.offsetWidth || 180) + 4 - (els.card.offsetWidth || els['card-mini'].offsetWidth || 0) + 8;
    const lo = mirror ? Math.max(4, tools) : 4, hi = fieldW - tw - (mirror ? 4 : Math.max(4, tools));
    const tx = Math.round(Math.max(lo, Math.min(hi, cx - 48)));
    const ty = Math.max(0, M.y - th - 5); // a janela acaba em y=0: nunca passa disso
    set('btip', 'btpos', `${tx}:${ty}:${cx}:${tw}`, () => {
      tip.style.left = `${tx}px`; tip.style.top = `${ty}px`;
      tip.querySelector('.tail').style.left = `${Math.round(Math.max(6, Math.min(tw - 16, cx - tx - 5)))}px`;
    });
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
