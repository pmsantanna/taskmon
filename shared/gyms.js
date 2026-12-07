// Ginásios e insígnias. Arquivo de DADOS, no mesmo esquema do species.js e do regions.js: o jogo lê
// daqui; nada de regra mora aqui. Sem ginásios (lista vazia) não há insígnias e os lugares abrem só por
// nível, como antes.
//
// GYMS: na ordem das insígnias (a 1ª da lista é a insígnia 1).
//   id       identificador (fica no save; não troque depois de jogar)
//   zone     id da cidade do regions.js onde fica o ginásio (o desafio aparece lá: card da faixa e MAPA)
//   trainer  id do líder no banco, sem o TRAINER_ (ex.: 'LEADER_XXXX'). Com o trainers.h e o
//            trainer_parties.h do decomp na pasta db/ (npm run db), o nome e o time vêm de lá:
//            espécies, níveis, golpes, item segurado e IVs, como no jogo original.
//   team     (no lugar do trainer, ou pra trocar o time do banco) a lista do time, na ordem em que entra:
//            [{ species: 'id', level: 12, moves: ['id', ...], held: 'item' }]  (moves e held são opcionais;
//            sem moves, o bicho usa os 4 últimos golpes que aprendeu até o nível)
//   leader   nome do líder (padrão: o do banco)
//   badge    nome da insígnia (padrão: 'Insígnia N')
//   type     tipo do ginásio: a cor da insígnia (padrão: o tipo mais comum do time)
//   reward   moedas na primeira vitória (padrão: nível mais alto do time × 50; revanche dá 1/4)
//   tm       MT de prêmio na primeira vitória (ex.: 'mt39')
//   opens    lugares que só abrem com essa insígnia: ['id', ...] (além do unlock de cada lugar)
//   need     insígnias que precisa ter pra desafiar (ex.: 7 no último ginásio; padrão 0)
//   rematch  false = não dá pra lutar de novo depois de ganhar (padrão: dá, por EXP e moedas)
//   intro    fala do líder no começo da luta (opcional)
//   win      fala do líder quando você ganha (opcional)
//   lose     fala do líder quando você perde (opcional)
//
// No regions.js, o unlock de um lugar também aceita insígnias:
//   unlock: 12                                 nível do líder (como antes)
//   unlock: { badges: 2 }                      precisa de 2 insígnias (quaisquer)
//   unlock: { gym: 'id' }                      precisa da insígnia desse ginásio
//   unlock: { level: 20, badges: 3 }           as duas coisas
//
// Exemplo (apague as barras do começo das linhas e troque pelos seus):
//   {
//     id: 'ginasio1',
//     zone: 'id-da-cidade',
//     trainer: 'LEADER_XXXX',
//     badge: 'Insígnia Tal',
//     tm: 'mt39',
//     opens: ['id-da-rota-seguinte'],
//   },

(function (root) {
  'use strict';

  // Kanto, na ordem do FireRed. Times, nomes e golpes vêm do trainers.h + trainer_parties.h (pasta db/).
  // O que cada insígnia abre segue o caminho do jogo original (ajuste à vontade). Sem insígnia: Pallet,
  // Viridian, Pewter, as rotas 1, 2 e 22 e a Viridian Forest (que ainda pede NV 15 no regions.js).
  const GYMS = [
    {
      id: 'brock', zone: 'pewter', trainer: 'LEADER_BROCK',
      badge: 'Insígnia da Rocha', tm: 'mt39',
      opens: ['rota_3', 'mt-moon', 'rota_4', 'cerulean'],
    },
    {
      id: 'misty', zone: 'cerulean', trainer: 'LEADER_MISTY',
      badge: 'Insígnia da Cascata', tm: 'mt03',
      opens: ['rota_24', 'rota_25', 'bills-house', 'rota_5', 'rota_6', 'vermilion'],
    },
    {
      id: 'lt_surge', zone: 'vermilion', trainer: 'LEADER_LT_SURGE',
      badge: 'Insígnia do Trovão', tm: 'mt34',
      opens: ['rota_11', 'rota_9', 'rota_10', 'rock-tunnel', 'lavender', 'rota_8', 'rota_7', 'celadon'],
    },
    {
      id: 'erika', zone: 'celadon', trainer: 'LEADER_ERIKA',
      badge: 'Insígnia do Arco-Íris', tm: 'mt19',
      opens: ['rota_12', 'rota_13', 'rota_14', 'rota_15', 'rota_16', 'rota_17', 'rota_18', 'fuschia', 'safari-zone'],
    },
    {
      id: 'koga', zone: 'fuschia', trainer: 'LEADER_KOGA',
      badge: 'Insígnia da Alma', tm: 'mt06',
      opens: ['saffron', 'power-plant', 'rota_19', 'rota_20', 'seafoam-islands'],
    },
    {
      id: 'sabrina', zone: 'saffron', trainer: 'LEADER_SABRINA',
      badge: 'Insígnia do Pântano', tm: 'mt04',
      opens: ['cinnabar', 'rota_21'],
    },
    {
      id: 'blaine', zone: 'cinnabar', trainer: 'LEADER_BLAINE',
      badge: 'Insígnia do Vulcão', tm: 'mt38',
    },
    {
      id: 'giovanni', zone: 'viridian', trainer: 'LEADER_GIOVANNI', need: 7,
      badge: 'Insígnia da Terra', tm: 'mt26',
      opens: ['victory-road', 'indigo-plateau', 'cerulean-cave', 'mt-silver'],
    },
  ];

  const api = { GYMS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymData = api;
})(typeof window !== 'undefined' ? window : globalThis);
