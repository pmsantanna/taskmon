// Pixel art dos enfeites do caminho (props), no mesmo esquema das criaturas: cada caractere é uma
// cor da paleta ('.' = transparente). Desenhados em 2× (1 pixel daqui = 1 pixel de arte da faixa).
// Pra trocar por PNG: coloque props/<id>.png na pasta de sprites.
// base = quantos px do design a base fica abaixo da linha do chão (pra "plantar" no chão).

(function (root) {
  'use strict';

  const PROPS = {
    tree: {
      rows: [
        '....gggggg....',
        '..gggGgggggg..',
        '.ggGGgggggGgg.',
        'gggggggGgggggg',
        'ggGgggggggggGg',
        'gggggGgggggggd',
        '.gggggggGggggd',
        '..gggggggggdd.',
        '...ddgggggdd..',
        '.....tttt.....',
        '......tt......',
        '......tt......',
        '......tt......',
        '.....tttt.....',
      ],
      pal: { g: '#4a9440', G: '#98d860', d: '#2c5a3a', t: '#7c5236' },
    },
    bush: {
      rows: [
        '...gggg.....',
        '.ggGgggggg..',
        'gggggGggggg.',
        'gGggggggGggd',
        'ggggggggggdd',
      ],
      pal: { g: '#4a9440', G: '#98d860', d: '#2c5a3a' },
    },
    fence: {
      rows: [
        '.k....k....k....',
        'kwk..kwk..kwk...',
        'wwwwwwwwwwwwwwww',
        '.w....w....w....',
        'wwwwwwwwwwwwwwww',
        '.w....w....w....',
        '.w....w....w....',
      ],
      pal: { w: '#a87444', k: '#d0a060' },
    },
    reed: {
      rows: [
        '..b...',
        '..b..b',
        '.bg..b',
        '.g..g.',
        '.g.g..',
        'g..g..',
        'g.g...',
        'g.g.g.',
        'gg.gg.',
        '.gggg.',
      ],
      pal: { b: '#7a4a2a', g: '#5cb060' },
    },
    stalagmite: {
      rows: [
        '...k...',
        '...a...',
        '..kak..',
        '..aaa..',
        '..aba..',
        '.kaaak.',
        '.aabaa.',
        '.aaaaa.',
        'kaabaak',
        'aaaaaaa',
      ],
      pal: { a: '#827a72', b: '#a49c90', k: '#625a58' },
    },
    crystal: {
      rows: [
        '...c....',
        '..cCc.c.',
        '..cCc.cc',
        '.ccCcccC',
        '.cCcc.cc',
        'cccC.ccc',
        'cCcc.cC.',
        'ccc..cc.',
      ],
      pal: { c: '#5aa0d0', C: '#bfe8ff' },
    },
    deadtree: {
      rows: [
        '.k.......k..',
        '.k..k...k...',
        '..k.k..k....',
        '...kk.k..k..',
        '....kkk.k...',
        '.....kkk....',
        '.....kk.....',
        '.....kk.....',
        '.....kk.....',
        '....kkkk....',
      ],
      pal: { k: '#4a3438' },
    },
    vent: {
      rows: [
        '..kkkk..',
        '.kaaaak.',
        'kaaaaaak',
      ],
      pal: { a: '#6a4c48', k: '#2e2028' },
      smoke: true,
    },
    flowers: {
      rows: [
        '.r...y.',
        'rcr.yay',
        '.g.r.g.',
        '.g.g.g.',
      ],
      pal: { r: '#f06a7a', c: '#f8d848', y: '#f8f0a0', a: '#f0a030', g: '#4a9440' },
    },
    tallgrass: {
      rows: [
        '.g...g.',
        '.g.G.g.',
        'g.gG.g.',
        'g.gg.gg',
        'gggggg.',
      ],
      pal: { g: '#4a9440', G: '#98d860' },
    },
    rock: {
      rows: [
        '..kkk..',
        '.kaabk.',
        'kaaaaak',
        'kaaaaak',
        '.kkkkk.',
      ],
      pal: { a: '#8890a0', b: '#c0c8d0', k: '#545c70' },
    },
    mushroom: {
      rows: [
        '.rrr.',
        'rwrrr',
        'rrrwr',
        '..w..',
        '..w..',
      ],
      pal: { r: '#d04a3a', w: '#f5ece0' },
    },
    pebbles: {
      rows: [
        '.a..a..',
        'aa.a.aa',
      ],
      pal: { a: '#8890a0' },
    },
    house: {
      rows: [
        '.....rrrr.......',
        '....rRRRRr......',
        '...rRRRRRRr..cc.',
        '..rRRRRRRRRr.cc.',
        '.rRRRRRRRRRRrcc.',
        'rrrrrrrrrrrrrrrr',
        '.wwwwwwwwwwwwww.',
        '.wkkwwwwwwwkkww.',
        '.wbkwwddwwwbkww.',
        '.wwwwwddwwwwwww.',
        '.WWWWWddWWWWWWW.',
      ],
      pal: { r: '#8a3a2e', R: '#c0503a', c: '#6a5a58', w: '#e8dcc0', W: '#c8b898', k: '#3a4a6a', b: '#8ac0e0', d: '#7c5236' },
    },
    sign: {
      rows: [
        'kkkkkkk',
        'kwwwwwk',
        'kwkkkwk',
        'kwwwwwk',
        'kkkkkkk',
        '...k...',
        '...k...',
      ],
      pal: { k: '#583a32', w: '#d0a060' },
    },
    lamp: {
      rows: [
        '.kkk.',
        'kyyyk',
        '.kkk.',
        '..k..',
        '..k..',
        '..k..',
        '..k..',
        '..k..',
        '..k..',
        '.kkk.',
      ],
      pal: { k: '#3a3a44', y: '#f8e070' },
    },
    ember: {
      rows: [
        '.o.',
        'oyo',
        '.o.',
      ],
      pal: { o: '#e05830', y: '#f8e070' },
      glow: true,
    },
  };

  const api = { PROPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Props = api;
})(typeof window !== 'undefined' ? window : globalThis);
