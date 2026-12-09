import { REACTIONS_BY_ID, speciesOf, equationLabel } from './reactions.js';
import { molarMass, formulaLabel } from '../lib/formula.js';
import { formatNum } from '../lib/engine.js';
import { GASES, litresOfGas, molesOfGas } from './gas.js';

/* -------------------------------------------------------------------------- */
/*  units                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * A stoichiometry unit carries its substance: "g|H2O", "mol|O2".
 *
 * This is the whole trick. Cancellation in the table is a string comparison on
 * the unit, so tagging the species means `mol H₂` cannot cancel `mol O₂` any
 * more than `g` could cancel `s` -- which is exactly the mistake the method is
 * meant to make visible.
 */
export const unit = (dim, formula) => `${dim}|${formula}`;
export const unitDim = (u) => String(u).split('|')[0];
export const unitSpecies = (u) => String(u).split('|')[1];

export function stoichLabel(u) {
  const [dim, formula] = String(u).split('|');
  return `${dim} ${formulaLabel(formula)}`;
}

/** Just the substance, for sentences about the chemical rather than an amount. */
export function speciesLabel(u) {
  return formulaLabel(String(u).split('|')[1]);
}

const DIM_NOUN = { mol: 'moles', g: 'grams', L: 'liters', mL: 'milliliters' };

/** Spoken form, for the "these don't measure the same thing" message. */
export function stoichQuantity(u) {
  const [dim, formula] = String(u).split('|');
  const noun = DIM_NOUN[dim] ?? dim;
  // A volume is a volume *of solution*, which is what makes "milliliters of
  // HCl solution" and "milliliters of NaOH solution" different units.
  // ...unless the substance is a gas, which no reaction here has dissolved.
  const of = dim === 'L' || dim === 'mL' ? (GASES.has(formula) ? 'gas' : 'solution') : '';
  return `${noun} of ${formulaLabel(formula)}${of ? ' ' + of : ''}`;
}

/**
 * A number to `n` significant figures, trailing zeros kept: 0.15 -> "0.150".
 * formatNum() tidies numbers for general display by dropping them, which is
 * wrong here -- a chemistry answer's last zero says how precise it is.
 */
export function sigfig(x, n = 3) {
  if (!isFinite(x)) return '—';
  if (x === 0) return '0';
  const s = x.toPrecision(n);
  if (!s.includes('e')) return s;
  const exp = Math.floor(Math.log10(Math.abs(x)));
  return exp < 0 ? x.toFixed(n - 1 - exp) : Math.round(x).toString();
}

/** Significant figures in a written measurement: "100.0" -> 4, "12.5" -> 3. */
export function sigfigsIn(written) {
  const digits = String(written).replace(/^[-+]?0*\.?0*/, '').replace('.', '');
  return String(written).includes('.') ? digits.length : digits.replace(/0+$/, '').length;
}

/** Is this unit a volume of solution rather than an amount of substance? */
export const isVolumeUnit = (u) => ['L', 'mL'].includes(unitDim(u));

/* -------------------------------------------------------------------------- */
/*  factors                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Four kinds of factor, encoded in the id so cards stay plain data:
 *
 *   mm|H2O            1 mol H₂O = 18.02 g H₂O      (molar mass)
 *   rx|haber|N2|NH3   1 mol N₂  = 2 mol NH₃        (mole ratio)
 *   M|HCl|0.1         1 L HCl   = 0.1 mol HCl      (molarity of a solution)
 *   vol|HCl           1000 mL HCl = 1 L HCl        (millilitres of that solution)
 *
 * The molarity carries its value in the id because it belongs to one problem's
 * solution, not to the substance: 0.1 M HCl and 2 M HCl are different factors.
 */
export function stoichFactor(id) {
  const parts = String(id).split('|');

  if (parts[0] === 'mm') {
    const formula = parts[1];
    return {
      id,
      kind: 'molar-mass',
      left: { value: 1, unit: unit('mol', formula) },
      right: { value: molarMass(formula), unit: unit('g', formula) },
    };
  }

  if (parts[0] === 'rx') {
    const [, reactionId, a, b] = parts;
    const reaction = REACTIONS_BY_ID[reactionId];
    const termA = speciesOf(reaction).find((t) => t.formula === a);
    const termB = speciesOf(reaction).find((t) => t.formula === b);
    return {
      id,
      kind: 'mole-ratio',
      reactionId,
      left: { value: termA.coeff, unit: unit('mol', a) },
      right: { value: termB.coeff, unit: unit('mol', b) },
    };
  }

  if (parts[0] === 'M') {
    const [, formula, molarity] = parts;
    return {
      id,
      kind: 'molarity',
      molarity: Number(molarity),
      left: { value: 1, unit: unit('L', formula) },
      right: { value: Number(molarity), display: molarity, unit: unit('mol', formula) },
    };
  }

  if (parts[0] === 'vol') {
    const formula = parts[1];
    return {
      id,
      kind: 'volume',
      left: { value: 1000, unit: unit('mL', formula) },
      right: { value: 1, unit: unit('L', formula) },
    };
  }

  throw new Error(`unknown stoichiometry factor "${id}"`);
}

const written = (side) => side.display ?? formatNum(side.value);

export function describeStoichFactor(f) {
  return `${written(f.left)} ${stoichLabel(f.left.unit)} = ${written(f.right)} ${stoichLabel(
    f.right.unit
  )}`;
}

/** The mole ratios a reaction offers: every pair of species, both ways round. */
function ratioIds(reaction) {
  const species = speciesOf(reaction);
  const ids = [];
  for (let i = 0; i < species.length; i++) {
    for (let j = i + 1; j < species.length; j++) {
      ids.push(`rx|${reaction.id}|${species[i].formula}|${species[j].formula}`);
    }
  }
  return ids;
}

/** Every factor card a reaction offers: a molar mass each, and every mole ratio. */
export function factorsForReaction(reaction) {
  const ids = speciesOf(reaction).map((t) => `mm|${t.formula}`);
  return [...ids, ...ratioIds(reaction)].map(stoichFactor);
}

/**
 * The cards a problem puts on the table.
 *
 * A solution problem offers molarities and the millilitre conversion for the
 * solutions in play, and leaves molar masses out: nothing is weighed, so they
 * would only be noise.
 */
export function factorsForProblem(problem) {
  const reaction = REACTIONS_BY_ID[problem.reactionId];
  if (!problem.solutions) return factorsForReaction(reaction);

  const ids = [];
  for (const { formula, molarity } of problem.solutions) {
    if (molarity != null) ids.push(`M|${formula}|${molarity}`);
    ids.push(`vol|${formula}`);
  }
  return [...ids, ...ratioIds(reaction)].map(stoichFactor);
}

/* -------------------------------------------------------------------------- */
/*  the domain the shared engine runs against                                  */
/* -------------------------------------------------------------------------- */

export const STOICH_DOMAIN = {
  factor: stoichFactor,
  label: stoichLabel,
  quantity: stoichQuantity,
  describe: describeStoichFactor,
  truth: (problem) => stoichTruth(problem),
  // Molar masses are quoted to 4 significant figures, so answers are too.
  sig: 4,
  // A mass of reactant is not *equal* to a mass of product, so this reads as a
  // result rather than an equality.
  correctLine: (p, truth, d) => {
    // Solutions are quoted to 3 significant figures (0.100 M, 25.0 mL), so
    // their answers are too, zeros kept; a mass problem keeps the 4 its molar
    // masses carry.
    if (p.solutions) {
      return `${p.start.display} ${d.label(p.start.unit)} reacts completely with ${sigfig(
        truth,
        3
      )} ${d.label(p.target)}.`;
    }
    return `${formatNum(p.start.value, 4)} ${d.label(p.start.unit)} gives ${formatNum(
      truth,
      4
    )} ${d.label(p.target)}.`;
  },
};

/** Mass of `to` obtainable from `value` grams of `from`, through one reaction. */
export function yieldFrom(reaction, value, fromUnit, toUnit) {
  const from = unitSpecies(fromUnit);
  const to = unitSpecies(toUnit);
  const terms = speciesOf(reaction);
  const a = terms.find((t) => t.formula === from);
  const b = terms.find((t) => t.formula === to);
  if (!a || !b) return NaN;

  const molesA = unitDim(fromUnit) === 'g' ? value / molarMass(from) : value;
  const molesB = molesA * (b.coeff / a.coeff);
  return unitDim(toUnit) === 'g' ? molesB * molarMass(to) : molesB;
}

/** Moles of `to` delivered by `volumeML` of a `molarity` solution of `from`. */
export function molesFromSolution(reaction, volumeML, from, to, molarity) {
  const terms = speciesOf(reaction);
  const a = terms.find((t) => t.formula === from);
  const b = terms.find((t) => t.formula === to);
  if (!a || !b) return NaN;
  return ((volumeML / 1000) * molarity * b.coeff) / a.coeff;
}

/** The molarity a "find the molarity" problem is driving at. */
export function molarityTruth(problem) {
  const moles = stoichTruth(problem); // the chain's answer, in moles
  return moles / (problem.unknown.volumeML / 1000);
}

export function stoichTruth(problem) {
  const reaction = REACTIONS_BY_ID[problem.reactionId];

  // A gas: moles from (or into) the gas law, the mole ratio in between.
  if (problem.kind === 'gas') {
    const terms = speciesOf(reaction);
    const A = unitSpecies(problem.start.unit);
    const B = unitSpecies(problem.target);
    const ratio = terms.find((t) => t.formula === B).coeff / terms.find((t) => t.formula === A).coeff;
    const { cond } = problem.gas;
    if (problem.direction === 'from') {
      const litres = unitDim(problem.start.unit) === 'mL' ? problem.start.value / 1000 : problem.start.value;
      return molesOfGas(litres, cond) * ratio * molarMass(B);
    }
    return litresOfGas((problem.start.value / molarMass(A)) * ratio, cond);
  }

  // Solution problems start from a volume of a solution of known molarity.
  if (problem.kind === 'molarity' || problem.kind === 'volume') {
    const from = unitSpecies(problem.start.unit);
    const to = unitSpecies(problem.target);
    const moles = molesFromSolution(
      reaction,
      problem.start.value,
      from,
      to,
      problem.startMolarity
    );
    if (problem.kind === 'molarity') return moles; // the chain stops at moles
    // ...and a volume question turns those moles back into millilitres.
    const target = problem.solutions.find((x) => x.formula === to);
    return (moles / target.molarity) * 1000;
  }

  if (problem.kind === 'limiting') {
    return Math.min(
      ...problem.given.map((g) => yieldFrom(reaction, g.value, g.unit, problem.target))
    );
  }
  return yieldFrom(reaction, problem.start.value, problem.start.unit, problem.target);
}

/** Which of a limiting-reactant problem's givens runs out first. */
export function limitingIndex(problem) {
  const reaction = REACTIONS_BY_ID[problem.reactionId];
  const yields = problem.given.map((g) =>
    yieldFrom(reaction, g.value, g.unit, problem.target)
  );
  return yields.indexOf(Math.min(...yields));
}

export { equationLabel, molarMass, formulaLabel };

/** A draggable card for one side of a factor object -- library or student-built. */
export function factorSideCard(f, side) {
  const s = f[side];
  return {
    kind: 'factor',
    id: `${f.id}:${side}`,
    factorId: f.id,
    side,
    value: s.value,
    ...(s.display ? { display: s.display } : {}),
    unit: s.unit,
  };
}

/** A draggable card for one side of a library stoichiometry factor. */
export const stoichFactorCard = (factorId, side) => factorSideCard(stoichFactor(factorId), side);
