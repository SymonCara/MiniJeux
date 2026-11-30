import { alphabet, answerFor, round, randomSeed } from './pendu-game.js';

const $ = id => document.getElementById(id);
let words, solo, room, code, stop, online;
let duo = false;
let busy = false;

function categoryChoice() {
  const difficult = document.querySelector('input[name=difficulty]:checked').value === 'hard';
  return difficult ? -1 : Number($('category').value);
}

function soloGame() {
  solo = {category:categoryChoice(), seed:randomSeed(), guesses:''};
}

function render() {
  const difficult = categoryChoice() === -1;
  $('categoryField').hidden = difficult;
  $('difficultyHint').textContent = difficult ? 'La catégorie est tirée au hasard et reste cachée.' : 'Choisis la catégorie du mot.';
  $('solo').setAttribute('aria-pressed', !duo);
  $('duo').setAttribute('aria-pressed', duo);
  $('setup').hidden = Boolean(code);
  $('lobby').hidden = !duo || Boolean(code);
  $('room').hidden = !code;
  $('roomLabel').textContent = code ? 'Salon ' + code : '';
  $('start').textContent = duo ? 'Créer un salon' : 'Nouvelle partie';
  $('start').disabled = $('leave').disabled = busy;
  $('joinForm').querySelector('button').disabled = busy;

  const game = duo ? room : solo;
  const word = $('word');
  const letters = $('letters');
  word.replaceChildren();
  letters.replaceChildren();
  $('theme').textContent = 'Partie ' + (duo ? 'en duo' : 'solo');
  $('remaining').textContent = '';
  document.querySelectorAll('.hangman-part').forEach(part => part.classList.remove('visible'));
  if (!game) {
    $('notice').textContent = duo ? 'Crée ou rejoins un salon.' : '';
    return;
  }
  const answer = answerFor(words, game.category, game.seed);
  const {errors, won, ended} = round(answer, game.guesses);
  document.querySelectorAll('.hangman-part').forEach((part, index) => part.classList.toggle('visible', index < errors));
  const waiting = duo && !game.guest;
  const myTurn = !duo || online.uid === (game.guesses.length % 2 ? game.guest : game.host);
  $('theme').textContent = game.category < 0 ? 'Difficile · Catégorie cachée' : Object.keys(words)[game.category];
  $('remaining').textContent = Math.max(0, 8-errors) + ' erreurs restantes';
  $('notice').textContent = waiting ? 'En attente du deuxième joueur.' : ended
    ? (won ? 'Mot trouvé !' : 'Partie perdue. Le mot était '+answer+'.')
    : (myTurn ? 'Choisis une lettre.' : 'Au tour de ton partenaire.');
  for (const part of answer.split(' ')) {
    const item = document.createElement('span');
    item.textContent = [...part].map(letter => ended || !alphabet.includes(letter) || game.guesses.includes(letter) ? letter : '_').join('');
    word.append(item);
  }
  for(const letter of alphabet) {
    const key = document.createElement('button');
    key.type = 'button';
    key.className = 'quiet';
    key.textContent = letter;
    const played = game.guesses.includes(letter);
    key.disabled = busy || waiting || !myTurn || ended || played;
    if (played) key.classList.add(answer.includes(letter) ? 'hit' : 'miss');
    key.addEventListener('click', () => guess(letter));
    letters.append(key);
  }
}

async function act(action) {
  if (busy) return;
  busy = true;
  $('network').textContent = '';
  render();
  try {
    await action();
  } catch(error) {
    $('network').textContent = error.code === 'permission-denied' ? 'Salon inaccessible. Vérifie le code.' : error.message;
  } finally {
    busy = false;
    render();
  }
}

function guess(letter) {
  const button = [...$('letters').children].find(key => key.textContent === letter);
  if (!button || button.disabled) return;
  if (duo) return act(() => online.guess(code, room.guesses, letter));
  solo.guesses += letter;
  render();
}

function setRoom(next) {
  code = next;
  const url = new URL(location.href);
  if (next) url.searchParams.set('salon', next);
  else url.searchParams.delete('salon');
  history.replaceState(null, '', url);
}

function leave() {
  stop?.();
  room = null;
  setRoom(null);
  $('network').textContent = '';
}

async function enter(create) {
  const input = $('code').value.trim().toUpperCase();
  if (!create && !/^[A-HJ-NP-Z2-9]{12}$/.test(input)) {
    $('network').textContent = 'Entre un code de salon de 12 caractères.';
    return;
  }
  await act(async () => {
    if (!online) online = await (await import('./pendu-online.js')).connect();
    const next = create ? await online.create(categoryChoice()) : input;
    if (!create) await online.join(next);
    setRoom(next);
    stop = online.watch(next, data => {
      if (code !== next) return;
      room = data;
      render();
    }, () => { $('network').textContent = 'La connexion au salon a été interrompue.'; });
  });
}

try {
  const response = await fetch('./pendu-words.json');
  if (!response.ok) throw new Error();
  words = await response.json();
  Object.keys(words).forEach((label, index) => $('category').add(new Option(label,index)));
  soloGame();
  const invitation = new URLSearchParams(location.search).get('salon');
  if (invitation) { duo = true; $('code').value = invitation; }
  $('solo').onclick = () => { if (!busy) { leave(); duo=false; render(); } };
  $('duo').onclick = () => { duo=true; render(); };
  $('start').onclick = () => { if (duo) enter(true); else { soloGame(); render(); } };
  $('joinForm').onsubmit = event => { event.preventDefault(); enter(false); };
  $('leave').onclick = () => { leave(); render(); };
  $('invite').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $('network').textContent = 'Invitation copiée.';
    } catch { $('network').textContent = 'Partage le code '+code+'.'; }
  };
  document.querySelectorAll('input[name=difficulty]').forEach(input => input.addEventListener('change', render));
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.target.matches('input,select,textarea')) return;
    if (/^[A-Z]$/i.test(event.key)) guess(event.key.toUpperCase());
  });
  render();
} catch {
  $('notice').textContent = 'Le dictionnaire est indisponible. Actualise la page.';
}
