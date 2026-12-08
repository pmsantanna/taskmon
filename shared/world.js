// Geração procedural do caminho da faixa, em pedaços (chunks) de CHUNK px do design.
// Cada chunk sai sempre igual pra mesma semente + zona + camada + número (não precisa guardar nada):
// enfeites (props) de fundo e de chão e, às vezes, um EVENTO (ex.: poça pra pescar).
// Sem DOM: dá pra testar no Node. Quem desenha e dispara os eventos é o renderer/strip.js.
//
// Camadas:
//   back   atrás da grama (árvores, cercas...), rola mais devagar (parallax 0.4)
//   front  no chão, rola junto com ele: props "behind" (atrás dos pés), "front" (na frente) e eventos
//
// Regras por bioma (BIOMES; cada lugar do regions.js tem um biome): listas [id do prop, peso] e quantos por chunk. Pra criar um evento novo:
// adicione em BIOMES[zona].events um { kind, chance, ... } e trate o kind no strip.js (startEvent).
//
// Eventos: o caminho é dividido em faixas de SLOT px (3 chunks). Cada faixa tem no máximo UM evento,
// longe das bordas (SLOT_MARGIN), então entre dois eventos sempre sobra pelo menos 2×SLOT_MARGIN px
// e nunca aparecem dois na mesma tela. chance = chance daquele evento numa faixa (a soma fica < 1).
// loot = o que pode sair: [id do item, peso]; 'coins' = moedas (quantidade pelo nível da zona).
//   pond  poça de água/lava pra pescar (loot = item pescado quando não morde um bicho)
//   item  item no chão: hidden false = cápsula de item visível, true = brilho escondido (loot melhor)

(function (root) {
  'use strict';
  const CHUNK = 320;
  const SLOT = CHUNK * 3; // faixa com no máximo um evento
  const SLOT_MARGIN = 260; // distância mínima do evento até a borda da faixa (gap mínimo = 2×)
  const FIRST_SLOT = 1; // a primeira faixa (começo do caminho) fica sem eventos

  const BIOMES = {
    campina: {
      back: { props: [['tree', 3], ['bush', 3], ['fence', 1]], count: [1, 3] },
      behind: { props: [['rock', 1], ['mushroom', 1], ['tallgrass', 2]], count: [1, 3] },
      front: { props: [['flowers', 3], ['tallgrass', 2], ['pebbles', 1]], count: [2, 4] },
      events: [
        { kind: 'pond', liquid: 'agua', chance: 0.25, loot: [['poke-ball', 3], ['lure-ball', 2], ['dive-ball', 1], ['coins', 3]] },
        { kind: 'item', chance: 0.3, loot: [['poke-ball', 5], ['great-ball', 1], ['coins', 4], ['esforco1', 2], ['baga_vida', 1], ['baga_cura', 1]] },
        { kind: 'item', hidden: true, chance: 0.15, loot: [['great-ball', 2], ['ultra-ball', 0.5], ['esforco2', 1], ['pedra_folha', 0.4], ['semente_viva', 0.5], ['coins', 2]] },
      ],
    },
    lago: {
      back: { props: [['tree', 2], ['reed', 3], ['bush', 1]], count: [2, 4] },
      behind: { props: [['reed', 2], ['rock', 1], ['tallgrass', 1]], count: [1, 3] },
      front: { props: [['tallgrass', 2], ['flowers', 1], ['pebbles', 1]], count: [1, 3] },
      events: [
        { kind: 'pond', liquid: 'agua', chance: 0.4, loot: [['poke-ball', 2], ['lure-ball', 2], ['dive-ball', 2], ['great-ball', 1], ['gota_mistica', 0.3], ['coins', 3]] },
        { kind: 'item', chance: 0.2, loot: [['poke-ball', 3], ['dive-ball', 1.5], ['lure-ball', 1.5], ['net-ball', 1], ['esforco1', 2], ['coins', 3]] },
        { kind: 'item', hidden: true, chance: 0.12, loot: [['pedra_agua', 0.4], ['gota_mistica', 0.6], ['ultra-ball', 0.5], ['esforco2', 1], ['coins', 2]] },
      ],
    },
    caverna: {
      back: { props: [['stalagmite', 3], ['crystal', 2]], count: [2, 4] },
      behind: { props: [['rock', 2], ['crystal', 1]], count: [1, 3] },
      front: { props: [['pebbles', 3]], count: [1, 3] },
      events: [
        { kind: 'pond', liquid: 'agua', chance: 0.15, loot: [['poke-ball', 2], ['dive-ball', 1], ['dusk-ball', 1], ['coins', 3]] },
        { kind: 'item', chance: 0.3, loot: [['dusk-ball', 2], ['poke-ball', 2], ['great-ball', 1.5], ['esforco2', 2], ['coins', 3]] },
        { kind: 'item', hidden: true, chance: 0.25, loot: [['pedra_trovao', 0.4], ['pedra_lua', 0.4], ['ima', 0.5], ['pedra_dura', 0.6], ['esforco3', 1], ['ultra-ball', 1], ['coins', 2]] },
      ],
    },
    floresta: { // mata fechada: árvores de sobra, mato alto e cogumelos; bichos-de-mato nos itens
      back: { props: [['tree', 5], ['bush', 2]], count: [3, 5] },
      behind: { props: [['tallgrass', 3], ['mushroom', 2], ['bush', 1]], count: [2, 4] },
      front: { props: [['tallgrass', 3], ['mushroom', 1], ['flowers', 1]], count: [2, 4] },
      events: [
        { kind: 'pond', liquid: 'agua', chance: 0.12, loot: [['poke-ball', 2], ['net-ball', 2], ['lure-ball', 1], ['coins', 3]] },
        { kind: 'item', chance: 0.3, loot: [['poke-ball', 4], ['net-ball', 2], ['great-ball', 1], ['coins', 3], ['esforco1', 2], ['baga_cura', 1.5]] },
        { kind: 'item', hidden: true, chance: 0.2, loot: [['pedra_folha', 0.6], ['semente_viva', 0.8], ['great-ball', 2], ['ultra-ball', 0.4], ['esforco2', 1], ['coins', 2]] },
      ],
    },
    cidade: {
      back: { props: [['house', 3], ['tree', 1], ['fence', 1], ['lamp', 1]], count: [2, 3] },
      behind: { props: [['sign', 1], ['flowers', 2], ['bush', 1]], count: [1, 2] },
      front: { props: [['flowers', 2], ['pebbles', 1]], count: [1, 2] },
      events: [
        { kind: 'item', chance: 0.25, loot: [['poke-ball', 4], ['great-ball', 1], ['coins', 4], ['baga_vida', 1]] },
        { kind: 'item', hidden: true, chance: 0.1, loot: [['great-ball', 2], ['ultra-ball', 0.5], ['moeda_sorte', 0.1], ['coins', 3]] },
      ],
    },
    vulcao: {
      back: { props: [['deadtree', 2], ['vent', 2]], count: [1, 3] },
      behind: { props: [['rock', 2], ['vent', 1]], count: [1, 2] },
      front: { props: [['pebbles', 1], ['ember', 2]], count: [1, 3] },
      events: [
        { kind: 'pond', liquid: 'lava', chance: 0.3, loot: [['pedra_fogo', 0.3], ['great-ball', 1], ['ultra-ball', 1], ['carvao', 0.5], ['coins', 3]] },
        { kind: 'item', chance: 0.25, loot: [['great-ball', 2], ['ultra-ball', 1], ['timer-ball', 1], ['quick-ball', 1], ['esforco2', 2], ['carvao', 0.5], ['coins', 3]] },
        { kind: 'item', hidden: true, chance: 0.15, loot: [['pedra_fogo', 0.4], ['esforco3', 1.5], ['esforco4', 0.2], ['ultra-ball', 1], ['coins', 2]] },
      ],
    },
  };

  /** Hash FNV-1a de strings/números -> inteiro de 32 bits. */
  function hash(...parts) {
    let h = 2166136261 >>> 0;
    for (const ch of parts.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  /** Gerador determinístico (mulberry32). */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, list) => {
    const total = list.reduce((s, [, w]) => s + w, 0);
    let x = r() * total;
    for (const [id, w] of list) if ((x -= w) < 0) return id;
    return list[list.length - 1][0];
  };
  const randInt = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const even = (v) => Math.round(v / 2) * 2;

  const cache = new Map();
  /**
   * Um chunk: { index, x0, props: [{ id, x, layer, flip, v }], events: [{ kind, liquid, x, w, key }] }.
   * x = posição no mundo (px do design) da esquerda do prop/evento. layer: back | behind | front.
   */
  function chunk(seed, zone, layer, index, biome = zone) {
    const key = `${seed}|${zone}|${biome}|${layer}|${index}`;
    if (cache.has(key)) return cache.get(key);
    const B = BIOMES[biome] || BIOMES.campina;
    const r = rng(hash(seed, zone, layer, index));
    const x0 = index * CHUNK;
    const out = { index, x0, props: [], events: [] };
    if (layer === 'back') {
      const n = randInt(r, ...B.back.count);
      for (let i = 0; i < n; i++) out.props.push({ id: pick(r, B.back.props), x: even(x0 + r() * CHUNK), layer: 'back', flip: r() < 0.5, v: r() });
    } else {
      // eventos da faixa que caem neste chunk; enfeites não ficam em cima de nenhum evento da faixa
      const busy = [];
      for (const ev of slotEvents(seed, zone, Math.floor(x0 / SLOT), biome)) {
        busy.push([ev.x - 16, ev.x + ev.w + 16]);
        if (ev.x >= x0 && ev.x < x0 + CHUNK) out.events.push(ev);
      }
      const place = (spec, lay) => {
        const n = randInt(r, ...spec.count);
        for (let i = 0; i < n; i++) {
          const x = even(x0 + r() * CHUNK);
          if (busy.some(([a, b]) => x > a && x < b)) continue; // nada em cima da poça
          out.props.push({ id: pick(r, spec.props), x, layer: lay, flip: r() < 0.5, v: r() });
        }
      };
      place(B.behind, 'behind');
      place(B.front, 'front');
    }
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    cache.set(key, out);
    return out;
  }

  const slotCache = new Map();
  /** O evento (0 ou 1) de uma faixa de SLOT px: posição sorteada longe das bordas. */
  function slotEvents(seed, zone, slot, biome = zone) {
    const key = `${seed}|${zone}|${biome}|${slot}`;
    if (slotCache.has(key)) return slotCache.get(key);
    const out = [];
    const B = BIOMES[biome] || BIOMES.campina;
    if (slot >= FIRST_SLOT) {
      const r = rng(hash(seed, zone, 'ev', slot));
      let x = r();
      for (const ev of B.events) {
        if ((x -= ev.chance) >= 0) continue;
        const w = ev.kind === 'pond' ? even(64 + r() * 32) : 16;
        const s0 = slot * SLOT + SLOT_MARGIN;
        const pos = even(s0 + r() * (SLOT - 2 * SLOT_MARGIN - w));
        out.push({ ...ev, x: pos, w, key: `${zone}:${slot}:${ev.kind}`, roll: r() });
        break;
      }
    }
    if (slotCache.size > 400) slotCache.delete(slotCache.keys().next().value);
    slotCache.set(key, out);
    return out;
  }

  /** Sorteia do loot ([id, peso]) com o gerador r. */
  const pickLoot = (r, loot) => pick(r, loot);

  /** Chunks que cobrem o intervalo [wx0, wx1] do mundo nessa camada. */
  function chunksIn(seed, zone, layer, wx0, wx1, biome = zone) {
    const out = [];
    for (let i = Math.floor(wx0 / CHUNK); i <= Math.floor(wx1 / CHUNK); i++) out.push(chunk(seed, zone, layer, i, biome));
    return out;
  }

  const api = { CHUNK, SLOT, SLOT_MARGIN, BIOMES, chunk, chunksIn, slotEvents, pickLoot, hash, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.World = api;
})(typeof window !== 'undefined' ? window : globalThis);
