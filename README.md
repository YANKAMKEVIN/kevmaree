# Kevmarée

**Survivre à deux. Rallumer le phare.**

**[Jouer dans le navigateur](https://yankamkevin.github.io/kevmaree/)**

Kevmarée est un jeu de survie coopératif en vue de dessus. Lio et Maëlle ont fait naufrage sur un radeau de quatre planches. Il faut repêcher les débris au grappin, agrandir le radeau, boire, manger et tenir le Rôdeur à distance. La météo change sans prévenir. Quand la voile est montée, on part vers des îles à découvrir et on rapporte les trois fragments qui rallumeront le Phare d'Aube.

![Le radeau en pleine mer](docs/captures/02-radeau.webp)

## Jouer

```bash
npm install
npm run dev        # http://localhost:5173
```

Pour un nouveau joueur, il suffit de deux touchers : « Jouer », puis « Seul, avec Maëlle ». À la première partie, une main tapote le bouton Grappin, éclairé, pendant que le reste de l'écran s'assombrit. Elle disparaît au premier lancer et ne revient plus.

Il y a deux modes :

- **Solo** : vous jouez Lio et Maëlle est pilotée par une IA coéquipière.
- **Coop locale** : deux joueurs sur le même écran, au clavier, avec deux manettes, ou en mélangeant les deux.

### Commandes

| Action | Joueur 1 | Joueur 2 | Manette |
| --- | --- | --- | --- |
| Se déplacer | Z Q S D (W A S D en QWERTY) | Flèches | Stick gauche |
| Action contextuelle | Espace | Entrée / Pavé 0 | A |
| Grappin (maintenir, relâcher) | E | Maj droite / Pavé 1 | X ou gâchettes |
| Manger / boire | A (Q en QWERTY) | . / Pavé 2 | Y ou LB |
| Construire (fait défiler) | R | / / Pavé 3 | B ou RB |
| Pause | Échap / P | | Start |

En solo, la souris vise le grappin avec un clic maintenu. Sur mobile, un joystick et quatre boutons tactiles apparaissent automatiquement.

Les touches sont lues par position physique, donc le jeu marche de la même façon en AZERTY et en QWERTY. Les libellés affichés suivent la disposition détectée.

## Appli Android

APK installable (Capacitor), plein écran, icône (le radeau de l’écran titre) et écran de démarrage tirés des illustrations du jeu. L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevmaree/releases/latest/download/kevmaree.apk> (l’ouvrir, puis autoriser l’installation).

- Commandes tactiles : joystick virtuel à gauche, boutons (crochet, action, manger, construire) à droite.
- Bouton retour : il met la partie en pause (une deuxième fois, elle reprend), revient à l’écran précédent dans les menus et ne quitte l’appli que depuis l’écran titre.
- Quand l’appli passe derrière, la partie est mise en pause et enregistrée, et le son se coupe.
- Tout est embarqué, polices comprises : l’appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : réglages, commandes, choix du mode, partie en solo, déplacement au joystick, pause, arrière-plan, paysage, « Sauver et quitter ») puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevmaree` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Ce qu'il y a dedans

- **Radeau** : grappin à charger, coffres qu'on tire plus vite à deux, et six constructions (plancher, collecteur d'eau, voile, brasero, filet, lanterne).
- **Survie** : faim, soif et santé. Un équipier à terre doit être relevé à temps.
- **Météo** : calme, brise, pluie, orage et brume. Les vagues peuvent arracher les planches du bord.
- **Jour et nuit** : le Rôdeur s'enhardit la nuit. On le repousse à la main ou au grappin.
- **Navigation** : une carte du large, des îles découvertes en chemin et un cap à choisir.
- **Quatre îles** :
  - l'île des Palmes
  - l'île aux Récifs
  - l'île Braise
  - le Phare d'Aube

  Chacune a son autel, son offrande et deux dalles qui ne s'activent que si les deux naufragés s'y tiennent en même temps.
- **Fin de traversée** : le titre de victoire change d'une partie à l'autre (huit titres), une phrase dit ce que les naufragés ont fait (durée, jour, débris, constructions) et le record à battre arrive en dernier. Un échec est court : il dit pourquoi, montre le prochain cap et se relance en un toucher (« Retenter la traversée »).
- **Sauvegarde** : automatique toutes les 30 s et à chaque étape clé. Elle est versionnée, avec somme de contrôle, migrations et copie de secours.

Une partie complète dure entre 10 et 20 minutes.

## Qualité

```bash
npm run check      # types + lint + tests unitaires + build
npm run coverage   # couverture (seuils bloquants)
npm run e2e        # Playwright : desktop + mobile (port au choix : PW_PORT=5555 npm run e2e)
```

- **Tests unitaires** : 347 tests Vitest. Ils couvrent la simulation (dont des invariants : deux joueurs qui appuient au hasard pendant quatre minutes ne produisent ni NaN ni inventaire négatif), l'IA, la sauvegarde, la boucle à pas fixe, la caméra, les entrées (clavier, manettes, tactile, souris ; navigation des menus et commandes tactiles sous happy-dom), le routage des événements et un budget de performance. Le rendu, l'interface et l'audio sont aussi testés sans navigateur : une partie entière est dessinée dans un faux Canvas qui refuse toute valeur NaN, chaque écran est cliqué sous happy-dom, chaque son passe par un faux WebAudio. La couverture dépasse 98 % des lignes, avec des seuils bloquants dans la CI. Un test refuse tout fichier source de plus de 400 lignes.
- **Parcours complet automatisé** : un bot joue la partie de bout en bout sur cinq graines, jusqu'au phare. Il tourne dans les tests unitaires et dans un vrai navigateur (`/?bot&speed=40`).
- **Tests de bout en bout** (46) : écran titre sans erreur ; partie solo avec déplacement, pause, sauvegarde, rechargement et reprise ; coop clavier à deux ; pause et menus au clavier (Échap, P) et à la manette simulée (menus, jeu, Start, coop à deux manettes) ; parcours complet par les IA ; sauvegarde illisible, `localStorage` inaccessible et stockage plein. Sur Pixel 7 : joystick, boutons tactiles (grappin maintenu, construction, pause au doigt), pas de défilement horizontal, canvas plafonné à 2 pixels physiques par pixel CSS, pause et sauvegarde quand l'onglet passe en arrière-plan. Sur sept tailles de petits téléphones (320 × 568 à 915 × 412, portrait et paysage) : naufragés et radeau jamais cachés par l'inventaire, bouton pause de 44 px qui ne recouvre rien. Neuf captures de référence (titre, modes, commandes, options, pause, carte, fin ; titre et jeu sur téléphone) détectent toute régression visuelle de l'interface (`npx playwright test visual --update-snapshots` après un changement voulu). Le canvas du jeu lui-même est comparé sur six images figées et reproductibles (mer de jour, nuit d'orage à deux, grand radeau de nuit avec lanternes et brasero, île des Palmes ; mer de jour et grand radeau de nuit sur téléphone : graine, instant et hasard visuel fixés, boucle arrêtée par `__kevmaree.freezeFrame`), à 300 pixels près.
- **Grille du top 10 mobile** (`tests/e2e/grille.mobile.spec.ts`, Pixel 7) : un seul gros bouton d'accueil (au moins 240 × 52 px, centré entre 72 et 79 % de la hauteur), deux touchers au plus avant de jouer, premier lancer de grappin en moins de 10 s, main fantôme visible puis disparue pour de bon, textes à 4,5:1 au moins, cibles d'au moins 44 px, fin de partie qui arrive en file toutes les 300 ms. Les modules purs `app/guide.ts` et `app/praise.ts` et la palette (contrastes et simulation de daltonisme, ΔE ≥ 10 entre les jauges de santé, faim et soif, qui ont aussi chacune leur motif) ont leurs tests unitaires. Le profil de l'appareil (`save/profile.ts` : premier geste appris, record) est versionné à part de la partie.
- **Sauvegarde** : enveloppe versionnée avec somme de contrôle, migrations, validation structurelle, copie de secours qui n'est jamais écrasée par une sauvegarde abîmée, nouvel essai quand le stockage est plein, repli en mémoire si `localStorage` est inaccessible. Le joueur est prévenu si la sauvegarde échoue.
- **CI GitHub Actions** : deux jobs bloquants, d'abord types, lint, couverture et build, puis Playwright.

## Architecture

```
src/
  game.ts   chef d'orchestre : phases, menus, sauvegarde
  app/      boucle à pas fixe, régulateur de qualité, tampon d'appuis, routage des événements, démo du titre
  sim/      simulation déterministe à pas fixe (1/60 s), sans DOM
  ai/       cerveau partagé : IA coéquipière et bot de parcours complet (mer, île, construction, déplacement)
  save/     sérialisation, somme de contrôle, migrations, secours
  render/   Canvas 2D : mer, radeau, îles, personnages, atmosphère, particules
  audio/    sons et musique générés en WebAudio
  input/    clavier, manettes, tactile, souris
  ui/       interface « carnet de bord » en DOM
  i18n/     textes (français)
```

- **Simulation** : elle ne dépend ni du navigateur ni de l'horloge. Une graine donnée rejoue toujours la même partie, ce qui rend les tests fiables.
- **Performance mobile** :
  - Les couches statiques (radeau, sol des îles) sont pré-rendues.
  - Les particules viennent d'un pool.
  - L'éclairage de nuit est calculé en demi-résolution.
  - La qualité baisse automatiquement sous 42 images par seconde.
  - Le jeu se met en pause et sauvegarde quand l'onglet est caché.
  - Le radeau (cases, bords, stations, rayon) est indexé une fois quand il change, pas relu à chaque image : une nuit d'orage à deux alloue ~23 Ko par image au lieu de ~36.
  - Sur téléphone en portrait, la caméra cadre l'action entre le haut du HUD et l'inventaire.
  - L'interface n'écrit dans le DOM que ce qui change ; la caméra, la boucle et la lecture des entrées réutilisent leurs objets (aucune allocation par image).
  - Un pas de simulation avec deux IA coûte environ 0,03 ms.
- **Images** : 34 illustrations, icônes, décors et textures générées avec Codex, converties en WebP (2,1 Mo au total) dans `public/assets/`. Chaque image a une version de secours dessinée en code, donc le jeu reste complet même si l'une d'elles manque.

## À décider par Kevin

- **Menu de construction sur petit téléphone en portrait** (360 × 640 et moins) : ouvert, il recouvre le radeau. Le rendre plus compact encore, le déplacer ou faire remonter la caméra quand il s'ouvre change l'interface du jeu.
- **iPhone SE de première génération (320 × 568)** : l'espace libre entre l'objectif et l'inventaire ne fait que ~130 px ; les messages éphémères (« Repêchez les débris… ») passent sur le radeau pendant 4 s. Garder, raccourcir les messages ou les placer ailleurs sur ces écrans.

## Captures

| | |
| --- | --- |
| ![Titre](docs/captures/01-titre.webp) | ![Nuit et Rôdeur](docs/captures/04-nuit.webp) |
| ![Tempête](docs/captures/05-tempete.webp) | ![Île Braise](docs/captures/06-ile-braise.webp) |
| ![Phare d'Aube](docs/captures/08a-victoire.webp) | ![Fin](docs/captures/08-fin.webp) |

<p align="center"><img src="docs/captures/09-mobile.webp" width="280" alt="Mobile"></p>

## Crédits

Conception, code, sons et musique générés pour Kevmarée. Illustrations générées avec Codex. Les polices Fraunces et Nunito sont distribuées sous licence SIL Open Font.
