/**
 * Icônes vectorielles de secours (style carnet : trait encre, aplats doux).
 * Utilisées quand l'image WebP générée est absente ou ne charge pas.
 */
const INK = '#0E3B4F';
const wrap = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64" stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const ICONS: Record<string, string> = {
  ico_bois: '<rect x="10" y="22" width="44" height="12" rx="6" fill="#B9773E"/><rect x="14" y="36" width="40" height="12" rx="6" fill="#9A5F2E"/><circle cx="16" cy="28" r="4" fill="#E2B47A"/>',
  ico_fibre: '<path d="M20 54 C22 34 18 22 24 10 M32 54 C32 36 34 20 32 8 M44 54 C42 34 46 22 40 10" fill="none" stroke="#5F8F3A" stroke-width="5"/><path d="M16 40 H48" stroke="#C99A55" stroke-width="5"/>',
  ico_ferraille: '<path d="M12 44 L22 18 L40 14 L52 30 L44 50 L22 52 Z" fill="#8E9BA3"/><path d="M24 24 L38 22 M22 38 L42 40" fill="none"/><circle cx="34" cy="32" r="4" fill="#C1572F"/>',
  ico_coco: '<circle cx="32" cy="34" r="20" fill="#7A4A26"/><circle cx="26" cy="28" r="3" fill="#3A2213"/><circle cx="36" cy="26" r="3" fill="#3A2213"/><circle cx="32" cy="36" r="3" fill="#3A2213"/>',
  ico_poisson: '<path d="M8 32 C18 16 40 16 48 32 C40 48 18 48 8 32 Z" fill="#5FB4C8"/><path d="M48 32 L58 22 L58 42 Z" fill="#5FB4C8"/><circle cx="18" cy="30" r="2.5" fill="' + INK + '"/>',
  ico_poisson_grille: '<path d="M8 32 C18 16 40 16 48 32 C40 48 18 48 8 32 Z" fill="#C9813E"/><path d="M48 32 L58 22 L58 42 Z" fill="#C9813E"/><path d="M22 24 L18 40 M32 22 L28 42 M42 26 L38 40" fill="none" stroke="#6B3A18"/>',
  ico_eau: '<path d="M32 8 C42 24 48 32 48 40 A16 16 0 0 1 16 40 C16 32 22 24 32 8 Z" fill="#6FCBE0"/><path d="M24 42 A8 8 0 0 0 30 48" fill="none" stroke="#FFFFFF"/>',
  ico_pierre: '<path d="M10 46 L18 24 L36 16 L52 28 L54 46 Z" fill="#8A8079"/><path d="M22 30 L32 26" fill="none"/>',
  ico_baie: '<circle cx="24" cy="38" r="10" fill="#C93A5A"/><circle cx="40" cy="36" r="10" fill="#E0566F"/><circle cx="32" cy="24" r="9" fill="#B02F4E"/><path d="M32 15 L36 6" fill="none" stroke="#3F7A31"/>',
  ico_fragment: '<path d="M32 6 L46 26 L32 58 L18 26 Z" fill="#F4C25B"/><path d="M18 26 H46 M32 6 V58" fill="none" stroke="#C98A1E" stroke-width="2"/>',
  ico_coffre: '<rect x="10" y="24" width="44" height="28" rx="3" fill="#9A5F2E"/><path d="M10 24 C10 12 54 12 54 24" fill="#B9773E"/><rect x="28" y="30" width="8" height="10" fill="#F4C25B"/>',
  st_collecteur: '<path d="M10 18 L54 18 L40 34 L24 34 Z" fill="#E8DCC4"/><rect x="24" y="34" width="16" height="20" rx="3" fill="#6FCBE0"/>',
  st_brasero: '<path d="M14 36 H50 L44 54 H20 Z" fill="#5A5A5A"/><path d="M24 36 C20 26 30 22 28 12 C38 18 44 26 40 36 Z" fill="#F08A3C"/>',
  st_voile: '<path d="M30 6 V58" fill="none"/><path d="M32 10 C50 18 54 36 32 46 Z" fill="#F4EBDA"/><path d="M20 58 H44" fill="none"/>',
  st_filet: '<rect x="10" y="12" width="44" height="40" rx="4" fill="#E8DCC4"/><path d="M10 26 H54 M10 40 H54 M24 12 V52 M40 12 V52" fill="none" stroke-width="2"/>',
  st_lanterne: '<rect x="20" y="18" width="24" height="32" rx="6" fill="#F4C25B"/><path d="M26 18 V10 H38 V18 M18 50 H46" fill="none"/><circle cx="32" cy="34" r="6" fill="#FFF3C4"/>',
  portrait_lio: '<circle cx="32" cy="32" r="28" fill="#F7EBD5"/><circle cx="32" cy="34" r="16" fill="#C68B5E"/><path d="M14 28 C20 12 44 12 50 28 Z" fill="#F06B4F"/><circle cx="26" cy="36" r="2" fill="' + INK + '"/><circle cx="38" cy="36" r="2" fill="' + INK + '"/>',
  portrait_maelle: '<circle cx="32" cy="32" r="28" fill="#F7EBD5"/><path d="M14 40 C12 14 52 14 50 40 Z" fill="#3A2416"/><circle cx="32" cy="36" r="14" fill="#E1AE84"/><circle cx="27" cy="37" r="2" fill="' + INK + '"/><circle cx="37" cy="37" r="2" fill="' + INK + '"/><path d="M18 58 C22 50 42 50 46 58" fill="#2BB3A7"/>',
  pr_palmier:
    '<path d="M32 34 L30 58" fill="none" stroke="#7A4E2D" stroke-width="5"/>' +
    '<path d="M32 32 C22 22 12 24 6 30 C14 26 22 28 32 34 Z M32 32 C42 22 52 24 58 30 C50 26 42 28 32 34 Z M32 32 C26 18 30 8 36 4 C34 12 36 22 32 34 Z M32 32 C20 34 14 44 14 50 C18 42 24 38 32 34 Z M32 32 C44 34 50 44 50 50 C46 42 40 38 32 34 Z" fill="#3E9B4F"/>' +
    '<circle cx="29" cy="35" r="3" fill="#7A4A26"/><circle cx="35" cy="35" r="3" fill="#7A4A26"/>',
  pr_rocher: '<path d="M8 48 L14 28 L28 16 L44 18 L56 34 L54 50 Z" fill="#8A8079"/><path d="M14 28 L30 30 L44 18 M30 30 L36 50" fill="none" stroke-width="2"/><path d="M18 26 L28 18 L32 22 Z" fill="#B5ABA3" stroke="none"/>',
  pr_buisson:
    '<circle cx="22" cy="38" r="13" fill="#3E8E4A"/><circle cx="40" cy="36" r="14" fill="#4FA65A"/><circle cx="31" cy="24" r="12" fill="#5CB866"/>' +
    '<circle cx="24" cy="30" r="3" fill="#C93A5A" stroke="none"/><circle cx="38" cy="28" r="3" fill="#C93A5A" stroke="none"/><circle cx="33" cy="42" r="3" fill="#C93A5A" stroke="none"/>',
  pr_autel:
    '<rect x="10" y="40" width="44" height="14" rx="2" fill="#9A968A"/><rect x="16" y="22" width="32" height="20" rx="2" fill="#B5B1A4"/>' +
    '<path d="M24 22 L32 8 L40 22 Z" fill="#F4C25B"/><path d="M20 32 H44" fill="none" stroke-width="2"/><circle cx="32" cy="32" r="4" fill="#2EC4B6"/>',
  ile_palmes:
    '<rect x="-2" y="-2" width="68" height="68" fill="#6FCBE0" stroke="none"/><ellipse cx="32" cy="44" rx="24" ry="9" fill="#E8C98E"/><ellipse cx="32" cy="41" rx="16" ry="6" fill="#74C25C"/>' +
    '<path d="M30 40 C30 30 32 24 34 20" fill="none" stroke="#7A4E2D" stroke-width="3"/><path d="M34 20 C28 14 20 16 16 20 M34 20 C40 14 48 16 52 20 M34 20 C32 14 34 8 38 6" fill="none" stroke="#3E9B4F" stroke-width="4"/>',
  ile_recifs:
    '<rect x="-2" y="-2" width="68" height="68" fill="#6FCBE0" stroke="none"/><ellipse cx="22" cy="42" rx="12" ry="5" fill="#E8C98E"/><ellipse cx="44" cy="36" rx="10" ry="4" fill="#E8C98E"/>' +
    '<path d="M14 52 C18 46 22 52 26 46 C30 52 34 46 38 52" fill="none" stroke="#F06B4F" stroke-width="3"/><path d="M40 50 L42 42 L46 50" fill="#F49AC1"/>',
  ile_volcan:
    '<rect x="-2" y="-2" width="68" height="68" fill="#6FCBE0" stroke="none"/><path d="M6 50 L24 20 L40 20 L58 50 Z" fill="#6B5F58"/><path d="M24 20 L28 28 L32 22 L36 30 L40 20 Z" fill="#FF8F3A"/>' +
    '<path d="M30 16 C26 10 34 8 30 2" fill="none" stroke="#B5ABA3" stroke-width="3"/>',
  phare:
    '<rect x="-2" y="-2" width="68" height="68" fill="#2B4C6F" stroke="none"/><ellipse cx="32" cy="54" rx="26" ry="7" fill="#6B5F58"/><path d="M24 54 L27 18 H37 L40 54 Z" fill="#FDF6E3"/>' +
    '<path d="M26 30 H38 M25 42 H39" fill="none" stroke="#F06B4F" stroke-width="4"/><rect x="25" y="10" width="14" height="8" fill="#F4C25B"/><path d="M23 10 L32 4 L41 10 Z" fill="#F06B4F"/>',
};

export function fallbackIcon(name: string): string {
  const body = ICONS[name] ?? '<circle cx="32" cy="32" r="18" fill="#E8DCC4"/>';
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(wrap(body))}`;
}

export function hasFallbackIcon(name: string): boolean {
  return name in ICONS;
}
