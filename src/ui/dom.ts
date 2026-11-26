import { fallbackIcon } from './fallbackIcons';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

let available: ReadonlySet<string> | null = null;

/** Déclare les images WebP effectivement chargées (les autres passent en icône vectorielle). */
export function setAvailableIcons(names: Iterable<string>): void {
  available = new Set(names);
}

/** URL d'icône : le WebP généré s'il est disponible, sinon l'icône vectorielle de secours. */
export function iconUrl(name: string): string {
  if (available && !available.has(name)) return fallbackIcon(name);
  return `${import.meta.env.BASE_URL}assets/${name}.webp`;
}

/** Fond illustré : `background-image` si l'image existe, sinon rien (la scène animée reste visible). */
export function artStyle(name: string): string {
  if (available && !available.has(name)) return '';
  return ` style="background-image:url('${import.meta.env.BASE_URL}assets/${name}.webp')"`;
}

export function hasArt(name: string): boolean {
  return !available || available.has(name);
}
