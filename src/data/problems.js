import { UNITS, unitLabel, unitName } from './units.js';
import { FACTORS_BY_ID } from './conversionFactors.js';
import { convert, findPath, reachableUnits } from '../lib/engine.js';

/**
 * Hand-written problems. `tier` is a difficulty label (1 = one step,
 * 2 = two steps, 3 = multi-step); the real number of columns depends on which
 * factors the instructor enabled, so it is computed with `minSteps()`.
 */
export const PRESET_PROBLEMS = [
  // one step
  { id: 'p-len-1', start: { value: 4.5, unit: 'km' }, target: 'm', tier: 1, context: 'A cross-country course is 4.5 km long. How many meters is that?' },
  { id: 'p-mas-1', start: { value: 2.4, unit: 'kg' }, target: 'g', tier: 1, context: 'A textbook has a mass of 2.4 kg. Find its mass in grams.' },
  { id: 'p-vol-1', start: { value: 750, unit: 'mL' }, target: 'L', tier: 1, context: 'A water bottle holds 750 mL. How many liters is that?' },
  { id: 'p-tim-1', start: { value: 3, unit: 'h' }, target: 'min', tier: 1, context: 'A lab period runs 3 hours. Convert to minutes.' },
  { id: 'p-imp-1', start: { value: 6.5, unit: 'ft' }, target: 'in', tier: 1, context: 'A doorway is 6.5 ft tall. How many inches is that?' },

  // two steps
  { id: 'p-len-2', start: { value: 3, unit: 'mi' }, target: 'ft', tier: 1, context: 'A trail is 3 miles long. Convert it to feet.' },
  { id: 'p-len-2b', start: { value: 2, unit: 'm' }, target: 'in', tier: 2, context: 'A lab bench is 2 m wide. How many inches is that?' },
  { id: 'p-mas-2', start: { value: 5, unit: 'lb' }, target: 'kg', tier: 2, context: 'A bag of flour weighs 5 lb. Find its mass in kilograms.' },
  { id: 'p-vol-2', start: { value: 2, unit: 'gal' }, target: 'mL', tier: 2, context: 'A jug holds 2 gallons of solution. How many milliliters is that?' },
  { id: 'p-tim-2', start: { value: 2.5, unit: 'd' }, target: 'min', tier: 2, context: 'An experiment ran for 2.5 days. How many minutes did it run?' },
  { id: 'p-ene-2', start: { value: 250, unit: 'kcal' }, target: 'kJ', tier: 2, context: 'A snack bar has 250 Calories (kcal). Convert to kilojoules.' },

  // three or more steps
  { id: 'p-len-3', start: { value: 1.5, unit: 'mi' }, target: 'cm', tier: 3, context: 'A track is 1.5 miles around. Convert that distance to centimeters.' },
  { id: 'p-mas-3', start: { value: 3, unit: 'ton' }, target: 'kg', tier: 3, context: 'A truck carries a 3 US ton load. Find the load in kilograms.' },
  { id: 'p-vol-3', start: { value: 24, unit: 'fl oz' }, target: 'L', tier: 3, context: 'A bottle holds 24 fl oz. How many liters is that?' },
  { id: 'p-tim-3', start: { value: 1, unit: 'yr' }, target: 's', tier: 3, context: 'How many seconds are there in one year (365 days)?' },
];

export function problemPrompt(problem) {
  return (
    problem.context ||
    `Convert ${problem.start.value} ${unitLabel(problem.start.unit)} to ${unitName(
      problem.target
    )}.`
  );
}

/** Presets whose full solution path exists inside the enabled factor set. */
/** Length of the shortest solution with the currently enabled factors. */
export function minSteps(problem, enabledIds) {
  const path = findPath(problem.start.unit, problem.target, enabledIds);
  return path ? path.length : null;
}

export function solvablePresets(enabledIds) {
  return PRESET_PROBLEMS.filter(
    (p) => findPath(p.start.unit, p.target, enabledIds) !== null
  );
}

/* -------------------------------------------------------------------------- */
/*  the generator                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Question stems, one small set per quantity.
 *
 * The subjects are deliberately scale-free -- a "cable" can plausibly be
 * millimetres or kilometres, where a "textbook" would silently imply kilograms
 * and read as nonsense at 4.5 mg. `{q}` is replaced by the value and its unit.
 */
const STEMS = {
  length: [
    'A cable measures {q}.',
    'A path is {q} long.',
    'A strip of tape is {q} long.',
    'A section of track measures {q}.',
    'A gap of {q} is marked on the plan.',
    'A length of wire is cut to {q}.',
  ],
  mass: [
    'A sample has a mass of {q}.',
    'A sealed container weighs {q}.',
    'A batch of powder masses {q}.',
    'A shipment is recorded as {q}.',
    'A specimen comes in at {q}.',
  ],
  volume: [
    'A flask holds {q}.',
    'A tank contains {q} of solution.',
    'A batch of {q} is mixed up.',
    'A container is filled with {q}.',
    'A dispenser is set to release {q}.',
  ],
  time: [
    'A process takes {q}.',
    'An experiment runs for {q}.',
    'A timer is set for {q}.',
    'A reading is taken every {q}.',
    'A stage of the procedure lasts {q}.',
  ],
  area: [
    'A plot covers {q}.',
    'A panel has an area of {q}.',
    'A coating has to spread over {q}.',
    'A survey marks out {q}.',
    'A sheet is cut to {q}.',
  ],
  energy: [
    'A reaction releases {q}.',
    'A serving provides {q}.',
    'A cell stores {q}.',
    'A heater delivers {q}.',
    'A process consumes {q}.',
  ],
};

/** Ways of asking for the same thing. `{target}` is the plural unit name. */
const ASKS = [
  'How many {target} is that?',
  'Express that in {target}.',
  'Convert it to {target}.',
  'What is that in {target}?',
  'Give the same measurement in {target}.',
];

/**
 * Numbers that look like they came off a worksheet: mostly tidy integers, some
 * halves and quarters, occasionally a value below 1.
 */
const WHOLE = [
  2, 3, 4, 5, 6, 8, 10, 12, 15, 16, 18, 20, 24, 25, 30, 36, 40, 45, 50, 60, 72,
  75, 80, 90, 100, 120, 150, 200, 250, 300, 400, 500, 600, 750, 900, 1000,
];
const FRACTIONAL = [1.5, 2.5, 3.5, 4.5, 6.5, 7.5, 8.5, 12.5, 1.25, 2.25, 3.75, 6.25];
const SMALL = [0.25, 0.4, 0.5, 0.6, 0.75, 0.8];

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * How the quantity reads inside a sentence. Symbols are abbreviations and stay
 * as they are -- "120 cm", never "120 cms" -- but a handful of units are whole
 * words used as their own symbol ("cup", "acre"), and those have to agree with
 * the number or the stem reads like a typo.
 */
function quantityPhrase(value, unit) {
  const label = unitLabel(unit);
  // A symbol is a word when it *is* the last word of its own name: "cup" in
  // "cup", "ton" in "US ton". "min" is only a prefix of "minute", so it stays.
  const words = String(UNITS[unit]?.name ?? '').split(' ');
  const isWord = words[words.length - 1] === unit;
  return `${value} ${isWord && value !== 1 ? pluralize(label) : label}`;
}

// Answers outside this band are technically fine but pedagogically useless --
// nobody wants "convert 7.5 minutes to years" and an answer of 1.4 × 10^-5.
const SENSIBLE_ANSWER = { min: 1e-3, max: 1e7 };

function answerIsSensible(value, from, to) {
  const answer = Math.abs(convert(value, from, to));
  return answer >= SENSIBLE_ANSWER.min && answer <= SENSIBLE_ANSWER.max;
}

function randomValue() {
  const roll = Math.random();
  if (roll < 0.6) return pick(WHOLE);
  if (roll < 0.9) return pick(FRACTIONAL);
  return pick(SMALL);
}

/** "kilocalorie (Cal)" -> "kilocalories"; "foot" -> "feet". */
function pluralize(name) {
  const base = String(name).replace(/\s*\(.*?\)\s*/g, '').trim();
  if (/foot$/.test(base)) return base.replace(/foot$/, 'feet');
  if (/(ch|sh|s|x|z)$/.test(base)) return base + 'es';
  return base + 's';
}

/**
 * Make up a fresh problem from whatever factors are switched on: random start
 * unit, random target the enabled factors can actually reach, random value, and
 * a stem drawn from the set for that quantity.
 *
 * `steps` is the desired length of the shortest solution; pass 0 for any.
 * `avoid` is a problem not to repeat (usually the one on screen).
 */
export function generateProblem(enabledIds, { steps = 0, avoid = null } = {}) {
  const units = new Set();
  for (const id of enabledIds) {
    const f = FACTORS_BY_ID[id];
    if (f) {
      units.add(f.left.unit);
      units.add(f.right.unit);
    }
  }

  const candidates = [];
  for (const from of units) {
    const reach = reachableUnits(from, enabledIds);
    for (const [to, d] of Object.entries(reach)) candidates.push({ from, to, d });
  }
  if (!candidates.length) return null;

  const atDepth = steps ? candidates.filter((c) => c.d === steps) : candidates;
  let pool = atDepth.length ? atDepth : candidates;

  // don't serve the same pairing twice running when there is another choice
  if (avoid && pool.length > 1) {
    const fresh = pool.filter(
      (c) => !(c.from === avoid.start?.unit && c.to === avoid.target)
    );
    if (fresh.length) pool = fresh;
  }

  // Draw a route and a number together, retrying while the pair would produce
  // an answer nobody would set on a worksheet.
  let route = pick(pool);
  let value = randomValue();
  for (let tries = 0; tries < 40; tries++) {
    if (answerIsSensible(value, route.from, route.to)) break;
    route = pick(pool);
    value = randomValue();
  }

  const quantity = UNITS[route.from]?.quantity;
  const stem = pick(STEMS[quantity] ?? STEMS.length);
  const ask = pick(ASKS);

  return {
    id: `gen-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    start: { value, unit: route.from },
    target: route.to,
    tier: Math.min(3, route.d),
    generated: true,
    context:
      stem.replace('{q}', quantityPhrase(value, route.from)) +
      ' ' +
      ask.replace('{target}', pluralize(unitName(route.to))),
  };
}
