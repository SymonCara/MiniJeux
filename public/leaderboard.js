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

export async function showLeaderboard(panel) {
  const list = panel.querySelector('ol');
  const status = panel.querySelector('[role=status]');
  try {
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
