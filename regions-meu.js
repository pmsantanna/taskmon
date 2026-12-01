// Regiões e lugares do mapa (painel MAPA). Arquivo de DADOS, no mesmo esquema do species.js:
// troque o conteúdo de exemplo abaixo pelos seus lugares. O jogo lê daqui; nada de regra mora aqui.
//
// O mapa é UM só (o mundo), numa grade: cada lugar tem at: [coluna, linha] global. As regiões são áreas
// desse mapa: o seletor do painel dá zoom numa região ou mostra o mundo todo.
//
// REGIONS: na ordem do seletor.
//   id       identificador (sem acento/espaço)
//   name     nome no seletor e no mapa
//   locked   true = região bloqueada (aparece em cinza no mapa, mas não dá pra viajar pra lá)
//   start    lugar onde começa o jogo (só vale na primeira região)
//   area     [coluna1, linha1, coluna2, linha2] (opcional): o retângulo da região no mapa.
//            Sem area, vale o retângulo em volta dos lugares dela, com uma margem.
//
// ZONES: os lugares. Cada um é um ponto no mapa da sua região.
//   id       identificador único (é o que fica no save; não troque depois de jogar)
//   name     nome no mapa
//   region   id da região
//   kind     'cidade' (quadrado, SEM bichos selvagens) | 'rota' | 'caverna' | 'agua' | 'lugar' (círculos)
//   at       [coluna, linha] na grade do mundo (pode ir longe: 0–100...). Liga o modo debug pra ver os números.
//   links    ligações com outros lugares: 'id' (caminho) ou { to: 'id', water: true } (caminho de água).
//            O caminho vai reto na horizontal e depois na vertical. Basta pôr a ligação num dos dois lados.
//   biome    visual da faixa e eventos do caminho: 'campina' | 'lago' | 'caverna' | 'vulcao' | 'cidade'
//            (padrão pelo kind: cidade -> cidade, caverna -> caverna, agua -> lago, o resto -> campina)
//   unlock   nível do líder pra liberar a viagem (padrão 1)
//   levels   [mínimo, máximo] dos selvagens (não precisa em cidade)
//   pool     { especie: peso } dos selvagens. Vazio = usa as formas base de todas as espécies.
//            Uma espécie também pode dizer onde aparece no species.js: zones: { idDoLugar: peso } (ou o
//            nome de um bioma, ex.: zones: { caverna: 20 } = em todo lugar com bioma caverna).
//   label    onde fica o nome no mapa: 'right' (padrão) | 'left' | 'up' | 'down' | 'none'

(function (root) {
  'use strict';

  const REGIONS = [
    { id: 'regiao1', name: 'Região 1', locked: false, start: 'campina' },
    { id: 'regiao2', name: 'Região 2', locked: true }, // à direita da Região 1 no mapa
  ];

  const ZONES = [
    // ---------- Região 1 (exemplo) ----------
    {
      id: 'vila',
      name: 'Vila Broto',
      region: 'regiao1',
      kind: 'cidade',
      at: [3, 16],
      links: ['campina'],
      label: 'right',
    },
    {
      id: 'campina',
      name: 'Campina',
      region: 'regiao1',
      kind: 'rota',
      at: [3, 11],
      links: ['centro'],
      unlock: 1,
      levels: [2, 5],
      pool: {},
      label: 'up',
    },
    {
      id: 'centro',
      name: 'Cidade Central',
      region: 'regiao1',
      kind: 'cidade',
      at: [9, 11],
      links: ['lago', 'caverna'],
      label: 'down',
    },
    {
      id: 'lago',
      name: 'Lago',
      region: 'regiao1',
      kind: 'rota',
      biome: 'lago',
      at: [15, 11],
      links: ['porto'],
      unlock: 8,
      levels: [7, 14],
      pool: {},
      label: 'down',
    },
    {
      id: 'porto',
      name: 'Porto Azul',
      region: 'regiao1',
      kind: 'cidade',
      at: [20, 11],
      links: [
        { to: 'mar', water: true },
        { to: 'r2_cidade', water: true },
      ],
      unlock: 8,
      label: 'up',
    }, // liga com a Região 2
    {
      id: 'mar',
      name: 'Mar Raso',
      region: 'regiao1',
      kind: 'agua',
      at: [20, 17],
      unlock: 12,
      levels: [10, 18],
      pool: {},
      label: 'left',
    },
    {
      id: 'caverna',
      name: 'Caverna',
      region: 'regiao1',
      kind: 'caverna',
      at: [9, 5],
      links: ['serra'],
      unlock: 15,
      levels: [14, 24],
      pool: {},
      label: 'left',
    },
    {
      id: 'serra',
      name: 'Vila da Serra',
      region: 'regiao1',
      kind: 'cidade',
      at: [15, 5],
      links: ['vulcao'],
      unlock: 15,
      label: 'down',
    },
    {
      id: 'vulcao',
      name: 'Vulcão',
      region: 'regiao1',
      kind: 'lugar',
      biome: 'vulcao',
      at: [21, 3],
      unlock: 25,
      levels: [24, 36],
      pool: {},
      label: 'left',
    },

    // ---------- Região 2 (exemplo, bloqueada) ----------
    {
      id: 'r2_cidade',
      name: 'Cidade 1',
      region: 'regiao2',
      kind: 'cidade',
      at: [31, 12],
      links: ['r2_rota1'],
      unlock: 40,
      label: 'up',
    },
    {
      id: 'r2_rota1',
      name: 'Rota 1',
      region: 'regiao2',
      kind: 'rota',
      at: [38, 12],
      links: ['r2_cidade2', 'r2_mata'],
      unlock: 40,
      levels: [38, 44],
      pool: {},
      label: 'down',
    },
    {
      id: 'r2_mata',
      name: 'Mata',
      region: 'regiao2',
      kind: 'lugar',
      at: [38, 5],
      unlock: 42,
      levels: [40, 46],
      pool: {},
      label: 'left',
    },
    {
      id: 'r2_cidade2',
      name: 'Cidade 2',
      region: 'regiao2',
      kind: 'cidade',
      at: [45, 12],
      unlock: 44,
      label: 'up',
    },
  ];

  const api = { REGIONS, ZONES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RegionData = api;
})(typeof window !== 'undefined' ? window : globalThis);
