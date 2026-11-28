/** Associations de touches (event.code : position physique, valable en AZERTY comme en QWERTY). */
export interface KeySet {
  up: string[];
  down: string[];
  left: string[];
  right: string[];
  action: string[];
  hook: string[];
  consume: string[];
  build: string[];
}

export const P1_KEYS: KeySet = {
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  action: ['Space'],
  hook: ['KeyE'],
  consume: ['KeyQ'],
  build: ['KeyR'],
};

export const P2_KEYS: KeySet = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  action: ['Enter', 'Numpad0'],
  hook: ['ShiftRight', 'Numpad1'],
  consume: ['Period', 'Numpad2'],
  build: ['Slash', 'Numpad3'],
};

export const PAUSE_KEYS = ['Escape', 'KeyP'];

let solo: KeySet | null = null;

/** En solo, Lio répond aux deux jeux de touches (objet construit une fois, puis réutilisé). */
export function soloKeys(): KeySet {
  return (solo ??= buildSoloKeys());
}

function buildSoloKeys(): KeySet {
  const m = (a: string[], b: string[]) => [...a, ...b];
  return {
    up: m(P1_KEYS.up, P2_KEYS.up),
    down: m(P1_KEYS.down, P2_KEYS.down),
    left: m(P1_KEYS.left, P2_KEYS.left),
    right: m(P1_KEYS.right, P2_KEYS.right),
    action: m(P1_KEYS.action, P2_KEYS.action),
    hook: m(P1_KEYS.hook, P2_KEYS.hook),
    consume: m(P1_KEYS.consume, P2_KEYS.consume),
    build: m(P1_KEYS.build, P2_KEYS.build),
  };
}

/** Libellés par défaut en AZERTY (public francophone) ; remplacés par la disposition réelle si le navigateur la fournit. */
const AZERTY: Record<string, string> = {
  KeyW: 'Z',
  KeyA: 'Q',
  KeyS: 'S',
  KeyD: 'D',
  KeyQ: 'A',
  KeyE: 'E',
  KeyR: 'R',
  Space: 'Espace',
  Enter: 'Entrée',
  ShiftRight: 'Maj',
  Period: ':',
  Slash: '!',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'Échap',
};

let layout: Record<string, string> = { ...AZERTY };

export async function detectLayout(): Promise<void> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } }).keyboard;
  if (!kb?.getLayoutMap) return;
  try {
    const map = await kb.getLayoutMap();
    for (const code of Object.keys(AZERTY)) {
      const v = map.get(code);
      if (v && v.length === 1) layout[code] = v.toUpperCase();
    }
  } catch {
    /* disposition inconnue : on garde AZERTY */
  }
}

export function keyLabel(code: string): string {
  return layout[code] ?? code.replace(/^Key/, '');
}

export function resetLayout(): void {
  layout = { ...AZERTY };
}
