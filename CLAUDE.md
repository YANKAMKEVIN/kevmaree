# Kevmarée

Survie coopérative en radeau, vue de dessus, dans le navigateur : **TypeScript strict + Vite + Canvas 2D**, sans framework. Interface en DOM, sons synthétisés en WebAudio. Kevin décide du game design : ne pas changer l'équilibrage, les recettes, les îles ni les règles sans son accord (sauf bug avéré, décrit dans le commit).

## Règles

1. Une tâche n'est finie que si `npm run check` est vert (types, lint, tests, build), ainsi que `npm run coverage` (seuils bloquants) et `npx playwright test --trace off` (e2e desktop + Pixel 7, captures de référence comprises). Avant une fusion, la CI GitHub doit être verte.
2. **Aucun fichier source de plus de 400 lignes** (`tests/unit/structure.test.ts`, bloquant) : on découpe en modules (`src/app/`, `src/ai/`, `src/render/`).
3. **`src/sim/` ne dépend ni du DOM, ni du rendu, ni des entrées** (même test). La simulation est déterministe : une graine rejoue toujours la même partie. Pas de `Math.random()` dans `sim/` (utiliser `core/rng.ts`).
4. Sauvegarde (`src/save/`) : toute évolution du format incrémente `STATE_VERSION` (`sim/world.ts`) et ajoute une migration dans `save/migrations.ts`, avec un test. La validation (`save/validate.ts`) refuse un état incomplet ; la copie de secours n'est jamais écrasée par une sauvegarde abîmée.
5. **Pas d'allocation par image** dans la boucle : entrées (`src/input/`), boucle (`app/loop.ts`), caméra, HUD et particules réutilisent leurs objets. Une intention rendue par `InputManager.intents()` n'est valable que jusqu'à l'appel suivant : la copier si on la garde.
6. Le HUD n'écrit dans le DOM que ce qui change (cache par jauge, par case d'inventaire, par clé de texte).
7. Mobile : DPR plafonné à 2 (1 en qualité basse), pause et sauvegarde quand l'onglet est caché, commandes tactiles qui ne perdent aucun tapotement.
8. Une évolution visible met à jour les captures de référence (`npx playwright test visual --update-snapshots`) ; relire les images modifiées avant de les committer.
9. Commits petits, en français. Ne jamais désactiver ni sauter un test pour obtenir du vert.

## Commandes

```bash
npm install
npm run dev                         # http://localhost:5173
npm run check                       # types + lint + tests unitaires + build
npm run coverage                    # tests unitaires avec couverture (seuils dans vite.config.ts)
npx vitest run tests/unit/ai.test.ts            # un fichier de tests
npm run build && PW_PORT=5555 npx playwright test --trace off   # e2e (port au choix)
npx playwright test visual --update-snapshots   # régénérer les captures de référence
```

Parcours complet dans le navigateur : `/?bot&speed=40&seed=3` (les deux naufragés sont pilotés par l'IA jusqu'au phare).

## Tests

- `tests/unit/` (Vitest, environnement Node) : simulation, IA, sauvegarde, invariants (joueurs au hasard, déterminisme), parcours complet par le bot sur cinq graines, budget de performance, entrées.
- Rendu, interface et audio sont testés sans navigateur : `render.test.ts` avec un faux contexte Canvas qui refuse toute valeur NaN (`fakeCanvas.ts`), `ui.test.ts` sous happy-dom (`// @vitest-environment happy-dom`), `audio.test.ts` avec un faux WebAudio.
- `tests/e2e/` (Playwright) : écrans, partie solo et coop, pause et menus au clavier et à la manette simulée (`controls.spec.ts`), robustesse du stockage, mobile (Pixel 7), petits téléphones en portrait et en paysage (`petits-ecrans.mobile.spec.ts` : rien ne cache les naufragés, bouton pause à part), parcours complet, captures de référence (`visual*.spec.ts`, images dans `tests/e2e/captures/`). Le canvas vivant est masqué sur les captures de l'interface ; le canvas du jeu est comparé à part sur des images figées (`visual.canvas.spec.ts`, `Game.freezeFrame` + `Renderer.still`, Math.random fixé par le test).
- Rendu du radeau : `render/raftIndex.ts` indexe cases, bords, stations et rayon, recalculés seulement quand le radeau change (empreinte sans allocation). Une couche qui a besoin du radeau lit l'index, pas `Object.keys(tiles)` à chaque image.
- Téléphone en portrait : `Game.layoutBand` mesure la bande libre (bas de l'objectif → haut de l'inventaire) et `Renderer.setPlayBand` y centre la caméra ; `toScreen`, `screenPoint` et `toWorld` en tiennent compte.
- Pause : seule la touche pause *ouvre* la pause (`Game.frame`) ; la fermer (Échap, P, Start, B) appartient au menu (`MenuNav`), qui garde l'appui pour lui. En sortant d'un menu, `InputManager.absorbHeld()` ignore ce qui est encore enfoncé.
- Helpers : `tests/unit/helpers.ts` (`game(seed)`, `run(s, secondes, intentionA, intentionB)`), `tests/e2e/helpers.ts` (`waitTitle`, `gameState`, `pausedGame`, `SHOT`, `frozenFrame`, `canvasOnly`, `canvasDigest`).

## Arborescence

```
src/game.ts   chef d'orchestre : phases, menus, sauvegarde
src/app/      boucle à pas fixe, qualité auto, tampon d'appuis, événements, démo du titre
src/sim/      simulation pure (1/60 s)        src/ai/      IA coéquipière et bot
src/save/     sérialisation, somme de contrôle, migrations, secours
src/render/   Canvas 2D                       src/ui/      HUD et menus (DOM)
src/input/    clavier, manettes, tactile      src/audio/   WebAudio
```
