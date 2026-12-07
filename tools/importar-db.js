// Lê a pasta db/ (o "banco de dados" do jogo) e gera shared/db-data.js, que o jogo carrega.
//   npm run db        (roda sozinho antes do npm start e do npm run dist)
// Os arquivos de db/ podem ter qualquer nome: o tipo é reconhecido pelo conteúdo (shared/dbparse.js).
// Sem pasta db/ (ou vazia), gera um banco vazio e o jogo usa só o species.js.
'use strict';
const fs = require('fs');
const path = require('path');
const P = require('../shared/dbparse.js');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'db');
const OUT = path.join(ROOT, 'shared', 'db-data.js');

const files = {};
if (fs.existsSync(DIR)) {
  for (const f of fs.readdirSync(DIR).sort()) {
    if (!/\.(txt|h|c|json|inc)$/i.test(f)) continue;
    files[f] = fs.readFileSync(path.join(DIR, f), 'utf8');
  }
}
const db = P.parseAll(files);
const nSp = Object.keys(db.species).length;
const count = (k) => Object.values(db.species).filter((s) => s[k]).length;

const header = '// GERADO por tools/importar-db.js a partir da pasta db/. Não edite: mude os arquivos de db/ e rode npm run db.\n';
const body = `(function (root) {\n  const DB = ${JSON.stringify(db)};\n  if (typeof module !== 'undefined' && module.exports) module.exports = DB;\n  else root.DBData = DB;\n})(typeof window !== 'undefined' ? window : globalThis);\n`;
fs.writeFileSync(OUT, header + body);

if (!Object.keys(files).length) console.log('db/: nenhum arquivo (banco vazio; o jogo usa só o species.js).');
else {
  for (const [f, kind] of Object.entries(db.files)) console.log(`db/${f}: ${kind}`);
  console.log(`=> ${nSp} espécies (${count('learnset')} com golpes, ${count('evolutions')} com evoluções, ${count('stats')} com atributos), ${db.items.length} itens, ${Object.keys(db.effects).length} efeitos escritos à mão, ${Object.keys(db.trainers).length} treinadores`);
}
console.log(`gerado ${path.relative(ROOT, OUT)}`);
