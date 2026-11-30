try {
  const { observeAccount, playerName } = await import('./account.js');
  const label = document.querySelector('[data-account-label]');
  if (label) observeAccount(user => {
    const pseudo = playerName(user);
    label.textContent = pseudo || 'Compte joueur';
    label.title = pseudo ? 'Compte joueur · ' + pseudo : 'Compte joueur';
  });
} catch {
  // The account link remains available when Firebase is offline.
}
