/**
 * Which mode the app opens in, from the URL.
 *
 *   ?m=c   ?m=convert   ?m=unit     #c   #convert   unit conversion
 *   ?m=s   ?m=stoich    ?m=chem     #s   #stoich    stoichiometry
 *
 * Two spellings because the app is served two ways. On ordinary hosting (GitHub
 * Pages, a static host) the query string reaches the page. Inside a Claude
 * artifact the page runs in a frame that receives only a plain #name from the
 * artifact's URL -- never a query string -- so there the hash is the one that
 * works. Both are read; the hash wins if both are present.
 *
 * A link is the easiest thing to hand a class, so the spellings a teacher is
 * likely to type all work, and the current mode is written back as they switch.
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

const lookup = (raw) => (raw ? ALIASES[String(raw).trim().toLowerCase()] ?? null : null);

/** The mode the URL asks for, or null if it does not ask for one. */
export function modeFromUrl() {
  try {
    return (
      lookup(window.location.hash.replace(/^#/, '')) ??
      lookup(new URLSearchParams(window.location.search).get('m'))
    );
  } catch {
    return null; // no URL to read (tests, odd embeddings)
  }
}

/** The mode a hash names, for reacting to the hash changing under us. */
export function modeFromHash() {
  try {
    return lookup(window.location.hash.replace(/^#/, ''));
  } catch {
    return null;
  }
}

const framed = () => {
  try {
    return window.self !== window.top;
  } catch {
    return true; // a cross-origin parent throws on .top: that is a frame
  }
};

/**
 * Keep the URL pointing at the mode on screen, without adding history entries.
 * In a frame the hash is the only part that travels, so write that; at the top
 * level write ?m=, which is what a teacher would have typed.
 */
export function syncModeToUrl(mode) {
  try {
    const url = new URL(window.location.href);
    const short = SHORT[mode] ?? mode;
    if (framed()) {
      if (lookup(url.hash.replace(/^#/, '')) === mode) return;
      url.hash = short;
    } else {
      if (url.searchParams.get('m') === short && !url.hash) return;
      url.searchParams.set('m', short);
      if (lookup(url.hash.replace(/^#/, ''))) url.hash = ''; // one source of truth
    }
    window.history.replaceState(null, '', url);
  } catch {
    /* sandboxed or opaque origin: the app just will not advertise its mode */
  }
}
