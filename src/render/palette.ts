/** Palette « lagon et marée » partagée par le rendu et l'interface. */
export const PAL = {
  lagoon: '#2EC4B6',
  ocean: '#0B3954',
  deep: '#072536',
  foam: '#FDF6E3',
  sand: '#F2D7A0',
  wood: '#8C6A4F',
  woodDark: '#5C4130',
  coral: '#FF6B4A',
  gold: '#FFC857',
  ink: '#10283A',
  night: '#0A1A33',
  leaf: '#4DAA57',
} as const;

export function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `#${((r << 16) | (g << 8) | bl).toString(16).padStart(6, '0')}`;
}
