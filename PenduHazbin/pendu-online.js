import { signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, runTransaction } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js';
import { auth, firebaseApp } from './account.js';
import { randomSeed } from './pendu-game.js';

export async function connect() {
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
  const reference = code => doc(getFirestore(firebaseApp), 'artifacts', 'pendu-hazbin', 'rooms', code);

  return {
    uid: user.uid,
    async create(category) {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const code = Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => alphabet[byte & 31]).join('');
      const ref = reference(code);
      await runTransaction(ref.firestore, async tx => {
        if ((await tx.get(ref)).exists()) throw new Error('Ce code existe déjà. Réessaie.');
        tx.set(ref, {host:user.uid, guest:'', category, seed:randomSeed(), guesses:'', last:''});
      });
      return code;
    },
    async join(code) {
      const ref = reference(code);
      await runTransaction(ref.firestore, async tx => {
        const room = (await tx.get(ref)).data();
        if (!room) throw new Error('Ce salon est introuvable.');
        if ([room.host, room.guest].includes(user.uid)) return;
        if (room.guest) throw new Error('Ce salon est complet.');
        tx.update(ref, {guest:user.uid});
      });
    },
    watch(code, update, error) {
      return onSnapshot(reference(code), {includeMetadataChanges:true}, snapshot => {
        if (snapshot.exists() && !snapshot.metadata.hasPendingWrites) update(snapshot.data());
      }, error);
    },
    async guess(code, current, letter) {
      const ref = reference(code);
      await runTransaction(ref.firestore, async tx => {
        const room = (await tx.get(ref)).data();
        if (!room?.guest || room.guesses !== current || room.guesses.includes(letter) ||
            user.uid !== (current.length % 2 ? room.guest : room.host)) {
          throw new Error('Le tour a changé.');
        }
        tx.update(ref, {guesses:current+letter, last:letter});
      });
    }
  };
}
