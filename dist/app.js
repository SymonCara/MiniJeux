import { types, colors, newSeed, seedForRoom, createBoard, createLegacyBoard, checkChoice, replay } from './game.js';

const $ = id => document.getElementById(id);
const solo = { board: null, filled: Array(9).fill(null), attempts: 0, message: '', error: false };
let mode = 'solo';
let catalog, byId, firebase, code, room, roomBoard, stopWatching, selected;
let busy = false;
let remoteMessage = '';
const normalize = text => text.toLocaleLowerCase('fr').normalize('NFD').replace(/\p{Diacritic}/gu, '');

function make(tag, className, content) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = content;
  return element;
}

function pokemonSprite(pokemon) {
  const image = document.createElement('img');
  image.className = 'pokemon-sprite';
  image.alt = '';
  image.width = 56;
  image.height = 56;
  image.decoding = 'async';
  image.addEventListener('error', () => { image.hidden = true; }, { once: true });
  image.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemon[0]}.png`;
  return image;
}

function freshBoard() {
  solo.board = createBoard(newSeed(), catalog);
  solo.filled = Array(9).fill(null);
  solo.attempts = 0;
  solo.message = '';
  solo.error = false;
}

function currentGame() {
  const board = room ? roomBoard : solo.board;
  const duel = room ? replay(board, Object.values(room.moves), byId) : null;
  return { board, duel, filled: duel?.filled ?? solo.filled };
}

function metric(label, value, mine = false) {
  const group = make('div', 'metric', '');
  group.append(make('span', '', label), make('strong', mine ? 'mine' : '', value));
  return group;
}

function render() {
  const online = mode === 'multi';
  $('solo').setAttribute('aria-pressed', !online);
  $('multi').setAttribute('aria-pressed', online);
  $('lobby').hidden = !online;
  $('roomInfo').hidden = !code;
  $('roomForm').hidden = Boolean(code);
  $('reroll').hidden = online;
  $('create').disabled = busy;
  $('roomInput').disabled = busy;
  $('roomForm').querySelector('[type=submit]').disabled = busy;
  $('leave').disabled = busy;
  $('boardTitle').textContent = online ? 'Grille de duel' : 'Grille solo';
  $('scoreTitle').textContent = online ? 'Score du duel' : 'Ta progression';

  if (!catalog) return;
  const { board, duel, filled } = currentGame();
  const player = room?.host === firebase?.uid ? 0 : 1;
  const active = !busy && (!online || (room?.guest && !duel.finished && duel.turns % 2 === player));
  const total = filled.filter(Boolean).length;
  const grid = $('board');
  const focusedCell = grid.contains(document.activeElement) ? document.activeElement.dataset.cell : null;
  grid.replaceChildren(make('div', 'corner', 'Critères'));
  board.columns.forEach(([label]) => grid.append(make('div', 'axis', label)));
  board.rows.forEach((type, row) => {
    const label = make('div', 'axis type', types[type]);
    label.style.setProperty('--axis', colors[type]);
    grid.append(label);
    for (let column = 0; column < 3; column++) {
      const index = row * 3 + column;
      const entry = filled[index];
      const cell = make('button', 'cell', '');
      cell.type = 'button';
      cell.dataset.cell = index;
      cell.disabled = !active || Boolean(entry);
      const criteria = `${types[type]} + ${board.columns[column][0]}`;
      if (entry) {
        cell.classList.add('filled');
        if (entry.player === 1) cell.classList.add('player2');
        cell.append(pokemonSprite(entry.pokemon), make('span', '', entry.pokemon[1]));
        cell.setAttribute('aria-label', `${criteria} · ${entry.pokemon[1]}`);
      } else {
        const plus = make('span', 'plus', '+');
        plus.setAttribute('aria-hidden', 'true');
        cell.append(plus);
        cell.setAttribute('aria-label', criteria);
        cell.addEventListener('click', () => openPick(index, criteria));
      }
      grid.append(cell);
    }
  });
  if (focusedCell !== null) grid.querySelector(`[data-cell="${focusedCell}"]`)?.focus();

  const metrics = $('metrics');
  metrics.replaceChildren();
  let status = solo.message || (total === 9 ? 'Grille complétée !' : 'Choisis une case pour commencer.');
  let error = solo.error;
  if (online) {
    if (!duel) {
      metrics.append(metric('Joueur 1', '—'), metric('Joueur 2', '—'));
      status = 'Crée ou rejoins un salon pour jouer.';
    } else {
      const { scores, turns, finished, lastError } = duel;
      scores.forEach((score, index) => metrics.append(metric(`Joueur ${index + 1}${index === player ? ' (toi)' : ''}`, score, index === player)));
      metrics.append(metric('Tours joués', `${turns} / 18`));
      const outcome = scores[0] === scores[1] ? 'Égalité !' : scores[player] > scores[1 - player] ? 'Tu as gagné !' : 'Ton adversaire a gagné.';
      status = !room.guest ? 'En attente du deuxième joueur.' : finished ? outcome : turns % 2 === player ? 'À toi de jouer.' : 'Au tour de ton adversaire.';
      if (lastError) status += ` ${lastError}`;
    }
    error = Boolean(duel?.lastError);
  } else {
    metrics.append(metric('Cases validées', `${total} / 9`, true));
    const track = make('div', 'track', '');
    const progress = make('span', '', '');
    progress.style.width = `${total / 9 * 100}%`;
    track.append(progress);
    metrics.append(track, metric('Essais', solo.attempts));
  }
  $('status').textContent = status;
  $('status').dataset.error = error;
  $('onlineStatus').textContent = remoteMessage || (code ? `Salon ${code}` : 'Invite un ami avec un code de salon.');
}

function updateResults() {
  const term = normalize($('search').value.trim());
  const exact = pokemon => [normalize(pokemon[1]), pokemon[2], String(pokemon[0])].includes(term);
  const matches = term ? catalog.filter(p => normalize(p[1]).includes(term) || p[2].includes(term) || String(p[0]) === term) : [];
  matches.sort((a, b) => Number(exact(b)) - Number(exact(a)));
  const results = $('results');
  results.replaceChildren();
  if (!matches.length) {
    results.append(make('p', '', term ? 'Aucun Pokémon trouvé.' : 'Saisis un nom ou un numéro.'));
    return;
  }
  for (const pokemon of matches.slice(0, 14)) {
    const choice = make('button', 'quiet result', '');
    choice.append(pokemonSprite(pokemon), make('span', '', pokemon[1]), make('small', '', `N° ${pokemon[0]}`));
    choice.addEventListener('click', () => submit(pokemon));
    results.append(choice);
  }
}

function openPick(cell, criteria) {
  selected = cell;
  $('criteria').textContent = criteria;
  $('search').value = '';
  updateResults();
  $('pick').showModal();
  $('search').focus();
}

function describeError(error) {
  const messages = {
    'auth/operation-not-allowed': 'Active la connexion anonyme dans Firebase Authentication.',
    'auth/invalid-api-key': 'La clé Web Firebase est invalide.',
    'permission-denied': 'Accès au salon refusé. Vérifie le code et les règles Firestore.',
    unavailable: 'Firebase est temporairement inaccessible. Réessaie.'
  };
  return messages[error.code] ?? error.message;
}

async function withBusy(action) {
  if (busy) return;
  busy = true;
  remoteMessage = '';
  render();
  try {
    await action();
  } catch (error) {
    remoteMessage = describeError(error);
  } finally {
    busy = false;
    render();
  }
}

async function submit(pokemon) {
  if (!$('pick').open) return;
  $('pick').close();
  if (mode === 'solo') {
    solo.attempts++;
    const error = checkChoice(solo.board, solo.filled, selected, pokemon);
    if (!error) solo.filled[selected] = {pokemon, player: 0};
    solo.error = Boolean(error);
    solo.message = error || (solo.filled.every(Boolean) ? 'Grille complétée !' : `${pokemon[1]} valide la case !`);
    render();
    return;
  }
  const { duel } = currentGame();
  if (duel && !duel.finished) await withBusy(() => firebase.play(code, duel.turns, selected, pokemon[0]));
}

function setCode(next) {
  code = next;
  const url = new URL(location.href);
  if (next) url.searchParams.set('salon', next);
  else url.searchParams.delete('salon');
  history.replaceState(null, '', url);
}

function watch(next) {
  stopWatching?.();
  setCode(next);
  stopWatching = firebase.watch(next, data => {
    if (code !== next) return;
    if (!room) {
      const generate = data.seed === seedForRoom(next) ? createBoard : createLegacyBoard;
      roomBoard = generate(data.seed, catalog);
    }
    room = data;
    if ($('pick').open) {
      const { duel } = currentGame();
      const player = room.host === firebase.uid ? 0 : 1;
      if (duel.finished || duel.turns % 2 !== player) $('pick').close();
    }
    render();
  }, error => {
    remoteMessage = describeError(error);
    render();
  });
}

async function enter(create) {
  const next = $('roomInput').value.trim().toUpperCase();
  if (!create && !/^[A-HJ-NP-Z2-9]{12}$/.test(next)) {
    remoteMessage = 'Saisis un code de salon de 12 caractères.';
    render();
    return;
  }
  await withBusy(async () => {
    if (!firebase) {
      const { connect } = await import('./online.js');
      firebase = await connect();
    }
    if (create) watch(await firebase.create());
    else {
      await firebase.join(next);
      watch(next);
    }
  });
}

function leave() {
  stopWatching?.();
  room = null;
  roomBoard = null;
  remoteMessage = '';
  setCode(null);
}

$('help').addEventListener('click', () => $('rules').showModal());
$('search').addEventListener('input', updateResults);
$('search').addEventListener('keydown', event => {
  if (event.key === 'Enter') $('results').querySelector('button')?.click();
});
$('create').addEventListener('click', () => enter(true));
$('roomForm').addEventListener('submit', event => { event.preventDefault(); enter(false); });
$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    remoteMessage = 'Lien d’invitation copié.';
  } catch {
    remoteMessage = `Copie l’adresse de cette page ou partage le code ${code}.`;
  }
  render();
});
$('leave').addEventListener('click', () => { leave(); render(); });
$('solo').addEventListener('click', () => {
  if (busy) return;
  leave();
  mode = 'solo';
  render();
});
$('multi').addEventListener('click', () => { mode = 'multi'; render(); });
$('reroll').addEventListener('click', () => {
  if (!catalog) return;
  freshBoard();
  render();
});

try {
  const response = await fetch('./pokedex.json');
  if (!response.ok) throw new Error('Catalogue indisponible');
  catalog = await response.json();
  byId = new Map(catalog.map(p => [p[0], p]));
  freshBoard();
  const invitation = new URLSearchParams(location.search).get('salon');
  if (invitation) {
    mode = 'multi';
    $('roomInput').value = invitation;
  }
  render();
} catch {
  $('status').textContent = 'Impossible de charger le Pokédex. Actualise la page pour réessayer.';
}
