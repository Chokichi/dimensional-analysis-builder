import { REACTIONS_BY_ID, speciesOf } from './reactions.js';
import { ATOMIC_MASS, formulaLabel, molarMass, parseFormula } from '../lib/formula.js';
import { stoichFactor, unit, unitDim, unitSpecies } from './stoichiometry.js';
import { parseStudentNumber } from '../lib/engine.js';

/**
 * Level 2: the student plans the route on the stoichiometry map and builds
 * every conversion factor before any calculating happens.
 *
 * Everything here is a pure check -- (problem, what the student did) ->
 * { ok, message } -- so the planner component only has to keep state and show
 * the message. Each wrong answer is matched against the slip that most likely
 * produced it, so the message can name it.
 */

/* -------------------------------------------------------------------------- */
/*  the map                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The three ways onto (and off) the map, in the order the board draws them:
 * a gas on top, a mass in the middle, a solution underneath. `edge` is what
 * converts between that box and moles.
 */
export const MAP_ROUTES = [
  { id: 'gas', edge: 'PV = nRT', label: (s) => `L of ${s}(g)` },
  { id: 'g', edge: 'Molar mass', label: (s) => `g of ${s}` },
  { id: 'aq', edge: 'M = mol/L', label: (s) => `L of ${s}(aq)` },
];
export const ROUTES_BY_ID = Object.fromEntries(MAP_ROUTES.map((r) => [r.id, r]));

/** Which box an amount sits in. Volumes are solutions until gases arrive. */
export function routeOf(u) {
  const dim = unitDim(u);
  if (dim === 'g') return 'g';
  if (dim === 'L' || dim === 'mL') return 'aq';
  return null;
}

const WHAT_ROUTE_NEEDS = {
  gas: 'a volume of gas, along with its pressure and temperature',
  g: 'a mass in grams',
  aq: 'a volume of a solution whose molarity you know',
};
const WHAT_IT_GIVES = { g: 'a mass in grams', aq: 'a volume of solution' };

export function checkRoute(problem, side, routeId) {
  const u = side === 'start' ? problem.start.unit : problem.target;
  const right = routeOf(u);
  if (routeId === right) return { ok: true };
  if (side === 'start') {
    return {
      ok: false,
      message: `That route starts from ${WHAT_ROUTE_NEEDS[routeId]}. The amount you picked is ${WHAT_IT_GIVES[right]}.`,
    };
  }
  return {
    ok: false,
    message: `That route ends in ${WHAT_ROUTE_NEEDS[routeId]}, but the question asks for ${WHAT_IT_GIVES[right]}.`,
  };
}

/* -------------------------------------------------------------------------- */
/*  pointing at the question                                                   */
/* -------------------------------------------------------------------------- */

export function checkGivenPart(part) {
  switch (part.role) {
    case 'given':
      return { ok: true };
    case 'find':
      return {
        ok: false,
        message:
          'That is what the question asks you to find, so you do not know it yet. Look for an amount you are told.',
      };
    case 'excess':
      return {
        ok: false,
        message:
          'That substance is named, but with no amount. "In excess" means there is more than enough of it, which is exactly why you do not need to know how much.',
      };
    default:
      return {
        ok: false,
        message: 'That part does not hold an amount. Look for a number with a unit attached.',
      };
  }
}

export function checkFindPart(part) {
  switch (part.role) {
    case 'find':
      return { ok: true };
    case 'given':
      return {
        ok: false,
        message:
          'That is the amount you were given — it was step 1. Look for the part that asks a question.',
      };
    case 'excess':
      return {
        ok: false,
        message:
          'There is more of that substance than the reaction needs, so the question is not about it. Look for the part that asks for an amount.',
      };
    default:
      return {
        ok: false,
        message: 'That part does not say what to find. Look for "how many", "what mass" or "calculate".',
      };
  }
}

/* -------------------------------------------------------------------------- */
/*  naming A and B                                                             */
/* -------------------------------------------------------------------------- */

export function checkSpecies(problem, which, formula) {
  const A = unitSpecies(problem.start.unit);
  const B = unitSpecies(problem.target);
  const want = which === 'A' ? A : B;
  if (formula === want) return { ok: true };

  const excess = problem.parts?.find((p) => p.role === 'excess');
  if (which === 'A') {
    if (formula === B) {
      return {
        ok: false,
        message: `${formulaLabel(B)} is what the question asks about — that will be B. A is the substance whose amount you are given.`,
      };
    }
    if (excess && excess.text.includes(formulaLabel(formula))) {
      return {
        ok: false,
        message: `${formulaLabel(formula)} is in excess and no amount of it is given, so you cannot find its moles. A is the substance in the part you picked.`,
      };
    }
    return {
      ok: false,
      message: `A is the substance in the amount you picked: look at what follows the number and unit.`,
    };
  }
  if (formula === A) {
    return {
      ok: false,
      message: `${formulaLabel(A)} is A, the substance you were given. Which substance does the question ask about?`,
    };
  }
  return {
    ok: false,
    message: `Read the part you picked again: it names the substance the answer is about.`,
  };
}

export function checkIsStoich(problem, saysYes) {
  const A = unitSpecies(problem.start.unit);
  const B = unitSpecies(problem.target);
  const is = A !== B;
  if (saysYes === is) return { ok: true };
  return is
    ? {
        ok: false,
        message: `A is ${formulaLabel(A)} and B is ${formulaLabel(B)}: two different substances. Getting from one to the other goes through the balanced equation, so it is stoichiometry.`,
      }
    : {
        ok: false,
        message: `A and B are the same substance, ${formulaLabel(A)}. Nothing has to change into anything else, so there is no mole ratio — this is not stoichiometry.`,
      };
}

/* -------------------------------------------------------------------------- */
/*  building a molar mass                                                      */
/* -------------------------------------------------------------------------- */

// Rounding every atomic mass to one decimal place is a fair habit, and for
// the formulas used here never drifts more than about 0.2%.
const MM_TOL = 0.003;
const near = (a, b, tol = MM_TOL) => isFinite(a) && b !== 0 && Math.abs(a - b) / Math.abs(b) <= tol;

/** Molar mass computed with each element counted once, subscripts ignored. */
function massIgnoringSubscripts(formula) {
  return Object.keys(parseFormula(formula)).reduce((s, el) => s + ATOMIC_MASS[el], 0);
}

/** Molar mass with the subscript after a bracket ignored: Ca(OH)2 as CaOH. */
function massIgnoringGroups(formula) {
  const flat = String(formula).replace(/\(([^()]*)\)\d+/g, '$1');
  return flat === formula ? NaN : molarMass(flat);
}

export function checkMolarMass(formula, raw) {
  const typed = parseStudentNumber(raw);
  const truth = molarMass(formula);
  const f = formulaLabel(formula);
  if (!isFinite(typed)) {
    return { ok: false, message: 'Type the mass of one mole as a number, like 18.02.' };
  }
  if (near(typed, truth)) return { ok: true, value: typed };

  const counts = parseFormula(formula);
  const elements = Object.keys(counts);

  if (near(typed, massIgnoringGroups(formula))) {
    return {
      ok: false,
      message: `The subscript after a bracket multiplies everything inside it. Count the atoms inside the brackets again.`,
    };
  }
  if (elements.length > 1 && near(typed, massIgnoringSubscripts(formula))) {
    return {
      ok: false,
      message: `It looks like each element was counted once. A subscript says how many of that atom there are, so every atom in ${f} needs adding.`,
    };
  }
  // one element miscounted: off by a whole number of that atom's mass
  for (const el of elements) {
    const off = (truth - typed) / ATOMIC_MASS[el];
    const n = Math.round(off);
    if (n !== 0 && Math.abs(off - n) < 0.02 && Math.abs(n) <= counts[el] + 2) {
      return {
        ok: false,
        message: `Check how many ${el} atoms you counted: ${f} has ${counts[el]}.`,
      };
    }
  }
  if (elements.some((el) => near(typed, ATOMIC_MASS[el]))) {
    return {
      ok: false,
      message: `That is the mass of a single atom. The molar mass adds up every atom in ${f}.`,
    };
  }
  return {
    ok: false,
    message: `Not quite. Add up the atomic masses of every atom in ${f}, counting each subscript.`,
  };
}

/* -------------------------------------------------------------------------- */
/*  building the mole ratio                                                    */
/* -------------------------------------------------------------------------- */

export function checkRatio(problem, rawA, rawB) {
  const reaction = REACTIONS_BY_ID[problem.reactionId];
  const A = unitSpecies(problem.start.unit);
  const B = unitSpecies(problem.target);
  const terms = speciesOf(reaction);
  const cA = terms.find((t) => t.formula === A).coeff;
  const cB = terms.find((t) => t.formula === B).coeff;
  const a = parseStudentNumber(rawA);
  const b = parseStudentNumber(rawB);

  if (!isFinite(a) || !isFinite(b) || a <= 0 || b <= 0) {
    return { ok: false, message: 'Fill in both numbers of moles.' };
  }
  if (near(a / b, cA / cB, 0.001)) return { ok: true, a, b };
  if (near(a / b, cB / cA, 0.001)) {
    return {
      ok: false,
      message: `Those are swapped: the coefficient in front of ${formulaLabel(A)} goes with mol ${formulaLabel(A)}.`,
    };
  }
  // subscripts read as coefficients: "2" in H2O taken as the 2 in front
  const sub = (formula) => Math.max(...Object.values(parseFormula(formula)));
  if (near(a / b, sub(A) / sub(B), 0.001)) {
    return {
      ok: false,
      message: `Those look like subscripts. The mole ratio uses the coefficients — the big numbers written in front of each formula in the equation.`,
    };
  }
  if (a === b) {
    return {
      ok: false,
      message: `The ratio is not always 1 to 1. Read the coefficients in front of ${formulaLabel(A)} and ${formulaLabel(B)} in the balanced equation.`,
    };
  }
  return {
    ok: false,
    message: `The mole ratio comes from the coefficients in front of ${formulaLabel(A)} and ${formulaLabel(B)} in the balanced equation.`,
  };
}

/* -------------------------------------------------------------------------- */
/*  the factors a student has built                                            */
/* -------------------------------------------------------------------------- */

/**
 * A factor of the student's own making. It has the same shape as the library
 * factors, so the table engine treats it exactly the same -- which is the
 * point: a wrong factor they built would show up in their answer.
 */
export function builtMolarMass(formula, raw) {
  return {
    id: `built|mm|${formula}`,
    kind: 'molar-mass',
    left: { value: 1, unit: unit('mol', formula) },
    right: { value: parseStudentNumber(raw), display: String(raw).trim(), unit: unit('g', formula) },
  };
}

export function builtRatio(problem, a, b) {
  const A = unitSpecies(problem.start.unit);
  const B = unitSpecies(problem.target);
  return {
    id: `built|rx|${A}|${B}`,
    kind: 'mole-ratio',
    left: { value: a, unit: unit('mol', A) },
    right: { value: b, unit: unit('mol', B) },
  };
}

/** The table's domain, but looking up the student's factors first. */
export function planDomain(base, built) {
  const byId = Object.fromEntries(built.map((f) => [f.id, f]));
  return { ...base, factor: (id) => byId[id] ?? stoichFactor(id) };
}

