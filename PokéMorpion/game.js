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

export function createLegacyBoard(seed, catalog) {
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

const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const firstStage = ['1er stade d’évolution', p => p[9] === 1];
const criteria = [
  ['< 15 kg', p => p[4] < 150],
  ['15 à 50 kg', p => p[4] >= 150 && p[4] <= 500],
  ['> 50 kg', p => p[4] > 500],
  ...roman.map((generation, index) => [`Génération ${generation}`, p => p[5] === index + 1]),
  ['Légendaire', p => p[7] === 1],
  ['Fabuleux', p => p[8] === 1],
  firstStage,
  ['2e stade d’évolution', p => p[9] === 2],
  ['3e stade d’évolution', p => p[9] === 3]
];

const pokedexColors = ['Noir', 'Bleu', 'Marron', 'Gris', 'Vert', 'Rose', 'Violet', 'Rouge', 'Blanc', 'Jaune'];
// Main visible color of these standard-form shiny sprites.
const shinyColors = [
  ['Noir', [6, 384, 612, 658, 770]],
  ['Bleu', [34, 54, 55, 100, 101, 132, 151, 700]],
  ['Vert', [41, 42, 31, 66, 67, 68, 95, 114, 128, 141, 149, 183, 196, 212, 216, 217, 234, 279, 465]],
  ['Rose', [97, 162, 169, 179, 181, 189, 194, 195, 214, 215, 258, 260, 461, 747]],
  ['Rouge', [130, 649, 693]],
  ['Jaune', [59, 108, 129, 164, 184, 208, 334, 448, 463]]
];
const extendedCriteria = [
  ...criteria,
  ...pokedexColors.map((label, index) => [`Couleur · ${label}`, p => p[10] === index + 1]),
  ...shinyColors.map(([label, ids]) => [`Shiny · ${label}`, p => ids.includes(p[0]), 'shiny']),
  ['A une forme régionale', p => p[11] === 1],
  ['Évolution spéciale', p => p[12] === 1]
];
const currentCriteria = [
  ...extendedCriteria.map(criterion => criterion === firstStage
    ? ['1er stade d’évolution', p => p[9] === 1 && p[13] === 0]
    : criterion),
  ['Sans évolution', p => p[13] === 1]
];

export function seedForRoom(code, version = 1) {
  // New rooms store a seed derived from their invitation code. Existing rooms
  // use an independently generated seed and keep their original grid.
  let seed = [0, 2166136261, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35][version];
  for (const letter of code) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619);
  return seed >>> 0;
}

function findAssignment(cells) {
  const assignments = new Map();
  function assign(cell, seen) {
    for (const id of cells[cell]) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (!assignments.has(id) || assign(assignments.get(id), seen)) {
        assignments.set(id, cell);
        return true;
      }
    }
    return false;
  }
  return cells.every((_, cell) => assign(cell, new Set())) ? assignments : null;
}

export function solveBoard(board, catalog, filled) {
  const cells = board.rows.flatMap(type => board.columns.map(([, matches]) =>
    catalog.filter(p => p[6].includes(type) && matches(p)).map(p => p[0])
  ));
  // Keep the largest set of already correct answers that admits a complete grid.
  const fixed = new Map();
  cells.forEach((ids, cell) => {
    const id = filled[cell]?.pokemon[0];
    if (ids.includes(id)) fixed.set(cell, id);
  });
  const indices = [...fixed.keys()];
  function complete(removed, from) {
    if (removed === 0) return findAssignment(cells.map((ids, cell) => fixed.has(cell) ? [fixed.get(cell)] : ids));
    for (let i = from; i <= indices.length - removed; i++) {
      const cell = indices[i];
      const id = fixed.get(cell);
      fixed.delete(cell);
      const assignment = complete(removed - 1, i + 1);
      fixed.set(cell, id);
      if (assignment) return assignment;
    }
    return null;
  }

  let assignment;
  for (let removed = 0; removed <= indices.length && !assignment; removed++) {
    assignment = complete(removed, 0);
  }
  const ids = Array(9);
  for (const [id, cell] of assignment) ids[cell] = id;
  return { ids, replaced: filled.some((entry, cell) => entry && entry.pokemon[0] !== ids[cell]) };
}

function criterionFamily([label]) {
  if (/^(Couleur|Shiny) · /.test(label)) return 'color';
  if (/kg$/.test(label)) return 'weight';
  if (label.startsWith('Génération ')) return 'generation';
  if (label.includes('évolution')) return 'evolution';
  if (label === 'Légendaire' || label === 'Fabuleux') return 'rarity';
  return 'region';
}

function variedBoard(columns, rowTypes, catalog) {
  const options = rowTypes.map(type => {
    const pool = catalog.filter(p => p[6].includes(type));
    return columns.map(([, matches]) => pool.filter(matches).map(p => p[0]));
  });
  const families = columns.map(criterionFamily);

  for (let a = 0; a < rowTypes.length - 2; a++) {
    for (let b = a + 1; b < rowTypes.length - 1; b++) {
      for (let c = b + 1; c < rowTypes.length; c++) {
        const rows = [a, b, c];
        const available = columns.map((_, index) => index)
          .filter(index => rows.every(row => options[row][index].length > 0));
        for (let i = 0; i < available.length - 2; i++) {
          const first = available[i];
          for (let j = i + 1; j < available.length - 1; j++) {
            const second = available[j];
            if (families[first] === families[second]) continue;
            for (let k = j + 1; k < available.length; k++) {
              const third = available[k];
              if (families[third] === families[first] || families[third] === families[second]) continue;
              const selected = [first, second, third];
              if (findAssignment(rows.flatMap(row => selected.map(index => options[row][index])))) {
                return {rows:rows.map(row => rowTypes[row]), columns:selected.map(index => columns[index])};
              }
            }
          }
        }
      }
    }
  }
  throw new Error('Aucune grille variée ne peut être générée avec ce catalogue.');
}

export function canAppealChoice(board, filled, cell, pokemon) {
  if (!canPlace(filled, cell, pokemon)) return false;
  const [label, matches] = board.columns[cell % 3];
  return pokemon[0] !== 333 || !/^(Couleur|Shiny) · /.test(label) || matches(pokemon)
    || label === 'Shiny · Jaune';
}


export function createBoard(seed, catalog, version = 4, previousTypes = []) {
  let state = seed;
  function shuffle(items) {
    const shuffled = [...items];
    for (let i = shuffled.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(state / 4294967296 * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  if (version === 4) {
    const palette = currentCriteria.map(([label, matches, kind]) =>
      label === 'Shiny · Jaune' ? [label, p => p[0] === 333 || matches(p), kind] : [label, matches, kind]
    );
    const rows = shuffle(types.slice(1).map((_, index) => index + 1));
    rows.sort((a, b) => Number(previousTypes.includes(a)) - Number(previousTypes.includes(b)));
    const shuffled = shuffle(palette);
    if (seed % 3 !== 0) shuffled.sort((a, b) => Number(criterionFamily(a) === 'color') - Number(criterionFamily(b) === 'color'));
    return variedBoard(shuffled, rows, catalog);
  }

  const columns = shuffle(version === 3 ? currentCriteria : version === 2 ? extendedCriteria : criteria);
  const rowTypes = shuffle(types.slice(1).map((_, index) => index + 1));
  const choices = rowTypes.map(type => {
    const available = catalog.filter(p => p[6].includes(type));
    return { type, cells: columns.map(([, matches]) => available.filter(matches).map(p => p[0])) };
  });

  for (let first = 0; first < columns.length - 2; first++) {
    for (let second = first + 1; second < columns.length - 1; second++) {
      for (let third = second + 1; third < columns.length; third++) {
        const indices = [first, second, third];
        const rows = [];
        const cells = [];
        for (const row of choices) {
          const next = indices.map(index => row.cells[index]);
          if (!findAssignment([...cells, ...next])) continue;
          rows.push(row.type);
          cells.push(...next);
          if (rows.length === 3) return {rows, columns: indices.map(index => columns[index])};
        }
      }
    }
  }
  throw new Error('Aucune grille ne peut être générée avec ce catalogue.');
}

const formatMeasure = new Intl.NumberFormat('fr-FR');

function actualCriterion(label, p) {
  switch (criterionFamily([label])) {
    case 'color': {
      if (label.startsWith('Shiny')) {
        const color = p[0] === 333 ? 'Jaune' : shinyColors.find(([, ids]) => ids.includes(p[0]))?.[0];
        return color ? 'couleur shiny : ' + color.toLowerCase() : 'couleur shiny non renseignée';
      }
      return 'couleur : ' + pokedexColors[p[10] - 1].toLowerCase();
    }
    case 'weight': return 'poids : ' + formatMeasure.format(p[4] / 10) + ' kg';
    case 'generation': return 'génération ' + roman[p[5] - 1];
    case 'evolution':
      if (label === 'Évolution spéciale') return p[9] === 1 ? 'aucune évolution antérieure' : 'évolution sans condition spéciale répertoriée';
      return p[13] ? 'sans évolution' : 'stade d’évolution : ' + p[9];
    case 'rarity': return p[7] ? 'légendaire' : p[8] ? 'fabuleux' : 'espèce ordinaire';
    default:
      if (label === 'A une forme régionale') return 'aucune forme régionale répertoriée';
      if (label.endsWith(' m')) return 'taille : ' + formatMeasure.format(p[3] / 10) + ' m';
      if (label.startsWith('Gén.')) return 'génération ' + roman[p[5] - 1];
      if (label.endsWith('type') || label.endsWith('types')) return 'type : ' + p[6].map(id => types[id]).join(' / ');
      return 'nom de ' + [...p[1]].filter(letter => /\p{L}/u.test(letter)).length + ' lettres';
  }
}

export function checkChoice(board, filled, cell, pokemon) {
  if (!pokemon || cell < 0 || cell > 8 || filled[cell]) return 'Cette case est indisponible.';
  if (filled.some(entry => entry?.pokemon[0] === pokemon[0])) return 'Ce Pokémon a déjà été utilisé.';
  const type = board.rows[Math.floor(cell / 3)];
  const [label, matches] = board.columns[cell % 3];
  const failures = [];
  if (!pokemon[6].includes(type)) {
    failures.push('type : ' + pokemon[6].map(id => types[id]).join(' / ') + ' (attendu : ' + types[type] + ')');
  }
  if (!matches(pokemon)) failures.push(actualCriterion(label, pokemon) + ' (attendu : « ' + label + ' »)');
  return failures.length ? pokemon[1] + ' — ' + failures.join(' · ') + '.' : '';
}

export function canPlace(filled, cell, pokemon) {
  return Boolean(pokemon && Number.isInteger(cell) && cell >= 0 && cell < 9 && !filled[cell] &&
    !filled.some(entry => entry?.pokemon[0] === pokemon[0]));
}

export function replay(board, moves, catalogById, appeals = {}) {
  const filled = Array(9).fill(null);
  const scores = [0, 0];
  let lastError = '';
  let canAppeal = false;
  let turns = 0;
  for (const {cell, id} of moves) {
    if (filled.every(Boolean) || turns === 18) break;
    const pokemon = catalogById.get(id);
    const player = turns % 2;
    lastError = checkChoice(board, filled, cell, pokemon);
    canAppeal = Boolean(lastError && canAppealChoice(board, filled, cell, pokemon));
    if (canAppeal && appeals[turns] === 'accepted') {
      lastError = '';
      canAppeal = false;
    }
    if (!lastError) {
      filled[cell] = { pokemon, player };
      scores[player]++;
    }
    turns++;
  }
  return { filled, scores, lastError, canAppeal, turns, finished: filled.every(Boolean) || turns === 18 };
}
