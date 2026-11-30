import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js';
import {
  createUserWithEmailAndPassword, EmailAuthProvider, getAuth, linkWithCredential,
  onAuthStateChanged, signInWithEmailAndPassword, signOut
} from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { firebaseConfig } from './firebase-config.js';

const domain = '@pokemorpion.invalid';
let config = firebaseConfig;
if (!config.apiKey) {
  const response = await fetch('/__/firebase/init.json').catch(() => null);
  if (response?.ok) config = await response.json().catch(() => firebaseConfig);
}
if (!config.apiKey || config.projectId !== 'pokemorpion') {
  throw new Error('La configuration Web du projet pokemorpion est indisponible.');
}
export const firebaseApp = initializeApp(config);
export const auth = getAuth(firebaseApp);

export function playerName(user) {
  return user?.email?.endsWith(domain) ? user.email.slice(0, -domain.length) : '';
}

export function observeAccount(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function authenticate(name, password, register) {
  const pseudo = name.trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,24}$/.test(pseudo)) {
    throw new Error('Choisis un pseudo de 3 à 24 caractères avec des lettres, chiffres, tirets ou underscores.');
  }
  if (register && password.length < 8) throw new Error('Choisis un mot de passe d’au moins 8 caractères.');
  const email = pseudo + domain;
  await auth.authStateReady();
  if (!register) return signInWithEmailAndPassword(auth, email, password);
  if (auth.currentUser?.isAnonymous) {
    return linkWithCredential(auth.currentUser, EmailAuthProvider.credential(email, password));
  }
  return createUserWithEmailAndPassword(auth, email, password);
}

export function logout() {
  return signOut(auth);
}
