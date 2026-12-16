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
//   strategy como a IA do líder joga (opcional; um nome ou uma lista). Todo treinador de ginásio e da Liga já
//            usa a IA esperta: prevê o dano dos dois lados e quem age primeiro, mata quando dá, cura na hora
//            certa e só gasta turno sem atacar quando aguenta o próximo golpe. A estratégia puxa pra um estilo:
//              'hazards'  arma o chão primeiro (Spikes, Stealth Rock, Toxic Spikes, Sticky Web)
//              'status'   prioriza dormir/paralisar/envenenar/queimar
//              'setup'    sobe atributo antes de atacar (até +3) e arrisca mais pra isso
//              'stall'    veneno, cura, proteger, evasão: vence no cansaço
//              'offense'  quase só ataca, o mais forte possível
//   teach    golpes extras pro time do líder, por espécie: { onix: ['stealth_rock'] }. Entram no lugar do
//            golpe que vale menos (ou numa vaga livre). Serve pra dar a ferramenta da estratégia.
//   sets     combos "macabros" (golpes + item) por espécie do time: { raticate: 'endeavor' }. A IA sabe jogar
//            com eles. Os combos (TRAINER_SETS no game.js):
//              endeavor   Focus Sash + Endeavor + Quick Attack: aguenta com 1, iguala o HP e termina
//              desespero  Salac Berry + Endure + Reversal/Flail: aguenta, fica rápido e bate com força máxima
//              laco       Focus Sash + Destiny Bond: quem o nocautear cai junto
//              contra     Focus Sash + Counter + Mirror Coat: devolve o golpe em dobro
//              ohko       Quick Claw + Mind Reader/Lock-On + Fissure/Horn Drill/Sheer Cold: nocaute garantido
//              perish     Leftovers + Perish Song + Mean Look + Protect: os dois caem em 3 turnos
//              sono       Chesto Berry + Rest + Curse: cura tudo e acorda na hora
//              parafusao  Brightpowder + Thunder Wave + Swagger + Double Team: paralisado e confuso
//   items    remédios que o líder usa na luta, um de cada vez: ['hyper_potion', 'full_heal'] ou
//            { hyper_potion: 2 }. Padrão: os do trainers.h (.items). [] = nenhum. A IA usa com HP baixo
//            (se o remédio deixa ele de pé) ou pra curar sono/congelado/paralisia/veneno grave.
//   sprite   sprite do líder na faixa: nome de um PNG em assets/sprites/trainers/ (padrão: o do retrato do
//            banco, ex.: LEADER_BROCK -> trainers/brock.png)
//   intro    fala do líder no começo da luta (opcional)
//   win      fala do líder quando você ganha (opcional)
//   lose     fala do líder quando você perde (opcional)
//
// LEAGUE: a Liga (opcional). Os membros lutam em sequência, SEM curar entre uma luta e outra (dá pra usar
// remédios da mochila); perder ou desistir em qualquer uma volta tudo pro começo.
//   zone     id do lugar do regions.js onde fica a Liga
//   need     insígnias pra entrar (padrão: todas as do GYMS)
//   reward   moedas na primeira vez que vira campeão (padrão: nível mais alto × 100; depois, metade)
//   members  a ordem das lutas; o último é o campeão:
//     { trainer: 'ELITE_FOUR_XXXX', rematch: 'ELITE_FOUR_XXXX_2', title: 'Elite dos Quatro' }
//     trainer  id do treinador no banco (ou uma lista de time, como o team dos ginásios)
//     rematch  time das revanches, depois de virar campeão (opcional)
//     title    o que aparece antes do nome (padrão: Elite dos Quatro; o último, Campeão)
//     strategy, teach, sets, items, sprite  como nos ginásios
//     leader   nome (padrão: o do banco)
//     intro, win, lose  falas (opcionais)
//   O trainer/rematch também pode depender do inicial do jogador, como o rival do jogo original:
//     trainer: { bulbasaur: 'CHAMPION_FIRST_CHARMANDER', charmander: 'CHAMPION_FIRST_SQUIRTLE', ... }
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
      id: 'brock',
      zone: 'pewter',
      trainer: 'LEADER_BROCK',
      badge: 'Insígnia da Rocha',
      tm: 'mt39',
      strategy: 'hazards', // Geodude arma Stealth Rock antes de tudo
      teach: { geodude: ['stealth_rock'] },
      opens: ['rota_3', 'mt-moon', 'rota_4', 'cerulean'],
    },
    {
      id: 'misty',
      zone: 'cerulean',
      trainer: 'LEADER_MISTY',
      badge: 'Insígnia da Cascata',
      tm: 'mt03',
      strategy: 'stall', // Recover com Staryu/Starmie
      opens: [
        'rota_24',
        'rota_25',
        'bills-house',
        'rota_5',
        'rota_6',
        'vermilion',
      ],
    },
    {
      id: 'lt_surge',
      zone: 'vermilion',
      trainer: 'LEADER_LT_SURGE',
      badge: 'Insígnia do Trovão',
      tm: 'mt34',
      strategy: 'status', // Thunder Wave em todo mundo
      sets: { raichu: 'parafusao' },
      opens: [
        'rota_11',
        'rota_9',
        'rota_10',
        'rock-tunnel',
        'lavender',
        'rota_8',
        'rota_7',
        'celadon',
      ],
    },
    {
      id: 'erika',
      zone: 'celadon',
      trainer: 'LEADER_ERIKA',
      badge: 'Insígnia do Arco-Íris',
      tm: 'mt19',
      strategy: 'status', // pós: sono, paralisia, veneno
      opens: [
        'rota_12',
        'rota_13',
        'rota_14',
        'rota_15',
        'rota_16',
        'rota_17',
        'rota_18',
        'fuschia',
        'safari-zone',
      ],
    },
    {
      id: 'koga',
      zone: 'fuschia',
      trainer: 'LEADER_KOGA',
      badge: 'Insígnia da Alma',
      tm: 'mt06',
      strategy: ['stall', 'hazards'], // Toxic Spikes + Toxic + Minimize/Acid Armor
      teach: { koffing: ['toxic_spikes'] },
      sets: { weezing: 'laco' },
      opens: [
        'saffron',
        'power-plant',
        'rota_19',
        'rota_20',
        'seafoam-islands',
      ],
    },
    {
      id: 'sabrina',
      zone: 'saffron',
      trainer: 'LEADER_SABRINA',
      badge: 'Insígnia do Pântano',
      tm: 'mt04',
      strategy: 'setup', // Calm Mind antes de bater
      sets: { mrmime: 'contra' },
      opens: ['cinnabar', 'rota_21'],
    },
    {
      id: 'blaine',
      zone: 'cinnabar',
      trainer: 'LEADER_BLAINE',
      badge: 'Insígnia do Vulcão',
      tm: 'mt38',
      strategy: 'offense',
      opens: ['mt-ember'],
    },
    {
      id: 'giovanni',
      zone: 'viridian',
      trainer: 'LEADER_GIOVANNI',
      need: 7,
      badge: 'Insígnia da Terra',
      tm: 'mt26',
      strategy: ['hazards', 'offense'], // Rhyhorn arma Stealth Rock e o resto bate forte
      teach: { rhyhorn: ['stealth_rock'] },
      sets: { dugtrio: 'ohko' },
      opens: ['victory-road', 'indigo-plateau', 'cerulean-cave', 'mt-silver'],
    },
  ];

  // Liga Pokémon no Indigo Plateau, como no FireRed. O rival (Campeão) usa o time com o inicial que vence o
  // seu (você com Bulbasaur, ele com Charmander). Revanche: os times _2 do banco (os do pós-jogo).
  const LEAGUE = {
    zone: 'indigo-plateau',
    name: 'Liga',
    members: [
      {
        trainer: 'ELITE_FOUR_LORELEI',
        rematch: 'ELITE_FOUR_LORELEI_2',
        sets: { lapras: 'perish' },
      },
      {
        trainer: 'ELITE_FOUR_BRUNO',
        rematch: 'ELITE_FOUR_BRUNO_2',
        strategy: 'offense',
        sets: { hitmonchan: 'contra' },
      },
      {
        trainer: 'ELITE_FOUR_AGATHA',
        rematch: 'ELITE_FOUR_AGATHA_2',
        strategy: 'status',
        sets: { gengar: 'laco' },
      },
      {
        trainer: 'ELITE_FOUR_LANCE',
        rematch: 'ELITE_FOUR_LANCE_2',
        strategy: ['setup', 'offense'],
      },
      {
        title: 'Campeão',
        leader: 'Gary', // no banco o rival se chama TERRY
        trainer: {
          bulbasaur: 'CHAMPION_FIRST_CHARMANDER',
          charmander: 'CHAMPION_FIRST_SQUIRTLE',
          squirtle: 'CHAMPION_FIRST_BULBASAUR',
        },
        rematch: {
          bulbasaur: 'CHAMPION_REMATCH_CHARMANDER',
          charmander: 'CHAMPION_REMATCH_SQUIRTLE',
          squirtle: 'CHAMPION_REMATCH_BULBASAUR',
        },
      },
    ],
  };

  const api = { GYMS, LEAGUE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GymData = api;
})(typeof window !== 'undefined' ? window : globalThis);
