import { REACTIONS, REACTIONS_BY_ID, speciesOf, equationLabel } from './reactions.js';
import { formulaLabel, molarMass } from '../lib/formula.js';
import { unit, yieldFrom, stoichLabel, molesFromSolution } from './stoichiometry.js';
import { fill, parseStem, stemText } from '../lib/stem.js';

/** A marked-up stem as the two fields a problem carries. */
const stem = (text) => {
  const parts = parseStem(text);
  return { parts, context: stemText(parts) };
};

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

/*
 * Stems mark their parts -- [[given|...]], [[find|...]], [[excess|...]] -- so
 * the planner can ask a student to point at them (see lib/stem.js). Level 1
 * reads the same stems as plain text. {X} is another reactant, named with no
 * amount: it tempts a student to call it A, and it is never the right start.
 */
const ASKS = {
  // a reactant is consumed, a product is made
  'reactant->product': [
    '[[find|How many grams of {B}]] are produced when [[given|{qA} of {A}]] reacts completely?',
    'Starting from [[given|{qA} of {A}]], [[find|what mass of {B}]] can be made?',
    '[[given|{qA} of {A}]] is used up. [[find|Calculate the mass of {B}]] formed.',
    '[[given|{qA} of {A}]] reacts with [[excess|an excess of {X}]]. [[find|What mass of {B}]] is produced?',
    'When [[given|{qA} of {A}]] reacts with [[excess|plenty of {X}]], [[find|how many grams of {B}]] form?',
  ],
  // how much of the other reactant is required
  'reactant->reactant': [
    '[[find|How many grams of {B}]] are needed to react completely with [[given|{qA} of {A}]]?',
    '[[find|What mass of {B}]] exactly consumes [[given|{qA} of {A}]]?',
    '[[given|{qA} of {A}]] is available. [[find|How many grams of {B}]] does it take to use it all?',
  ],
  // work backwards from the product
  'product->reactant': [
    '[[find|How many grams of {B}]] are needed to produce [[given|{qA} of {A}]]?',
    'To make [[given|{qA} of {A}]], [[find|what mass of {B}]] must react?',
  ],
  // the other product made alongside
  'product->product': [
    '[[find|How many grams of {B}]] form alongside [[given|{qA} of {A}]]?',
    'When [[given|{qA} of {A}]] is produced, [[find|what mass of {B}]] is produced with it?',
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
    // {X}: a reactant that is neither A nor B, mentioned only as "in excess"
    const spare = reaction.reactants.filter((t) => t.formula !== a.formula && t.formula !== b.formula);
    const templates = ASKS[key].filter((t) => spare.length || !t.includes('{X}'));
    const parts = parseStem(
      fill(pick(templates), {
        qA: `${value} g`,
        A: formulaLabel(a.formula),
        B: formulaLabel(b.formula),
        X: spare.length ? formulaLabel(pick(spare).formula) : '',
      })
    );

    return {
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: 'stoich',
      kind: 'basic',
      reactionId: reaction.id,
      start: { value, unit: fromUnit },
      target: toUnit,
      parts,
      context: stemText(parts),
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

/* --------------------------- solution stoichiometry ---------------------------- */

/**
 * Only reactions that happen in water make sense with volumes and molarities:
 * nobody titrates methane. Neutralisations and precipitations qualify.
 */
const AQUEOUS = ['neutralisation', 'double replacement'];

// Ca(OH)2 is only sparingly soluble (around 0.02 M), so a question offering
// 1.50 M limewater would teach something false. Leave it out of solutions.
const NOT_A_SOLUTION = new Set(['Ca(OH)2']);

/** Written with their significant figures, the way a label on a bottle reads. */
const MOLARITIES = [
  '0.0500', '0.100', '0.125', '0.150', '0.200', '0.250', '0.300', '0.400',
  '0.500', '0.750', '1.00', '1.50', '2.00',
];
const VOLUMES = [
  '10.0', '12.5', '15.0', '20.0', '25.0', '30.0', '35.0', '40.0', '50.0', '75.0', '100.0',
];

// Burette-readable volumes and molarities a stockroom would actually stock.
const SENSIBLE_MOLARITY = { min: 0.02, max: 2.5 };
const SENSIBLE_VOLUME = { min: 5, max: 100 };
const within = (x, { min, max }) => isFinite(x) && x >= min && x <= max;

/** Two reactants that are both genuinely in solution, in random order. */
function solutionPair(reaction) {
  const usable = reaction.reactants.filter((t) => !NOT_A_SOLUTION.has(t.formula));
  if (usable.length < 2) return null;
  const [a, b] = Math.random() < 0.5 ? usable : [usable[1], usable[0]];
  return { a, b };
}

/*
 * Solution stems are marked up like the mass ones. A given amount told in two
 * places is marked [[given:M|...]] and [[given:vol|...]]: both are needed for
 * moles. [[unknownvol|...]] is the other solution's volume in a molarity
 * question -- an amount, but with no molarity it cannot give moles.
 */
const MOLARITY_ASKS = {
  neutralisation: [
    'A [[unknownvol|{vB} mL sample of {B}]] is titrated with [[given:M|{MA} M {A}]]. The endpoint is reached after [[given:vol|{vA} mL]]. [[find|What is the molarity of the {B}]]?',
    'It takes [[given|{vA} mL of {MA} M {A}]] to neutralize [[unknownvol|{vB} mL of {B} solution]]. [[find|What is the molarity of the {B}]]?',
  ],
  'double replacement': [
    '[[given|{vA} mL of {MA} M {A}]] reacts completely with [[unknownvol|{vB} mL of {B} solution]]. [[find|What is the molarity of the {B}]]?',
    'It takes [[given|{vA} mL of {MA} M {A}]] to react completely with a [[unknownvol|{vB} mL sample of {B} solution]]. [[find|Find the molarity of the {B}]].',
  ],
};

const VOLUME_ASKS = {
  neutralisation: [
    '[[find|How many milliliters of {MB} M {B}]] are needed to neutralize [[given|{vA} mL of {MA} M {A}]]?',
    '[[find|What volume of {MB} M {B}, in mL]], exactly neutralizes [[given|{vA} mL of {MA} M {A}]]?',
  ],
  'double replacement': [
    '[[find|What volume of {MB} M {B}, in mL]], is needed to react completely with [[given|{vA} mL of {MA} M {A}]]?',
    '[[find|How many milliliters of {MB} M {B}]] will exactly react with [[given|{vA} mL of {MA} M {A}]]?',
  ],
};

/**
 * Find a molarity, in two calculations.
 *
 * The chain runs from the known solution to *moles* of the other one -- mL A to
 * L A to mol A to mol B -- and stops there. Dividing those moles by the other
 * solution's volume is a separate step, done afterwards, so the two ideas
 * (stoichiometry, then what molarity means) are not blurred into one table.
 */
export function generateMolarityProblem(reactionIds, { avoid = null } = {}) {
  const pool = REACTIONS.filter((r) => reactionIds.includes(r.id) && AQUEOUS.includes(r.category));
  if (!pool.length) return null;

  for (let tries = 0; tries < 120; tries++) {
    const reaction = pick(pool);
    const pair = solutionPair(reaction);
    if (!pair) continue;
    const { a, b } = pair;
    const vA = pick(VOLUMES);
    const MA = pick(MOLARITIES);
    const vB = pick(VOLUMES);

    const molesB = molesFromSolution(reaction, Number(vA), a.formula, b.formula, Number(MA));
    const answer = molesB / (Number(vB) / 1000);
    if (!within(answer, SENSIBLE_MOLARITY)) continue;
    if (avoid && avoid.reactionId === reaction.id && avoid.kind === 'molarity') continue;

    const values = {
      vA, MA, vB, A: formulaLabel(a.formula), B: formulaLabel(b.formula),
    };
    return {
      id: `mo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: 'stoich',
      kind: 'molarity',
      reactionId: reaction.id,
      start: { value: Number(vA), display: vA, unit: unit('mL', a.formula) },
      startMolarity: Number(MA),
      target: unit('mol', b.formula), // the chain stops at moles
      unknown: { formula: b.formula, volumeML: Number(vB), display: vB },
      solutions: [
        { formula: a.formula, molarity: MA },
        { formula: b.formula, molarity: null }, // what the student is finding
      ],
      ...stem(fill(pick(MOLARITY_ASKS[reaction.category]), values)),
    };
  }
  return null;
}

/**
 * Find the volume of a second solution. One chain, end to end:
 * mL A -> L A -> mol A -> mol B -> L B -> mL B.
 */
export function generateVolumeProblem(reactionIds, { avoid = null } = {}) {
  const pool = REACTIONS.filter((r) => reactionIds.includes(r.id) && AQUEOUS.includes(r.category));
  if (!pool.length) return null;

  for (let tries = 0; tries < 120; tries++) {
    const reaction = pick(pool);
    const pair = solutionPair(reaction);
    if (!pair) continue;
    const { a, b } = pair;
    const vA = pick(VOLUMES);
    const MA = pick(MOLARITIES);
    const MB = pick(MOLARITIES);

    const molesB = molesFromSolution(reaction, Number(vA), a.formula, b.formula, Number(MA));
    const answer = (molesB / Number(MB)) * 1000;
    if (!within(answer, SENSIBLE_VOLUME)) continue;
    if (avoid && avoid.reactionId === reaction.id && avoid.kind === 'volume') continue;

    const values = {
      vA, MA, MB, A: formulaLabel(a.formula), B: formulaLabel(b.formula),
    };
    return {
      id: `vo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      mode: 'stoich',
      kind: 'volume',
      reactionId: reaction.id,
      start: { value: Number(vA), display: vA, unit: unit('mL', a.formula) },
      startMolarity: Number(MA),
      target: unit('mL', b.formula),
      solutions: [
        { formula: a.formula, molarity: MA },
        { formula: b.formula, molarity: MB },
      ],
      ...stem(fill(pick(VOLUME_ASKS[reaction.category]), values)),
    };
  }
  return null;
}

/**
 * `kind` is one of 'basic', 'limiting', 'molarity', 'volume'; a family --
 * 'mixed' (the two mass kinds), 'solution' (the two solution kinds), 'all';
 * or an array of kinds to choose between.
 */
/** The kinds an instructor can tick, in the order a course meets them. */
export const STOICH_KINDS = [
  { id: 'basic', label: 'Grams to grams', note: 'one chain through moles' },
  { id: 'limiting', label: 'Limiting reactant', note: 'two chains, then compare' },
  { id: 'molarity', label: 'Find a molarity', note: 'moles first, then molarity as its own step' },
  { id: 'volume', label: 'Find a volume', note: 'mL of one solution to mL of another' },
];
export const SOLUTION_KINDS = ['molarity', 'volume'];
export const AQUEOUS_CATEGORIES = AQUEOUS;

export function generateStoichProblem(reactionIds, { kind = 'mixed', avoid = null } = {}) {
  const FAMILIES = {
    mixed: ['basic', 'basic', 'limiting'],
    solution: ['molarity', 'volume'],
    all: ['basic', 'limiting', 'molarity', 'volume'],
  };
  // An instructor's checklist arrives as an array of kinds to draw from.
  const choice = Array.isArray(kind)
    ? pick(kind.length ? kind : ['basic'])
    : FAMILIES[kind]
      ? pick(FAMILIES[kind])
      : kind;
  const make = {
    basic: generateBasicProblem,
    limiting: generateLimitingProblem,
    molarity: generateMolarityProblem,
    volume: generateVolumeProblem,
  }[choice] ?? generateBasicProblem;

  // The chosen kind may be impossible with the reactions switched on (no
  // aqueous reaction enabled, say); fall back rather than show nothing.
  return make(reactionIds, { avoid }) ?? generateBasicProblem(reactionIds, { avoid });
}

/**
 * Near misses for a solution problem: the right number on the wrong solution,
 * the right number read as litres instead of millilitres, and -- when the
 * question gives a second volume -- that volume, which is the most tempting
 * wrong place to start.
 */
function solutionValueBank(problem) {
  const { start } = problem;
  const a = start.unit.split('|')[1];
  const b = problem.solutions.find((x) => x.formula !== a).formula;
  const cards = [
    { value: start.value, display: start.display, unit: unit('mL', a) },
    { value: start.value, display: start.display, unit: unit('mL', b) },
    { value: start.value, display: start.display, unit: unit('L', a) },
  ];
  if (problem.kind === 'molarity') {
    cards.push({
      value: problem.unknown.volumeML,
      display: problem.unknown.display,
      unit: unit('mL', b),
    });
  }
  return cards;
}

/** Candidate starting-value cards: the real one plus near misses. */
export function stoichValueBank(problem, index = 0) {
  if (problem.solutions) return solutionValueBank(problem);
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
