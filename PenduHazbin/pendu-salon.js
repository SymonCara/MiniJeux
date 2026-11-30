const $ = id => document.getElementById(id);
const codePattern = /^[A-HJ-NP-Z2-9]{12}$/;
const params = new URLSearchParams(location.search);
const invitation = params.get('salon');
let duo = params.get('mode') === 'duo';
let busy = false;

function category() {
  return $('hard').checked ? -1 : Number($('category').value);
}

function render() {
  $('solo').setAttribute('aria-pressed', !duo);
  $('duo').setAttribute('aria-pressed', duo);
  $('categoryField').hidden = $('hard').checked;
  $('joinForm').hidden = !duo;
  $('start').textContent = duo ? 'Créer un salon' : 'Jouer en solo';
}

function openGame(key, value) {
  const url = new URL('./pendu-partie.html', location.href);
  url.searchParams.set(key, value);
  location.assign(url);
}

async function start() {
  if (busy) return;
  if (!duo) return openGame('categorie', category());
  busy = true;
  $('start').disabled = true;
  $('network').textContent = '';
  try {
    const { connect } = await import('./pendu-online.js');
    const online = await connect();
    openGame('salon', await online.create(category()));
  } catch {
    $('network').textContent = 'Impossible de créer le salon. Réessaie.';
    busy = false;
    $('start').disabled = false;
  }
}

if (invitation && codePattern.test(invitation.trim().toUpperCase())) {
  const url = new URL('./pendu-partie.html', location.href);
  url.searchParams.set('salon', invitation.trim().toUpperCase());
  location.replace(url);
} else {
  $('solo').onclick = () => { duo = false; render(); };
  $('duo').onclick = () => { duo = true; render(); };
  $('hard').onchange = $('easy').onchange = render;
  $('start').onclick = start;
  $('joinForm').onsubmit = event => {
    event.preventDefault();
    if (busy) return;
    const code = $('code').value.trim().toUpperCase();
    if (!codePattern.test(code)) {
      $('network').textContent = 'Entre un code de salon de 12 caractères.';
      return;
    }
    openGame('salon', code);
  };
  try {
    const response = await fetch('./pendu-words.json');
    if (!response.ok) throw new Error();
    const words = await response.json();
    Object.keys(words).forEach((label, index) => $('category').add(new Option(label, index)));
    $('start').disabled = false;
    render();
  } catch {
    $('network').textContent = 'Le dictionnaire est indisponible. Actualise la page.';
  }
}
