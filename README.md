# PokéGrille

Jeu original en français. Les données de 1 025 espèces proviennent de [PokéAPI](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv). Le catalogue local contient leur nom français, leur identifiant anglais, leur taille, leur poids, leur génération et leurs types. Les chiffres concernent leur forme standard.

## Jouer en local

Avec Node.js, exécuter `node preview.mjs` puis ouvrir `http://127.0.0.1:46931/`. Le mode solo fonctionne sans projet Firebase.

## Activer le duel dans pokemorpion

1. La configuration publique de l’application Web `pokemorpion` se trouve dans `dist/firebase-config.js`.
2. Activer la connexion anonyme dans Firebase Authentication.
3. Le fichier `firestore.rules` prévoit des accès limités aux salons, avec la politique historique de ce projet hors de la collection des salons. Vérifier les règles déjà publiées avant tout déploiement ailleurs. Firestore autorise une opération dès qu’une règle correspondante l’autorise.
4. Héberger le dossier `dist`. Pour un site Firebase Hosting déjà configuré, utiliser `firebase deploy --only hosting --project pokemorpion` après vérification de la cible. Sur un autre hébergeur, utiliser la configuration Web dans `dist/firebase-config.js`.

Le duel stocke ses salons dans `artifacts/pokegrid-v5/rooms`. Les propositions sont enregistrées dans l’ordre par transaction. La grille et les scores sont recalculés à partir des propositions et du catalogue. Pour tester un duel sur le même ordinateur, ouvrir le lien d’invitation dans un second profil ou une fenêtre privée afin d’avoir deux identités anonymes.
