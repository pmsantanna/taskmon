// Geração procedural do caminho da faixa, em pedaços (chunks) de CHUNK px do design.
// Cada chunk sai sempre igual pra mesma semente + zona + camada + número (não precisa guardar nada):
// enfeites (props) de fundo e de chão e, às vezes, um EVENTO (ex.: poça pra pescar).
// Sem DOM: dá pra testar no Node. Quem desenha e dispara os eventos é o renderer/strip.js.
//
// Camadas:
//   back   atrás da grama (árvores, cercas...), rola mais devagar (parallax 0.4)
//   front  no chão, rola junto com ele: props "behind" (atrás dos pés), "front" (na frente) e eventos
//
// Regras por zona (BIOMES): listas [id do prop, peso] e quantos por chunk. Pra criar um evento novo:
// adicione em BIOMES[zona].events um { kind, chance, ... } e trate o kind no strip.js (startEvent).

(function (root) {
  'use strict';
  const CHUNK = 320;

  const BIOMES = {
    campina: {
      back: { props: [['tree', 3], ['bush', 3], ['fence', 1]], count: [1, 3] },
      behind: { props: [['rock', 1], ['mushroom', 1], ['tallgrass', 2]], count: [1, 3] },
      front: { props: [['flowers', 3], ['tallgrass', 2], ['pebbles', 1]], count: [2, 4] },
      events: [{ kind: 'pond', liquid: 'agua', chance: 0.18 }],
    },
    lago: {
      back: { props: [['tree', 2], ['reed', 3], ['bush', 1]], count: [2, 4] },
      behind: { props: [['reed', 2], ['rock', 1], ['tallgrass', 1]], count: [1, 3] },
      front: { props: [['tallgrass', 2], ['flowers', 1], ['pebbles', 1]], count: [1, 3] },
      events: [{ kind: 'pond', liquid: 'agua', chance: 0.35 }],
    },
    caverna: {
      back: { props: [['stalagmite', 3], ['crystal', 2]], count: [2, 4] },
      behind: { props: [['rock', 2], ['crystal', 1]], count: [1, 3] },
      front: { props: [['pebbles', 3]], count: [1, 3] },
      events: [{ kind: 'pond', liquid: 'agua', chance: 0.12 }],
    },
    vulcao: {
      back: { props: [['deadtree', 2], ['vent', 2]], count: [1, 3] },
      behind: { props: [['rock', 2], ['vent', 1]], count: [1, 2] },
      front: { props: [['pebbles', 1], ['ember', 2]], count: [1, 3] },
      events: [{ kind: 'pond', liquid: 'lava', chance: 0.25 }],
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
  function chunk(seed, zone, layer, index) {
    const key = `${seed}|${zone}|${layer}|${index}`;
    if (cache.has(key)) return cache.get(key);
    const B = BIOMES[zone] || BIOMES.campina;
    const r = rng(hash(seed, zone, layer, index));
    const x0 = index * CHUNK;
    const out = { index, x0, props: [], events: [] };
    if (layer === 'back') {
      const n = randInt(r, ...B.back.count);
      for (let i = 0; i < n; i++) out.props.push({ id: pick(r, B.back.props), x: even(x0 + r() * CHUNK), layer: 'back', flip: r() < 0.5, v: r() });
    } else {
      // evento (no máximo um por chunk; os primeiros chunks ficam livres)
      const busy = [];
      if (index > 2) {
        for (const ev of B.events) {
          if (r() >= ev.chance) continue;
          const w = even(64 + r() * 32);
          const x = even(x0 + 60 + r() * (CHUNK - 120 - w));
          out.events.push({ ...ev, x, w, key: `${zone}:${index}:${ev.kind}` });
          busy.push([x - 16, x + w + 16]);
          break;
        }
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

  /** Chunks que cobrem o intervalo [wx0, wx1] do mundo nessa camada. */
  function chunksIn(seed, zone, layer, wx0, wx1) {
    const out = [];
    for (let i = Math.floor(wx0 / CHUNK); i <= Math.floor(wx1 / CHUNK); i++) out.push(chunk(seed, zone, layer, i));
    return out;
  }

  const api = { CHUNK, BIOMES, chunk, chunksIn, hash, rng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.World = api;
})(typeof window !== 'undefined' ? window : globalThis);
