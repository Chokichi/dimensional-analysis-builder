/**
 * Which mode the app opens in, from the URL.
 *
 *   ?m=c   ?m=convert   ?m=unit          unit conversion
 *   ?m=s   ?m=stoich    ?m=chem          stoichiometry
 *
 * A link is the easiest thing to hand a class, so the spellings a teacher is
 * likely to type all work, and the current mode is written back to the URL as
 * they switch — copy the address bar and the link opens where they left it.
 */
const ALIASES = {
  c: 'convert',
  convert: 'convert',
  conversion: 'convert',
  unit: 'convert',
  units: 'convert',
  s: 'stoich',
  stoich: 'stoich',
  stoichiometry: 'stoich',
  chem: 'stoich',
};

const SHORT = { convert: 'c', stoich: 's' };

/** The mode the URL asks for, or null if it does not ask for one. */
export function modeFromUrl() {
  try {
    const raw = new URLSearchParams(window.location.search).get('m');
    return raw ? ALIASES[raw.trim().toLowerCase()] ?? null : null;
  } catch {
    return null; // no URL to read (tests, odd embeddings)
  }
}

/** Keep ?m= pointing at the mode on screen, without adding history entries. */
export function syncModeToUrl(mode) {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('m') === SHORT[mode]) return;
    url.searchParams.set('m', SHORT[mode] ?? mode);
    window.history.replaceState(null, '', url);
  } catch {
    /* sandboxed or opaque origin: the app just will not advertise its mode */
  }
}
