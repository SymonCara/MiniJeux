# Projet mini-jeu

L’accueil, les comptes joueurs et la configuration Firebase commune sont dans `public/`. Le premier jeu est dans [PokéMorpion](./PokéMorpion/README.md).

## Démarrer

Avec Node.js, lancer `node preview.mjs`, puis ouvrir [l’accueil local](http://127.0.0.1:46931/). L’aperçu assemble automatiquement le site dans `dist/`.

Pour préparer les fichiers à publier, lancer `node build.mjs`. Le site héberge `dist/` et les adresses existantes de PokéGrille et de ses invitations restent disponibles.

## Firebase

L’application Web commune utilise le projet `pokemorpion`. Sa configuration publique se trouve dans `public/firebase-config.js`. Les jeux de ce site peuvent utiliser la session joueur commune via `public/account.js`. Les règles Firestore sont à la racine.
