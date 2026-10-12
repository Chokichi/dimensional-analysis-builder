import { REACTIONS_BY_ID, speciesOf, equationLabel } from './reactions.js';
import { molarMass, formulaLabel } from '../lib/formula.js';
import { formatNum } from '../lib/engine.js';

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

/** Spoken form, for the "these don't measure the same thing" message. */
export function stoichQuantity(u) {
  const [dim, formula] = String(u).split('|');
  const noun = dim === 'mol' ? 'moles' : 'grams';
  return `${noun} of ${formulaLabel(formula)}`;
}

/* -------------------------------------------------------------------------- */
/*  factors                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Two kinds of factor, encoded in the id so cards stay plain data:
 *
 *   mm|H2O            1 mol H₂O = 18.02 g H₂O      (molar mass)
 *   rx|haber|N2|NH3   1 mol N₂  = 2 mol NH₃        (mole ratio)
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

  throw new Error(`unknown stoichiometry factor "${id}"`);
}

export function describeStoichFactor(f) {
  return `${formatNum(f.left.value)} ${stoichLabel(f.left.unit)} = ${formatNum(
    f.right.value
  )} ${stoichLabel(f.right.unit)}`;
}

/** Every factor card a reaction offers: a molar mass each, and every mole ratio. */
export function factorsForReaction(reaction) {
  const species = speciesOf(reaction);
  const ids = species.map((t) => `mm|${t.formula}`);
  for (let i = 0; i < species.length; i++) {
    for (let j = i + 1; j < species.length; j++) {
      ids.push(`rx|${reaction.id}|${species[i].formula}|${species[j].formula}`);
    }
  }
  return ids.map(stoichFactor);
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
  correctLine: (p, truth, d) =>
    `${formatNum(p.start.value, 4)} ${d.label(p.start.unit)} gives ${formatNum(
      truth,
      4
    )} ${d.label(p.target)}.`,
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

export function stoichTruth(problem) {
  const reaction = REACTIONS_BY_ID[problem.reactionId];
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

/** A draggable card for one side of a stoichiometry factor. */
export function stoichFactorCard(factorId, side) {
  const f = stoichFactor(factorId);
  const s = f[side];
  return {
    kind: 'factor',
    id: `${factorId}:${side}`,
    factorId,
    side,
    value: s.value,
    unit: s.unit,
  };
}
