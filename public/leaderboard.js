import { collection, doc, getDocs, getFirestore, limit, orderBy, query, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { auth, firebaseApp, playerName } from './account.js';

const db = getFirestore(firebaseApp);

export async function saveBest(game, points, expectedUid) {
  if (!Number.isInteger(points) || points < 1) return;
  await auth.authStateReady();
  const user = auth.currentUser;
  const pseudo = playerName(user);
  if (!pseudo || (expectedUid && user.uid !== expectedUid)) return;
  const ref = doc(db, 'artifacts', game, 'leaderboard', user.uid);
  await runTransaction(db, async tx => {
    const current = (await tx.get(ref)).data();
    if (!current || points > current.points) tx.set(ref, {pseudo, points});
  });
}

const scoreGames = ['pokegrid-v5', 'pendu-hazbin'];

async function showGlobal(panel) {
  const rankings = await Promise.all(scoreGames.map(game =>
    getDocs(collection(db, 'artifacts', game, 'leaderboard'))
  ));
  const players = new Map();
  rankings.forEach((ranking, index) => {
    ranking.forEach(entry => {
      const {pseudo, points} = entry.data();
      const player = players.get(entry.id) ?? {pseudo, scores:[0, 0]};
      player.scores[index] = points;
      players.set(entry.id, player);
    });
  });
  const sorted = [...players.values()].map(({pseudo, scores}) => ({
    pseudo, scores, total:scores[0]+scores[1]
  })).sort((a, b) => b.total - a.total || a.pseudo.localeCompare(b.pseudo, 'fr'));
  const body = panel.querySelector('tbody');
  body.replaceChildren();
  sorted.slice(0, 10).forEach(({pseudo, scores, total}, index) => {
    const row = body.insertRow();
    [index + 1, pseudo, ...scores, total].forEach(value => { row.insertCell().textContent = value; });
  });
  panel.querySelector('table').hidden = !sorted.length;
  panel.querySelector('[role=status]').textContent = sorted.length ? '' : 'Aucun score enregistré pour le moment.';
}

export async function showLeaderboard(panel) {
  const list = panel.querySelector('ol');
  const status = panel.querySelector('[role=status]');
  try {
    if (panel.dataset.leaderboard === 'global') return await showGlobal(panel);
    const snapshot = await getDocs(query(collection(db, 'artifacts', panel.dataset.leaderboard, 'leaderboard'), orderBy('points', 'desc'), limit(10)));
    list.replaceChildren();
    snapshot.forEach(entry => {
      const row = document.createElement('li');
      const name = document.createElement('span');
      const value = document.createElement('strong');
      const {pseudo, points} = entry.data();
      name.textContent = pseudo;
      value.textContent = points + (points === 1 ? ' point' : ' points');
      row.append(name, value);
      list.append(row);
    });
    status.textContent = snapshot.empty ? 'Aucun score enregistré pour le moment.' : '';
  } catch {
    status.textContent = 'Le classement est momentanément indisponible.';
  }
}
