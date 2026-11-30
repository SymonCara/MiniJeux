export const types = ['', 'Normal', 'Combat', 'Vol', 'Poison', 'Sol', 'Roche', 'Insecte', 'Spectre', 'Acier', 'Feu', 'Eau', 'Plante', 'Électrik', 'Psy', 'Glace', 'Dragon', 'Ténèbres', 'Fée'];

export const colors = ['','#c3c7d1','#ff9e91','#b9b9ff','#e2a7ff','#efbc8c','#dfcb86','#cbe482','#cbb3ff','#a6c9d8','#ffab8a','#99ccff','#b5ed9e','#f9dd79','#ff9fbe','#a7ebef','#bdadff','#c4b1bb','#ffb9de'];

const groups = [
  [
    ['Petit · ≤ 0,8 m', p => p[3] <= 8],
    ['Moyen · 0,9–1,4 m', p => p[3] >= 9 && p[3] <= 14],
    ['Grand · ≥ 1,5 m', p => p[3] >= 15]
  ],
  [
    ['Plume · ≤ 15 kg', p => p[4] <= 150],
    ['Moyen · 15–50 kg', p => p[4] > 150 && p[4] <= 500],
    ['Lourd · > 50 kg', p => p[4] > 500]
  ],
  [
    ['Gén. I à III', p => p[5] <= 3],
    ['Gén. IV à VI', p => p[5] >= 4 && p[5] <= 6],
    ['Gén. VII à IX', p => p[5] >= 7 && p[5] <= 9]
  ],
  [
    ['Un seul type', p => p[6].length === 1],
    ['Deux types', p => p[6].length === 2],
    ['Nom d’au moins 8 lettres', p => [...p[1]].filter(letter => /\p{L}/u.test(letter)).length >= 8]
  ]
];

export function newSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function createBoard(seed, catalog) {
  let state = seed;
  const random = max => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * max);
  };
  const columns = groups[random(groups.length)];
  const candidates = types.slice(1).map((_, index) => index + 1).filter(type =>
    columns.every(([, matches]) => catalog.filter(p => p[6].includes(type) && matches(p)).length >= 4)
  );
  const rows = [];
  for (let i = 0; i < 3; i++) {
    rows.push(candidates.splice(random(candidates.length), 1)[0]);
  }
  return { rows, columns };
}

export function checkChoice(board, filled, cell, pokemon) {
  if (!pokemon || cell < 0 || cell > 8 || filled[cell]) return 'Cette case est indisponible.';
  if (filled.some(entry => entry?.pokemon[0] === pokemon[0])) return 'Ce Pokémon a déjà été utilisé.';
  const type = board.rows[Math.floor(cell / 3)];
  const [label, matches] = board.columns[cell % 3];
  if (!pokemon[6].includes(type)) return `${pokemon[1]} n’est pas de type ${types[type]}.`;
  if (!matches(pokemon)) return `${pokemon[1]} ne respecte pas le critère « ${label} ».`;
  return '';
}

export function replay(board, moves, catalogById) {
  const filled = Array(9).fill(null);
  const scores = [0, 0];
  let lastError = '';
  let turns = 0;
  for (const {cell, id} of moves) {
    if (filled.every(Boolean) || turns === 18) break;
    const pokemon = catalogById.get(id);
    const player = turns % 2;
    lastError = checkChoice(board, filled, cell, pokemon);
    if (!lastError) {
      filled[cell] = { pokemon, player };
      scores[player]++;
    }
    turns++;
  }
  return { filled, scores, lastError, turns, finished: filled.every(Boolean) || turns === 18 };
}
