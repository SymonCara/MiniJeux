import { recordResult } from './score-result.js';
import { alphabet, answerFor, round, randomSeed } from './pendu-game.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const code = params.get('salon')?.trim().toUpperCase();
const duo = Boolean(code);
let words, solo, room, online;
let busy = false;

function soloGame() {
  const requested = Number(params.get('categorie'));
  const category = Number.isInteger(requested) && requested >= -1 && requested < Object.keys(words).length ? requested : 0;
  solo = {category, seed:randomSeed(), guesses:''};
}

function render() {
  $('room').hidden = !code;
  $('roomLabel').textContent = code ? 'Salon ' + code : '';
  $('replay').hidden = true;
  $('replay').disabled = busy;

  $('victory').hidden = true;
  $('word').hidden = false;
  $('letters').hidden = false;
  const game = duo ? room : solo;
  const word = $('word');
  const letters = $('letters');
  word.replaceChildren();
  letters.replaceChildren();
  $('theme').textContent = 'Partie ' + (duo ? 'en duo' : 'solo');
  $('remaining').textContent = '';
  document.querySelectorAll('.hangman-part').forEach(part => part.classList.remove('visible'));
  if (!game) {
    $('notice').textContent = duo ? 'Connexion au salon…' : '';
    return;
  }
  const answer = answerFor(words, game.category, game.seed);
  const {errors, won, ended} = round(answer, game.guesses);
  document.querySelectorAll('.hangman-part').forEach((part, index) => part.classList.toggle('visible', index < errors));
  const waiting = duo && !game.guest;
  const victory = won && !waiting;
  $('victory').hidden = !victory;
  $('victoryWord').textContent = victory ? answer : '';
  $('victoryReplay').disabled = busy;
  $('word').hidden = victory;
  $('letters').hidden = victory;
  $('replay').hidden = !ended || waiting || victory;
  if (ended && !waiting) {
    const player = duo && game.guest === online.uid ? 1 : 0;
    const points = [...game.guesses].filter((letter, index) =>
      answer.includes(letter) && (!duo || index % 2 === player)
    ).length;
    recordResult('pendu-hazbin', duo ? code : game, points, online?.uid);
  }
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

try {
  const response = await fetch('./pendu-words.json');
  if (!response.ok) throw new Error();
  words = await response.json();
  if (duo) $('back').href = './pendu.html?mode=duo';
  soloGame();
  $('victoryReplay').onclick = $('replay').onclick = () => {
    if (duo) location.assign($('back').href);
    else { soloGame(); render(); }
  };
  $('invite').onclick = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $('network').textContent = 'Invitation copiée.';
    } catch { $('network').textContent = 'Partage le code '+code+'.'; }
  };
  if (duo) {
    await act(async () => {
      if (!/^[A-HJ-NP-Z2-9]{12}$/.test(code)) throw new Error('Code de salon invalide.');
      online = await (await import('./pendu-online.js')).connect();
      await online.join(code);
      const stop = online.watch(code, data => {
        room = data;
        render();
      }, () => { $('network').textContent = 'La connexion au salon a été interrompue.'; });
      window.addEventListener('pagehide', event => { if (!event.persisted) stop(); }, {once:true});
    });
  }
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.target.matches('input,select,textarea')) return;
    if (/^[A-Z]$/i.test(event.key)) guess(event.key.toUpperCase());
  });
  render();
} catch {
  $('notice').textContent = 'Le dictionnaire est indisponible. Actualise la page.';
}
