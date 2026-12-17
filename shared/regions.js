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
//            Região sem lugares e sem area não aparece no mapa.
//   image    (opcional) imagem de fundo da região no mapa: 'maps/<arquivo>.png' na pasta de sprites
//            (assets/sprites/maps/ ou %APPDATA%\taskmon\sprites\maps\), por baixo dos caminhos.
//            No modo debug, passar o mouse no mapa mostra [coluna, linha] e clicar copia.
//   imageArea [coluna1, linha1, coluna2, linha2] onde a imagem é esticada (padrão: a area da região)
//   imageOpacity  transparência da imagem (padrão 0.5)
//
// ZONES: os lugares. Cada um é um ponto no mapa da sua região.
//   id       identificador único (é o que fica no save; não troque depois de jogar)
//   name     nome no mapa
//   region   id da região
//   kind     'cidade' (quadrado, SEM bichos selvagens) | 'rota' | 'caverna' | 'floresta' | 'agua' | 'lugar' (círculos)
//   at       [coluna, linha] na grade do mundo (pode ir longe: 0–100...). Liga o modo debug pra ver os números.
//   path     (no lugar de at, pra rotas) [[col, lin], [col, lin], ...]: a rota vira um caminho de um ponto
//            a outro, cada trecho reto (vários pontos = curvas). Clicável em todo o comprimento, nome no meio.
//   badge    (rotas com path) texto do selo vermelho no meio do caminho. Padrão: o número do nome
//            ('Route 21' -> 21). badge: '' tira o selo e mostra o nome no lugar.
//   links    ligações com outros lugares: 'id' (caminho) ou { to: 'id', water: true } (caminho de água).
//            O caminho vai reto na horizontal e depois na vertical (um L). Basta pôr a ligação num dos lados.
//            { to: 'id', bend: 'v' } = vertical primeiro; { to: 'id', via: [[col, lin], ...] } = passa pelos
//            pontos do via (cada trecho reto). Veja a Região 3 (Exemplos) lá embaixo: tem um de cada.
//   biome    visual da faixa e eventos do caminho: 'campina' | 'lago' | 'caverna' | 'floresta' | 'vulcao' | 'cidade'
//            (padrão pelo kind: cidade -> cidade, caverna -> caverna, agua -> lago, o resto -> campina)
//   clima    clima natural (chuva, sol, areia, granizo): 'chuva' = sempre, ou { chuva: 0.3 } = 30% das vezes
//            (sorteado ao chegar e de tempos em tempos). Sem isso: o padrão do lugar/bioma (ZONE_WEATHER no game.js)
//   unlock   nível do líder pra liberar a viagem (padrão 1), ou { level, badges, gym, item }: nível, nº de
//            insígnias, a insígnia de um ginásio e/ou um item-chave na mochila (ex.: item: 'ss_ticket')
//   wild     false = sem selvagens comuns, mesmo não sendo cidade (ex.: a ilha do Mew)
//   desc     opcional: texto do lugar no MAPA (lugares sem selvagens)
//   levels   [mínimo, máximo] dos selvagens (não precisa em cidade)
//   pool     { especie: peso } dos selvagens. Vazio = usa as formas base de todas as espécies.
//            Uma espécie também pode dizer onde aparece no species.js: zones: { idDoLugar: peso } (ou o
//            nome de um bioma, ex.: zones: { caverna: 20 } = em todo lugar com bioma caverna).
//   legendary { species: 'moltres', level: 50, chance: 0.06 }: o lendário que mora aqui. Aparece de vez em
//            quando no lugar de um selvagem (chance por encontro, padrão 1/15) e só dá pra capturar uma
//            vez por jogo. Com chase: N, ele aparece e some no mato N vezes antes de aceitar a luta (num
//            lugar com wild: false é assim que ele aparece). Depois de capturado, some. A espécie
//            precisa de legendary: true no species.js
//            (lendários não entram no pool vazio nem na pesca).
//   encounters mapa(s) do banco (db/wild-encounter.txt) quando o nome não bate: 'MT_EMBER_EXTERIOR' ou lista
//   label    onde fica o nome no mapa: 'right' (padrão) | 'left' | 'up' | 'down' | 'none'
//            ('top' e 'bottom' também valem, iguais a 'up' e 'down')

(function (root) {
  'use strict';

  const REGIONS = [
    {
      id: 'kanto',
      name: 'Kanto',
      start: 'pallet',
      image: 'maps/kanto.png',
      imageArea: [0, 0, 63, 27],
    },
    { id: 'regiao2', name: 'Região 2', locked: true }, // à direita da Região 1 no mapa
    // Região de referência com um exemplo de cada recurso (embaixo da Região 1). Apague quando não precisar.
    // { id: 'exemplos', name: 'Exemplos', locked: false, area: [0, 24, 32, 45] },
  ];

  const ZONES = [
    {
      id: 'pallet',
      name: 'Pallet Town',
      region: 'kanto',
      kind: 'cidade',
      at: [38, 17.5],
      label: 'left',
    },

    {
      id: 'cinnabar',
      name: 'Cinnabar Island',
      region: 'kanto',
      kind: 'cidade',
      at: [38, 23],
      label: 'left',
    },

    {
      id: 'fuschia',
      name: 'Fuschia City',
      region: 'kanto',
      kind: 'cidade',
      at: [45, 20],
      label: 'top',
    },

    {
      id: 'vermilion',
      name: 'Vermilion City',
      region: 'kanto',
      kind: 'cidade',
      at: [49, 15],
      label: 'left',
    },

    {
      id: 'saffron',
      name: 'Saffron City',
      region: 'kanto',
      kind: 'cidade',
      at: [49, 11.5],
      label: 'down',
    },

    {
      id: 'lavender',
      name: 'Lavender Town',
      region: 'kanto',
      kind: 'cidade',
      at: [53.5, 11.5],
      label: 'down',
    },

    {
      id: 'celadon',
      name: 'Celadon City',
      region: 'kanto',
      kind: 'cidade',
      at: [45, 11.5],
      label: 'up',
    },

    {
      id: 'cerulean',
      name: 'Cerulean City',
      region: 'kanto',
      kind: 'cidade',
      at: [49, 7.5],
      label: 'down',
    },

    {
      id: 'pewter',
      name: 'Pewter City',
      region: 'kanto',
      kind: 'cidade',
      at: [38, 6],
      label: 'left',
    },

    {
      id: 'viridian',
      name: 'Viridian City',
      region: 'kanto',
      kind: 'cidade',
      at: [38, 13],
      label: 'right',
    },

    {
      id: 'indigo-plateau',
      name: 'Indigo Plateau',
      region: 'kanto',
      kind: 'cidade',
      at: [32.5, 10.5],
      label: 'right',
    },

    {
      id: 'bills-house',
      name: "Bill's House",
      region: 'kanto',
      kind: 'cidade',
      at: [53.5, 3.5],
      label: 'down',
    },

    {
      id: 'cerulean-cave',
      name: 'Caverna de Cerulean',
      region: 'kanto',
      kind: 'caverna',
      at: [47.5, 5.5],
      unlock: 15,
      levels: [14, 24],
      legendary: { species: 'mewtwo', level: 70 },
      pool: {},
      label: 'top',
    },

    {
      id: 'rock-tunnel',
      name: 'Rock Tunnel',
      region: 'kanto',
      kind: 'caverna',
      at: [53, 9.5],
      unlock: 15,
      levels: [14, 24],
      pool: {},
      label: 'left',
    },

    {
      id: 'seafoam-islands',
      name: 'Seafoam Islands',
      region: 'kanto',
      kind: 'caverna',
      at: [41.5, 23.5],
      unlock: 15,
      levels: [14, 24],
      legendary: { species: 'articuno', level: 50 },
      pool: {},
      label: 'down',
    },

    {
      id: 'power-plant',
      name: 'Power Plant',
      region: 'kanto',
      kind: 'caverna',
      at: [53, 8],
      unlock: 15,
      levels: [14, 24],
      legendary: { species: 'zapdos', level: 50 },
      pool: {},
      label: 'right',
    },

    {
      id: 'mt-moon',
      name: 'Mt. Moon',
      region: 'kanto',
      kind: 'caverna',
      at: [41.5, 4.5],
      unlock: 15,
      levels: [14, 24],
      links: [{ to: 'rota_3', bend: 'v' }], // vertical primeiro, depois horizontal
      pool: {},
      label: 'up',
    },

    {
      id: 'mt-silver',
      name: 'Mt. Silver',
      region: 'kanto',
      kind: 'caverna',
      at: [30.5, 10],
      unlock: 15,
      levels: [14, 24],
      pool: {},
      label: 'up',
    },

    {
      id: 'mt-ember',
      name: 'Mt. Ember',
      region: 'kanto',
      kind: 'caverna',
      at: [33, 4],
      unlock: 15,
      levels: [14, 24],
      legendary: { species: 'moltres', level: 50 },
      // encontros do Mt. Ember do FireRed (Sevii Islands) no banco
      encounters: [
        'MT_EMBER_EXTERIOR',
        'MT_EMBER_SUMMIT_PATH_1F',
        'MT_EMBER_SUMMIT_PATH_2F',
        'MT_EMBER_SUMMIT_PATH_3F',
        'MT_EMBER_RUBY_PATH_1F',
        'MT_EMBER_RUBY_PATH_B1F',
        'MT_EMBER_RUBY_PATH_B2F',
        'MT_EMBER_RUBY_PATH_B3F',
      ],
      pool: {},
      label: 'up',
    },

    {
      id: 'faraway-island',
      name: 'Faraway Island',
      region: 'kanto',
      kind: 'rota',
      biome: 'campina',
      at: [58, 22.5],
      // o S.S. Anne leva até lá: abre com o ticket que o Bill dá (shared/story.js)
      unlock: { item: 'ss_ticket' },
      wild: false,
      desc: 'Uma ilha de mato alto, longe de tudo. Dizem que um bicho raríssimo se esconde nela.',
      // o Mew aparece e some no mato (chase vezes) antes de aceitar a luta
      legendary: { species: 'mew', level: 30, chase: 3 },
      links: [{ to: 'vermilion', water: true }],
      badge: '',
      label: 'down',
    },

    {
      id: 'viridian-forest',
      name: 'Viridian Forest',
      region: 'kanto',
      kind: 'floresta',
      at: [39, 8.5],
      levels: [14, 24],
      pool: { weedle: 20, caterpie: 20, pidgey: 10, rattata: 10, pikachu: 5 },
      label: 'right',
    },

    {
      id: 'safari-zone',
      name: 'Safari Zone',
      region: 'kanto',
      kind: 'caverna',
      at: [45.5, 18],
      unlock: 15,
      levels: [14, 24],
      pool: { weedle: 20, caterpie: 20, pidgey: 10, rattata: 10, pikachu: 5 },
      label: 'top',
    },

    {
      id: 'rota_21',
      name: 'Rota 21',
      badge: '21', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 17.5],
        [38, 23],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_22',
      name: 'Rota 22',
      badge: '22',
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 13],
        [32.5, 13],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'victory-road',
      name: 'Victory Road',
      badge: '',
      region: 'kanto',
      kind: 'rota',
      path: [
        [32.5, 13],
        [32.5, 10.5],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_1',
      name: 'Rota 1',
      badge: '1',
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 13],
        [38, 17.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [3, 5],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
    },

    {
      id: 'rota_2',
      name: 'Rota 2',
      badge: '2', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 13],
        [38, 6],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
    },

    {
      id: 'rota_3',
      name: 'Rota 3',
      badge: '3', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 6],
        [45, 6],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
    },

    {
      id: 'rota_4',
      name: 'Rota 4',
      badge: '4', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [45, 6],
        [45.5, 7.5],
        [49, 7.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {
        pidgey: 20,
        rattata: 20,
        spearow: 15,
        nidoran_f: 15,
        nidoran_m: 15,
        jigglypuff: 15,
      }, // espécies que não existem no species.js são ignoradas
    },

    {
      id: 'rota_5',
      name: 'Rota 5',
      badge: '5', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 7.5],
        [49, 11.5],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_8',
      name: 'Rota 8',
      badge: '8', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 11.5],
        [53.5, 11.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_9',
      name: 'Rota 9',
      badge: '9', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 7.5],
        [53.5, 7.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_10',
      name: 'Rota 10',
      badge: '10', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [53.5, 7.5],
        [53.5, 11.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_11',
      name: 'Rota 11',
      badge: '11',
      region: 'kanto',
      kind: 'rota',
      path: [
        [53.5, 15],
        [49, 15],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_12',
      name: 'Rota 12',
      badge: '12',
      region: 'kanto',
      kind: 'rota',
      path: [
        [53.5, 11.5],
        [53.5, 17.5],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_13',
      name: 'Rota 13',
      badge: '13',
      region: 'kanto',
      kind: 'rota',
      path: [
        [53.5, 17.5],
        [51, 17.5],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_14',
      name: 'Rota 14',
      badge: '14',
      region: 'kanto',
      kind: 'rota',
      path: [
        [51, 17.5],
        [51, 20],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_15',
      name: 'Rota 15',
      badge: '15',
      region: 'kanto',
      kind: 'rota',
      path: [
        [51, 20],
        [45, 20],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_16',
      name: 'Rota 16',
      badge: '16', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [45, 11.5],
        [42, 11.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_17',
      name: 'Rota 17',
      badge: '17', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [42, 11.5],
        [42, 20],
      ],
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_18',
      name: 'Rota 18',
      badge: '18', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [45, 20],
        [42, 20],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_20',
      name: 'Rota 20',
      badge: '20', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [38, 23],
        [45, 23],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_19',
      name: 'Rota 19',
      badge: '19', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [45, 20],
        [45, 23],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_6',
      name: 'Rota 6',
      badge: '6', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 11.5],
        [49, 15],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_7',
      name: 'Rota 7',
      badge: '7', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [45, 11.5],
        [49, 11.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_24',
      name: 'Rota 24',
      badge: '24', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 7.5],
        [49, 3.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    {
      id: 'rota_25',
      name: 'Rota 25',
      badge: '25', // selo com o número no meio do caminho
      region: 'kanto',
      kind: 'rota',
      path: [
        [49, 3.5],
        [53.5, 3.5],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },

    // {
    //   id: 'porto',
    //   name: 'Porto Azul',
    //   region: 'kanto',
    //   kind: 'cidade',
    //   at: [20, 11],
    //   links: [
    //     { to: 'mar', water: true },
    //     { to: 'r2_cidade', water: true },
    //   ],
    //   unlock: 8,
    //   label: 'up',
    // }, // liga com a Região 2
    {
      //   id: 'mar',
      //   name: 'Mar Raso',
      //   region: 'kanto',
      //   kind: 'agua',
      //   at: [20, 17],
      //   unlock: 12,
      //   levels: [10, 18],
      //   pool: {},
      //   label: 'left',
    },

    // ---------- Região 2 (exemplo, bloqueada) ----------
    // {
    //   id: 'r2_cidade',
    //   name: 'Cidade 1',
    //   region: 'regiao2',
    //   kind: 'cidade',
    //   at: [31, 12],
    //   links: ['r2_rota1'],
    //   unlock: 40,
    //   label: 'up',
    // },
    // {
    //   id: 'r2_rota1',
    //   name: 'Rota 1',
    //   region: 'regiao2',
    //   kind: 'rota',
    //   at: [38, 12],
    //   links: ['r2_cidade2', 'r2_mata'],
    //   unlock: 40,
    //   levels: [38, 44],
    //   pool: {},
    //   label: 'down',
    // },
    // {
    //   id: 'r2_mata',
    //   name: 'Mata',
    //   region: 'regiao2',
    //   kind: 'lugar',
    //   at: [38, 5],
    //   unlock: 42,
    //   levels: [40, 46],
    //   pool: {},
    //   label: 'left',
    // },
    // {
    //   id: 'r2_cidade2',
    //   name: 'Cidade 2',
    //   region: 'regiao2',
    //   kind: 'cidade',
    //   at: [45, 12],
    //   unlock: 44,
    //   label: 'up',
    // },
    // ---------- Região 3: EXEMPLOS (referência pra modelar; apague quando não precisar) ----------
    // A area dessa região foi definida à mão lá em REGIONS: [0, 24, 32, 45].

    // Cidades: quadrados, sem selvagens. label = lado do nome ('right' é o padrão).
    // {
    //   id: 'ex_cidade',
    //   name: 'Cidade',
    //   region: 'exemplos',
    //   kind: 'cidade',
    //   at: [6, 29],
    //   label: 'up', // nome em cima
    // },
    // {
    //   id: 'ex_vila',
    //   name: 'Vila',
    //   region: 'exemplos',
    //   kind: 'cidade',
    //   at: [6, 38],
    //   label: 'left', // nome à esquerda
    // },
    // {
    //   id: 'ex_porto',
    //   name: 'Porto',
    //   region: 'exemplos',
    //   kind: 'cidade',
    //   at: [17, 29],
    //   label: 'up',
    //   // ligação com curva: passa pelos pontos do via (cada trecho reto) até chegar no Alto
    //   links: [
    //     {
    //       to: 'ex_alto',
    //       via: [
    //         [20, 29],
    //         [20, 33],
    //       ],
    //     },
    //   ],
    // },
    // {
    //   id: 'ex_alto',
    //   name: 'Alto',
    //   region: 'exemplos',
    //   kind: 'cidade',
    //   at: [26, 33],
    //   label: 'right', // nome à direita
    // },
    // {
    //   id: 'ex_ilha',
    //   name: 'Ilha',
    //   region: 'exemplos',
    //   kind: 'cidade',
    //   at: [21, 42],
    //   label: 'down', // nome embaixo
    //   links: ['ex_vulcao'], // ligação simples: um L (anda na horizontal e depois sobe até o vulcão)
    // },

    // // Rotas como caminho (path): de um ponto a outro, cada trecho reto. Liga as cidades sem precisar de links.
    // {
    //   id: 'ex_rota1',
    //   name: 'Rota Reta',
    //   badge: '1', // selo com o número no meio do caminho
    //   region: 'exemplos',
    //   kind: 'rota',
    //   path: [
    //     [6, 38],
    //     [6, 29],
    //   ], // só 2 pontos: reta
    //   unlock: 1,
    //   levels: [2, 6],
    //   pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
    //   label: 'left', // sem label, rota em pé mostra o nome do lado direito
    // },
    // {
    //   id: 'ex_rota2',
    //   name: 'Rota Curva',
    //   badge: '2', // selo com o número no meio do caminho
    //   region: 'exemplos',
    //   kind: 'rota',
    //   path: [
    //     [6, 29],
    //     [9, 29],
    //     [9, 27],
    //     [13, 27],
    //     [13, 29],
    //     [17, 29],
    //   ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
    //   unlock: 1,
    //   levels: [4, 9],
    //   pool: {},
    // },
    // {
    //   id: 'ex_mar',
    //   name: 'Rota do Mar',
    //   badge: '3', // selo com o número no meio do caminho
    //   region: 'exemplos',
    //   kind: 'agua', // rota de água: caminho azul, bioma lago (tem poças pra pescar)
    //   path: [
    //     [17, 29],
    //     [17, 36],
    //     [21, 36],
    //     [21, 42],
    //   ],
    //   unlock: 1,
    //   levels: [8, 14],
    //   pool: {},
    //   label: 'left',
    // },

    // // Lugares (círculos), ligados por links.
    // {
    //   id: 'ex_caverna',
    //   name: 'Caverna',
    //   region: 'exemplos',
    //   kind: 'caverna', // bioma caverna (Dusk Ball funciona aqui)
    //   at: [10, 34],
    //   links: [{ to: 'ex_vila', bend: 'v' }], // L ao contrário: desce primeiro e depois vai pro lado
    //   unlock: 1,
    //   levels: [10, 16],
    //   pool: {},
    //   label: 'up',
    // },
    // {
    //   id: 'ex_fundo',
    //   name: 'Mar Fundo',
    //   region: 'exemplos',
    //   kind: 'agua', // ponto de água
    //   at: [11, 42],
    //   links: [{ to: 'ex_vila', water: true }], // ligação de água (azul)
    //   unlock: 1,
    //   levels: [12, 18],
    //   pool: {},
    //   label: 'right',
    // },
    // {
    //   id: 'ex_lago',
    //   name: 'Lago',
    //   region: 'exemplos',
    //   kind: 'rota',
    //   biome: 'lago', // rota em ponto, com o bioma trocado
    //   at: [26, 26],
    //   links: ['ex_alto'], // mesma coluna: a ligação é uma reta
    //   unlock: 1,
    //   levels: [6, 12],
    //   pool: {},
    //   label: 'right', // rota em ponto só mostra o nome se tiver label
    // },
    // {
    //   id: 'ex_vulcao',
    //   name: 'Vulcão',
    //   region: 'exemplos',
    //   kind: 'lugar',
    //   biome: 'vulcao',
    //   at: [29, 38],
    //   unlock: 30, // bloqueado até o líder chegar no NV 30 (fica cinza no mapa)
    //   levels: [28, 34],
    //   pool: {},
    //   label: 'up',
    // },
  ];

  const api = { REGIONS, ZONES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RegionData = api;
})(typeof window !== 'undefined' ? window : globalThis);
