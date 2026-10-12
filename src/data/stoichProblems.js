import { REACTIONS, REACTIONS_BY_ID, speciesOf, equationLabel } from './reactions.js';
import { formulaLabel, molarMass } from '../lib/formula.js';
import { unit, yieldFrom, stoichLabel } from './stoichiometry.js';

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** Masses that look like a weighed-out sample rather than a random float. */
const MASSES = [
  2.5, 4, 5, 6.5, 8, 10, 12, 15, 18, 20, 24, 25, 30, 32, 36, 40, 45, 48, 50,
  55, 60, 64, 72, 75, 80, 90, 100, 120, 125, 150, 180, 200, 250,
];

// Answers outside this band are arithmetically fine but not worth setting.
const SENSIBLE = { min: 0.05, max: 5000 };
const sensible = (x) => isFinite(x) && Math.abs(x) >= SENSIBLE.min && Math.abs(x) <= SENSIBLE.max;

/* ------------------------------ basic ------------------------------------ */

const ASKS = {
  // a reactant is consumed, a product is made
  'reactant->product': [
    'How many grams of {B} are produced when {qA} of {A} reacts completely?',
    'Starting from {qA} of {A}, what mass of {B} can be made?',
    '{qA} of {A} is used up. Calculate the mass of {B} formed.',
  ],
  // how much of the other reactant is required
  'reactant->reactant': [
    'How many grams of {B} are needed to react completely with {qA} of {A}?',
    'What mass of {B} exactly consumes {qA} of {A}?',
    '{qA} of {A} is available. How many grams of {B} does it take to use it all?',
  ],
  // work backwards from the product
  'product->reactant': [
    'How many grams of {B} are needed to produce {qA} of {A}?',
    'To make {qA} of {A}, what mass of {B} must react?',
  ],
  // the other product made alongside
  'product->product': [
    'How many grams of {B} form alongside {qA} of {A}?',
    'When {qA} of {A} is produced, what mass of {B} is produced with it?',
  ],
};

function roleOf(reaction, formula) {
  return reaction.reactants.some((t) => t.formula === formula) ? 'reactant' : 'product';
}

/**
 * A single-reaction stoichiometry question: a mass of one species, asking for
 * the mass of another. The route is always g A -> mol A -> mol B -> g B.
 */
export function generateBasicProblem(reactionIds, { avoid = null } = {}) {
  const pool = REACTIONS.filter((r) => reactionIds.includes(r.id));
  if (!pool.length) return null;

  for (let tries = 0; tries < 60; tries++) {
    const reaction = pick(pool);
    const species = speciesOf(reaction);
    if (species.length < 2) continue;

    const a = pick(species);
    const b = pick(species.filter((t) => t.formula !== a.formula));
    const value = pick(MASSES);
    const fromUnit = unit('g', a.formula);
    const toUnit = unit('g', b.formula);
    const answer = yieldFrom(reaction, value, fromUnit, toUnit);
    if (!sensible(answer)) continue;
    if (avoid && avoid.reactionId === reaction.id && avoid.target === toUnit) continue;

    const key = `${roleOf(reaction, a.formula)}->${roleOf(reaction, b.formula)}`;
    const ask = pick(ASKS[key]);

    return {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: 'stoich',
      kind: 'basic',
      reactionId: reaction.id,
      start: { value, unit: fromUnit },
      target: toUnit,
      context: ask
        .replace('{qA}', `${value} g`)
        .replace('{A}', formulaLabel(a.formula))
        .replace('{B}', formulaLabel(b.formula)),
    };
  }
  return null;
}

/* --------------------------- limiting reactant ---------------------------- */

const LIMITING_ASKS = [
  '{qA} of {A} is mixed with {qB} of {B}. What mass of {C} can form?',
  'A flask holds {qA} of {A} and {qB} of {B}. How many grams of {C} are produced?',
  '{qA} of {A} and {qB} of {B} are allowed to react. Calculate the mass of {C} formed.',
];

/**
 * Two reactants, one product. The masses are chosen so that one reactant
 * clearly runs out first -- close enough that the comparison has to be done,
 * far enough apart that rounding cannot flip the answer.
 */
export function generateLimitingProblem(reactionIds, { avoid = null } = {}) {
  const pool = REACTIONS.filter(
    (r) => reactionIds.includes(r.id) && r.reactants.length >= 2
  );
  if (!pool.length) return null;

  for (let tries = 0; tries < 120; tries++) {
    const reaction = pick(pool);
    const [a, b] = reaction.reactants.length === 2
      ? reaction.reactants
      : (() => {
          const shuffled = [...reaction.reactants].sort(() => Math.random() - 0.5);
          return [shuffled[0], shuffled[1]];
        })();
    const c = pick(reaction.products);

    const vA = pick(MASSES);
    const vB = pick(MASSES);
    const uA = unit('g', a.formula);
    const uB = unit('g', b.formula);
    const target = unit('g', c.formula);

    const yA = yieldFrom(reaction, vA, uA, target);
    const yB = yieldFrom(reaction, vB, uB, target);
    if (!sensible(yA) || !sensible(yB)) continue;

    // one must clearly limit: between 15% and 10x apart
    const ratio = Math.max(yA, yB) / Math.min(yA, yB);
    if (ratio < 1.15 || ratio > 10) continue;
    if (avoid && avoid.reactionId === reaction.id) continue;

    return {
      id: `lim-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: 'stoich',
      kind: 'limiting',
      reactionId: reaction.id,
      given: [
        { value: vA, unit: uA },
        { value: vB, unit: uB },
      ],
      target,
      context: pick(LIMITING_ASKS)
        .replace('{qA}', `${vA} g`)
        .replace('{A}', formulaLabel(a.formula))
        .replace('{qB}', `${vB} g`)
        .replace('{B}', formulaLabel(b.formula))
        .replace('{C}', formulaLabel(c.formula)),
    };
  }
  return null;
}

export function generateStoichProblem(reactionIds, { kind = 'mixed', avoid = null } = {}) {
  const wantLimiting =
    kind === 'limiting' || (kind === 'mixed' && Math.random() < 0.4);
  if (wantLimiting) {
    const p = generateLimitingProblem(reactionIds, { avoid });
    if (p) return p;
  }
  return generateBasicProblem(reactionIds, { avoid });
}

/** Candidate starting-value cards: the real one plus near misses. */
export function stoichValueBank(problem, index = 0) {
  const given = problem.kind === 'limiting' ? problem.given[index] : problem.start;
  const reaction = REACTIONS_BY_ID[problem.reactionId];
  const cards = [{ value: given.value, unit: given.unit }];
  const seen = new Set([`${given.value}|${given.unit}`]);
  const add = (value, u) => {
    const key = `${value}|${u}`;
    if (seen.has(key)) return;
    seen.add(key);
    cards.push({ value, unit: u });
  };

  // right number, wrong substance -- the classic slip this mode is about
  for (const t of speciesOf(reaction)) {
    if (t.formula !== given.unit.split('|')[1]) add(given.value, unit('g', t.formula));
    if (cards.length >= 4) break;
  }
  // right substance, already (incorrectly) converted to moles
  add(Math.round((given.value / molarMass(given.unit.split('|')[1])) * 1000) / 1000,
      unit('mol', given.unit.split('|')[1]));

  return cards;
}

export { equationLabel, stoichLabel };
