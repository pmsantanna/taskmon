// Eventos de história: acontecem uma vez por jogo, quando a equipe chega num lugar.
//
// Cada evento:
//   id      identificador (fica em state.story quando acontece)
//   zone    id do lugar (shared/regions.js) onde acontece
//   need    opcional: { gym: 'id' } (insígnia), { item: 'id' } (item na mochila), { story: 'id' } (outro evento
//           antes) e/ou { champion: true } (depois de vencer a Liga / Elite dos Quatro)
//   lines   falas, em ordem: ['Quem', 'texto'] (quem vazio = narração)
//   give    opcional: item que você ganha no fim (id do SHOP do game.js; item-chave não se gasta)
//   got     opcional: frase de baixo do aviso do item
//   call    opcional: aviso quando o evento fica disponível por vencer a Liga (ex.: "o Bill quer falar com você")
//
// Na faixa, a equipe para, as falas aparecem uma de cada vez e o item aparece no fim. Console de testes:
// "historia" lista os eventos e "historia reset" deixa todos pra acontecer de novo.

(function (root) {
  'use strict';

  const STORY = [
    {
      id: 'ss_ticket',
      zone: 'bills-house',
      need: { champion: true }, // pós-Liga: só depois de vencer a Elite dos Quatro
      call: "O Bill quer falar com você: passe na Bill's House (MAPA)",
      lines: [
        ['Bill', 'Ei, aqui! Sou o Bill, o maníaco por Pokémon. Então você é o novo Campeão!'],
        ['Bill', 'Um teste no meu teletransportador deu errado e eu virei um Pokémon!'],
        ['Bill', 'Ufa, voltei ao normal! Valeu por me ajudar a ligar a máquina.'],
        ['Bill', 'Me deram um ticket pro S.S. Anne, mas eu não curto navio. Fica com ele!'],
      ],
      give: 'ss_ticket',
      got: 'O S.S. Anne sai de Vermilion e leva até a Faraway Island (MAPA)',
    },
    {
      id: 'faraway_island',
      zone: 'faraway-island',
      need: { item: 'ss_ticket' },
      lines: [
        ['', 'O S.S. Anne deixou você na Faraway Island e seguiu viagem.'],
        ['', 'O mato alto balança sozinho, mesmo sem vento…'],
      ],
    },
  ];

  const api = { STORY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StoryData = api;
})(typeof window !== 'undefined' ? window : globalThis);
