import { parseFormula, molarMass, formulaLabel } from '../lib/formula.js';

/**
 * The reaction library an instructor can switch on or off, mirroring the
 * conversion-factor library on the unit-conversion side.
 *
 * Each equation is written the way it goes on the board and parsed from that
 * one string, so the coefficients a student sees and the coefficients the
 * mole-ratio cards are built from cannot drift apart. `checkBalanced()` below
 * verifies every entry against its own atom counts.
 */
const R = (id, equation, name, category, opts = {}) => ({
  id,
  equation,
  name,
  category,
  default: opts.default ?? false,
  ...parseEquation(equation),
});

/** "N2 + 3 H2 -> 2 NH3" -> { reactants: [...], products: [...] } */
export function parseEquation(equation) {
  const [lhs, rhs] = String(equation).split(/\s*(?:->|→|=)\s*/);
  if (!lhs || !rhs) throw new Error(`${equation}: needs a -> between sides`);

  const side = (text) =>
    text.split(/\s*\+\s*/).map((term) => {
      const m = term.trim().match(/^(\d*)\s*([A-Za-z0-9()[\]]+)$/);
      if (!m) throw new Error(`${equation}: cannot read term "${term}"`);
      return { coeff: m[1] ? parseInt(m[1], 10) : 1, formula: m[2] };
    });

  return { reactants: side(lhs), products: side(rhs) };
}

export const REACTIONS = [
  // ---------------------------- synthesis ----------------------------
  R('haber', 'N2 + 3 H2 -> 2 NH3', 'Haber process', 'synthesis', { default: true }),
  R('water', '2 H2 + O2 -> 2 H2O', 'Formation of water', 'synthesis', { default: true }),
  R('salt', '2 Na + Cl2 -> 2 NaCl', 'Sodium and chlorine', 'synthesis', { default: true }),
  R('magnesia', '2 Mg + O2 -> 2 MgO', 'Burning magnesium', 'synthesis', { default: true }),
  R('rust', '4 Fe + 3 O2 -> 2 Fe2O3', 'Rusting of iron', 'synthesis'),
  R('alchloride', '2 Al + 3 Cl2 -> 2 AlCl3', 'Aluminium chloride', 'synthesis'),
  R('sulfurtrioxide', '2 SO2 + O2 -> 2 SO3', 'Contact process', 'synthesis'),

  // --------------------------- combustion ----------------------------
  R('methane', 'CH4 + 2 O2 -> CO2 + 2 H2O', 'Burning methane', 'combustion', { default: true }),
  R('propane', 'C3H8 + 5 O2 -> 3 CO2 + 4 H2O', 'Burning propane', 'combustion', { default: true }),
  R('ethanol', 'C2H5OH + 3 O2 -> 2 CO2 + 3 H2O', 'Burning ethanol', 'combustion'),
  R('octane', '2 C8H18 + 25 O2 -> 16 CO2 + 18 H2O', 'Burning octane', 'combustion'),
  R('glucose', 'C6H12O6 + 6 O2 -> 6 CO2 + 6 H2O', 'Respiration', 'combustion', { default: true }),

  // -------------------------- decomposition --------------------------
  R('limestone', 'CaCO3 -> CaO + CO2', 'Decomposing limestone', 'decomposition', { default: true }),
  R('peroxide', '2 H2O2 -> 2 H2O + O2', 'Decomposing hydrogen peroxide', 'decomposition', { default: true }),
  R('chlorate', '2 KClO3 -> 2 KCl + 3 O2', 'Decomposing potassium chlorate', 'decomposition'),
  R('bicarb', '2 NaHCO3 -> Na2CO3 + H2O + CO2', 'Decomposing baking soda', 'decomposition'),

  // ------------------------- single replacement ----------------------
  R('zinchcl', 'Zn + 2 HCl -> ZnCl2 + H2', 'Zinc in hydrochloric acid', 'single replacement', { default: true }),
  R('ironcopper', 'Fe + CuSO4 -> FeSO4 + Cu', 'Iron displacing copper', 'single replacement'),
  R('blastfurnace', 'Fe2O3 + 3 CO -> 2 Fe + 3 CO2', 'Blast furnace', 'single replacement'),
  R('almetal', '2 Al + 3 CuCl2 -> 2 AlCl3 + 3 Cu', 'Aluminium displacing copper', 'single replacement'),

  // ------------------------ double replacement -----------------------
  R('silverchloride', 'AgNO3 + NaCl -> AgCl + NaNO3', 'Silver chloride precipitate', 'double replacement', { default: true }),
  R('leadiodide', '2 KI + Pb(NO3)2 -> PbI2 + 2 KNO3', 'Lead iodide precipitate', 'double replacement', { default: true }),
  R('calciumsilver', 'CaCl2 + 2 AgNO3 -> Ca(NO3)2 + 2 AgCl', 'Calcium chloride and silver nitrate', 'double replacement'),
  R('barium', 'BaCl2 + Na2SO4 -> BaSO4 + 2 NaCl', 'Barium sulfate precipitate', 'double replacement'),

  // --------------------------- neutralisation ------------------------
  R('naohhcl', 'NaOH + HCl -> NaCl + H2O', 'Neutralising hydrochloric acid', 'neutralisation', { default: true }),
  R('naohh2so4', '2 NaOH + H2SO4 -> Na2SO4 + 2 H2O', 'Neutralising sulfuric acid', 'neutralisation'),
  R('limeacid', 'Ca(OH)2 + 2 HNO3 -> Ca(NO3)2 + 2 H2O', 'Neutralising nitric acid', 'neutralisation'),
];

export const REACTIONS_BY_ID = Object.fromEntries(REACTIONS.map((r) => [r.id, r]));
export const DEFAULT_REACTION_IDS = REACTIONS.filter((r) => r.default).map((r) => r.id);

export const CATEGORIES = [
  'synthesis',
  'combustion',
  'decomposition',
  'single replacement',
  'double replacement',
  'neutralisation',
];

/** Every species in a reaction, reactants first. */
export function speciesOf(reaction) {
  return [...reaction.reactants, ...reaction.products];
}

/** The equation with subscripts, for display. */
export function equationLabel(reaction) {
  const side = (terms) =>
    terms
      .map((t) => `${t.coeff === 1 ? '' : t.coeff + ' '}${formulaLabel(t.formula)}`)
      .join(' + ');
  return `${side(reaction.reactants)} → ${side(reaction.products)}`;
}

/**
 * Atom counts must match across the arrow. Run over the whole library by the
 * check in the README; a mis-typed coefficient is otherwise invisible until a
 * student gets a wrong answer marked right.
 */
export function checkBalanced(reaction) {
  const tally = (terms) => {
    const total = {};
    for (const { coeff, formula } of terms) {
      for (const [sym, n] of Object.entries(parseFormula(formula))) {
        total[sym] = (total[sym] ?? 0) + n * coeff;
      }
    }
    return total;
  };
  const left = tally(reaction.reactants);
  const right = tally(reaction.products);
  const symbols = new Set([...Object.keys(left), ...Object.keys(right)]);
  const bad = [...symbols].filter((s) => (left[s] ?? 0) !== (right[s] ?? 0));
  return { balanced: bad.length === 0, offending: bad, left, right };
}

export { molarMass, formulaLabel };
