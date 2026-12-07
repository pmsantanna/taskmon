// Valida os arquivos de dados (shared/species.js, moves.js, regions.js, gyms.js) sem abrir o jogo:
//   npm run validar
// Mostra erro de sintaxe (com a linha), chaves repetidas (a segunda apaga a primeira sem avisar!)
// e os avisos que o jogo encontra ao carregar (tipo que não existe, golpe que não existe, evolução
// pra espécie que não existe, item de evolução fora da loja, ficha da Dex faltando...).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
let problems = 0;
const say = (t) => console.log(t);

/** Erro de sintaxe com linha e coluna (compila sem executar). */
function syntax(file) {
  const src = fs.readFileSync(file, 'utf8');
  try {
    new vm.Script(src, { filename: file });
    return src;
  } catch (e) {
    problems++;
    const where = (e.stack || '').split('\n')[0];
    say(`✗ ${path.relative(ROOT, file)}: erro de sintaxe: ${e.message}\n  ${where}`);
    return null;
  }
}

/** Chaves repetidas num bloco `const NOME = { ... }`, olhando as chaves na indentação de 4 espaços. */
function duplicates(file, src, block) {
  const start = src.indexOf(`const ${block} = {`);
  if (start < 0) return;
  const lines = src.slice(start).split('\n');
  const seen = new Map();
  const base = src.slice(0, start).split('\n').length;
  for (let i = 1; i < lines.length; i++) {
    if (/^ {2}\};/.test(lines[i])) break; // fim do bloco
    const m = lines[i].match(/^ {4}([A-Za-z_$][\w$]*|'[^']+'|"[^"]+")\s*:/);
    if (!m) continue;
    const key = m[1].replace(/['"]/g, '');
    if (seen.has(key)) {
      problems++;
      say(`✗ ${path.relative(ROOT, file)}: "${key}" repetido em ${block} (linhas ${seen.get(key)} e ${base + i}); vale só a última`);
    } else seen.set(key, base + i);
  }
}

const files = { species: 'shared/species.js', moves: 'shared/moves.js', regions: 'shared/regions.js', gyms: 'shared/gyms.js', story: 'shared/story.js' };
const srcs = {};
for (const [k, rel] of Object.entries(files)) srcs[k] = syntax(path.join(ROOT, rel));
if (srcs.species) duplicates(path.join(ROOT, files.species), srcs.species, 'SPECIES');
if (srcs.moves) duplicates(path.join(ROOT, files.moves), srcs.moves, 'MOVES');

if (Object.values(srcs).every(Boolean)) {
  const warn = console.warn;
  console.warn = () => {}; // os avisos saem abaixo, organizados
  const G = require(path.join(ROOT, 'shared/game.js'));
  console.warn = warn;
  for (const w of G.SPECIES_WARNINGS) say(/^(gyms|regions|story)\.js:/.test(w) ? `! ${w}` : `! species.js: ${w}`);
  // regions: ligações e lugares
  const ids = new Set(G.ZONES.map((z) => z.id));
  for (const z of G.ZONES) {
    for (const l of z.links) if (!ids.has(l.to)) say(`! regions.js: ${z.id} liga em "${l.to}", que não existe`);
    if (!G.REGIONS.some((r) => r.id === z.region)) say(`! regions.js: ${z.id} está na região "${z.region}", que não existe`);
    if (z.label && !['right', 'left', 'up', 'down', 'none'].includes(z.label)) say(`! regions.js: ${z.id} tem label "${z.label}" (use right, left, up, down ou none)`);
  }
  say(`\n${G.SPECIES_ORDER.length} espécies, ${Object.keys(G.MOVES).length} golpes, ${G.ZONES.length} lugares.`);
  say(G.SPECIES_WARNINGS.length ? `${G.SPECIES_WARNINGS.length} aviso(s): o jogo abre, mas essas coisas não funcionam como esperado.` : 'Sem avisos.');
}
say(problems ? `\n${problems} problema(s) sério(s) pra corrigir.` : '');
process.exitCode = problems ? 1 : 0;
