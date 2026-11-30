import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import './build.mjs';

const files = {
  '/pendu': ['pendu.html', 'text/html'],
  '/pendu.html': ['pendu.html', 'text/html'],
  '/pendu.css': ['pendu.css', 'text/css'],
  '/pendu.js': ['pendu.js', 'text/javascript'],
  '/pendu-game.js': ['pendu-game.js', 'text/javascript'],
  '/pendu-online.js': ['pendu-online.js', 'text/javascript'],
  '/pendu-words.json': ['pendu-words.json', 'application/json'],
  '/': ['index.html', 'text/html'],
  '/pokegrille': ['pokegrille.html', 'text/html'],
  '/pokegrille.html': ['pokegrille.html', 'text/html'],
  '/hub.css': ['hub.css', 'text/css'],
  '/hub.js': ['hub.js', 'text/javascript'],
  '/account.js': ['account.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/game.js': ['game.js', 'text/javascript'],
  '/online.js': ['online.js', 'text/javascript'],
  '/firebase-config.js': ['firebase-config.js', 'text/javascript'],
  '/pokedex.json': ['pokedex.json', 'application/json']
};

createServer(async (request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  const file = Object.hasOwn(files, path) ? files[path] : null;
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(`./dist/${file[0]}`, import.meta.url));
    response.writeHead(200, {'Content-Type': `${file[1]}; charset=utf-8`}).end(body);
  } catch {
    response.writeHead(500).end();
  }
}).listen(46931, '127.0.0.1', () => console.log('http://127.0.0.1:46931/'));
