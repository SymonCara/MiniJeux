const panel = document.querySelector('[data-leaderboard]');
if (panel) {
  try {
    const { showLeaderboard } = await import('./leaderboard.js');
    window.addEventListener('score-saved', event => { if (event.detail === panel.dataset.leaderboard) showLeaderboard(panel); });
    await showLeaderboard(panel);
  } catch {
    panel.querySelector('[role=status]').textContent = 'Le classement est momentanément indisponible.';
  }
}
