import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { auth, firebaseApp } from './account.js';
import { seedForRoom } from './game.js';

export async function connect() {
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  const db = getFirestore(firebaseApp);
  const roomRef = code => doc(db, 'artifacts', 'pokegrid-v5', 'rooms', code);

  return {
    uid: user.uid,
    async create() {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => alphabet[byte & 31]).join('');
      const seed = seedForRoom(code, 3);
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
    async abandon(code) {
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        const current = (await transaction.get(room)).data();
        if (!current?.guest || ![current.host, current.guest].includes(user.uid)) {
          throw new Error('Il faut deux joueurs pour abandonner le duel.');
        }
        if (Object.keys(current.moves).length >= 18) throw new Error('Ce duel est terminé.');
        const vote = current.host === user.uid ? 'hostAbandoned' : 'guestAbandoned';
        if (!current[vote]) transaction.update(room, { [vote]: true });
      });
    },
    async appeal(code, turn, decision) {
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        const current = (await transaction.get(room)).data();
        if (!current?.guest || Object.keys(current.moves).length !== turn + 1 ||
            (current.hostAbandoned && current.guestAbandoned)) {
          throw new Error('Cette proposition ne peut plus être contestée.');
        }
        const author = turn % 2 === 0 ? current.host : current.guest;
        const previous = current.appeals?.[turn];
        const valid = decision === 'pending' ? user.uid === author && !previous :
          [current.host, current.guest].includes(user.uid) && user.uid !== author && previous === 'pending';
        if (!valid) throw new Error('Cette contestation est déjà traitée ou indisponible.');
        transaction.update(room, { [`appeals.${turn}`]: decision });
      });
    },
    async play(code, turn, cell, id) {
      const room = roomRef(code);
      await runTransaction(db, async transaction => {
        const current = (await transaction.get(room)).data();
        if (!current || !current.guest || current.appeals?.[turn - 1] === 'pending' || (current.hostAbandoned && current.guestAbandoned) || Object.keys(current.moves).length !== turn ||
            (turn % 2 === 0 ? current.host : current.guest) !== user.uid || turn >= 18) {
          throw new Error('Le tour a changé. Actualise ton choix.');
        }
        transaction.update(room, { [`moves.${turn}`]: {cell, id} });
      });
    }
  };
}
