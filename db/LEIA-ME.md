# Pasta db/ (banco de dados do jogo)

Coloque aqui os arquivos de dados. O nome do arquivo não importa: o tipo é reconhecido pelo conteúdo.
Extensões lidas: `.txt`, `.h`, `.c`, `.inc` e `.json`.

| Conteúdo | Reconhecido por | O que o jogo usa |
|---|---|---|
| Evoluções | `[SPECIES_X] = {{EVO_LEVEL, 16, SPECIES_Y}, ...}` | Evoluções de cada espécie |
| Golpes por nível | `static const u16 sXLevelUpLearnset[] = { LEVEL_UP_MOVE(1, MOVE_Y), ... }` | Golpes aprendidos por nível |
| Espécies (atributos) | `[SPECIES_X] = { .baseHP = 45, .baseAttack = 49, ... .types = {...} ... }` | Atributos base, tipos, XP, captura (se o `species.js` não tiver), sexo, grupos de ovo e carinho inicial |
| Golpes | `[MOVE_X] = { .effect = EFFECT_Y, .power = 40, .type = TYPE_Z, .accuracy, .pp, ... }` | Golpes que ainda não existem no `moves.js` |
| Nomes de golpe (opcional) | `[MOVE_X] = _("NOME"),` | Nome dos golpes do banco (sem ele, vem do id: `quick_attack` = Quick Attack) |
| Fichas da Dex | `[NATIONAL_DEX_X] = { .categoryName = _("SEED"), .height = 7, .weight = 69, .description = gXPokedexText }` | Categoria, altura e peso (os dois em décimos: 7 = 0,7 m, 69 = 6,9 kg) |
| Textos da Dex | `const u8 gXPokedexText[] = _("..." "...");` | Descrição da Dex |
| MTs e MOs | `[SPECIES_X] = TMHM_LEARNSET(TMHM(TM06_TOXIC) \| TMHM(HM01_CUT) ...)` | Quem aprende cada MT/MO |
| Encontros | JSON `{ "wild_encounter_groups": [ { "fields": [...], "encounters": [ { "map": "MAP_ROUTE1", "land_mons": {...} } ] } ] }` | Bichos selvagens de cada lugar, com chance e nível |
| Itens | JSON `{ "items": [ { "english", "itemId", "price", "holdEffect", ... } ] }` | Remédios, pedras e itens de segurar |
| Treinadores | `[TRAINER_X] = { .trainerClass = ..., .trainerName = _("NOME"), .party = ... sParty_X }` (o `trainers.h`) | Nome e classe de cada treinador e qual time é dele |
| Habilidades | `gAbilityNames[...] = { [ABILITY_X] = _("NOME") }` e as descrições (o `abilities.h`, aqui `habilidades.h`) | Nome e descrição de cada habilidade; quem tem qual vem do `.abilities` das espécies |
| Times de treinador | `static const struct ... sParty_X[] = { { .lvl = 12, .species = SPECIES_Y, .moves = {...} }, ... };` (o `trainer_parties.h`) | Espécies, níveis, IVs, item segurado e golpes de cada time |
| Efeitos (opcional) | JSON `{ "ITEM_POTION": { "heal": 20 }, ... }` | Efeito de item escrito à mão (vence o da descrição) |

Depois de mudar algo aqui, rode `npm run db` (o `npm start`, o `npm run dist` e o `npm run validar` já rodam
sozinhos). Ele gera `shared/db-data.js`, que o jogo carrega. Sem arquivos aqui, o jogo usa só o `species.js`.

## Como os dados entram no jogo

- Golpes: os do banco entram só se ainda não existem no `moves.js` (os de lá, com nome e mecânica escritos à
  mão, vencem). Categoria pelo tipo, como nos portáteis antigos (fogo, água, planta, elétrico, psíquico, gelo,
  dragão e sombrio = mágico). Os efeitos viram os daqui: status (com a chance), subir/baixar atributo, dreno,
  recuo, cura, descanso, proteger, recarga, carga (Raio Solar, Voar...), semente, crítico alto, prioridade,
  vários acertos (vira poder médio), dano fixo, nocaute (só em quem tem nível menor ou igual) e autodestruir.
  Também: congelar (não age; 20% de descongelar por turno; golpe de fogo descongela; tipo gelo não congela),
  confusão (2 a 5 turnos, metade das vezes se machuca; Swagger/Flatter/Teeter Dance/Thrash), recuar (Bite,
  Headbutt, Fake Out só no primeiro turno, Snore só dormindo), prender (Wrap, Fire Spin: 1/16 do HP por 2 a 5
  turnos; Rapid Spin solta), Tri Attack, Jump Kick (errou, se machuca), poder pela vida (Flail, Eruption), pelo
  carinho (Return, Frustration), Facade, False Swipe (deixa com 1 de HP), Magnitude, Present, Endeavor,
  Reflect/Light Screen (metade do dano por 5 turnos), Haze, Belly Drum, Pain Split, Endure, Memento, Metronome,
  Splash, Dream Eater (só em quem dorme), Spikes (até 3 camadas no chão do outro lado: quem entra perde 1/8,
  1/6 ou 1/4 do HP; voador não pisa; Rapid Spin varre) e Transform (copia forma, tipos, atributos menos o HP,
  estágios e golpes com 5 PP do alvo, até sair da luta; o bicho salvo não muda). Stealth Rock não existe no
  banco da 3ª geração: vem do jogo (1/8 do HP × a fraqueza a Pedra), ensinada pela `mt51` (à venda, Pedra e
  Terra); Toxic Spikes também (até 2 camadas: envenena, com 2 gravemente; Veneno recolhe), pela `mt52` (à
  venda, Veneno); Sticky Web também (−1 de Velocidade em quem entra, voador não pisa), pela `mt53` (à venda,
  Inseto). Toxic envenena gravemente (o dano cresce 1/16 por turno na luta). O que ainda não tem mecânica fica como golpe simples; o
  `npm run validar` lista quais.
- MTs e MOs: as do banco substituem as do jogo. `TM06_TOXIC` vira a `mt06` (Toxic) e `HM01_CUT` a `mo01`; quem
  aprende é a lista do arquivo; preço = preço do item `ITEM_TM06` no arquivo de itens / 10. Sem preço, ela não
  vai pra loja e cai em qualquer lugar. Golpe que não existe (nem no `moves.js` nem no banco) fica de fora.
- Encontros: cada lugar do `regions.js` é casado com os mapas do arquivo pelo id ou pelo nome (`rota_1` =
  `MAP_ROUTE1`; `mt_moon` junta `MAP_MT_MOON_1F`, `_B1F`, `_B2F`; sufixos `NORTH`, `SOUTH`, `EAST`, `WEST`,
  `CENTER` também juntam). Pra escolher na mão, ponha `encounters: 'MAP_X'` (ou uma lista) no lugar. Grama/caverna
  usa `land_mons`; lugar de água (ou sem grama) usa `water_mons`; `fishing_mons` vira a pesca do lugar. A versão
  sai de `version` da região (`'FireRed'` se não tiver; mapas sem versão valem pra todas).
  **Tudo soma**: a chance de cada slot (em %, ex. 20) + o `pool` do lugar no `regions.js` + o `zones` das
  espécies. Ex.: o banco dá `pidgey: 50, rattata: 50` e o `pool` tem `{ pidgey: 20, pikachu: 5 }` → pidgey 70,
  rattata 50, pikachu 5 (de 125). O nível de cada bicho vem do slot (min-max); quem só está no `pool` usa o
  `levels` do lugar.
- Treinadores: só os que um ginásio do `shared/gyms.js` chama (`trainer: 'LEADER_XXXX'`, o id sem `TRAINER_`)
  entram no jogo. O time sai do `trainer_parties.h` na ordem: espécie, nível, IV (0–255 do decomp, vale pra
  todos os atributos), `heldItem` e `moves` (sem golpes, o bicho usa os 4 últimos que aprendeu até o nível).
  Só com o `trainer_parties.h` (sem o `trainers.h`) cada `sParty_X` vira um treinador com id `X`.
- Dex: categoria, altura, peso e texto vêm do banco; habitat e do que gosta continuam no `species.js`.

- As espécies continuam sendo as do `shared/species.js` (nome, Dex, captura, sprites...). O banco só preenche
  golpes, evoluções, atributos e tipos de quem já está lá. A espécie é casada pelo id ou pelo nome, sem acento,
  espaço nem pontuação (`SPECIES_NIDORAN_F` = `nidoran_f`, `sMrMimeLevelUpLearnset` = `mr_mime`).
- Golpes: o id vem do nome (`MOVE_LEECH_SEED` -> `leech_seed`) e precisa existir no `shared/moves.js`.
  Os que faltam são ignorados; o `npm run validar` lista quais são, do mais usado pro menos.
- Bolsos da mochila/loja: o `pocket` do arquivo de itens decide as FRUTAS (`POCKET_BERRY_POUCH`); o resto vai
  pelo uso (cápsula, remédio, evolução, esforço, segurar).
- Evoluções: nível; item; carinho (`EVO_FRIENDSHIP`, de dia/noite); troca (vira o **Cabo de Ligação**, à
  venda na Loja, item-chave que não se gasta; com item segurado se for o caso); atributos (`ATK_GT_DEF`...); e personalidade
  (Silcoon/Cascoon: metade vai pra cada lado). Beleza e Shedinja ainda não. Evolução pra espécie que não está no
  `species.js` fica de fora.
- Itens: preço = preço do arquivo / 10. Cápsulas, MTs, itens-chave e cartas ficam de fora (o jogo tem os
  próprios). Remédios ganham o efeito lido da descrição ("by 20 points", "fully restores", "heals ... poison",
  "revives", PP, Doce Raro, vitaminas = +1 de esforço). Itens com efeito de segurar viram itens de segurar
  (bagas que curam HP ou status, Leftovers, Lucky Egg, itens de tipo, Scope Lens, Choice Band, Focus Band...).
  As pedras do banco substituem as pedras do jogo (as antigas na mochila viram as novas).
- Ícone de item: `assets/sprites/items/<id>.png` (ex.: `items/potion.png`).

## Efeitos escritos à mão (`efeitos.json`)

```json
{
  "ITEM_POTION": { "heal": 20 },
  "ITEM_FULL_HEAL": { "cure": "all" },
  "ITEM_REVIVE": { "revive": 0.5 },
  "ITEM_ELIXIR": { "pp": 10, "ppAll": true }
}
```

Campos: `heal` (número ou `"full"`), `cure` (`"all"`, `"veneno"`, `"paralisia"`, `"queimadura"`, `"sono"`, `"congelado"`),
`revive` (fração do HP), `all` (todos da equipe), `pp` (número ou `"full"`), `ppAll`, `level`, `effort`
(`hp`, `atk`, `def`, `mag`, `res`, `spd`).
