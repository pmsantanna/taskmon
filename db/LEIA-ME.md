# Pasta db/ (banco de dados do jogo)

Coloque aqui os arquivos de dados. O nome do arquivo não importa: o tipo é reconhecido pelo conteúdo.
Extensões lidas: `.txt`, `.h`, `.c`, `.inc` e `.json`.

| Conteúdo | Reconhecido por | O que o jogo usa |
|---|---|---|
| Evoluções | `[SPECIES_X] = {{EVO_LEVEL, 16, SPECIES_Y}, ...}` | Evoluções de cada espécie |
| Golpes por nível | `static const u16 sXLevelUpLearnset[] = { LEVEL_UP_MOVE(1, MOVE_Y), ... }` | Golpes aprendidos por nível |
| Atributos | `[SPECIES_X] = { .baseHP = 45, .baseAttack = 49, ... .type1 = TYPE_Y ... }` | Atributos base e tipos |
| Itens | JSON `{ "items": [ { "english", "itemId", "price", "holdEffect", ... } ] }` | Remédios, pedras e itens de segurar |
| Efeitos (opcional) | JSON `{ "ITEM_POTION": { "heal": 20 }, ... }` | Efeito de item escrito à mão (vence o da descrição) |

Depois de mudar algo aqui, rode `npm run db` (o `npm start`, o `npm run dist` e o `npm run validar` já rodam
sozinhos). Ele gera `shared/db-data.js`, que o jogo carrega. Sem arquivos aqui, o jogo usa só o `species.js`.

## Como os dados entram no jogo

- As espécies continuam sendo as do `shared/species.js` (nome, Dex, captura, sprites...). O banco só preenche
  golpes, evoluções, atributos e tipos de quem já está lá. A espécie é casada pelo id ou pelo nome, sem acento,
  espaço nem pontuação (`SPECIES_NIDORAN_F` = `nidoran_f`, `sMrMimeLevelUpLearnset` = `mr_mime`).
- Golpes: o id vem do nome (`MOVE_LEECH_SEED` -> `leech_seed`) e precisa existir no `shared/moves.js`.
  Os que faltam são ignorados; o `npm run validar` lista quais são, do mais usado pro menos.
- Evoluções: nível; item; carinho (`EVO_FRIENDSHIP`, de dia/noite); troca (vira o **Cabo de Ligação**, à
  venda na Loja; com item segurado se for o caso); atributos (`ATK_GT_DEF`...); e personalidade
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

Campos: `heal` (número ou `"full"`), `cure` (`"all"`, `"veneno"`, `"paralisia"`, `"queimadura"`, `"sono"`),
`revive` (fração do HP), `all` (todos da equipe), `pp` (número ou `"full"`), `ppAll`, `level`, `effort`
(`hp`, `atk`, `def`, `mag`, `res`, `spd`).
