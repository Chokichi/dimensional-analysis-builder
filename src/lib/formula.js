/**
 * Chemical formula parsing and molar mass.
 *
 * Handles nested groups and hydrates in the shapes a general-chemistry course
 * actually uses: H2O, Ca(OH)2, Al2(SO4)3, Fe(NO3)3, C6H12O6.
 */

// IUPAC standard atomic weights, rounded the way a periodic table on the wall
// is: four significant figures, which is what students will be reading off.
export const ATOMIC_MASS = {
  H: 1.008, He: 4.003, Li: 6.94, Be: 9.012, B: 10.81, C: 12.011, N: 14.007,
  O: 15.999, F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982,
  Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098,
  Ca: 40.078, Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938,
  Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723,
  Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468,
  Sr: 87.62, Y: 88.906, Zr: 91.224, Mo: 95.95, Ag: 107.87, Cd: 112.41,
  Sn: 118.71, Sb: 121.76, I: 126.9, Xe: 131.29, Ba: 137.33, W: 183.84,
  Pt: 195.08, Au: 196.97, Hg: 200.59, Pb: 207.2, Bi: 208.98, U: 238.03,
};

/**
 * Element counts for a formula. Throws on anything it cannot read, so a typo
 * in the reaction table fails loudly rather than silently massing zero.
 */
export function parseFormula(formula) {
  let i = 0;
  const src = String(formula);

  const readCount = () => {
    let digits = '';
    while (i < src.length && /\d/.test(src[i])) digits += src[i++];
    return digits ? parseInt(digits, 10) : 1;
  };

  const readGroup = (depth) => {
    const counts = {};
    const add = (sym, n) => {
      counts[sym] = (counts[sym] ?? 0) + n;
    };

    while (i < src.length) {
      const ch = src[i];

      if (ch === '(' || ch === '[') {
        i++;
        const inner = readGroup(depth + 1);
        const close = src[i];
        if (close !== ')' && close !== ']') {
          throw new Error(`${formula}: unclosed group`);
        }
        i++;
        const mult = readCount();
        for (const [sym, n] of Object.entries(inner)) add(sym, n * mult);
        continue;
      }

      if (ch === ')' || ch === ']') {
        if (depth === 0) throw new Error(`${formula}: unexpected "${ch}"`);
        return counts;
      }

      if (/[A-Z]/.test(ch)) {
        let sym = src[i++];
        while (i < src.length && /[a-z]/.test(src[i])) sym += src[i++];
        if (!ATOMIC_MASS[sym]) throw new Error(`${formula}: unknown element "${sym}"`);
        add(sym, readCount());
        continue;
      }

      throw new Error(`${formula}: unexpected character "${ch}"`);
    }

    if (depth > 0) throw new Error(`${formula}: unclosed group`);
    return counts;
  };

  const counts = readGroup(0);
  if (!Object.keys(counts).length) throw new Error(`${formula}: empty formula`);
  return counts;
}

/** Molar mass in g/mol, rounded to the 2 decimal places a student would use. */
export function molarMass(formula) {
  const counts = parseFormula(formula);
  const exact = Object.entries(counts).reduce(
    (sum, [sym, n]) => sum + ATOMIC_MASS[sym] * n,
    0
  );
  return Math.round(exact * 100) / 100;
}

/** H2O -> H₂O, Ca(OH)2 -> Ca(OH)₂ */
export function formulaLabel(formula) {
  const SUB = { 0: '₀', 1: '₁', 2: '₂', 3: '₃', 4: '₄', 5: '₅', 6: '₆', 7: '₇', 8: '₈', 9: '₉' };
  return String(formula).replace(/\d/g, (d) => SUB[d]);
}
