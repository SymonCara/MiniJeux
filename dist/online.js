import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import { seedForRoom } from './game.js';

export async function connect() {
  let config = firebaseConfig;
  if (!config.apiKey) {
    const response = await fetch('/__/firebase/init.json').catch(() => null);
    if (response?.ok) config = await response.json().catch(() => firebaseConfig);
  }
  if (!config.apiKey || config.projectId !== 'pokemorpion') {
    throw new Error('Le duel attend la configuration Web Firebase du projet pokemorpion.');
  }
  const app = initializeApp(config);
  const auth = getAuth(app);
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  const db = getFirestore(app);
  const roomRef = code => doc(db, 'artifacts', 'pokegrid-v5', 'rooms', code);

  return {
    uid: user.uid,
    async create() {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => alphabet[byte & 31]).join('');
      const seed = seedForRoom(code);
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        if ((await transaction.get(room)).exists()) throw new Error('Ce code existe déjà. Réessaie.');
        transaction.set(room, { host: user.uid, guest: '', seed, moves: {} });
      });
      return code;
    },
    async join(code) {
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        const current = (await transaction.get(room)).data();
        if (!current) throw new Error('Salon introuvable. Vérifie le code.');
        if (current.host === user.uid || current.guest === user.uid) return;
        if (current.guest) throw new Error('Ce salon est complet.');
        transaction.update(room, { guest: user.uid });
      });
    },
    watch(code, change, error) {
      return onSnapshot(roomRef(code), { includeMetadataChanges: true }, snapshot => {
        if (snapshot.exists() && !snapshot.metadata.hasPendingWrites) change(snapshot.data());
      }, error);
    },
    async play(code, turn, cell, id) {
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        const current = (await transaction.get(room)).data();
        if (!current || !current.guest || Object.keys(current.moves).length !== turn ||
            (turn % 2 === 0 ? current.host : current.guest) !== user.uid || turn >= 18) {
          throw new Error('Le tour a changé. Actualise ton choix.');
        }
        transaction.update(room, { [`moves.${turn}`]: {cell, id} });
      });
    }
  };
}
