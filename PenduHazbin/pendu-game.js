export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function answerFor(words, category, seed) {
  const values = Object.values(words);
  const pool = category < 0 ? values[seed % values.length] : values[category];
  return pool[(seed >>> 8) % pool.length];
}

export function round(answer, guesses) {
  const errors = [...guesses].filter(letter => !answer.includes(letter)).length;
  const won = [...answer].every(letter => !alphabet.includes(letter) || guesses.includes(letter));
  return { errors, won, ended: won || errors >= 8 };
}

export function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
