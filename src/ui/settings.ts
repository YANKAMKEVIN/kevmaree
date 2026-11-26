export interface Settings {
  music: number;
  sfx: number;
  quality: 'auto' | 'high' | 'low';
  shake: boolean;
}

const KEY = 'kevmaree.settings';

export const DEFAULT_SETTINGS: Settings = { music: 0.6, sfx: 0.8, quality: 'auto', shake: true };

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      music: typeof s.music === 'number' ? Math.min(1, Math.max(0, s.music)) : DEFAULT_SETTINGS.music,
      sfx: typeof s.sfx === 'number' ? Math.min(1, Math.max(0, s.sfx)) : DEFAULT_SETTINGS.sfx,
      quality: s.quality === 'high' || s.quality === 'low' ? s.quality : 'auto',
      shake: s.shake !== false,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible */
  }
}
