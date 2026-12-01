import { recordResult } from './score-result.js';
import { types, colors, newSeed, seedForRoom, createBoard, createLegacyBoard, checkChoice, canAppealChoice, replay, solveBoard } from './game.js?v=details-1';

const $ = id => document.getElementById(id);
const solo = { board: null, filled: Array(9).fill(null), errors: 0, limit: 3, message: '', error: false };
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

function pokemonSprite(pokemon, shiny = false) {
  const image = document.createElement('img');
  image.className = 'pokemon-sprite';
  image.alt = '';
  image.width = 56;
  image.height = 56;
  image.decoding = 'async';
  image.addEventListener('error', () => { image.hidden = true; }, { once: true });
  const folder = shiny ? 'shiny' : 'official-artwork';
  const path = shiny ? folder : `other/${folder}`;
  image.src = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${path}/${pokemon[0]}.png`;
  return image;
}

function freshBoard() {
  solo.board = createBoard(newSeed(), catalog, 4, solo.board?.rows);
  solo.filled = Array(9).fill(null);
  solo.errors = 0;
  solo.message = '';
  solo.error = false;
  solo.appeal = null;
}

function currentGame() {
  const board = room ? roomBoard : solo.board;
  const duel = room ? replay(board, Object.values(room.moves), byId, room.appeals) : null;
  const abandoned = Boolean(room?.hostAbandoned && room?.guestAbandoned);
  return { board, duel, abandoned, filled: duel?.filled ?? solo.filled };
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
  const { board, duel, filled, abandoned } = currentGame();
  const player = room?.host === firebase?.uid ? 0 : 1;
  const turn = duel ? duel.turns - 1 : -1;
  const decision = room?.appeals?.[turn];
  const pending = decision === 'pending' && !abandoned;
  const author = turn % 2 === player;
  const lost = !online && solo.errors >= solo.limit;
  const active = !busy && !lost && !abandoned && !pending && (!online || (room?.guest && !duel.finished && duel.turns % 2 === player));
  const correction = (lost || abandoned) ? solveBoard(board, catalog, filled) : null;
  const myVote = player === 0 ? room?.hostAbandoned : room?.guestAbandoned;
  const otherVote = player === 0 ? room?.guestAbandoned : room?.hostAbandoned;
  $('abandon').hidden = !online || !room?.guest || duel.finished || abandoned;
  $('abandon').disabled = busy || Boolean(myVote);
  $('abandon').textContent = myVote ? 'Abandon demandé' : 'Abandonner';
  $('appeal').hidden = online ? !duel?.canAppeal || !author || Boolean(decision) || abandoned : !solo.appeal;
  $('appeal').disabled = busy;
  $('appealReview').hidden = !pending || author;
  $('acceptAppeal').disabled = $('rejectAppeal').disabled = busy;
  $('correction').hidden = !correction;
  $('correction').textContent = correction?.replaced
    ? 'Correction possible. Certaines réponses validées ont été remplacées pour compléter la grille.'
    : 'Correction. Les réponses manquantes sont indiquées en violet.';
  const total = filled.filter(Boolean).length;
  const duelFinished = online && duel?.finished && !abandoned && !pending;
  const myScore = duel?.scores[player] ?? 0;
  const otherScore = duel?.scores[1 - player] ?? 0;
  const victory = online ? duelFinished && myScore > otherScore : total === 9;
  const defeat = lost || (duelFinished && myScore < otherScore);
  const draw = duelFinished && myScore === otherScore;
  const showResult = victory || defeat || draw;
  $('gridResult').hidden = !showResult;
  $('gridResult').classList.toggle('is-defeat', defeat);
  $('gridResultTitle').textContent = defeat ? 'Défaite' : draw ? 'Égalité !' : 'Victoire !';
  $('gridResultDetail').textContent = online
    ? 'Ton score : ' + myScore + ' · Adversaire : ' + otherScore
    : defeat ? 'Limite d’erreurs atteinte. La correction est affichée sur la grille.' : 'Les neuf cases sont validées.';
  $('gridReplay').hidden = !showResult;
  if (online && room?.guest && (duel.finished || abandoned) && !pending) {
    recordResult('pokegrid-v5', code, duel.scores[player], firebase.uid);
  } else if (!online && (total === 9 || lost)) {
    recordResult('pokegrid-v5', board, total);
  }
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
      const answer = correction && byId.get(correction.ids[index]);
      const revealed = answer && answer !== filled[index]?.pokemon;
      const entry = revealed ? {pokemon: answer} : filled[index];
      const cell = make('button', 'cell', '');
      cell.type = 'button';
      cell.dataset.cell = index;
      cell.disabled = !active || (online && Boolean(entry));
      const criteria = `${types[type]} + ${board.columns[column][0]}`;
      if (entry) {
        cell.classList.add('filled');
        if (revealed) cell.classList.add('revealed');
        else if (entry.player === 1) cell.classList.add('player2');
        cell.append(pokemonSprite(entry.pokemon, board.columns[column][2] === 'shiny'), make('span', '', entry.pokemon[1]));
        cell.setAttribute('aria-label', `${criteria} · ${entry.pokemon[1]}`);
      } else {
        const plus = make('span', 'plus', '+');
        plus.setAttribute('aria-hidden', 'true');
        cell.append(plus);
        cell.setAttribute('aria-label', criteria);
      }
      if (!cell.disabled) {
        if (entry) {
          cell.title = 'Remplacer ' + entry.pokemon[1];
          cell.setAttribute('aria-label', criteria + ' · Remplacer ' + entry.pokemon[1]);
        }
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
      status = abandoned ? 'Duel abandonné par les deux joueurs.' : !room.guest ? 'En attente du deuxième joueur.' : finished ? outcome : turns % 2 === player ? 'À toi de jouer.' : 'Au tour de ton adversaire.';
      if (!abandoned && !finished && (myVote || otherVote)) status += myVote ? ' En attente de l’accord de ton adversaire.' : ' Ton adversaire propose d’abandonner.';
      if (lastError && !abandoned) status += ` ${lastError}`;
      if (pending) status += author ? ' Contestation envoyée. En attente de ton adversaire.' : ' Ton adversaire conteste cette réponse.';
      if (!abandoned && decision === 'accepted') status += ' Contestation acceptée. Réponse validée.';
      if (!abandoned && decision === 'rejected') status += ' Contestation refusée.';
    }
    error = Boolean(duel?.lastError);
  } else {
    metrics.append(metric('Cases validées', `${total} / 9`, true));
    const track = make('div', 'track', '');
    const progress = make('span', '', '');
    progress.style.width = `${total / 9 * 100}%`;
    track.append(progress);
    metrics.append(track, metric('Erreurs', `${solo.errors} / ${solo.limit}`));
    if (lost) status = `Partie perdue. ${solo.message}`;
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
  const shiny = currentGame().board.columns[selected % 3][2] === 'shiny';
  results.replaceChildren();
  if (!matches.length) {
    results.append(make('p', '', term ? 'Aucun Pokémon trouvé.' : 'Saisis un nom ou un numéro.'));
    return;
  }
  for (const pokemon of matches.slice(0, 14)) {
    const choice = make('button', 'quiet result', '');
    choice.append(pokemonSprite(pokemon, shiny), make('span', '', pokemon[1]), make('small', '', `N° ${pokemon[0]}`));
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
    if (solo.errors >= solo.limit) return;
    const before = solo.filled.slice();
    before[selected] = null;
    const complete = solo.filled.every(Boolean);
    const error = checkChoice(solo.board, before, selected, pokemon);
    const counted = Boolean(error) && !complete;
    if (counted) solo.errors++;
    solo.appeal = error && canAppealChoice(solo.board, before, selected, pokemon) ? {cell: selected, pokemon, counted} : null;
    if (!error) solo.filled[selected] = {pokemon, player: 0};
    solo.error = Boolean(error);
    solo.message = error && solo.filled[selected]
      ? error + ' Ton Pokémon précédent reste dans la case.'
      : error || (solo.filled.every(Boolean) ? 'Grille complétée !' : `${pokemon[1]} valide la case !`);
    render();
    return;
  }
  const { duel, abandoned } = currentGame();
  if (duel && !duel.finished && !abandoned) await withBusy(() => firebase.play(code, duel.turns, selected, pokemon[0]));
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
      if (data.seed === seedForRoom(next, 4)) roomBoard = createBoard(data.seed, catalog);
      else if (data.seed === seedForRoom(next, 3)) roomBoard = createBoard(data.seed, catalog, 3);
      else if (data.seed === seedForRoom(next, 2)) roomBoard = createBoard(data.seed, catalog, 2);
      else if (data.seed === seedForRoom(next)) roomBoard = createBoard(data.seed, catalog, 1);
      else roomBoard = createLegacyBoard(data.seed, catalog);
    }
    room = data;
    if ($('pick').open) {
      const { duel, abandoned } = currentGame();
      const player = room.host === firebase.uid ? 0 : 1;
      if (abandoned || duel.finished || room.appeals?.[duel.turns - 1] === 'pending' || duel.turns % 2 !== player) $('pick').close();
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
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  $('results').querySelector('button')?.click();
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
$('abandon').addEventListener('click', () => withBusy(() => firebase.abandon(code)));
$('appeal').addEventListener('click', () => {
  if (mode === 'multi') {
    const { duel } = currentGame();
    return withBusy(() => firebase.appeal(code, duel.turns - 1, 'pending'));
  }
  if (!solo.appeal) return;
  const { cell, pokemon, counted } = solo.appeal;
  solo.filled[cell] = {pokemon, player: 0};
  if (counted) solo.errors--;
  solo.error = false;
  solo.appeal = null;
  solo.message = solo.filled.every(Boolean) ? 'Grille complétée !' : `Contestation acceptée. ${pokemon[1]} valide la case.`;
  render();
});
for (const [button, decision] of [['acceptAppeal', 'accepted'], ['rejectAppeal', 'rejected']]) {
  $(button).addEventListener('click', () => {
    const { duel } = currentGame();
    return withBusy(() => firebase.appeal(code, duel.turns - 1, decision));
  });
}
$('solo').addEventListener('click', () => {
  if (!busy && catalog) $('modePicker').showModal();
});
$('multi').addEventListener('click', () => { mode = 'multi'; render(); });
$('reroll').addEventListener('click', () => {
  if (!catalog) return;
  freshBoard();
  render();
});

let modeChosen = false;
$('modePicker').addEventListener('cancel', event => {
  if (!modeChosen) event.preventDefault();
});
for (const choice of $('modePicker').querySelectorAll('[data-solo-limit]')) {
  choice.addEventListener('click', () => {
    const limit = Number(choice.dataset.soloLimit);
    modeChosen = true;
    $('modePicker').close();
    leave();
    mode = 'solo';
    if (solo.limit !== limit) {
      solo.limit = limit;
      freshBoard();
    }
    render();
    $('board').querySelector('button:not(:disabled)')?.focus();
  });
}
$('pickDuel').addEventListener('click', () => {
  modeChosen = true;
  $('modePicker').close();
  $('multi').click();
  $(code ? 'copy' : 'create').focus();
});
$('gridReplay').addEventListener('click', () => {
  if (mode === 'multi') {
    leave();
    render();
    $('create').focus();
  } else {
    $('reroll').click();
    $('board').querySelector('button')?.focus();
  }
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
  modeChosen = Boolean(invitation);
  if (!modeChosen) $('modePicker').showModal();
} catch {
  $('status').textContent = 'Impossible de charger le Pokédex. Actualise la page pour réessayer.';
}
