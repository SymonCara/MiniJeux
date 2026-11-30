const recorded = new Map();

export function recordResult(game, round, points, uid) {
  if (!points || (recorded.get(round) ?? 0) >= points) return;
  recorded.set(round, points);
  import('./leaderboard.js').then(({saveBest}) => saveBest(game, points, uid)).then(() => {
    window.dispatchEvent(new CustomEvent('score-saved', {detail:game}));
  }).catch(() => {
    if (recorded.get(round) === points) recorded.delete(round);
  });
}
