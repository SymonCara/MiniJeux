const $ = id => document.getElementById(id);
const form = $('accountForm');
const password = $('password');
const status = $('accountStatus');
let register = false;
let account;
let busy = false;

function show(user) {
  const pseudo = account.playerName(user);
  form.hidden = Boolean(pseudo);
  $('signedIn').hidden = !pseudo;
  $('playerName').textContent = pseudo;
}

function setMode(signup) {
  register = signup;
  $('loginMode').setAttribute('aria-pressed', !signup);
  $('signupMode').setAttribute('aria-pressed', signup);
  $('submitAccount').textContent = signup ? 'Créer mon compte' : 'Me connecter';
  $('passwordHint').hidden = !signup;
  password.autocomplete = signup ? 'new-password' : 'current-password';
  status.textContent = '';
}

async function run(action) {
  if (!account || busy) return;
  busy = true;
  $('submitAccount').disabled = $('logout').disabled = true;
  status.textContent = '';
  try {
    await action();
  } catch (error) {
    const messages = {
      'auth/email-already-in-use': 'Ce pseudo est déjà pris.',
      'auth/credential-already-in-use': 'Ce pseudo est déjà pris.',
      'auth/invalid-credential': 'Pseudo ou mot de passe incorrect.',
      'auth/user-not-found': 'Pseudo ou mot de passe incorrect.',
      'auth/wrong-password': 'Pseudo ou mot de passe incorrect.',
      'auth/weak-password': 'Choisis un mot de passe plus long.',
      'auth/password-does-not-meet-requirements': 'Choisis un mot de passe plus long et ajoute des chiffres ou des symboles.',
      'auth/too-many-requests': 'Trop de tentatives. Réessaie dans quelques minutes.',
      'auth/network-request-failed': 'Connexion interrompue. Réessaie.'
    };
    status.textContent = messages[error.code] ?? (error.code ? 'Connexion indisponible pour le moment.' : error.message);
  } finally {
    busy = false;
    $('submitAccount').disabled = $('logout').disabled = false;
  }
}

$('loginMode').addEventListener('click', () => setMode(false));
$('signupMode').addEventListener('click', () => setMode(true));
form.addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const result = await account.authenticate($('pseudo').value, password.value, register);
    form.reset();
    show(result.user);
  });
});
$('logout').addEventListener('click', () => run(async () => {
  await account.logout();
  setMode(false);
  show(null);
}));

try {
  account = await import('./account.js');
  account.observeAccount(user => {
    show(user);
    if (!busy) $('submitAccount').disabled = false;
  });
} catch {
  status.textContent = 'Le compte joueur est temporairement indisponible.';
}
