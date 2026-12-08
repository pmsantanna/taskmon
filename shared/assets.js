// Camada de sprites/tiles customizados. Usa PNGs da pasta de sprites quando existem e cai
// pra pixel art de sprites.js quando não. Usado pela faixa (canvas) e pelo painel (CSS).
//
// Estrutura (veja assets/sprites/LEIA-ME.txt):
//   creatures/<especie>.png        folha horizontal de quadros (ex.: 4 quadros 32×32 = 128×32)
//   creatures/<especie>_shiny.png  versão brilhante (opcional; sem ela, gira a matiz)
//   creatures/0001.png             também vale o número da Dex (0001, 001 ou 1; _shiny igual)
//   items/<item>.png               capsula, super
//   tiles/<zona>_ground.png        chão que repete sem fim (ou default_ground.png)
//   tiles/<zona>_bg.png            fundo com parallax (ou default_bg.png)
//   horizonte/<nome>.png           atlas de elementos do horizonte (árvores, pedras...), recortes no sprites.json
//   ui/card.png, ui/button.png     molduras 9-slice do painel
//   ui/background.png              textura que repete no fundo do painel
//   ui/coin.png, ui/capsule.png    ícones
//   fx/<tipo>.png                  efeito do golpe na luta (quadros 32×32 na horizontal ou vertical)
//   sprites.json                   ajustes opcionais por arquivo (frames, fps, scale, slice...)

(function (root) {
  'use strict';
  const SP = root.Sprites;

  let files = {};   // 'creatures/pavio.png' -> HTMLImageElement
  let itemIndex = {}; // nome do item normalizado -> 'items/<arquivo>.png' (sun-stone.png = sun_stone)
  let config = {};  // 'creatures/pavio.png' -> { frames, fps, ... }
  let version = 0;
  const listeners = [];
  const cache = new Map();

  const cfgOf = (key) => config[key] || {};

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  // Imagens carregadas só quando alguém usa (no Electron vêm por tmsprite://, com o tamanho já
  // lido do cabeçalho do PNG). Antes, cada janela recebia ~1250 PNGs em base64 e decodificava
  // todos ao abrir, o que travava a máquina. Agora o pedido só sai ao tocar em width/height/src.
  const setSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src').set;
  const realComplete = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'complete').get;
  let changeTimer = null;
  function changed() {
    if (changeTimer) return;
    changeTimer = setTimeout(() => { changeTimer = null; cache.clear(); version++; listeners.forEach((cb) => cb()); }, 60);
  }
  function lazyImage(url, w, h) {
    const img = new Image();
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      img.crossOrigin = 'anonymous'; // o canvas não fica "sujo" (gira matiz, toDataURL)
      img.onload = changed;
      setSrc.call(img, url);
    };
    Object.defineProperties(img, {
      width: { get() { start(); return img.naturalWidth || w; } },
      height: { get() { start(); return img.naturalHeight || h; } },
      complete: { get() { start(); return realComplete.call(img); } },
      src: { get() { start(); return url; } },
    });
    return img;
  }

  /** Carrega (ou recarrega) a lista de imagens. As do Electron chegam sob demanda. */
  async function load() {
    const bridge = root.bridge;
    let res = { files: {}, config: {} };
    try { if (bridge && bridge.loadAssets) res = (await bridge.loadAssets()) || res; } catch (e) { console.warn(e); }
    const entries = await Promise.all(
      Object.entries(res.files || {}).map(async ([k, src]) => [k.toLowerCase(),
        src && typeof src === 'object' ? lazyImage(src.url, src.w, src.h) : await loadImage(src)]),
    );
    files = {};
    for (const [k, img] of entries) if (img) files[k] = img;
    itemIndex = {};
    for (const k of Object.keys(files)) {
      const m = k.match(/^items\/(.+)\.png$/);
      if (m && !itemIndex[normItem(m[1])]) itemIndex[normItem(m[1])] = k;
    }
    config = {};
    for (const [k, v] of Object.entries(res.config || {})) config[k.toLowerCase()] = v;
    cache.clear();
    version++;
    listeners.forEach((cb) => cb());
  }

  function onChange(cb) { listeners.push(cb); }

  if (root.bridge && root.bridge.onAssetsChanged) root.bridge.onAssetsChanged(() => load());

  // ---------- Folhas de sprite ----------
  function makeSheet(img, key, defaults = {}) {
    const c = { ...defaults, ...cfgOf(key) };
    // tira vertical (um quadro embaixo do outro): "vertical": true no sprites.json, ou "auto" (só nos
    // efeitos: mais alta que larga e altura múltipla da largura)
    const vertical = c.vertical === 'auto' ? img.height > img.width && img.height % img.width === 0 : !!c.vertical;
    const [long, short] = vertical ? [img.height, img.width] : [img.width, img.height];
    const autoFrames = long > short && long % short === 0 ? long / short : 1;
    const frames = Math.max(1, c.frames || autoFrames);
    return {
      src: img, frames, fps: c.fps || 6, vertical,
      fw: vertical ? img.width : Math.floor(img.width / frames), fh: vertical ? Math.floor(img.height / frames) : img.height,
      size: c.size || 1, // multiplicador do tamanho na faixa
      // PNG de criatura: por padrão desenhado olhando pra ESQUERDA; "facing": "right" no sprites.json quando não
      facesLeft: c.facing ? c.facing === 'left' : String(key).startsWith('creatures/'),
      custom: true, key,
    };
  }

  function gridSheet(id, shiny) {
    const src = SP.getSprite(id, shiny);
    return { src, frames: 1, fps: 1, fw: SP.SIZE, fh: SP.SIZE, size: 1, custom: false, key: id };
  }

  /** Gira a matiz de uma folha inteira (brilhante quando não há arquivo _shiny). */
  function hueShift(img, deg) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.filter = `hue-rotate(${deg}deg) saturate(1.25)`;
    ctx.drawImage(img, 0, 0);
    return c;
  }

  // ---------- Temas (estilo DS) ----------
  // Cor da moldura das janelas/caixas, como a escolha de moldura dos jogos da era DS.
  // frame = escura (bordas), frame2 = média (botões), frame3 = clara (fundos), bg1/bg2 = listras do
  // fundo, paper/ink = caixa e texto, shadow = sombra do texto. dark = tema escuro.
  const PALETTES = {
    azul:     { name: 'Azul',     frame: '#2b5a9e', frame2: '#4d86d6', frame3: '#d6e6fb', bg1: '#e9f1fb', bg2: '#dce8f7', paper: '#fdfdfb', paper2: '#eef2f7', ink: '#3a3a44', inkSoft: '#767684', shadow: '#d6d6ce' },
    vermelho: { name: 'Vermelho', frame: '#a8323a', frame2: '#de5a5f', frame3: '#fbdcdb', bg1: '#fbefee', bg2: '#f5e1df', paper: '#fdfdfb', paper2: '#f7efee', ink: '#3a3a44', inkSoft: '#7a7078', shadow: '#d8d2ce' },
    verde:    { name: 'Verde',    frame: '#2c7d48', frame2: '#4bb369', frame3: '#d6f2dc', bg1: '#edf7ef', bg2: '#ddefe1', paper: '#fdfdfb', paper2: '#eef5ef', ink: '#3a3a44', inkSoft: '#6f7a72', shadow: '#d4d8ce' },
    noite:    { name: 'Noite',    frame: '#6a7cff', frame2: '#4a56b8', frame3: '#2c3154', bg1: '#1d2030', bg2: '#22263a', paper: '#2b2f45', paper2: '#343955', ink: '#eef0ff', inkSoft: '#a3a8c8', shadow: '#151826', dark: true },
  };
  let palette = PALETTES.azul;
  let paletteId = 'azul';

  function setPalette(id) {
    if (!PALETTES[id]) id = 'azul'; // saves com as paletas antigas (dmg, pocket...) caem no azul
    if (id === paletteId) return false;
    paletteId = id;
    palette = PALETTES[id];
    version++;
    listeners.forEach((cb) => cb());
    return true;
  }

  const creature = (id, shiny = false) => creatureRaw(id, shiny);
  const item = (id) => itemRaw(id);

  /**
   * Número da Dex da espécie: campo num do species.js ou a posição no arquivo (1, 2, 3...).
   * O PNG pode se chamar pelo id (bulbasaur.png) ou pelo número (0001.png, 001.png ou 1.png).
   */
  function dexNum(id) {
    const sd = root.SpeciesData && root.SpeciesData.SPECIES;
    if (sd && sd[id] && Number(sd[id].num) > 0) return Number(sd[id].num);
    const order = root.Game && root.Game.SPECIES_ORDER;
    return order ? order.indexOf(id) + 1 : 0;
  }
  /** Nome-base do PNG da criatura que existe na pasta ('creatures/bulbasaur' ou 'creatures/0001'). */
  function creatureStem(id) {
    const n = dexNum(id);
    const stems = [id, ...(n > 0 ? [String(n).padStart(4, '0'), String(n).padStart(3, '0'), String(n)] : [])];
    for (const st of stems) if (files[`creatures/${st}.png`] || files[`creatures/${st}_shiny.png`]) return `creatures/${st}`;
    return `creatures/${id}`;
  }

  function creatureRaw(id, shiny = false) {
    const ck = `c:${id}:${shiny ? 1 : 0}`;
    if (cache.has(ck)) return cache.get(ck);
    let sheet;
    const stem = creatureStem(id);
    const key = `${stem}.png`;
    // ajustes do sprites.json: vale a chave pelo id ou pelo nome do arquivo achado
    const cfg = { ...cfgOf(`creatures/${id}.png`), ...cfgOf(key) };
    const base = files[key];
    const sh = files[`${stem}_shiny.png`];
    if (shiny && sh) sheet = makeSheet(sh, `${stem}_shiny.png`, cfg);
    else if (base) {
      sheet = makeSheet(base, key, cfg);
      if (shiny) sheet = { ...sheet, src: hueShift(base, cfg.shinyHue ?? 150) };
    } else sheet = gridSheet(id, shiny);
    cache.set(ck, sheet);
    return sheet;
  }

  /** Nome de item sem diferença entre traço, espaço e sublinhado (e sem o ITEM_ do banco). */
  function normItem(s) {
    return String(s).toLowerCase().replace(/^item[_\s-]+/, '').replace(/[\s\-.']+/g, '_');
  }
  // Itens daqui com nome em português: também valem os nomes em inglês dos PNGs.
  const ITEM_FILE_ALIAS = { cabo_ligacao: ['link_cable', 'linking_cord'] };
  /** Arquivo do sprite do item: items/<id>.png ou com outro separador (sun-stone.png pro sun_stone). */
  const itemKey = (id) => (files[`items/${id}.png`] ? `items/${id}.png`
    : [id, ...(ITEM_FILE_ALIAS[id] || [])].map((n) => itemIndex[normItem(n)]).find(Boolean) || null);

  function itemRaw(id) {
    const ck = `i:${id}`;
    if (cache.has(ck)) return cache.get(ck);
    const heldDef = root.Items && root.Items.HELD[id];
    const grit = id.startsWith('esforco');
    const drawn = !!SP.SPRITES[id]; // pixel art embutida (ex.: pedras de evolução)
    const key = itemKey(id);
    const img = (key && files[key]) || (!grit && !heldDef && !drawn && id !== 'capsula' && files['items/capsula.png']);
    let sheet;
    if (img) sheet = makeSheet(img, key && files[key] ? key : 'items/capsula.png');
    else if (heldDef) {
      const base = SP.getSprite('_held');
      sheet = { ...gridSheet('_held', false), key: id, src: heldDef.hue ? hueShift(base, heldDef.hue) : base };
    } else if (grit) {
      // pixel art do montinho, com a cor girada por nível (pó → rocha)
      const tier = Number(id.slice(-1)) - 1;
      const base = SP.getSprite('_grit');
      sheet = { ...gridSheet('_grit', false), key: id, src: tier ? hueShift(base, [0, 200, 120, 300][tier]) : base };
    } else if (drawn) sheet = gridSheet(id, false);
    else sheet = gridSheet('_capsula', false);
    cache.set(ck, sheet);
    return sheet;
  }

  const frameAt = (sheet, t) => (sheet.frames > 1 ? Math.floor(t * sheet.fps) % sheet.frames : 0);

  /** Desenha um quadro encaixado (mantendo proporção) numa caixa, alinhado embaixo e no centro. */
  function drawSheet(ctx, sheet, frame, x, y, w, h, { flip = false, alpha = 1 } = {}) {
    const k = Math.min(w / sheet.fw, h / sheet.fh) * sheet.size;
    const dw = Math.round(sheet.fw * k), dh = Math.round(sheet.fh * k);
    const dx = Math.round(x + (w - dw) / 2), dy = Math.round(y + h - dh);
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.imageSmoothingEnabled = false;
    const sx = sheet.vertical ? 0 : frame * sheet.fw, sy = sheet.vertical ? frame * sheet.fh : 0;
    if (flip) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(sheet.src, sx, sy, sheet.fw, sheet.fh, 0, 0, dw, dh);
    } else {
      ctx.drawImage(sheet.src, sx, sy, sheet.fw, sheet.fh, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  // ---------- Tiles infinitos ----------
  /** layer: 'ground' | 'bg'. Procura <lugar>_<layer>.png, <bioma>_<layer>.png e depois default_<layer>.png. */
  function tile(ids, layer) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter(Boolean);
    for (const name of [...list.map((id) => `tiles/${id}_${layer}.png`), `tiles/default_${layer}.png`]) {
      if (files[name]) return { img: files[name], cfg: cfgOf(name), key: name };
    }
    return null;
  }

  /** Atlas do horizonte (horizonte/<nome>.png), com os recortes no sprites.json. Primeiro nome que existir. */
  function horizon(ids) {
    for (const id of (Array.isArray(ids) ? ids : [ids]).filter(Boolean)) {
      const name = `horizonte/${String(id).toLowerCase()}.png`;
      if (files[name]) return { img: files[name], cfg: cfgOf(name), key: name };
    }
    return null;
  }

  /**
   * Repete a imagem na horizontal, rolando com `offset`. Cobre de x0 até x1.
   * Retorna a altura desenhada.
   */
  function drawTiled(ctx, img, scale, offset, x0, x1, y) {
    const tw = Math.max(1, Math.round(img.width * scale));
    const th = Math.round(img.height * scale);
    const start = x0 - (((offset % tw) + tw) % tw);
    ctx.imageSmoothingEnabled = false;
    for (let x = start; x < x1; x += tw) ctx.drawImage(img, Math.round(x), Math.round(y), tw, th);
    return th;
  }

  // ---------- Molduras 9-slice ----------
  /** Enfeite do caminho customizado (props/<id>.png), ou null. */
  function prop(id) {
    const key = `props/${id}.png`;
    return files[key] ? { img: files[key], cfg: cfgOf(key), key } : null;
  }

  /** Qualquer PNG carregado (ex.: 'maps/kanto.png', imagem de referência do mapa). */
  const image = (name) => files[String(name || '').toLowerCase()] || null;

  function ui(name) {
    const key = `ui/${name}.png`;
    const img = files[key];
    if (!img) return null;
    const c = cfgOf(key);
    let slice = c.slice ?? Math.floor(Math.min(img.width, img.height) / 3);
    if (typeof slice === 'number') slice = [slice, slice, slice, slice]; // [cima, direita, baixo, esquerda]
    return { img, slice, scale: c.scale || 1, cfg: c, key };
  }

  function drawNine(ctx, frame, x, y, w, h) {
    const { img, slice: [t, r, b, l], scale: s } = frame;
    const iw = img.width, ih = img.height;
    const T = Math.round(t * s), R = Math.round(r * s), B = Math.round(b * s), L = Math.round(l * s);
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const cw = Math.max(0, w - L - R), chh = Math.max(0, h - T - B);
    const sw = iw - l - r, shh = ih - t - b;
    ctx.imageSmoothingEnabled = false;
    const d = (sx, sy, sW, sH, dx, dy, dW, dH) => { if (sW > 0 && sH > 0 && dW > 0 && dH > 0) ctx.drawImage(img, sx, sy, sW, sH, dx, dy, dW, dH); };
    d(0, 0, l, t, x, y, L, T);
    d(l, 0, sw, t, x + L, y, cw, T);
    d(iw - r, 0, r, t, x + L + cw, y, R, T);
    d(0, t, l, shh, x, y + T, L, chh);
    d(l, t, sw, shh, x + L, y + T, cw, chh);
    d(iw - r, t, r, shh, x + L + cw, y + T, R, chh);
    d(0, ih - b, l, b, x, y + T + chh, L, B);
    d(l, ih - b, sw, b, x + L, y + T + chh, cw, B);
    d(iw - r, ih - b, r, b, x + L + cw, y + T + chh, R, B);
  }

  // ---------- Pro painel (HTML/CSS) ----------
  function canvasUrl(src) {
    if (src instanceof HTMLImageElement) return src.src;
    return src.toDataURL();
  }

  /** Folha inteira ampliada (pixel art nítido em <img>/background mesmo sem image-rendering). */
  function sheetUrl(sheet) {
    if (sheet._url) return sheet._url;
    let url;
    if (sheet.custom) url = canvasUrl(sheet.src);
    else {
      const scale = 8;
      const c = document.createElement('canvas');
      c.width = sheet.fw * scale;
      c.height = sheet.fh * scale;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sheet.src, 0, 0, c.width, c.height);
      url = c.toDataURL();
    }
    sheet._url = url;
    return url;
  }

  function silhouetteUrl(id) {
    const ck = `sil:${id}`;
    if (cache.has(ck)) return cache.get(ck);
    const sheet = creature(id, false);
    const scale = sheet.custom ? 1 : 8;
    const c = document.createElement('canvas');
    c.width = sheet.fw * scale;
    c.height = sheet.fh * scale;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet.src, 0, 0, sheet.fw, sheet.fh, 0, 0, c.width, c.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#5a5f6e';
    ctx.fillRect(0, 0, c.width, c.height);
    const url = c.toDataURL();
    cache.set(ck, url);
    return url;
  }

  /**
   * Insígnia de um ginásio: badges/<id>.png da pasta de sprites, ou uma insígnia de pixel art
   * (octógono com brilho) na cor do tipo do ginásio. Folha de sprite como as outras.
   */
  function badge(id, color = '#e0a040') {
    const ck = `b:${id}:${color}`;
    if (cache.has(ck)) return cache.get(ck);
    const key = `badges/${String(id).toLowerCase()}.png`;
    let sheet;
    if (files[key]) sheet = makeSheet(files[key], key);
    else {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const g = c.getContext('2d');
      const shade = (hex, f) => {
        const n = parseInt(hex.slice(1), 16), ch = (v) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
        return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
      };
      // octógono: linhas de pixel (x inicial, largura) de cima pra baixo
      const rows = [[5, 6], [3, 10], [2, 12], [1, 14], [1, 14], [0, 16], [0, 16], [0, 16], [0, 16], [0, 16], [0, 16], [1, 14], [1, 14], [2, 12], [3, 10], [5, 6]];
      rows.forEach(([x, w], y) => { g.fillStyle = '#0a0c0e'; g.fillRect(x, y, w, 1); });
      rows.slice(1, -1).forEach(([x, w], i) => {
        const y = i + 1, ix = x + 1, iw = w - 2;
        if (iw <= 0) return;
        g.fillStyle = shade(color, y < 6 ? 0.25 : y > 10 ? -0.35 : 0);
        g.fillRect(ix, y, iw, 1);
      });
      g.fillStyle = shade(color, 0.6); // brilho
      g.fillRect(4, 3, 3, 1); g.fillRect(3, 4, 2, 2);
      g.fillStyle = shade(color, -0.55); // miolo
      g.fillRect(6, 6, 4, 4);
      g.fillStyle = shade(color, 0.15);
      g.fillRect(7, 7, 2, 2);
      sheet = { src: c, frames: 1, fps: 1, fw: 16, fh: 16, size: 1, custom: false, key: ck };
    }
    cache.set(ck, sheet);
    return sheet;
  }

  /**
   * Efeito de golpe de um tipo (fx/<tipo>.png ou fx/fx_<tipo>.png), tocado uma vez no alvo. Quadros
   * quadrados lado a lado ou um embaixo do outro. Sem o arquivo do tipo, usa o normal; sem nenhum,
   * null (a luta segue sem efeito).
   */
  function fx(type) {
    const ck = `fx:${type}`;
    if (cache.has(ck)) return cache.get(ck);
    const key = [type, 'normal'].flatMap((t) => [`fx/${t}.png`, `fx/fx_${t}.png`]).find((k) => files[k]);
    const sheet = key ? makeSheet(files[key], key, { fps: 12, facing: 'right', vertical: 'auto' }) : null;
    cache.set(ck, sheet);
    return sheet;
  }

  const has = (key) => !!files[key.toLowerCase()];
  /**
   * Ícone do ovo (creatures/0egg.png) como HTML: um <span> com o PNG de fundo, recortado em "crop"
   * ([x, y, w, h] no sprites.json) e ampliado k vezes, sem borrar. Sem o PNG, usa o caminho padrão.
   */
  function eggIcon(k = 2, attrs = '') {
    const key = 'creatures/0egg.png', img = files[key];
    const url = img ? img.src : '../assets/sprites/' + key;
    const W = (img && img.width) || 40, H = (img && img.height) || 30;
    const [cx, cy, cw, ch] = Array.isArray(cfgOf(key).crop) ? cfgOf(key).crop : [0, 0, W, H];
    return `<span class="px egg-ico" role="img" aria-label="Ovo" ${attrs} style="display:inline-block;flex-shrink:0;width:${cw * k}px;height:${ch * k}px;background:url('${url}') ${-cx * k}px ${-cy * k}px / ${W * k}px ${H * k}px no-repeat;image-rendering:pixelated"></span>`;
  }
  const list = () => Object.keys(files).sort();

  root.Assets = {
    load, onChange, get version() { return version; },
    creature, item, badge, fx, tile, horizon, eggIcon, ui, prop, image, has, list, cfgOf,
    PALETTES, setPalette, get palette() { return palette; }, get paletteId() { return paletteId; },
    frameAt, drawSheet, drawTiled, drawNine, sheetUrl, silhouetteUrl,
  };
})(typeof window !== 'undefined' ? window : globalThis);
