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
//   image    (opcional) imagem de referência pra montar o mapa: 'maps/<arquivo>.png' na pasta de sprites
//            (assets/sprites/maps/ ou %APPDATA%\taskmon\sprites\maps\). Só aparece no modo debug, por baixo
//            dos caminhos; no debug, passar o mouse mostra [coluna, linha] e clicar copia.
//   imageArea [coluna1, linha1, coluna2, linha2] onde a imagem é esticada (padrão: a area da região)
//   imageOpacity  transparência da imagem (padrão 0.5)
//
// ZONES: os lugares. Cada um é um ponto no mapa da sua região.
//   id       identificador único (é o que fica no save; não troque depois de jogar)
//   name     nome no mapa
//   region   id da região
//   kind     'cidade' (quadrado, SEM bichos selvagens) | 'rota' | 'caverna' | 'agua' | 'lugar' (círculos)
//   at       [coluna, linha] na grade do mundo (pode ir longe: 0–100...). Liga o modo debug pra ver os números.
//   path     (no lugar de at, pra rotas) [[col, lin], [col, lin], ...]: a rota vira um caminho de um ponto
//            a outro, cada trecho reto (vários pontos = curvas). Clicável em todo o comprimento, nome no meio.
//   links    ligações com outros lugares: 'id' (caminho) ou { to: 'id', water: true } (caminho de água).
//            O caminho vai reto na horizontal e depois na vertical (um L). Basta pôr a ligação num dos lados.
//            { to: 'id', bend: 'v' } = vertical primeiro; { to: 'id', via: [[col, lin], ...] } = passa pelos
//            pontos do via (cada trecho reto). Veja a Região 3 (Exemplos) lá embaixo: tem um de cada.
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
    { id: 'kanto', name: 'Kanto', locked: false, start: 'pallet' },
    { id: 'regiao2', name: 'Região 2', locked: true }, // à direita da Região 1 no mapa
    // Região de referência com um exemplo de cada recurso (embaixo da Região 1). Apague quando não precisar.
    { id: 'exemplos', name: 'Exemplos', locked: false, area: [0, 24, 32, 45] },
  ];

  const ZONES = [
    // ---------- Região 1 (exemplo) ----------

    {
      id: 'indigo-plateau',
      name: 'Indigo Plateau',
      region: 'kanto',
      kind: 'cidade',
      at: [-3, -6],
      label: 'left',
    },

    {
      id: 'seafoam',
      name: 'Seafoam Islands',
      region: 'kanto',
      kind: 'cidade',
      at: [9, 16],
      label: 'right',
    },

    {
      id: 'cinnabar',
      name: 'Cinnabar Island',
      region: 'kanto',
      kind: 'cidade',
      at: [3, 16],
      label: 'left',
    },

    {
      id: 'pallet',
      name: 'Pallet Town',
      region: 'kanto',
      kind: 'cidade',
      at: [3, 10],
      label: 'left',
    },

    {
      id: 'viridian',
      name: 'Viridian City',
      region: 'kanto',
      kind: 'cidade',
      at: [3, 4],
      label: 'right',
    },

    {
      id: 'pewter',
      name: 'Pewter City',
      region: 'kanto',
      kind: 'cidade',
      at: [3, -4],
      label: 'left',
    },

    {
      id: 'cerulean',
      name: 'Cerulean City',
      region: 'kanto',
      kind: 'cidade',
      at: [15, -4],
      label: 'down',
    },

    {
      id: 'saffron',
      name: 'Saffron City',
      region: 'kanto',
      kind: 'cidade',
      at: [15, 1],
      label: 'up',
    },

    {
      id: 'celadon',
      name: 'Celadon City',
      region: 'kanto',
      kind: 'cidade',
      at: [10, 1],
      label: 'top',
    },

    {
      id: 'vermilion',
      name: 'Vermilion City',
      region: 'kanto',
      kind: 'cidade',
      at: [15, 6],
      label: 'up',
    },

    {
      id: 'lavender',
      name: 'Lavender Town',
      region: 'kanto',
      kind: 'cidade',
      at: [22, 1],
      label: 'right',
    },

    {
      id: 'fuschia',
      name: 'Fuschia City',
      region: 'kanto',
      kind: 'cidade',
      at: [14, 12],
      label: 'up',
    },

    {
      id: 'viridian-forest',
      name: 'Floresta de Viridian',
      region: 'kanto',
      kind: 'caverna',
      at: [3, -2],
      links: ['pewter', 'viridian'],
      unlock: 15,
      levels: [14, 24],
      pool: {},
      label: 'left',
    },

    {
      id: 'digglet-cave',
      name: 'Digglet Cave',
      region: 'kanto',
      kind: 'caverna',
      at: [6, -1],
      // links: ['pewter', 'viridian'],
      unlock: 15,
      levels: [14, 24],
      pool: { digglet: 100 }, // só digglet
      label: 'right',
    },

    {
      id: 'mt-moon',
      name: 'Mt. Moon',
      region: 'kanto',
      kind: 'caverna',
      at: [9, -4],
      // links: ['pewter', 'viridian'],
      unlock: 15,
      levels: [14, 24],
      pool: { clefairy: 100 }, // só clefairy
      label: 'down',
    },

    {
      id: 'rock-tunnel',
      name: 'Rock Tunnel',
      region: 'kanto',
      kind: 'caverna',
      at: [22, -4],
      // links: ['pewter', 'viridian'],
      unlock: 15,
      levels: [14, 24],
      pool: { clefairy: 100 }, // só clefairy
      label: 'right',
    },

    {
      id: 'power-plant',
      name: 'Power Plant',
      region: 'kanto',
      kind: 'caverna',
      at: [23, -3],
      // links: ['pewter', 'viridian'],
      unlock: 15,
      levels: [14, 24],
      pool: { clefairy: 100 }, // só clefairy
      label: 'right',
    },

    {
      id: 'victory-road',
      name: 'Victory Road',
      region: 'kanto',
      kind: 'caverna', // bioma caverna (Dusk Ball funciona aqui)
      at: [-3, -2],
      unlock: 1,
      levels: [10, 16],
      pool: {},
      label: 'left',
    },

    {
      id: 'victory-road-2',
      name: 'Victory Road',
      region: 'kanto',
      kind: 'rota',
      path: [
        [-3, -2],
        [-3, -6],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'mt-silver',
      name: 'Mt. Silver',
      region: 'kanto',
      kind: 'caverna', // bioma caverna (Dusk Ball funciona aqui)
      at: [-9, 4],
      unlock: 1,
      levels: [10, 16],
      pool: {},
      label: 'left',
    },

    {
      id: 'route-1',
      name: 'Rota 1',
      region: 'kanto',
      kind: 'rota',
      path: [
        [3, 10],
        [3, 4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-2',
      name: 'Rota 2',
      region: 'kanto',
      kind: 'rota',
      path: [
        [3, 4],
        [3, -4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-3',
      name: 'Rota 3',
      region: 'kanto',
      kind: 'rota',
      path: [
        [3, -4],
        [9, -4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'up', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-4',
      name: 'Rota 4',
      region: 'kanto',
      kind: 'rota',
      path: [
        [9, -4],
        [15, -4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'up', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-5',
      name: 'Rota 5',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, -4],
        [15, 1],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-6',
      name: 'Rota 6',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, 1],
        [15, 6],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-7',
      name: 'Rota 7',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, 1],
        [10, 1],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-8',
      name: 'Rota 8',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, 1],
        [22, 1],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'up', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-9',
      name: 'Rota 9',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, -4],
        [22, -4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'up', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-10',
      name: 'Rota 10',
      region: 'kanto',
      kind: 'rota',
      path: [
        [22, -4],
        [22, 1],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-11',
      name: 'Rota 11',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, 6],
        [22, 6],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-12',
      name: 'Rota 12',
      region: 'kanto',
      kind: 'rota',
      path: [
        [22, 1],
        [22, 9],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'right', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-13',
      name: 'Rota 13',
      region: 'kanto',
      kind: 'rota',
      path: [
        [22, 9],
        [18, 9],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-14',
      name: 'Rota 14',
      region: 'kanto',
      kind: 'rota',
      path: [
        [18, 12],
        [18, 9],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-15',
      name: 'Rota 15',
      region: 'kanto',
      kind: 'rota',
      path: [
        [14, 12],
        [18, 12],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'top', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-16',
      name: 'Rota 16',
      region: 'kanto',
      kind: 'rota',
      path: [
        [10, 1],
        [8, 1],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-17',
      name: 'Rota 17',
      region: 'kanto',
      kind: 'rota',
      path: [
        [8, 1],
        [8, 12],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-18',
      name: 'Rota 18',
      region: 'kanto',
      kind: 'rota',
      path: [
        [8, 12],
        [14, 12],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-19',
      name: 'Rota 19',
      region: 'kanto',
      kind: 'rota',
      path: [
        [9, 16],
        [14, 16],
        [14, 12],
      ],
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-21',
      name: 'Rota 21',
      region: 'kanto',
      kind: 'rota',
      path: [
        [3, 10],
        [3, 16],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-22',
      name: 'Rota 22',
      region: 'kanto',
      kind: 'rota',
      path: [
        [3, 4],
        [-3, 4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-23',
      name: 'Rota 23',
      region: 'kanto',
      kind: 'rota',
      path: [
        [-3, 4],
        [-3, -2],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-28',
      name: 'Rota 28',
      region: 'kanto',
      kind: 'rota',
      path: [
        [-3, 4],
        [-9, 4],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-20',
      name: 'Rota 20',
      region: 'kanto',
      kind: 'rota',
      path: [
        [9, 16],
        [3, 16],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'down', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-24',
      name: 'Rota 24',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, -4],
        [15, -9],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },

    {
      id: 'route-25',
      name: 'Rota 25',
      region: 'kanto',
      kind: 'rota',
      path: [
        [15, -9],
        [20, -9],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'up', // sem label, rota em pé mostra o nome do lado direito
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
    // ---------- Região 3: EXEMPLOS (referência pra modelar; apague quando não precisar) ----------
    // A area dessa região foi definida à mão lá em REGIONS: [0, 24, 32, 45].

    // Cidades: quadrados, sem selvagens. label = lado do nome ('right' é o padrão).
    {
      id: 'ex_cidade',
      name: 'Cidade',
      region: 'exemplos',
      kind: 'cidade',
      at: [6, 29],
      label: 'up', // nome em cima
    },
    {
      id: 'ex_vila',
      name: 'Vila',
      region: 'exemplos',
      kind: 'cidade',
      at: [6, 38],
      label: 'left', // nome à esquerda
    },
    {
      id: 'ex_porto',
      name: 'Porto',
      region: 'exemplos',
      kind: 'cidade',
      at: [17, 29],
      label: 'up',
      // ligação com curva: passa pelos pontos do via (cada trecho reto) até chegar no Alto
      links: [
        {
          to: 'ex_alto',
          via: [
            [20, 29],
            [20, 33],
          ],
        },
      ],
    },
    {
      id: 'ex_alto',
      name: 'Alto',
      region: 'exemplos',
      kind: 'cidade',
      at: [26, 33],
      label: 'right', // nome à direita
    },
    {
      id: 'ex_ilha',
      name: 'Ilha',
      region: 'exemplos',
      kind: 'cidade',
      at: [21, 42],
      label: 'down', // nome embaixo
      links: ['ex_vulcao'], // ligação simples: um L (anda na horizontal e depois sobe até o vulcão)
    },

    // Rotas como caminho (path): de um ponto a outro, cada trecho reto. Liga as cidades sem precisar de links.
    {
      id: 'ex_rota1',
      name: 'Rota Reta',
      region: 'exemplos',
      kind: 'rota',
      path: [
        [6, 38],
        [6, 29],
      ], // só 2 pontos: reta
      unlock: 1,
      levels: [2, 6],
      pool: { pidgey: 40, rattata: 30 }, // espécies que não existem no species.js são ignoradas
      label: 'left', // sem label, rota em pé mostra o nome do lado direito
    },
    {
      id: 'ex_rota2',
      name: 'Rota Curva',
      region: 'exemplos',
      kind: 'rota',
      path: [
        [6, 29],
        [9, 29],
        [9, 27],
        [13, 27],
        [13, 29],
        [17, 29],
      ], // vários pontos = várias curvas (rota deitada mostra o nome em cima)
      unlock: 1,
      levels: [4, 9],
      pool: {},
    },
    {
      id: 'ex_mar',
      name: 'Rota do Mar',
      region: 'exemplos',
      kind: 'agua', // rota de água: caminho azul, bioma lago (tem poças pra pescar)
      path: [
        [17, 29],
        [17, 36],
        [21, 36],
        [21, 42],
      ],
      unlock: 1,
      levels: [8, 14],
      pool: {},
      label: 'left',
    },

    // Lugares (círculos), ligados por links.
    {
      id: 'ex_caverna',
      name: 'Caverna',
      region: 'exemplos',
      kind: 'caverna', // bioma caverna (Dusk Ball funciona aqui)
      at: [10, 34],
      links: [{ to: 'ex_vila', bend: 'v' }], // L ao contrário: desce primeiro e depois vai pro lado
      unlock: 1,
      levels: [10, 16],
      pool: {},
      label: 'up',
    },
    {
      id: 'ex_fundo',
      name: 'Mar Fundo',
      region: 'exemplos',
      kind: 'agua', // ponto de água
      at: [11, 42],
      links: [{ to: 'ex_vila', water: true }], // ligação de água (azul)
      unlock: 1,
      levels: [12, 18],
      pool: {},
      label: 'right',
    },
    {
      id: 'ex_lago',
      name: 'Lago',
      region: 'exemplos',
      kind: 'rota',
      biome: 'lago', // rota em ponto, com o bioma trocado
      at: [26, 26],
      links: ['ex_alto'], // mesma coluna: a ligação é uma reta
      unlock: 1,
      levels: [6, 12],
      pool: {},
      label: 'right', // rota em ponto só mostra o nome se tiver label
    },
    {
      id: 'ex_vulcao',
      name: 'Vulcão',
      region: 'exemplos',
      kind: 'lugar',
      biome: 'vulcao',
      at: [29, 38],
      unlock: 30, // bloqueado até o líder chegar no NV 30 (fica cinza no mapa)
      levels: [28, 34],
      pool: {},
      label: 'up',
    },
  ];

  const api = { REGIONS, ZONES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RegionData = api;
})(typeof window !== 'undefined' ? window : globalThis);
