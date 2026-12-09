/**
 * Light / dark / auto.
 *
 * The stylesheet already has three states: no stamp on <html> follows the
 * device's appearance, and data-theme="light" or "dark" forces one. This just
 * chooses the stamp and remembers the choice on this device. It is stored
 * apart from the instructor settings, since it belongs to whoever is looking
 * at the screen -- a projector wants light whatever the laptop is set to.
 */
const KEY = 'dimensional-analysis-builder.theme';
export const THEMES = [
  ['auto', 'Auto'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

export function readTheme() {
  try {
    const t = localStorage.getItem(KEY);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

export function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
}

export function saveTheme(theme) {
  try {
    if (theme === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    /* private browsing: the choice lasts until the page closes */
  }
}
