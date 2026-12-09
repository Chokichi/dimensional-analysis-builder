import { REACTIONS_BY_ID, speciesOf } from './reactions.js';
import { ATOMIC_MASS, formulaLabel, molarMass, parseFormula } from '../lib/formula.js';
import { stoichFactor, stoichTruth, unit, unitDim, unitSpecies } from './stoichiometry.js';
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
/**
 * Stopping at mol of B is a route too: a molarity question's table ends
 * there, and the molarity is worked out from those moles afterwards.
 */
export const MOL_ROUTE = { id: 'mol', label: (s) => `mol of ${s}` };
export const ROUTES_BY_ID = Object.fromEntries([...MAP_ROUTES, MOL_ROUTE].map((r) => [r.id, r]));

/** Which box an amount sits in. Volumes are solutions until gases arrive. */
export function routeOf(u) {
  const dim = unitDim(u);
  if (dim === 'g') return 'g';
  if (dim === 'L' || dim === 'mL') return 'aq';
  return null;
}

/**
 * The box the table ends in. A molarity question's table stops at moles of
 * B: the liters of B are already known, so it is the moles that need
 * stoichiometry, and molarity = mol / L is a step of its own after that.
 */
export function endRoute(problem) {
  if (problem.kind === 'gas' && problem.direction === 'to') return 'gas';
  return problem.kind === 'molarity' ? 'mol' : routeOf(problem.target);
}

/** The box the given amount starts in. A volume of gas is not a solution. */
export function startRoute(problem) {
  if (problem.kind === 'gas' && problem.direction === 'from') return 'gas';
  return routeOf(problem.start.unit);
}

const WHAT_ROUTE_NEEDS = {
  gas: 'a volume of gas, along with its pressure and temperature',
  g: 'a mass in grams',
  aq: 'a volume of a solution whose molarity you know',
};
const WHAT_IT_GIVES = {
  g: 'a mass in grams',
  aq: 'a volume of solution and its molarity',
  gas: 'a volume of gas, with its temperature and pressure',
};
const WHAT_IT_ASKS = { g: 'a mass in grams', aq: 'a volume of solution', gas: 'a volume of gas' };

export function checkRoute(problem, side, routeId) {
  const right = side === 'start' ? startRoute(problem) : endRoute(problem);
  if (routeId === right) return { ok: true };
  if (side === 'start') {
    return {
      ok: false,
      message: `That route starts from ${WHAT_ROUTE_NEEDS[routeId]}. The amount you picked is ${WHAT_IT_GIVES[right]}.`,
    };
  }
  if (problem.kind === 'molarity') {
    const f = formulaLabel(unitSpecies(problem.target));
    return {
      ok: false,
      message:
        routeId === 'aq'
          ? `Molarity is moles per liter — and you already know the liters: the question gives the volume of ${f} solution. What you cannot read off is the moles of ${f}, so that is where the table has to go. The molarity comes after, as moles ÷ liters.`
          : `Molarity is moles per liter. The volume of ${f} solution is given, so the table only has to find moles of ${f}.`,
    };
  }
  if (routeId === 'mol') {
    return {
      ok: false,
      message: `Moles is not the end: the question asks for ${WHAT_IT_ASKS[right]}, so the route goes on past mol of ${formulaLabel(unitSpecies(problem.target))}.`,
    };
  }
  const asks = WHAT_IT_ASKS[right];
  return {
    ok: false,
    message: `That route ends in ${WHAT_ROUTE_NEEDS[routeId]}, but the question asks for ${asks}.`,
  };
}

/* -------------------------------------------------------------------------- */
/*  pointing at the question                                                   */
/* -------------------------------------------------------------------------- */

/**
 * One click in the "what gives you moles?" step. An amount told in two places
 * (a molarity in one sentence, the volume in the next) needs both clicked:
 * `picked` is the given parts already found, and the answer is `partial`
 * until none is missing.
 */
export function checkGivenPart(part, problem, picked = []) {
  switch (part.role) {
    case 'given': {
      const all = problem.parts.filter((p) => p.role === 'given');
      const have = new Set([...picked, part.id]);
      const missing = all.filter((p) => !have.has(p.id));
      if (!missing.length) return { ok: true };
      const PARTIAL = {
        vol: 'That is the volume. A volume of solution only becomes moles with its molarity — click the molarity too.',
        M: 'That is the molarity: moles in every liter. To get moles you also need how many liters — click the volume too.',
      };
      if (PARTIAL[part.piece]) return { ok: false, partial: true, message: PARTIAL[part.piece] };
      return { ok: false, partial: true, message: gasPartial(part, missing) };
    }
    case 'unknownvol':
      return {
        ok: false,
        message:
          'That is a volume of solution, but its molarity is not given, so it cannot tell you moles. Look for a volume that comes with its molarity.',
      };
    case 'cond':
      return {
        ok: false,
        message:
          'Those are the conditions of the gas the question asks about — you will need them in step 2. For moles now, look for an amount of a substance.',
      };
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
    case 'unknownvol':
      return {
        ok: false,
        message:
          'That volume is information you are given — you will need it at the very end. Look for the part that asks a question.',
      };
    case 'cond':
      return {
        ok: false,
        message:
          'Those are the conditions the gas is measured at — you will need them in a moment. Click the part that asks a question.',
      };
    default:
      return {
        ok: false,
        message: 'That part does not say what to find. Look for "how many", "what mass" or "calculate".',
      };
  }
}

const GAS_PIECE = { V: 'volume', T: 'temperature', P: 'pressure', STP: 'temperature and pressure' };

/** What a gas amount still lacks, after one of its pieces is clicked. */
function gasPartial(part, missing) {
  const still = missing.map((p) => GAS_PIECE[p.piece]).join(' and the ');
  const lead = {
    V: 'That is the volume of the gas.',
    T: 'That is the temperature of the gas.',
    P: 'That is the pressure of the gas.',
    STP: '"At STP" gives the temperature and pressure: 0 °C and 1 atm.',
  }[part.piece] ?? 'That is part of it.';
  return `${lead} A gas's moles depend on its volume, temperature and pressure — click the ${still} too.`;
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
/*  building the solution factors                                              */
/* -------------------------------------------------------------------------- */

const numbers = (...raws) => raws.map(parseStudentNumber);
const positive = (...xs) => xs.every((x) => isFinite(x) && x > 0);

/** "__ mL = __ L": any pair in the ratio 1000 to 1. */
export function checkVolumeFactor(rawML, rawL) {
  const [mL, L] = numbers(rawML, rawL);
  if (!positive(mL, L)) return { ok: false, message: 'Fill in both numbers.' };
  const r = mL / L;
  if (near(r, 1000, 1e-6)) return { ok: true, mL, L };
  if (near(r, 0.001, 1e-6)) {
    return {
      ok: false,
      message: 'Those are the wrong way round: a liter is the bigger unit, so it takes 1000 mL to make 1 L.',
    };
  }
  return { ok: false, message: '"Milli" means one thousandth: there are 1000 mL in 1 L.' };
}

/** The molarity of a solution in the problem, as written on its label. */
export function molarityOf(problem, formula) {
  return problem.solutions?.find((x) => x.formula === formula)?.molarity ?? null;
}

/**
 * "__ mol X = __ L X": the molarity, rewritten as a conversion factor. Any
 * pair in the right ratio is accepted; 0.100 mol = 1 L is the usual one.
 */
export function checkMolarityFactor(problem, formula, rawMol, rawL) {
  const [mol, L] = numbers(rawMol, rawL);
  if (!positive(mol, L)) return { ok: false, message: 'Fill in both numbers.' };
  const M = Number(molarityOf(problem, formula));
  const f = formulaLabel(formula);
  const r = mol / L;
  if (near(r, M, 1e-4)) return { ok: true, mol, L };
  if (near(r, 1 / M, 1e-4)) {
    return {
      ok: false,
      message: `Upside down: ${molarityOf(problem, formula)} M means ${molarityOf(problem, formula)} mol of ${f} in every 1 L, so the moles go with the ${molarityOf(problem, formula)}.`,
    };
  }
  if (near(r, M / 1000, 1e-4) || near(r, M * 1000, 1e-4)) {
    return {
      ok: false,
      message: `Molarity is moles per liter, not per milliliter: ${molarityOf(problem, formula)} mol in 1 L.`,
    };
  }
  const other = problem.solutions?.find((x) => x.formula !== formula && x.molarity != null);
  if (other && near(r, Number(other.molarity), 1e-4)) {
    return {
      ok: false,
      message: `${other.molarity} M is the molarity of the ${formulaLabel(other.formula)}. This factor is for the ${f} solution.`,
    };
  }
  return {
    ok: false,
    message: `Read the molarity from the question: "M" means moles per liter, so write how many moles of ${f} are in 1 L.`,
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

export function builtVolume(formula, mL, L, raw) {
  return {
    id: `built|vol|${formula}`,
    kind: 'volume',
    left: { value: mL, display: raw.mL, unit: unit('mL', formula) },
    right: { value: L, display: raw.L, unit: unit('L', formula) },
  };
}

export function builtMolarity(formula, mol, L, raw) {
  return {
    id: `built|M|${formula}`,
    kind: 'molarity',
    left: { value: L, display: raw.L, unit: unit('L', formula) },
    right: { value: mol, display: raw.mol, unit: unit('mol', formula) },
  };
}

/* -------------------------------------------------------------------------- */
/*  the steps of a plan                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The steps a problem's plan takes, in order. The factor steps depend on the
 * route: a mass needs its molar mass; a solution needs its molarity, and
 * milliliters to liters because the box on the map is in liters. A molarity
 * question builds nothing on its way out -- the molarity is what it finds.
 */
export function planSteps(problem, plan = {}) {
  // A gas side first chooses its method; what follows depends on the choice.
  const gasStart = () => {
    if (plan.methodA === 'stp') return ['methodA', ...(unitDim(problem.start.unit) === 'mL' ? ['volA'] : []), 'stpA'];
    if (plan.methodA === 'nRT') return ['methodA', 'RA', 'PA', 'VA', 'TA'];
    return ['methodA'];
  };
  const gasEnd = () => {
    if (plan.methodB === 'stp') return ['methodB', 'stpB'];
    if (plan.methodB === 'nRT') return ['methodB', 'RB', 'PB', 'TB'];
    return ['methodB'];
  };
  const startFactors = { g: ['mmA'], aq: ['volA', 'MA'], gas: gasStart() }[startRoute(problem)];
  const endFactors =
    problem.kind === 'molarity'
      ? ['VB'] // the liters of B solution, for molarity = mol / L
      : { g: ['mmB'], aq: ['MB', 'volB'], gas: gasEnd() }[endRoute(problem)];
  return [
    ...['given', 'start', 'A', ...startFactors].map((id) => ({ id, group: 1 })),
    ...['find', 'B', 'isStoich', 'end', 'ratio', ...endFactors].map((id) => ({ id, group: 2 })),
  ];
}

export function builtStp(formula, L, mol, raw) {
  return {
    id: `built|stp|${formula}`,
    kind: 'molar-volume',
    left: { value: L, display: raw.L, unit: unit('L', formula) },
    right: { value: mol, display: raw.mol, unit: unit('mol', formula) },
  };
}

/**
 * The table's part of a gas question, when PV = nRT does the gas side: from
 * the moles the student got out of the gas law to grams of B, or from grams
 * of A to the moles of B the gas law will need. Otherwise the whole question.
 */
export function gasTableProblem(problem, plan, gasMoles) {
  if (problem.kind !== 'gas') return problem;
  const A = unitSpecies(problem.start.unit);
  const B = unitSpecies(problem.target);
  if (problem.direction === 'from' && plan.methodA === 'nRT') {
    if (!gasMoles) return null; // part a first
    return {
      ...problem,
      id: `${problem.id}-b`,
      kind: 'gas-table',
      start: { value: gasMoles.value, display: gasMoles.raw, unit: unit('mol', A) },
    };
  }
  if (problem.direction === 'to' && plan.methodB === 'nRT') {
    return { ...problem, id: `${problem.id}-a`, kind: 'gas-table', target: unit('mol', B) };
  }
  return problem;
}

/** What a gas question's table should come to, from its own starting value. */
export function gasTableTruth(tp) {
  if (tp.kind !== 'gas-table') return stoichTruth(tp);
  const terms = speciesOf(REACTIONS_BY_ID[tp.reactionId]);
  const A = unitSpecies(tp.start.unit);
  const B = unitSpecies(tp.target);
  const ratio = terms.find((t) => t.formula === B).coeff / terms.find((t) => t.formula === A).coeff;
  return unitDim(tp.start.unit) === 'mol'
    ? tp.start.value * ratio * molarMass(B)
    : (tp.start.value / molarMass(A)) * ratio;
}

/** The table's domain, but looking up the student's factors first. */
export function planDomain(base, built) {
  const byId = Object.fromEntries(built.map((f) => [f.id, f]));
  return { ...base, factor: (id) => byId[id] ?? stoichFactor(id) };
}

