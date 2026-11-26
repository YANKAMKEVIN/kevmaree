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
- **Sauvegarde** : automatique toutes les 30 s et à chaque étape clé. Elle est versionnée, avec somme de contrôle, migrations et copie de secours.

Une partie complète dure entre 10 et 20 minutes.

## Qualité

```bash
npm run check      # types + lint + tests unitaires + build
npm run coverage   # couverture (seuils bloquants)
npm run e2e        # Playwright : desktop + mobile
```

- **Tests unitaires** : 128 tests Vitest. Ils couvrent la simulation, l'IA, la sauvegarde et un budget de performance. La couverture est de 96 % des lignes, avec des seuils bloquants dans la CI.
- **Parcours complet automatisé** : un bot joue la partie de bout en bout sur cinq graines, jusqu'au phare. Il tourne dans les tests unitaires et dans un vrai navigateur (`/?bot&speed=40`).
- **Tests de bout en bout** : ils vérifient l'écran titre sans erreur, une partie solo avec déplacement, pause, sauvegarde, rechargement et reprise, la coop clavier à deux, et le joystick tactile sur un Pixel 7.
- **CI GitHub Actions** : deux jobs bloquants, d'abord types, lint, couverture et build, puis Playwright.

## Architecture

```
src/
  sim/      simulation déterministe à pas fixe (1/60 s), sans DOM
  ai/       cerveau partagé : IA coéquipière et bot de parcours complet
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
  - Un pas de simulation avec deux IA coûte environ 0,03 ms.
- **Images** : 34 illustrations, icônes, décors et textures générées avec Codex, converties en WebP (2,1 Mo au total) dans `public/assets/`. Chaque image a une version de secours dessinée en code, donc le jeu reste complet même si l'une d'elles manque.

## Captures

| | |
| --- | --- |
| ![Titre](docs/captures/01-titre.webp) | ![Nuit et Rôdeur](docs/captures/04-nuit.webp) |
| ![Tempête](docs/captures/05-tempete.webp) | ![Île Braise](docs/captures/06-ile-braise.webp) |
| ![Phare d'Aube](docs/captures/08a-victoire.webp) | ![Fin](docs/captures/08-fin.webp) |

<p align="center"><img src="docs/captures/09-mobile.webp" width="280" alt="Mobile"></p>

## Crédits

Conception, code, sons et musique générés pour Kevmarée. Illustrations générées avec Codex. Les polices Fraunces et Nunito sont distribuées sous licence SIL Open Font.
