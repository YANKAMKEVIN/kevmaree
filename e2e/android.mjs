/**
 * Parcours complet de l'appli Android de KevMarée sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, menus au
 * doigt, nouvelle partie en solo, radeau déplacé au joystick tactile, bouton retour (réglages,
 * commandes, modes, pause en pleine partie, titre), arrière-plan (partie enregistrée), paysage,
 * cadence d'images, « Sauver et quitter » au doigt, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, OUT, rotate, screenPoint, shot, sh, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const ecran = (nom) => document.querySelector('.screen:not(.leaving)')?.getAttribute('data-screen') === nom;
const enJeu = () => window.__kevmaree?.phase === 'playing';
const position = (page) => page.evaluate(() => ({ ...window.__kevmaree.state.players[0].pos }));

/** Toucher qui change d'écran ; recommencé si l'émulateur lent l'a avalé (écran encore en animation). */
async function toucherVers(page, sel, libelle, fn, arg) {
  for (let essai = 1; essai <= 3; essai++) {
    if (await page.evaluate((s) => !!document.querySelector(s), sel)) await tapOn(page, sel);
    if (await page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false)) return check(true, libelle);
    console.log(`      essai ${essai} : ${libelle} pas encore là`);
  }
  return check(false, libelle);
}

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) check(true, libelle);
  else await diag(libelle);
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync(OUT, { recursive: true });
const journal = createWriteStream(`${OUT}/logcat-continu.txt`);
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync(`${OUT}/logcat-continu.txt`, 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', () => window.__kevmaree?.phase === 'menu' && !!document.querySelector('.screen-title [data-act=new]'), 90000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Polices de l'habillage (`--titre` et `--ui` de src/ui/habillage/jetons.css ; tests/unit/habillage.test.ts
  // veille à ce que cette liste les suive). Chargées depuis les fichiers de l'appli : elles ne sont
  // lues qu'à leur premier usage.
  const POLICES = ['400 20px "Rubik Wet Paint"', '700 20px "Nunito Variable"'];
  await page.evaluate((polices) => Promise.all(polices.map((f) => document.fonts.load(f))).then(() => document.fonts.ready), POLICES).catch(() => {});
  const absentes = await page.evaluate((noms) => noms.filter((n) => ![...document.fonts].some((f) => f.family.replace(/["']/g, '') === n && f.status === 'loaded')), POLICES.map((f) => f.split('"')[1]));
  check(absentes.length === 0, `polices embarquées chargées (hors ligne)${absentes.length ? ' : manque ' + absentes.join(', ') : ''}`);
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVMAREE natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => !navigator.serviceWorker?.controller), "pas de service worker dans l'appli (fichiers déjà embarqués)");
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await shot('1-titre');

  // Réglages et commandes au doigt ; le retour les referme sans quitter l'appli.
  for (const [act, nom] of [['options', 'options'], ['controls', 'controls']]) {
    await toucherVers(page, `.screen-title [data-act=${act}]`, `${nom} au toucher`, ecran, nom);
    await retourVers(page, `retour sur « ${nom} » : on revient au titre`, ecran, 'title');
  }

  // Nouvelle partie : choix du mode (le retour ramène au titre), puis solo.
  await toucherVers(page, '.screen-title [data-act=new]', 'choix du mode au toucher', ecran, 'modes');
  await shot('2-modes');
  await retourVers(page, 'retour sur le choix du mode : on revient au titre', ecran, 'title');
  await toucherVers(page, '.screen-title [data-act=new]', 'choix du mode, de nouveau', ecran, 'modes');
  await sleep(600);
  if (!(await toucherVers(page, '.screen-modes:not(.leaving) [data-act=solo]', 'partie en solo lancée', () => window.__kevmaree?.phase === 'playing'))) throw new Error("la partie n'a pas commencé");
  check(await page.evaluate(() => getComputedStyle(document.querySelector('.touch')).display !== 'none' && document.querySelector('.touch').classList.contains('visible')), 'commandes tactiles affichées (joystick et boutons)');
  await sleep(1500);
  await shot('3-partie');

  // Joystick : un glissé du doigt vers le haut à droite dans la zone gauche déplace le personnage.
  const avant = await position(page);
  const zone = await page.evaluate(() => {
    const r = document.querySelector('.touch-stick-zone').getBoundingClientRect();
    return { x: r.left + r.width * 0.45, y: r.top + r.height * 0.6 };
  });
  const a = await screenPoint(page, zone.x, zone.y);
  const b = await screenPoint(page, zone.x + 60, zone.y - 60);
  await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 2500`);
  await sleep(300);
  const apres = await position(page);
  const distance = Math.hypot(apres.x - avant.x, apres.y - avant.y);
  if (!check(distance > 5, `joystick au doigt : le personnage se déplace (${distance.toFixed(0)} unités)`)) await diag('joystick');

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en partie : ${fps.toFixed(1)} images/s (minimum ${MIN_FPS} sur l'émulateur sans carte graphique)`);

  // DIAGNOSTIC TEMPORAIRE : où passe le temps d'une image sur l'émulateur ?
  {
    const info = await page.evaluate(() => { const c = document.querySelector('canvas'); const g = window.__kevmaree; return { dpr: devicePixelRatio, w: innerWidth, h: innerHeight, cw: c.width, ch: c.height, q: g.renderer.quality, ua: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] }; });
    console.log('DIAG info', JSON.stringify(info));
    const js = await page.evaluate(() => new Promise((res) => { const r = window.__kevmaree.renderer; const orig = r.render; let tot = 0, n = 0; r.render = function (...a) { const t = performance.now(); orig.apply(this, a); r.g.getImageData(0, 0, 1, 1); tot += performance.now() - t; n++; }; setTimeout(() => { r.render = orig; res({ n, ms: tot / Math.max(1, n) }); }, 3000); }));
    console.log('DIAG render+flush ms/image', JSON.stringify(js));
    const P = await page.evaluate(() => new Promise((res) => { const g = window.__kevmaree; const orig = g.frame; let tot = 0, n = 0; g.frame = function (...a) { const t = performance.now(); orig.apply(this, a); tot += performance.now() - t; n++; }; setTimeout(() => { g.frame = orig; res({ n, ms: tot / Math.max(1, n) }); }, 3000); }));
    console.log('DIAG frame JS ms/image', JSON.stringify(P));
    const variant = async (nom, on, off) => { await page.evaluate(on); await sleep(800); const f = await measureFps(page); await page.evaluate(off); console.log(`DIAG fps ${nom}: ${f.toFixed(1)}`); };
    await variant('normal', '0', '0');
    await sleep(3000);
    await variant('normal après 3 s de repos', '0', '0');
    await variant('sans .hud seul', 'document.querySelector(".hud").style.visibility = "hidden"', 'document.querySelector(".hud").style.visibility = ""');
    await variant('sans .touch seul', 'document.querySelector(".touch").style.visibility = "hidden"', 'document.querySelector(".touch").style.visibility = ""');
    await variant('sans guide', 'document.querySelectorAll(".guide").forEach(e => e.style.display = "none")', 'document.querySelectorAll(".guide").forEach(e => e.style.display = "")');
    await variant('sans dessin du canvas', 'window.__o = window.__kevmaree.renderer.render; window.__kevmaree.renderer.render = () => {}', 'window.__kevmaree.renderer.render = window.__o');
    await variant('sans HUD ni tactile', 'document.querySelectorAll(".hud, .touch, .screen, #hud, #ui").forEach(e => e.style.visibility = "hidden")', 'document.querySelectorAll(".hud, .touch, .screen, #hud, #ui").forEach(e => e.style.visibility = "")');
    await variant('canvas caché', 'document.querySelector("canvas").style.visibility = "hidden"', 'document.querySelector("canvas").style.visibility = ""');
    await variant('qualité basse forcée', 'window.__kevmaree.renderer.quality = "low"', '0');
    await variant('canvas demi-résolution', 'window.__r = window.__kevmaree.renderer; window.__r.dpr0 = window.__r.dpr; const c = document.querySelector("canvas"); c.width = c.width >> 1; c.height = c.height >> 1; window.__r.dpr = window.__r.dpr / 2', 'window.__kevmaree.renderer.resize()');
    await variant('rAF seul (boucle du jeu coupée)', 'window.__f = window.__kevmaree.frame; window.__kevmaree.frame = () => requestAnimationFrame(window.__kevmaree.onFrame ?? (() => {}))', 'window.__kevmaree.frame = window.__f');
  }

  // Bouton retour en partie : pause (l'appli ne se ferme pas) ; une deuxième fois : la partie reprend.
  await retourVers(page, "retour en partie : pause (l'appli ne se ferme pas)", () => window.__kevmaree.phase === 'paused' && !!document.querySelector('.screen-pause'));
  await shot('4-pause');
  await retourVers(page, 'retour sur la pause : la partie reprend', enJeu);

  // Arrière-plan (bouton accueil) : partie enregistrée et mise en pause.
  await page.evaluate(() => localStorage.removeItem('kevmaree.save'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => (localStorage.getItem('kevmaree.save') || '').length > 20);
  const phase = await page.evaluate(() => window.__kevmaree.phase);
  if (!check(sauve && phase === 'paused', `après un passage en arrière-plan : partie enregistrée (${sauve}), jeu en pause (${phase})`)) await diag('après accueil');

  // Paysage (téléphone tenu à l'horizontale) : le menu de pause tient entier à l'écran.
  await rotate(page, 1);
  const land = await page.evaluate(() => {
    const c = document.querySelector('.screen-pause .card')?.getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, menu: !!c && c.left >= -1 && c.right <= innerWidth + 1 && c.top >= -1 && c.bottom <= innerHeight + 1 };
  });
  check(land.landscape && !land.overflow && land.menu, `paysage : menu de pause entier à l'écran (${JSON.stringify(land)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // « Sauver et quitter » au doigt, « Continuer » proposé au titre, puis sortie de l'appli.
  // Juste après le retour en portrait, le premier toucher peut tomber à côté (écran qui se
  // réajuste) : on vérifie où il a mené et on recommence au besoin.
  await sleep(1500);
  let auTitre = false;
  for (let essai = 1; essai <= 3 && !auTitre; essai++) {
    if (await page.evaluate(() => window.__kevmaree.phase === 'playing')) await back();
    await page.waitForFunction(() => !!document.querySelector('.screen-pause:not(.leaving) [data-act=quit]'), null, { timeout: 8000 }).catch(() => {});
    await tapOn(page, '.screen-pause:not(.leaving) [data-act=quit]');
    auTitre = await page.waitForFunction(() => !!document.querySelector('.screen-title:not(.leaving)'), null, { timeout: 6000 }).then(() => true, () => false);
    if (!auTitre) console.log(`      essai ${essai} : ${JSON.stringify(await page.evaluate(() => ({ phase: window.__kevmaree.phase, ecran: window.__kevmaree.menus.name, w: innerWidth, h: innerHeight })))}`);
  }
  check(auTitre, '« Sauver et quitter » au doigt depuis la pause');
  check(await page.evaluate(() => !!document.querySelector('.screen-title [data-act=continue]')), 'partie gardée : « Continuer » proposé au titre');
  await shot('6-titre-continuer');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (e) {
  error = e;
  finJournal();
}
await finish(error);
