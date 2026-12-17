# Taskmon

Joguinho idle de criaturas que mora logo acima da barra de tarefas do Windows. Sua equipe anda,
encontra criaturas selvagens, batalha sozinho, ganha XP, evolui e captura bichos novos
enquanto você trabalha.

## Rodando

Precisa de [Node.js](https://nodejs.org) 18 ou mais novo.

```bash
npm install
npm start
```

O `koffi` (dependência) fala direto com o Windows: mantém a faixa no topo sem piscar e lê o botão
do mouse como reforço do clique. Ele já vem compilado no pacote do npm, sem baixar nada do GitHub.
Se faltar, a faixa funciona igual, só sem esses reforços.

### Atrás do proxy da empresa

O `npm install` do Electron baixa um binário do GitHub, e o proxy corporativo costuma
barrar essa parte. Se travar ou falhar no `electron/install.js`:

```powershell
npm config set proxy http://SEU_PROXY:PORTA
npm config set https-proxy http://SEU_PROXY:PORTA
$env:ELECTRON_GET_USE_PROXY = "true"
$env:GLOBAL_AGENT_HTTPS_PROXY = "http://SEU_PROXY:PORTA"
npm install
```

### Gerar o instalador e o .exe portátil

```bash
npm run dist              # os dois (rode no Windows)
npm run dist:instalador   # só o instalador: dist/Taskmon-Instalador-x.y.z.exe
npm run dist:portatil     # só o portátil:   dist/Taskmon-Portatil-x.y.z.exe (não instala nada)
```

O **instalador** é um assistente completo (NSIS Modern UI 2), em português e com a arte do jogo:
boas-vindas, instalar só pra você ou pra todos os usuários, escolher a pasta, progresso e conclusão com
"Abrir o Taskmon agora". Cria atalhos na área de trabalho e no Menu Iniciar e aparece em Adicionar/Remover
Programas; os atalhos apontam direto pro ícone do jogo (`resources\icon.ico`). O desinstalador avisa que o progresso fica guardado em `%APPDATA%\taskmon` (não apaga o save).

- Textos das telas: `build/installer.nsh`. Imagens (barra da esquerda 164×314, faixa do topo 150×57 e
  o `icon.ico`): `python tools/arte-instalador.py` refaz tudo a partir do `assets/icon.png` e das texturas.
- A versão do instalador vem do `version` do `package.json`.
- Gerar no Linux/macOS precisa do Wine (o electron-builder roda o instalador pra extrair o desinstalador).

### Gerar pelo WSL + Docker (sem o EPERM do Windows)

Em máquina da empresa, o `npm run dist` no Windows costuma falhar com **EPERM** (bloqueio pra criar
subprocesso). O `scripts/build-docker.sh` faz o mesmo build dentro do Docker, na imagem oficial
`electronuserland/builder:wine`, e os `.exe` saem no `dist/` de sempre:

```bash
./scripts/build-docker.sh                  # os dois (no WSL, na pasta do projeto)
./scripts/build-docker.sh dist:instalador  # só o instalador
./scripts/build-docker.sh dist:portatil    # só o portátil
```

No Windows dá pra chamar direto: `scripts\build-docker.cmd` (ele abre o WSL na pasta do projeto).

- **Proxy**: exporte `HTTP_PROXY`/`HTTPS_PROXY` antes, ou copie `scripts/build-docker.env.exemplo` pra
  `scripts/build-docker.env` (fica fora do git) e ponha o proxy lá. O script repassa pro npm, pro download do
  Electron e pro electron-builder. Proxy em `127.0.0.1`/`localhost` (cntlm, px): usa a rede do host sozinho.
- **Certificado da empresa** (erro `self-signed certificate in certificate chain`): exporte o certificado raiz
  (.crt Base64) e aponte `TASKMON_CA_CERT` pra ele.
- Docker que precisa de `sudo`: o script detecta (ou use `TASKMON_DOCKER="sudo docker"`). Docker parado no
  WSL sem Docker Desktop: `sudo service docker start`.
- O `node_modules` do build fica num volume do Docker (`taskmon-node-modules`), separado do seu `node_modules`
  do Windows, e os downloads do Electron/NSIS ficam em cache (`taskmon-electron-cache`,
  `taskmon-electron-builder-cache`): da segunda vez é bem mais rápido. Pra zerar:
  `docker volume rm taskmon-node-modules taskmon-npm-cache taskmon-electron-cache taskmon-electron-builder-cache`.
- Outra imagem (ex.: uma da empresa): `TASKMON_BUILDER_IMAGE=noise-builder:wine ./scripts/build-docker.sh`.

## Como jogar

- **Painéis** (botão da faixa): abre STATUS, EQUIPE e MAPA lado a lado; clique de novo pra fechar.
  Clicar num bicho da faixa também abre, já com ele escolhido no STATUS. **Mochila** abre a EQUIPE.
- **Clique no selvagem** durante a luta pra lançar uma cápsula. Quanto menos HP ele tiver, maior a chance.
- **Captura** acontece **depois de derrotar** o selvagem (ele fica caído uns segundos). Modos (⚙ Ajustes):
  *espécies novas e brilhantes* (padrão) e *capturar todos* lançam sozinhos e tentam até 3 vezes;
  *perguntar* mostra "Capturar?" num balão na faixa e no painel; *só manual* espera você clicar no caído.
  O botão **AUTO** do card da direita liga/desliga a captura automática (desligado = perguntar).
  Se ele **escapar da cápsula**, pode fugir de vez (10%, lendário 25%) ou aparece "Tentar outra?".
  Clicar no selvagem no meio da luta ainda arrisca uma cápsula antes (chance menor com HP alto).
  Dá pra ligar a compra automática de cápsulas.
- **Luta**: o botão **AUTO/TURNO** (o da espada, nos botões de cima da faixa) ou ⚙ Ajustes escolhe o modo.
  *Automática* (padrão): o líder escolhe os golpes sozinho. *Por turnos*: a luta para na sua vez e mostra, no
  lado livre do campo, o painel **GOLPES** (os 4 golpes com cor do tipo e barra de PP; embaixo, o golpe apontado
  com poder e se é efetivo contra o selvagem) e, ao lado, os botões **CÁPSULA**, **ITEM** (remédios que ajudam
  agora), **TROCAR** (outro bicho da equipe entra; o selvagem ataca de graça) e **FUGIR** (sempre foge se for mais
  rápido; senão a chance sobe a cada tentativa). Passando o mouse num botão, uma dica mostra a chance de captura,
  de fuga, os remédios ou a reserva. Nesse modo a faixa fica um pouco mais larga, se precisar, pro painel caber.
  **CÁPSULA** abre a lista das cápsulas que você tem, com a chance de cada uma, pra escolher qual lançar. Na luta
  por turnos o XP é o **padrão dos portáteis** (XP base × nível ÷ 7, na curva média-rápida); na automática ele
  continua reduzido (a curva lenta do idle). Se o líder desmaiar e tiver alguém de pé na equipe, você escolhe quem entra (ou desiste e
  descansa). Recolhida, a faixa abre sozinha na sua vez. A equipe toda se recupera andando.
- **Cápsulas**: Pokeball, Premier, Great, Ultra, Quick (4× nos primeiros 5 s), Timer (melhora com a luta),
  Dusk (de noite ou na caverna), Net (água e inseto), Heal (sai com HP cheio), Luxury, Dive (pescando na
  água ou no Lago), Repeat (espécie já capturada), Nest (nível menor que o do líder), Lure (bicho pescado)
  e Master (nunca falha). Saves antigos têm as cápsulas convertidas sozinhas pros nomes novos.
  Clique no ícone da cápsula no card da faixa pra escolher a **principal** (usada nas capturas e no clique
  no selvagem, que mostra ela como cursor); também dá pra escolher na mochila da EQUIPE. Acabou a principal?
  Usa a mais barata que tiver (nunca a Mestra sozinho). Sprites: `items/<id>.png` (ultra, rapida, mestra...).
- **Soltar** (Baú): filtre por espécie, natureza (é / não é / neutra), faixa de IV %, brilhante e sexo;
  ligue **MARCAR** e clique nos bichos (ou "Marcar filtro") e solte. Trancados 🔒 nunca saem. Como no
  Legends: Arceus, soltar dá itens de esforço (30% por bicho) e algumas moedas.
- O cursor não muda em cima da faixa; só em cima do selvagem que dá pra capturar ele vira a cápsula, e na
  borda aberta (longe do card) vira ↔.
- **Largura**: arraste a borda aberta da faixa (longe do card) pra alargar ou estreitar; com o mouse em cima
  aparece uma abinha com ◂▸, no estilo dos botões da faixa;
  a borda do card fica parada e a largura fica salva (nunca menos que o necessário pra equipe caber). A cena
  se centraliza na largura: a fila, o líder e o selvagem (com o espaço do treinador, ou do menu de golpes na
  luta por turnos) ficam no meio do espaço entre o card e a borda.
- **Arraste a faixa** pelo chão ou pela barrinha recolhida, pra qualquer lugar
  (até pra outro monitor), inclusive descendo por cima da barra de tarefas; a posição fica salva.
  Dois ímãs: encostada em cima da barra, ou com a grama alinhada na linha da barra (a terra por cima dela). **Ctrl + roda do mouse** em cima dela muda o tamanho
  (Pequeno/Médio/Grande/Enorme = 1 a 4 pixels da tela por pixel de arte, sempre inteiro, pra não borrar).
  O card e os botões ficam sempre do lado da borda da tela: na metade esquerda vão pra esquerda;
  passando do meio, vão pra direita e a faixa fica presa na borda direita (quando cresce, cresce pra
  esquerda). Os bichos andam da borda pro meio da tela: a fila começa colada no card e o selvagem
  chega pelo lado aberto. PNG de criatura vale como desenhado olhando pra **esquerda**; só os que olham pra direita precisam de `"facing": "right"` no `sprites.json`.
- **Ícone na bandeja** (perto do relógio): só o essencial: abrir os painéis, voltar a faixa pra posição padrão,
  escolher o monitor (com mais de um), iniciar com o Windows e sair. Mover e mudar a largura se faz arrastando a
  faixa; o **tamanho** (Pequeno a Enorme), a equipe toda na faixa e a pasta de sprites ficam nos **Ajustes**
  (o diagnóstico do mouse também, dentro do modo debug).
- Fechou o app? Ao abrir de novo você ganha o progresso do tempo fora (até 8 h).
- **Golpes**: cada criatura tem até 4, aprendidos por nível ou por MT. No STATUS, **TROCAR** escolhe os
  ativos; clique num golpe pra ver a descrição e clique de novo pra abrir os detalhes.
- **Creche e ovos**: deixe um casal na **Creche** (ovo na EQUIPE); o ovo choca levado na equipe, com o tempo.
- **Ajustes**: engrenagem no topo da EQUIPE. Agrupados em LUTA, CAPTURA, EQUIPE, FAIXA, SPRITES, PROGRESSO e
  DEBUG (escondida até o código Konami). O som fica no botão da barra de cima dos painéis e recolher a faixa,
  no botão dela.
- **MTs**: aba MTs da Loja. Compre ou ache as exclusivas em batalha e ensine pra quem for compatível.
- **Espécies** ficam todas em [`shared/species.js`](shared/species.js): nome, tipos, atributos, captura,
  ovos, evoluções, golpes por nível e ficha da Dex, com os campos explicados no topo do arquivo. A ordem
  do arquivo é a ordem da Dex. Espécie sem pixel art aparece como "?" até ganhar um PNG.
  Pra dizer onde ela aparece, use `zones: { campina: 30, lago: 10 }` (peso em cada zona); zona sem
  ninguém usa todas as formas base. Apagou espécies que estavam no save? Os bichos delas saem sozinhos.
  Errou alguma coisa no arquivo? O erro aparece na própria faixa, com a linha.
- **Evoluções** podem ser por nível, por item (pedras na Loja, usadas na EQUIPE) e com condições (sexo,
  item segurado, zona, dia/noite); com mais de uma, o bicho ramifica. Gotinha vira Maré no NV16 ou
  Tempestade com a Pedra do Trovão; Brotinho vira Ipê de dia ou Dama-da-Noite de noite.
- **Evolução animada** na faixa: o bicho fica branco, a forma antiga e a nova alternam cada vez mais
  rápido, clarão, e a forma nova aparece, com bolinhas de luz girando em volta. Quem evolui (da equipe
  ou do Baú) toma o lugar do líder na faixa durante a animação, fica uns 3 s à mostra (com a etiqueta)
  depois de evoluir e o líder volta. **Evoluir sozinho**
  (Ajustes) desligado: o bicho fica na forma atual com ▲ (na faixa e na EQUIPE) e você evolui pelo botão
  EVOLUIR no STATUS ou na EQUIPE, escolhendo o caminho quando tem mais de um. Durante a luta (com
  selvagem em campo) não dá pra evoluir nem usar pedra/Doce Raro; a evolução por XP da batalha acontece
  no fim dela. Uma evolução com `inBattle: true` no `species.js` (pras megas) pode ser usada na luta;
  com `temporary: true` ela só funciona na luta, não ensina golpes e volta à forma anterior quando a luta acaba.
- **Modo debug** (Ajustes → DEBUG; a seção fica escondida até você digitar o **código Konami** ↑ ↑ ↓ ↓ ← → ← → B A
  em qualquer painel; o código de novo esconde e desliga): Doce Raro (+1 nível) e Pedra Coringa (força qualquer evolução) infinitos na
  mochila da EQUIPE, e multiplicador do XP das batalhas (até 100×).
- **Tipos**: os 18 do original mais "???" (ids no `species.js`: normal, fogo, agua, planta, eletrico, gelo,
  lutador, veneno, terra, voador, psiquico, inseto, pedra, fantasma, dragao, sombrio, aco, fada, misterio),
  com a tabela de fraquezas e imunidades (0×, "Não afeta") do original e dois golpes básicos de cada.
  Cada espécie tem um ou dois tipos, como no original (Capivarão é Normal/Água, Vagalume é
  Elétrico/Voador, Pipa é Normal/Voador, Lampião é Fogo/Elétrico, Boitatá é Fogo/Planta). Contra dois
  tipos os multiplicadores se multiplicam (4× ou ¼×), golpe de qualquer um dos tipos ganha o bônus de
  mesmo tipo e a aba **TIPOS** da Dex mostra fraquezas e resistências.
- Brilhantes: 1 em 256. Lendário escondido no Vulcão. 👀

## Batalha

Turnos no estilo clássico: os dois escolhem um golpe, quem tem **prioridade** age primeiro e,
empatando, o mais **rápido**. Os dois lados lutam sozinhos (uma IA pontua os golpes).

- **Físico** (⚔) usa Ataque × Defesa, **Mágico** (✦) usa Magia × Resistência, **Status** (◐) não causa dano.
- Dano: `((2·Nv/5+2)·Poder·A/D)/50+2`, × 1,5 se o golpe é do tipo da criatura, × tipo (2× super efetivo,
  0,5× pouco efetivo), × 1,5 no crítico, × 0,85–1.
- **Crítico** por estágios: 0 → 1/24, 1 → 1/8, 2 → 1/2, 3+ → sempre (dano ×1,5, ignora quedas do
  atacante e subidas do defensor). Golpe de crítico alto +1, Lente de Mira +1, Concentração +2.
- **Acerto**: precisão do golpe × estágios (precisão do atacante − evasão do alvo, de −6 a +6) × itens.
  Golpes sem precisão (em si mesmo, Debater-se) nunca erram.
- **Estágios** de −6 a +6 em Ataque, Defesa, Magia, Resistência, Velocidade, Precisão e Evasão. Zeram no fim da luta.
- **Status**: queimadura (perde 1/16 do HP por turno, golpe físico causa metade), veneno (perde 1/8),
  paralisia (metade da velocidade, 25% de chance de não agir), sono (1 a 3 turnos sem agir).
  Fogo não se queima, Elétrico não paralisa, Planta é imune a pós. O status some depois da batalha.
- **PP**: cada golpe gasta 1. Voltam aos poucos andando e de vez depois de desmaiar. Sem nenhum PP: Debater-se.
- Com 4 golpes e um novo aprendido, troca o mais fraco sozinho (dá pra desligar em Ajustes).
- **Efeitos de batalha**: cada golpe toca a animação do seu tipo (`assets/sprites/fx/<tipo>.png`, 6 quadros)
  em cima de quem leva, ou de quem usa num golpe em si mesmo (Swords Dance, Recover...). Golpe que erra,
  não afeta ou falha fica sem efeito. Desliga em **Ajustes → Efeitos de batalha**.

Golpes e quem aprende o quê ficam em `shared/moves.js`.

### MTs

22 máquinas reutilizáveis (`TMS` em `shared/moves.js`): 15 vendidas na aba MTs e 7 **exclusivas**
que só caem de batalhas (2,5% por vitória, nas zonas indicadas, até achar todas). Cada MT diz por tipo
e/ou espécie quem pode aprender. Ao ensinar com 4 golpes, você escolhe qual esquecer ou só guarda o novo.

Golpes de MT com mecânica própria: **Proteger** (bloqueia o turno; repetido falha cada vez mais),
**Descanso** (HP cheio e dorme 2 turnos) e **Hiper-Raio** (perde o turno seguinte recarregando: balão
RECARREGANDO…). Golpes com `charge: true` (e um `chargeText`) gastam um turno se preparando, com balão
dourado e brilho, e saem no turno seguinte sem gastar PP de novo. Golpes com `seed` plantam uma semente
que suga o alvo no fim de cada turno e cura quem usou (planta é imune); veja o topo do `moves.js`.

**Armadilhas no chão**: Spikes (até 3 camadas), Stealth Rock (MT51, pra Pedra e Terra) e Toxic Spikes (MT52,
pra Veneno; até 2 camadas) e Sticky Web (MT53, pra Inseto) ficam do lado do alvo pela luta toda (no ginásio/Liga, até o treinador trocar): quem
entra ali leva o dano (Spikes: 1/8, 1/6 ou 1/4 do HP, voador não pisa; Stealth Rock: 1/8 × a fraqueza a Pedra)
ou se envenena (Toxic Spikes: 1 camada envenena, 2 envenenam gravemente; voador não pisa e quem é de Veneno
recolhe os espinhos; Sticky Web: −1 de Velocidade, voador não pisa). **Veneno grave** (também o do Toxic): o dano cresce a cada turno (1/16, 2/16...) e volta
a ser veneno comum quando ele sai da luta. Aparecem como espinhos no chão (os venenosos, roxos), teia no chão e lascas
de pedra flutuando; Rapid Spin varre o próprio lado. A IA só arma o chão quando o outro lado ainda tem quem
entrar (selvagem não troca). **Transform** (Ditto, Mew): copia a forma, os tipos, os atributos (menos o HP),
os estágios e os golpes do alvo (5 PP cada) até sair da luta; o sprite vira o do alvo, meio transparente e
lavado. O bicho salvo não muda.

### Habilidades

Cada bicho tem uma **habilidade** (passiva), sorteada entre as da espécie quando nasce ou é capturado (como a
natureza; evoluindo, vira a habilidade da mesma posição na nova forma). Quem tem qual vem do `.abilities` das
espécies do banco; nome e descrição, do `db/habilidades.h` (o `abilities.h` do decomp). Aparece na EQUIPE
(linha HABILIDADE; passe o mouse no ⓘ pra ver o que faz) e, quando age na luta, o nome sobe em cima do bicho.

- **Ao entrar**: Intimidate (Ataque do oponente −1), Trace (copia a habilidade do oponente).
- **Dano**: Overgrow/Blaze/Torrent/Swarm (1,5× no tipo com 1/3 do HP), Huge/Pure Power (Ataque 2×), Guts,
  Hustle, Marvel Scale, Thick Fat, Battle/Shell Armor (sem crítico), Flash Fire, Compound Eyes.
- **Imunidades**: Levitate (Terra e armadilhas do chão), Volt/Water Absorb (curam 1/4), Flash Fire, Sturdy
  (como nas gerações novas: com HP cheio aguenta com 1 o golpe que nocautearia, toda vez; e imune a nocaute), Soundproof, Insomnia, Vital Spirit, Limber, Immunity, Water Veil, Magma Armor, Own
  Tempo, Inner Focus, Shield Dust, Clear Body, White Smoke, Hyper Cutter, Keen Eye.
- **Contato** (golpe físico): Static, Poison Point, Flame Body, Effect Spore, Rough Skin.
- **Outras**: Synchronize, Rock Head, Liquid Ooze, Damp, Serene Grace, Pressure, Speed Boost, Shed Skin,
  Natural Cure (cura ao trocar), Early Bird, Arena Trap/Shadow Tag/Magnet Pull (prendem: sem TROCAR nem fuga),
  Run Away (sempre foge), Pickup (acha item depois da luta), Stench/Illuminate (no líder: menos/mais selvagens).
- **Clima**: Drizzle, Drought e Sand Stream (clima a luta toda), Swift Swim e Chlorophyll (Velocidade 2×),
  Sand Veil, Rain Dish, Cloud Nine/Air Lock (anulam o clima).
- Sem efeito aqui (avisado no painel): as que dependem do que o jogo não tem (Cute Charm, Oblivious,
  Lightning Rod, Sticky Hold).

### Clima

Chuva, sol forte, tempestade de areia e granizo. Na luta: Água 1,5× e Fogo 0,5× na chuva (o contrário no sol);
areia e granizo tiram 1/16 do HP no fim do turno de quem não é imune (Pedra/Terra/Aço; Gelo); na areia, Pedra
tem Resistência 1,5×. Solar Beam sai sem carga no sol (e com metade do poder em outro clima), Thunder não erra
na chuva (50% no sol), ninguém congela no sol, Weather Ball vira o tipo do clima com poder 100 e Moonlight/
Synthesis/Morning Sun curam 2/3 no sol e 1/4 nos outros. Rain Dance, Sunny Day, Sandstorm e Hail mudam o clima
por 5 turnos; com o mesmo clima já ativo (natural ou não), o golpe falha ("Mas falhou!"). A IA dos treinadores
usa quando o clima ajuda mais ela do que você. O card da faixa mostra o clima atual (ícone e nome; na faixa
recolhida, junto do nome do lugar).

Os lugares têm **clima natural**, sorteado ao chegar e de 3 a 6 minutos depois, e a luta começa com ele: Mt.
Ember e o vulcão com sol, Seafoam com granizo, Safari Zone e Victory Road com areia, lagos e florestas com chuva,
campinas às vezes; cavernas e cidades sem clima. Dá pra mudar por lugar com `clima` no `regions.js` (`'chuva'`
ou `{ chuva: 0.3 }`). Na faixa: chuva caindo, granizo, areia voando e o sol esquentando a cena (só por cima
da cena; o fundo transparente fica intacto). Console: `clima chuva|sol|areia|granizo|nenhum`.

### Treinadores de rota

Andando num lugar com selvagens, às vezes (14% dos encontros, depois das 5 primeiras lutas) quem aparece é um
**treinador** do banco (`trainers.h` + `trainer_parties.h`: Garoto, Caçador de Insetos, Montanhista, Criador de
Aves, Recruta Rocket...), com o time no nível do lugar (até 3 acima, e no máximo 2 acima do seu bicho mais
forte). A luta é como a do ginásio: o time vem um por um, não dá pra capturar e FUGIR desiste (perder = a
equipe descansa). Usa a IA simples, como os selvagens. EXP de treinador (1,5×) e, no fim:

- **moedas**: a taxa da classe × o nível do bicho mais forte (Garoto 8, Montanhista 18, Cavalheiro 35, Dama 50...;
  tabela `ROUTE_CLASSES` no `game.js`);
- **item** (60%): remédio, cápsula ou reviver, melhores conforme o nível (Doce Raro de vez em quando nos fortes);
- **MT** (15%, só na primeira vitória): uma das MTs da loja que você ainda não tem.

Quem desafia (treinador de rota, líder ou Liga) aparece na faixa: entra andando pelo lado aberto, para
atrás do bicho dele com um "!" e fica de lado olhando pra equipe; no fim, fica no chão e vai ficando pra trás.
Sprites em `assets/sprites/trainers/` (sprites de mapa 16×32); o retrato do banco (`.trainerPic`) escolhe
qual (mapa `TRAINER_SPRITE` no `game.js`; um PNG com o id do treinador, ex. `youngster_ben.png`, tem
prioridade; nos ginásios dá pra pôr `sprite` no `gyms.js`).

Cada treinador vencido fica no save (`trainersBeaten`); só volta (revanche: metade das moedas, sem MT) quando
não sobra ninguém novo no nível do lugar. No console de testes: `treinador [id]` (ex.: `treinador YOUNGSTER_BEN`).

### Ginásios e insígnias

Os ginásios ficam no `shared/gyms.js` (arquivo de **dados**, como o `species.js`; vem com os 8 de Kanto, na ordem do FireRed). Cada um diz em
que cidade fica (`zone`), quem é o líder (`trainer: 'LEADER_XXXX'`, lido do banco) e o que abre. Na cidade do
ginásio, o card da faixa e o MAPA mostram o botão **DESAFIAR**:

- O líder manda o time um por um, na ordem do jogo original (espécies, níveis, golpes, item segurado e IVs vêm
  do `trainers.h` + `trainer_parties.h` do decomp na pasta `db/`). Em cima do bicho dele aparece o nome do
  líder e uma bolinha por bicho que falta.
- A luta contra líderes (ginásio e Liga) é **sempre por turnos**, mesmo com o ajuste em AUTO: você escolhe cada
  golpe e quem entra quando alguém desmaia (o botão AUTO/TURNO não troca no meio do desafio). Treinadores de
  rota e selvagens seguem o ajuste.
- Não dá pra capturar (CÁPSULA bloqueada) e FUGIR vira **DESISTIR**. Todo mundo desmaiado = derrota: a equipe descansa e
  dá pra tentar de novo. O status da sua equipe (veneno, sono, paralisia...) continua até o fim do desafio.
- **IA dos treinadores** (ginásios e Liga): prevê o dano dos dois lados e quem age primeiro; mata quando dá
  (com prioridade se você for mais rápido), só gasta turno com armadilha, status ou subir atributo quando aguenta
  o próximo golpe, não repete o que não tem efeito e cura na hora certa, com golpe (Recover...) ou com os
  **remédios do líder** (os do `trainers.h`, ex.: Giovanni 2 Hyper Potion + Full Heal, Elite 2 Full Restore),
  usados antes dos golpes e só quando deixam o bicho de pé por mais um golpe. Cada líder tem uma **estratégia**
  no `gyms.js` (`strategy`: `hazards`, `status`, `setup`, `stall`, `offense`) e pode ganhar golpes pra ela
  (`teach`): Brock e Giovanni armam Stealth Rock, Koga arma Toxic Spikes e vence no veneno, Surge e Erika
  espalham status, Sabrina sobe atributo antes de bater, Blaine e Bruno só atacam. Selvagens continuam com a
  IA simples.
- **Combos** (`sets` no `gyms.js`, lista `TRAINER_SETS` no `game.js`): golpes + item que a IA sabe usar.
  `endeavor` (Focus Sash + Endeavor + Quick Attack), `desespero` (Salac + Endure + Reversal/Flail), `laco`
  (Focus Sash + Destiny Bond), `contra` (Focus Sash + Counter + Mirror Coat), `ohko` (Quick Claw + Mind Reader
  + Fissure/Horn Drill/Sheer Cold), `perish` (Perish Song + Mean Look + Protect), `sono` (Chesto + Rest) e
  `parafusao` (Brightpowder + Thunder Wave + Swagger + Double Team). Vêm com: Surge (Pikachu endeavor), Koga
  (Weezing laço), Sabrina (Mr. Mime contra), Giovanni (Dugtrio OHKO), Lorelei (Lapras perish), Bruno
  (Hitmonchan contra) e Agatha (Gengar laço). Treinador de rota (nível 15+) às vezes aparece com um combo num
  bicho que combina (aviso "Esse treinador parece perigoso…"), e aí usa a IA esperta. Mecânicas que vieram
  junto: Focus Sash (item, à venda), bagas de aperto (Salac, Liechi, Petaya, Ganlon, Apicot, Lansat, Starf),
  Quick Claw, Destiny Bond, Counter, Mirror Coat, Lock-On/Mind Reader, Perish Song, Mean Look (bloqueia
  TROCAR), Rest + Chesto e Endure falhando se repetido. Console: `treinador <id> <combo>`.
- Vitória: a **insígnia** (aparece girando na faixa), moedas (`reward`, padrão nível mais alto × 50; revanche
  dá 1/4), a MT de prêmio (`tm`) e os lugares do `opens` abrem. EXP de treinador = 1,5× (sem moedas nem itens
  por bicho). Revanche liberada, a não ser com `rematch: false`.
- Lugares que dependem de insígnia: `opens` no ginásio, ou no `unlock` do `regions.js`:
  `unlock: { badges: 2 }` (2 insígnias quaisquer), `unlock: { gym: 'id' }` (a desse ginásio) ou
  `unlock: { level: 20, badges: 3 }` (as duas coisas). `unlock: 12` continua sendo só nível.
- `need: 7` no ginásio: só dá pra desafiar com 7 insígnias (o de Viridian, como no original).
- As insígnias aparecem no topo do MAPA. Ícone: `assets/sprites/badges/<id>.png` (ou a pixel art na cor do
  tipo do ginásio).

### Equipe e Baú (arrastar e soltar)

- Na EQUIPE, arraste um slot pra outro pra mudar a ordem (é a ordem da fila atrás do líder na faixa).
- No BAÚ, a equipe aparece em cima: arraste do Baú pra um slot (vazio: entra ali; com a equipe cheia, troca
  de lugar com quem estava, que vai pro Baú) ou de um slot pro Baú. Também dá pra reordenar ali.
- O líder (★) continua sendo escolhido no botão ★ LÍDER. Se ele for pro Baú, a liderança passa pro primeiro
  da equipe; se for trocado por um bicho do Baú, o que chegou vira o líder. Mexer no líder no meio de uma luta
  faz o selvagem fugir; no meio de um desafio (ginásio/Liga) só dá pra reordenar.

### Lendários

Cada lendário mora num lugar e aparece de vez em quando no lugar de um selvagem (1 em 15 encontros):

| Lendário | Onde | Nível | Abre com |
|---|---|---|---|
| Articuno | Seafoam Islands | 50 | Insígnia da Alma (Koga) |
| Zapdos | Power Plant | 50 | Insígnia da Alma (Koga) |
| Moltres | Mt. Ember | 50 | Insígnia do Vulcão (Blaine) |
| Mewtwo | Caverna de Cerulean | 70 | Insígnia da Terra (Giovanni) |
| Mew | Faraway Island | 30 | Ticket do S.S. Anne (presente do Bill depois da Liga) |

- **Uma captura por jogo**: capturado, ele não aparece mais (`state.legendCaught`). Derrotado sem
  capturar, recusado ou fugido, ele ainda volta.
- Mesmo no modo de captura manual, a faixa pergunta "Capturar?" (30 s pra responder); no automático,
  tenta enquanto houver cápsula. Depois de escapar, um lendário foge mais (25%).
- No MAPA, o lugar mostra o lendário com uma ★ (silhueta até você ver).
- O Mew se esconde: na Faraway Island ele aparece no mato, olha pra equipe e foge 3 vezes antes de
  aceitar a luta (`chase: 3`). A ilha não tem outros selvagens.
- Pra mudar: `legendary: { species, level, chance }` no lugar (`shared/regions.js`) e `legendary: true`
  na espécie (`shared/species.js`). No console de testes, `lendario` chama o lendário do lugar.

### Eventos de história (Ticket do S.S. Anne e Faraway Island)

Acontecem uma vez por jogo, quando a equipe chega no lugar (`shared/story.js`): a equipe para, as falas
aparecem uma de cada vez e, se tiver, o item aparece girando no fim.

- **Bill's House**, depois de vencer a Liga (pós-Elite dos Quatro): ao virar Campeão, a faixa avisa que o
  Bill quer falar com você. Lá ele conta que virou Pokémon no teletransportador e dá o **Ticket do S.S.
  Anne** (item-chave, fica na mochila em CHAVE; não está na loja).
- O Ticket abre a **Faraway Island** no MAPA (o S.S. Anne sai de Vermilion), ilha de mato alto sem
  selvagens onde mora o Mew. Na chegada tem uma narração curta.
- Lugar que abre com item: `unlock: { item: 'ss_ticket' }` no `regions.js`. Lugar sem selvagens que não é
  cidade: `wild: false` (com `desc` pro texto do MAPA).
- Novo evento: um item em `STORY` do `shared/story.js` com `zone`, `lines` e, opcional, `need` (insígnia,
  item, outro evento ou `champion: true`), `give` e `call`.
  No console de testes, `historia` lista os eventos e `historia reset` faz acontecerem de novo.

### Liga (Elite dos Quatro e Campeão)

No Indigo Plateau (`LEAGUE` no `shared/gyms.js`), com as 8 insígnias: Lorelei, Bruno, Agatha, Lance e o
Campeão, **em sequência e sem curar** entre as lutas (os remédios da mochila valem). Perder ou desistir em
qualquer uma volta tudo pro começo. Os times vêm do banco (`ELITE_FOUR_*`, `CHAMPION_FIRST_*`); o Campeão usa
o time com o inicial que vence o seu (você com Bulbasaur, ele com Charmander), como no FireRed.

- Vitória: título de **Campeão**, moedas (`reward`, padrão nível mais alto × 100; depois, metade) e a equipe
  entra pro **Hall da Fama** (aparece no MAPA, no Indigo Plateau).
- Revanche: os times `_2` / `CHAMPION_REMATCH_*` do banco (`rematch`), mas só se todas as espécies existirem
  no `species.js`; senão repete o time da primeira vez (o `npm run validar` diz quais faltam).

### Sexo, creche e ovos

- Cada espécie tem uma proporção de fêmeas: iniciais 12,5% (como no original), a maioria 50%, Boitatá sem sexo.
- Na **creche** (2 vagas), um macho e uma fêmea que compartilham um **grupo de ovo** (Campo, Água, Planta,
  Inseto, Mineral, Voador) tentam fazer um ovo a cada 60 s de jogo: 50% se são da mesma linhagem, 25% se não.
- O filhote costuma ser da **linhagem da mãe** (35%) ou **do pai** (20%); nos outros 45% sai **qualquer bicho
  dos grupos de ovo que o casal divide** (formas base, sem lendários): um casal Voador pode dar Pidgey, Spearow,
  Zubat, Doduo, Farfetch'd... É o jeito fácil de achar bichos que não aparecem por perto. O filhote nasce no nível 1, herda **3 IVs** sorteados dos pais (5 se um
  deles segura o **Laço do Destino**) e a **natureza** de quem segura a **Pedra Eterna**. Brilhante: 1 em 256.
- O ovo **só choca levado na equipe**: ocupa uma das 6 vagas, vai no fim da fila na faixa (mais rachado quanto
  mais perto de chocar) e anda com o tempo de jogo. Ovo que chega com a equipe cheia fica **guardado** e parado;
  na Creche, LEVAR/GUARDAR troca. Até 4 ovos no total, de 5 a 20 min de jogo conforme a raridade.
- Ao chocar, a faixa toca a animação (`ui/hatch.png`, quadros 32×32; a sequência pode ir no `sprites.json`
  em `"sequencia": [[quadro, ms], ...]`) e o filhote aparece no estouro. Vários ovos chocam um de cada vez.
- Ícone do ovo nos painéis e na ficha: `creatures/0egg.png`, recortado pelo `"crop": [x, y, w, h]` do
  `sprites.json`. No console de testes: `ovo [bicho]` põe um ovo na equipe e `ovo chocar [n]` (ou `egg hatch`) faz os ovos da equipe chocarem em n passos (padrão 5).

### IVs e níveis de esforço (como no Legends: Arceus)

- **IV**: 0–31 por atributo, sorteado quando a criatura aparece, nunca muda. No painel (botão
  **Atributos**) aparece como a avaliação do juiz: Nada bom, Razoável, Bom, Muito bom, Fantástico, Perfeito.
- **Nível de esforço**: 0–10 por atributo, no lugar dos EVs. Começa conforme o IV (20+ → 1, 26+ → 2,
  31 → 3) e sobe com os itens de esforço da loja (ou que os selvagens às vezes deixam cair):
  Pó (0–2), Cascalho (3–5), Pedrisco (6–8) e Rocha (9 → 10).
- **Natureza**: as 25 do original; 20 dão +10% num atributo e −10% em outro, 5 são neutras.
- Atributo = `⌊(⌊(2·Base + IV)·Nv/100⌋ + 5) × natureza⌋` (HP: `+ Nv + 10`, sem natureza) + bônus de esforço
  `⌊(round(√Base × M) + Nv) / 2,5⌋`, com M = 0, 2, 3, 4, 7, 8, 9, 14, 15, 16, 25 do nível 0 ao 10.

### Itens de segurar

Cada criatura segura um item (aba Equipe → **Segurando**). Compre na loja; selvagens às vezes
seguram um, que vem junto na captura. Os de uso único valem 1× por batalha e voltam na próxima.

| Item | Efeito |
|---|---|
| Lente de Mira | +1 estágio de crítico |
| Lupa / Pó Brilhante | +10% de precisão / inimigo com −10% |
| Faixa de Força / Óculos Sábios | golpes físicos / mágicos +10% |
| Cinto de Mestre | super efetivos +20% |
| Orbe Vital | dano ×1,3, perde 10% do HP por golpe que acerta |
| Sobras | recupera 1/16 do HP por turno |
| Fita de Foco | com HP cheio, aguenta um golpe fatal com 1 HP |
| Baga da Vida / Baga Curativa | cura 1/4 do HP abaixo da metade / cura status |
| Ovo da Sorte / Moeda da Sorte | +50% de XP / moedas ×2 (líder) |
| Lenço de Seda, Carvão, Gota Mística, Semente Viva, Ímã, Pedra Dura, Pena Afiada | +20% num tipo |

Naturezas e itens ficam em `shared/items.js`.

## Visual

Feita a partir do design do Claude Design ("Taskmon · interface retrô", Layout B).

- **Faixa B2**: um overlay transparente de 760×200 em px do design (largura pela borda aberta), encostado na
  barra de tarefas até você arrastar pra outro lugar. Tudo é desenhado no grid de pixel de arte
  (1 pixel de arte = 2 px do design) e a janela tem altura múltipla de 100 px físicos, então nada
  fica "tremido". Só aparecem o chão (de ponta a ponta, vista lateral com grama na frente dos pés,
  paleta por zona com luz amarelada e sombra azulada) com arbustos rolando, sombra embaixo de cada bicho, a **equipe inteira
  andando em fila** (ou só o líder: Ajustes) com etiquetas espelhadas no líder e no selvagem (nome, NV, HP, EXP do líder e os selos de tipo em inglês, no estilo dos portáteis antigos), os botões **Recolher**, **Painéis**
  e **Mochila** e o card da direita; fora deles o clique passa pra área de trabalho.
  - Balões em cima dos bichos: "!" no encontro, o nome do golpe, "· · ·" na cápsula, PEGOU!, +EXP,
    ESCAPOU!, FUGIU!. Na luta aparece a etiqueta de HP do selvagem e os números de dano.
  - Derrotado, o balão **Capturar? SIM / NÃO** com o tempo pra decidir.
  - Card da direita (clique nele pra trocar): **Na área** (bichos da zona, vistos e capturados),
    **Ovo** (passos que faltam pro ovo da creche chocar) e **Hoje** (capturas, EXP e itens do dia).
    Embaixo, as cápsulas e o **AUTO**. A setinha recolhe o card numa coluna.
  - **Recolher** deixa só uma barrinha com o líder e o que está acontecendo; ela reabre sozinha quando
    precisa da sua resposta.
- **Mundo procedural**: o caminho é dividido em pedaços de 320 px gerados pela semente do save + zona
  (`shared/world.js`), sempre iguais pra mesma semente. Cada zona tem suas regras (`BIOMES`): enfeites
  de fundo (árvores, cercas, estalagmites, respiradouros com fumaça...) que rolam devagar, enfeites
  no chão atrás e na frente dos pés (flores, capim, pedras, brasas) e **eventos** no meio do caminho.
  - Eventos ficam em faixas de 960 px com no máximo um evento cada, longe das bordas: sempre sobram
    pelo menos 520 px entre dois eventos (nunca dois na mesma tela).
  - **Itens no chão**: uma cápsula de item visível (com brilho) ou um brilho escondido no chão (prêmio
    melhor, moedas em dobro). O líder para, pega e ganha algo da tabela `loot` da zona (cápsulas,
    itens de esforço, bagas, itens de segurar, pedras de evolução raras, moedas).
  - **Poças pra pescar**: água no Campina/Lago/Caverna e lava no Vulcão. Quando o líder chega numa
    poça, ele joga a linha, espera a boia afundar ("!") e fisga um bicho (que sai da poça pra lutar),
    um item (do `loot` da poça: Lure, Dive, moedas, às vezes Pedra de Fogo na lava) ou nada.
  - Bichos da pescaria: espécies com `fishing: { zona: peso }` no `species.js`; sem nenhuma, vale a
    forma base de tipo água (ou fogo, na lava), senão os bichos da zona.
  - Chances e prêmios: `chance` e `loot: [[id, peso], ...]` de cada evento em `BIOMES` ('coins' = moedas).
  - Evento novo: adicione `{ kind, chance }` em `BIOMES[zona].events` e trate o `kind` no `startEvent`
    do strip.js. A arte dos enfeites fica em `shared/props.js` (grade de pixels, igual às criaturas).
- **Viajar** é com o Voar dos portáteis da 3ª geração (~3,7 s): os outros da equipe voltam pra cápsula; a ave
  sai da cápsula do líder pequena e cresce subindo num arco até sumir; volta num mergulho de trás pra frente,
  o líder pula e monta no ponto mais baixo e os dois somem no alto, entrando no clarão branco (o lugar troca
  ali). Na chegada a ave entra mergulhando com o líder montado, ele pula no chão, ela some à frente e volta do
  alto, freando e encolhendo, pra dentro da cápsula; a equipe reaparece e vem a plaquinha do lugar.
  A ave é `assets/sprites/ui/fly.png` (quadros lado a lado ou um embaixo do outro; hoje 5 de 64×64). No
  `sprites.json`: `frames`, `fps`, `scale` (padrão 2), `facing` (`"left"` se desenhada olhando pra esquerda),
  `dive` (quadro do mergulho, usado na volta pra cápsula), `flap` (quadros batendo asa) e `mount: [x, y]`
  (onde ficam os pés de quem monta, no quadro como desenhado).
- **Painéis** = janelas soltas de 470×660 (arraste pelo título; encolhem se não couberem acima da faixa):
  - **STATUS**: folha com NV, EXP e atributos (a lupa mostra genes: IV, esforço e natureza, com o botão
    de usar itens de esforço), os 4 golpes, a descrição do escolhido e o que aprende em breve.
  - **EQUIPE**: vitrine do bicho escolhido (natureza, genes, item segurado, líder/Baú), os 6 da equipe,
    a mochila em bolsos (TUDO, CÁPSULAS, REMÉDIOS, FRUTAS, EVOLUÇÃO, ESFORÇO, SEGURAR, CHAVE e MTs; só aparecem
    os que têm algo, com a contagem; em lista ou grade; em TUDO vem agrupado) e atalhos pra Baú, Creche, Golpes,
    Dex, Mapa e Loja. As frutas usam-se direto em FRUTAS e dá pra dar pra segurar em SEGURAR.
  - **MAPA**: um mapa só, do mundo inteiro, com as regiões como áreas dele (as bloqueadas em cinza
    listrado, sem viagem). O seletor de cima dá zoom numa região ou mostra o **MUNDO** todo; no mundo,
    clicar numa região aproxima nela. Botões **+**, **−** e **enquadrar** no canto do mapa; arraste pra
    mover e use a roda do mouse pra dar zoom no ponto do cursor. Cada lugar é um ponto ligado por caminhos (azul = caminho de
    água, que pode ligar regiões): cidade é quadrado, rota/caverna/água/lugar é círculo.
    Embaixo: dificuldade, nível, bichos da área e **VIAJAR**. No modo debug aparece a grade numerada,
    pra posicionar os lugares no `regions.js`.
  - **Cidades** não têm bichos selvagens: a equipe só passeia e descansa (e acha itens no chão).
  - **Baú**, **Creche**, **Loja**, **Dex** e **Ajustes** abrem no mesmo estilo, por cima. A **Loja** usa
    os mesmos bolsos da mochila como filtro (frutas e itens de segurar sem repetir).
  - As janelas do trio e a barra de cima são criadas **escondidas** logo depois que a faixa abre (uma de
    cada vez) e fechar só esconde: abrir os painéis é instantâneo e não recarrega nada. Escondido, o painel
    não redesenha; desenha ao aparecer.
  - Barra de cima: moedas, cápsulas, fixar janelas no topo, som, Dex, Loja e fechar painéis.
  - O bicho escolhido na EQUIPE (ou no Baú) aparece no STATUS.
- Fontes Pixelify Sans (texto) e Silkscreen (rótulos e números), OFL, em `assets/fonts/` (funcionam offline).
  Texturas da faixa em `assets/b/`. O topo do painel é desenhado pelo app
  (arraste por ele; _ minimiza, X fecha).
- Arquivos: `renderer/strip-ui.js` + `strip.css` (faixa), `renderer/panel.js` + `win.css` (painéis),
  fichas da Dex em `shared/dex.js`.

## Sprites e tiles customizados

Coloque PNGs em `%APPDATA%\taskmon\sprites\` (Ajustes → Sprites e tiles → **PASTA**) ou em
`assets/sprites/` do projeto. Eles substituem a pixel art na hora, sem reiniciar:

| Arquivo | Uso |
|---|---|
| `creatures/<especie>.png` ou `creatures/0001.png` | Criatura (olhando pra esquerda por padrão). O nome pode ser o id ou o número da Dex (`0001`, `001` ou `1`: a ordem do `species.js`, ou o campo `num` da espécie). Animação = quadros lado a lado (ex.: 4×32px = 128×32) |
| `creatures/<especie>_shiny.png` | Brilhante (opcional, senão a cor é girada) |
| `items/<id>.png` (`poke-ball`, `great-ball`, `lure-ball`...) | Cápsulas. `items/capsula.png` vale pra qualquer cápsula sem PNG próprio |
| `tiles/<zona>_ground.png` | Chão da faixa, repete sem fim e rola enquanto a equipe anda. Pixel art em 2× (1 px do PNG = 2 px da faixa), colado na base; com `"feet": <linha>` no `sprites.json` o tile sobe/desce até essa linha do PNG ficar embaixo dos pés |
| `tiles/<bioma>_ground.png`, `tiles/<bioma>_bg.png` | Valem pra todo lugar daquele bioma (campina, lago, caverna, vulcao, cidade) |
| `tiles/<zona>_bg.png` | Faixa de fundo atrás do chão (40 px), rola na metade da velocidade. `default_ground/bg.png` valem pra todas as zonas |
| `props/<id>.png` | Enfeite do caminho (tree, bush, fence, reed, stalagmite, crystal, deadtree, vent, flowers, tallgrass, rock, mushroom, pebbles, ember), desenhado em 2× com a base no chão |
| `ui/coin.png`, `ui/capsule.png` | Ícones |
| `badges/<id>.png` | Insígnia de um ginásio (`id` do `gyms.js`). As 8 de Kanto já vêm em `assets/sprites/badges/` (16×16); sem o PNG, é desenhada uma na cor do tipo |
| `fx/<tipo>.png` | Efeito do golpe na luta, tocado uma vez (`normal`, `fogo`, `agua`, `planta`, `eletrico`, `gelo`, `lutador`, `veneno`, `terra`, `voador`, `psiquico`, `inseto`, `pedra`, `fantasma`, `dragao`, `sombrio`, `aco`, `fada`). Também vale `fx/fx_<tipo>.png`. Quadros quadrados lado a lado (160×32) ou um embaixo do outro (32×192), detectado pelo formato; desenhados em 2× e virados quando o golpe vem da direita. Tipo sem PNG usa o normal. A primeira versão (5 quadros) ficou em `_exemplos/fx-v1/` |

**Chão em tiles (`_exemplos/chao/`).** Um tile por bioma, 128×42 px: linhas 0-3 tufos do horizonte (por cima do fundo), 4-29 a superfície onde os bichos pisam, 30 a quina iluminada e 31-41 a face de terra. Com `"feet": 19` os pés ficam no meio da superfície e a quina aparece no pé da faixa (as últimas linhas da face ficam abaixo da área visível). Já vêm ligados: `campina` (rotas), `cidade` (rua de paralelepípedos), `caverna`, `floresta` e, por zona, Safari Zone (deserto), Seafoam Islands (neve) e Mt. Ember (outono). Pra voltar ao chão desenhado pelo jogo, apague o `tiles/<nome>_ground.png`; pra trocar, copie outro `chao_<bioma>.png` de `_exemplos/chao/` por cima (mesmo nome) e mantenha o `"feet": 19`. `"faixas": [[11, 0.7], [8, 0.85], [23, 1]]` dá parallax dentro do chão (linhas de trás rolam mais devagar), `"tint": "#rrggbb"` multiplica as cores e `"sombras": 0-1` desenha as sombras da copa (faixa escura no começo do chão, manchas de sombra e raios de luz).

**Horizonte (`horizonte/<nome>.png`).** Atlas de elementos atrás do chão, em três camadas: `longe` (colinas na névoa, rola a 0.4), `perto` (árvores, pedras, ruínas, 0.7) e `sebe` (cerca-viva que cobre a base, 0.7). Não repete como tile: o caminho é dividido em células e cada uma sorteia (pelo lugar) um elemento ou nada, nunca o mesmo duas vezes seguidas. Quando existe, substitui os arbustos e os enfeites de fundo do `world.js`. Procura `horizonte/<zona>.png`, depois o `"horizonte"` do tile de chão do lugar e depois `horizonte/<bioma>.png`. Os recortes ficam no `sprites.json` (`frames` com `[x, y, w, h]` e as listas `longe`/`perto`/`sebe` de `[nome, peso]`; o JSON do gerador também vale colado como está). Opcionais: `tint` (uma cor ou uma por camada), `camadas` (troca `celula`, `vazio`, `jitter`, `speed`, `base`, `seed` de cada camada) e `fundo: { cor, altura }` (parede chapada atrás de tudo). Ligados: campina, caverna, deserto (Safari Zone), neve (Seafoam), outono (Mt. Ember), floresta e cidade. Originais e prévia em `_exemplos/horizonte/` e `_exemplos/cidade/`.

**Cidades.** O `horizonte/cidade.png` usa outras duas camadas: `fundo` (fileira de trás, mais clara, rola a 0.5) e `frente` (quarteirões de 256 px colados um no outro, 0.75), nunca espelhadas. As velocidades da cidade (0.25 / 0.5 / 0.75 e o chão em `[[19, 0.75], [23, 1]]`) são frações simples da rolagem: as camadas dão passo nos mesmos quadros e o fundo não "treme". O desenho também projeta a rolagem entre os passos da lógica (30×/s) e posiciona o cenário em pixel da tela, não de arte: com 2 ou mais px de tela por pixel de arte (Tamanho Médio pra cima), o parallax anda 1 px por vez em vez de pular o pixel de arte inteiro, sem borrar nada. O chão de todas as cidades, Cinnabar inclusive, é a rua de paralelepípedos (`tiles/cidade_ground.png`, `"feet": 19`). Opcional: fumaça nas chaminés, com as chaminés em cada elemento (`[nome, peso, [[x, y], ...]]`, ou `chamines` no JSON do gerador) e `"fumaca": [quadros]` no atlas; anima a 8 quadros por segundo pelo relógio, então continua com a equipe parada.

**Floresta.** `kind: 'floresta'` (ou `biome: 'floresta'`) no `regions.js`: a Viridian Forest usa. Mata fechada no horizonte (as árvores da campina em duas fileiras, verde escuro), chão da campina escurecido com sombras da copa, mais árvores, mato alto e cogumelos no caminho, e Net Ball, Leaf Stone e Miracle Seed nos itens. No mapa aparece como círculo verde-escuro.

Os PNGs não pesam na abertura das janelas: o app lê só o tamanho de cada um (cabeçalho do PNG) uma vez e
cada janela baixa (por `tmsprite://`) apenas o que desenha. O Cabo de Ligação usa `items/link-cable.png`
(ou `cabo_ligacao.png`/`linking-cord.png`) se existir; senão, a pixel art embutida.

Ajustes por arquivo (quadros, fps, escala, corte do 9-slice, velocidade) vão num `sprites.json`.
Tudo está explicado em [`assets/sprites/LEIA-ME.txt`](assets/sprites/LEIA-ME.txt), e
`assets/sprites/_exemplos/` tem um chão, um fundo, molduras e um Pavio animado prontos pra copiar.

## Estrutura

| Arquivo | O que faz |
|---|---|
| `main.js` | Processo principal: janela transparente acima da taskbar, bandeja, save em disco |
| `preload.js` | Ponte segura (`window.bridge`) entre as páginas e o main |
| `shared/species.js` | **Espécies**: todos os bichos, evoluções, golpes por nível e fichas da Dex |
| `shared/regions.js` | **Mapa**: regiões (com bloqueio) e lugares (posição na grade, ligações, bioma, níveis, selvagens) |
| `shared/gyms.js` | **Ginásios**: cidade, líder (do banco), insígnia, prêmio e o que cada um abre |
| `shared/game.js` | **Regras**: tipos, zonas, batalha, XP, evolução, captura, offline. Sem DOM, roda no Node |
| `shared/moves.js` | **Golpes** (físico, mágico, status) e MTs |
| `shared/items.js` | **Naturezas** e **itens de segurar** |
| `shared/sprites.js` | **Pixel art** 12×12 de cada criatura, com paleta normal e brilhante |
| `shared/assets.js` | Sprites/tiles em PNG: folhas animadas, tiles infinitos, molduras 9-slice |
| `shared/world.js` | **Mundo**: chunks determinísticos do caminho, regras por zona (enfeites e eventos) |
| `shared/props.js` | Pixel art dos enfeites do caminho |
| `renderer/strip.js` | A faixa: loop do jogo, animações, cliques. É a dona do estado |
| `renderer/panel.js` | Os painéis (uma janela por tipo): só mostram o estado e mandam comandos |
| `shared/bridge-fallback.js` | Permite abrir os HTML direto no navegador pra mexer no visual |
| `renderer/*.html` | Casca das janelas (faixa e painéis) |
| `renderer/strip-ui.js`, `renderer/strip.css` | Ficha, cards, balões e botões da faixa (HTML por cima do canvas) |
| `renderer/win.css`, `renderer/fonts.css` | Kit visual dos painéis (Layout B) e as fontes de pixel |
| `shared/dex.js` | Lê as fichas da Dex do `species.js` (altura e peso formatados) |
| `assets/icon.png` | Ícone do app e da bandeja (256×256) |
| `assets/sprites/` | Sprites que vão junto no build + `LEIA-ME.txt` + `_exemplos/` |

O save fica em `%APPDATA%\taskmon\save.json` e as preferências da faixa (largura, tamanho,
posição, monitor) em `%APPDATA%\taskmon\config.json`. Apague os dois pra começar do zero.

`node_modules/` e `dist/` ficam fora do git (veja o `.gitignore`).

## Banco de dados (pasta `db/`)

Os golpes por nível, as evoluções, os atributos, os itens, as MTs/MOs e os encontros selvagens podem vir de arquivos na pasta `db/` (formatos e
regras no [`db/LEIA-ME.md`](db/LEIA-ME.md)). `npm run db` gera o `shared/db-data.js` (roda sozinho antes do
`npm start`, do `npm run dist` e do `npm run validar`). O banco vence o `species.js` nesses campos; as espécies,
nomes e fichas continuam no `species.js`.

Mecânicas que vieram junto: **remédios** usados pela mochila da EQUIPE (HP, status, reviver, PP, Doce Raro,
vitaminas), **carinho** (sobe subindo de nível e vencendo; aparece em corações na EQUIPE; evolução com
`friendship: 220`), evolução **por troca** com o **Cabo de Ligação** (`trade: true`, e `held` se precisar de
item: o bicho tem que estar segurando; é **item-chave**, compra uma vez e não se gasta, no bolso CHAVE), por **atributos** (`stat: 'atk>def'`) e por **personalidade** (`split: 0` ou `1`), e bagas que curam
HP fixo ou um status só. Nas lutas: **congelado**, **confusão**, **recuar**, **prender**, barreiras
(Reflect/Light Screen), Metronome, Belly Drum, Pain Split e outros (lista no `db/LEIA-ME.md`). Os encontros do
banco **somam** com o `pool` do `regions.js` (a chance de cada slot + o peso do pool).

## Validando os arquivos de dados

`npm run validar` confere o `species.js`, o `moves.js` e o `regions.js` sem abrir o jogo: erro de sintaxe
(com a linha), **chaves repetidas** (a segunda apaga a primeira sem avisar), tipo que não existe, golpe que
não existe no `moves.js`, evolução pra espécie que não existe, item de evolução fora da loja, ficha da Dex
faltando e ligações do mapa quebradas. Os mesmos avisos aparecem no console do devtools e no comando
`check` do console de testes.

O jogo é tolerante: tipos aceitam apelidos (`luta`, nomes em inglês como `fighting`, `grass`...) e tipo
desconhecido vira `???`; pedras com nome em inglês (`fire_stone`, `moon_stone`...) viram as da loja;
golpe que não existe é ignorado.

## Console de testes

Com o **modo debug** ligado (Ajustes → DEBUG, liberado pelo código Konami), aparece um console no fim do painel Ajustes (Enter envia, setas
navegam no histórico). Também dá pra usar `cmd('...')` no devtools do painel ou `__taskmon.cmd('...')`
no da faixa. Nomes aceitam o id ou o nome, sem acento, e o começo da palavra (`char` = charmander).

| Comando | O que faz |
|---|---|
| `add charmander 5` | Coloca no Baú (`shiny` = brilhante, `equipe` = vai pro time se tiver vaga) |
| `spawn pikachu 10` | Selvagem agora, com captura garantida |
| `catch on` / `catch off` | Toda captura sai 100% |
| `item ultra-ball 10` | Itens na mochila |
| `level 30` | Nível do líder (fica com os 4 golpes mais recentes desse nível) |
| `move flamethrower 2` | Ensina o golpe ao líder (no slot 2; sem slot, na vaga livre ou no 4) |
| `moves`, `heal`, `coins 1000` | Golpes do líder, curar a equipe, moedas |
| `zone mt-moon` | Voa pro lugar (mesmo bloqueado) |
| `find texto` | Procura bichos, itens, golpes e lugares |
| `help`, `clear` | Lista os comandos / limpa o console |



Dá pra mexer no visual sem abrir o Electron: sirva a pasta (`npx serve .`) e abra
`renderer/strip.html?speed=10` (10× mais rápido) e `renderer/panel.html` em outra aba.
As duas conversam via BroadcastChannel e salvam no localStorage.

## Mexendo no jogo

- **Novo lugar**: adicione em `ZONES` no `shared/regions.js` (o formato está explicado no topo do
  arquivo): `kind`, `at: [coluna, linha]` (grade global do mundo), `links`, `biome`, `unlock`, `levels`,
  `pool`. O `unlock` pode ser nível (`12`) ou insígnias (`{ badges: 2 }`, `{ gym: 'id' }`, `{ level: 20, badges: 3 }`).
- **Novo ginásio**: em `GYMS` no `shared/gyms.js` (formato no topo do arquivo), com `zone`, `trainer` (ou `team`),
  `badge`, `tm` e `opens`.
  - **Rota como caminho**: em vez de `at`, use `path: [[col, lin], [col, lin], ...]` (2 ou mais pontos,
    cada trecho reto, então dá pra fazer curvas). A rota vira o próprio caminho no mapa, clicável em todo
    o comprimento. Ex.: `{ id: 'rota1', kind: 'rota', path: [[3, 16], [3, 13]], ... }`. Os caminhos são
    linhas vermelhas finas (tracejadas na água, cinza se bloqueadas) e a rota ganha um selo vermelho com o
    número no meio: `badge`, ou o número do nome ("Route 21" -> 21); `badge: ''` mostra o nome no lugar.
  - **Ligação com curva**: `links: [{ to: 'id', via: [[col, lin], ...] }]` passa pelos pontos do `via`;
    sem `via` o caminho faz um L (horizontal e depois vertical) e `bend: 'v'` inverte (vertical primeiro).
  - Passar o mouse num lugar mostra o nome, o nível e os bichos da área.
  - **Imagem de fundo**: `image: 'maps/<arquivo>.png'` na região (arquivo em `assets/sprites/maps/`),
    esticada em `imageArea`, com `imageOpacity` (padrão 0.5).
  - **Montando o mapa**: no modo debug o mapa mostra a grade numerada e a coordenada embaixo do cursor
    (clique copia `[coluna, linha]`).
  Nova região: um item em `REGIONS` (com `locked: true` pra deixar bloqueada); a área dela no
  mapa é a volta dos seus lugares, ou `area: [col1, lin1, col2, lin2]`.
- **Nova criatura**: adicione em `SPECIES` (game.js), desenhe a grade em `SPRITES` (sprites.js),
  coloque em `SPECIES_ORDER`, no `pool` de alguma zona e dê uma lista em `LEARNSETS` (moves.js).
- **Novo golpe**: adicione em `MOVES` (moves.js) e coloque no `LEARNSETS` de quem aprende.
- **Balanceamento**: `xpToNext` controla a curva de níveis; `typeMult` suaviza as fraquezas;
  `levels`/`pool` de cada lugar (em `shared/regions.js`) definem os encontros.
- **Ritmo**: a cura entre lutas, o intervalo de encontros e a velocidade dos turnos ficam no `update()` do strip.js.

## Ideias pra continuar

- Itens: poção, doce de XP, isca pra atrair raros
- Conquistas ("capture 10 Capis", "vença um brilhante")
- Ciclo dia/noite: criaturas diferentes depois das 18h
- Mais zonas e folclore brasileiro: Curupira, Iara, Saci…
- Batalha de treinador a cada X vitórias, com recompensa grande
