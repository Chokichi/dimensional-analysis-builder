import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConversionTable from '../components/ConversionTable.jsx';
import StoichFactorCard from '../components/StoichFactorCard.jsx';
import StoichMap from '../components/StoichMap.jsx';
import { DraggableCard } from '../components/Card.jsx';
import FeedbackPanel from '../components/FeedbackPanel.jsx';
import GasLawBox, { MolarityLawBox } from '../components/GasLawBox.jsx';
import { REACTIONS_BY_ID, speciesOf } from '../data/reactions.js';
import { STOICH_DOMAIN, equationLabel, formulaLabel, stoichLabel, unit, unitSpecies } from '../data/stoichiometry.js';
import { generateStoichProblem, stoichValueBank } from '../data/stoichProblems.js';
import {
  ROUTES_BY_ID,
  builtMolarMass,
  builtMolarity,
  builtRatio,
  builtStp,
  builtVolume,
  checkFindPart,
  checkGivenPart,
  checkIsStoich,
  checkMolarMass,
  checkMolarityFactor,
  checkRatio,
  checkRoute,
  checkSpecies,
  checkVolumeFactor,
  gasTableProblem,
  gasTableTruth,
  planDomain,
  planSteps,
} from '../data/plan.js';
import {
  R_BY_ID,
  R_OPTIONS,
  checkGasMethod,
  checkGasSolve,
  checkKelvin,
  checkMolaritySolve,
  checkPressure,
  checkStpFactor,
  checkVolumeL,
} from '../data/gas.js';
import { ATOMIC_MASS, parseFormula } from '../lib/formula.js';
import { checkAnswer, parseStudentNumber, valueCard } from '../lib/engine.js';
import { useChain } from '../lib/useChain.js';

/** The question types level 2 can plan so far. */
export const PLAN_KINDS = ['basic', 'molarity', 'volume', 'gas'];

/**
 * What each step asks. Which steps a problem has, and in what order, comes
 * from planSteps(): it depends on the route (a mass needs a molar mass, a
 * solution its molarity and mL to L). Each step is answered once and then
 * locked; the next appears only when it is right, so a student never builds a
 * factor for a route they have not yet worked out.
 */
const ASK = {
  given: 'Click the part of the question that gives you an amount you can turn into moles.',
  start: 'Where does that amount sit on the map?',
  A: 'Which substance is A?',
  mmA: 'Build the conversion factor between grams and moles of A: its molar mass.',
  volA: 'The volume is given in milliliters, but the box on the map is in liters. Build the conversion between them.',
  MA: 'Build the conversion factor between liters and moles of A: its molarity.',
  find: 'Click the part of the question that tells you what to find.',
  B: 'Which substance does the question ask about? That is B.',
  isStoich: 'Is this a stoichiometry problem?',
  end: 'Where does the answer sit on the map?',
  ratio: 'Build the mole ratio from the coefficients in the balanced equation.',
  mmB: 'Build the conversion factor between moles and grams of B.',
  MB: 'Build the conversion factor between moles and liters of B: its molarity.',
  volB: 'The map ends in liters of B, but the question asks for milliliters. Build the conversion between them.',
  methodA: 'How will you get from liters of gas A to moles?',
  RA: 'Choose a value of R. Its units decide the units P must be in.',
  PA: 'Write the pressure of A in the units of your R.',
  VA: 'Write the volume of A in liters.',
  TA: 'Write the temperature of A in kelvin.',
  stpA: 'Build the STP conversion factor between liters and moles of A.',
  methodB: 'How will you get from moles of B to liters of gas?',
  RB: 'Choose a value of R. Its units decide the units P must be in.',
  PB: 'Write the pressure of B in the units of your R.',
  TB: 'Write the temperature of B in kelvin.',
  stpB: 'Build the STP conversion factor between moles and liters of B.',
  VB: 'Molarity is moles per liter. Write the volume of B solution in liters, ready for after the table.',
};

/** Where on the map the current step lands, said in words beside the swatch. */
const MAP_CUE = {
  A: 'A goes in the highlighted boxes.',
  mmA: 'This factor is the highlighted arrow.',
  volA: 'It gets the volume into the units of the highlighted box.',
  MA: 'This factor is the highlighted arrow.',
  B: 'B goes in the highlighted box.',
  isStoich: 'Stoichiometry means crossing the highlighted mole ratio.',
  ratio: 'This factor is the highlighted arrow between the mol boxes.',
  mmB: 'This factor is the highlighted arrow.',
  MB: 'This factor is the highlighted arrow.',
  volB: 'It takes the highlighted box into the units the question asks for.',
  ...Object.fromEntries(
    ['methodA', 'RA', 'PA', 'VA', 'TA', 'stpA', 'methodB', 'RB', 'PB', 'TB', 'stpB'].map((id) => [
      id,
      'This is the highlighted gas arrow.',
    ])
  ),
};

const GROUPS = {
  1: { title: 'Step 1 · What can you find moles of?', sub: 'You cannot do stoichiometry without a way to get moles of something.' },
  2: { title: 'Step 2 · What are you asked to find?', sub: 'If it is a different substance, the route crosses the mole ratio.' },
  3: { title: 'Step 3 · Calculate', sub: 'Set up the table using only the conversion factors you built.' },
};

const FACTOR_STEPS = ['mmA', 'volA', 'MA', 'stpA', 'ratio', 'mmB', 'MB', 'volB', 'stpB'];
const EMPTY_PLAN = Object.fromEntries(Object.keys(ASK).map((id) => [id, null]));
const KELVIN_UNIT = 'K';
const EMPTY_INPUTS = { x: '', y: '' };

const side = (s) => `${s.display ?? s.value} ${stoichLabel(s.unit)}`;

/** One answered step, as a line in the plan so far. */
function summary(id, plan, problem) {
  const A = formulaLabel(unitSpecies(problem.start.unit));
  const B = formulaLabel(unitSpecies(problem.target));
  const text = (ids) =>
    [].concat(ids).map((pid) => problem.parts.find((p) => p.id === pid)?.text).join(' … ');
  const f = plan[id];
  switch (id) {
    case 'given': return <>Given: <strong>{text(plan.given)}</strong></>;
    case 'start': return <>Starts at <strong>{ROUTES_BY_ID[plan.start].label(plan.A ? A : 'A')}</strong></>;
    case 'A': return <>A is <strong>{A}</strong></>;
    case 'find': return <>Find: <strong>{text(plan.find)}</strong></>;
    case 'B': return <>B is <strong>{B}</strong></>;
    case 'isStoich': return <>{plan.isStoich ? 'Yes — A and B are different substances, so it is stoichiometry' : 'Not stoichiometry'}</>;
    case 'end': return <>Ends at <strong>{ROUTES_BY_ID[plan.end].label(plan.B ? B : 'B')}</strong></>;
    case 'mmA':
    case 'mmB': return <>Molar mass: <strong>{side(f.left)} = {side(f.right)}</strong></>;
    case 'ratio': return <>Mole ratio: <strong>{side(f.left)} = {side(f.right)}</strong></>;
    case 'volA':
    case 'volB': return <>Milliliters to liters: <strong>{side(f.left)} = {side(f.right)}</strong></>;
    case 'MA':
    case 'MB': return <>Molarity: <strong>{side(f.right)} = {side(f.left)}</strong></>;
    case 'methodA':
    case 'methodB': return <>Method: <strong>{f === 'stp' ? '22.4 L = 1 mol (STP)' : 'PV = nRT'}</strong></>;
    case 'RA':
    case 'RB': return <>R = <strong>{R_BY_ID[f].value} {R_BY_ID[f].units}</strong></>;
    case 'PA':
    case 'PB': return <>P = <strong>{f.raw} {R_BY_ID[plan[id === 'PA' ? 'RA' : 'RB']].pressure}</strong></>;
    case 'VA': return <>V = <strong>{f.raw} L</strong></>;
    case 'VB': return <>Volume of {B} solution: <strong>{f.raw} L</strong></>;
    case 'TA':
    case 'TB': return <>T = <strong>{f.raw} {KELVIN_UNIT}</strong></>;
    case 'stpA':
    case 'stpB': return <>Molar volume at STP: <strong>{side(f.left)} = {side(f.right)}</strong></>;
    default: return null;
  }
}

/** Atomic masses for the elements in a formula, read as off the periodic table. */
function AtomicMasses({ formula }) {
  const els = Object.keys(parseFormula(formula));
  return (
    <p className="atomic-masses">
      <span className="am-label">From the periodic table (g/mol):</span>{' '}
      {els.map((el) => (
        <span className="am-chip" key={el}>{el} {ATOMIC_MASS[el]}</span>
      ))}
    </p>
  );
}

const planKinds = (options) => {
  const kinds = (options.stoichKinds ?? []).filter((k) => PLAN_KINDS.includes(k));
  return kinds.length ? kinds : ['basic'];
};

/** Level 2: plan the route on the stoichiometry map, build the factors, then calculate. */
export default function StoichPlanMode({ reactionIds, options, registerChain, onNudge, onSolved }) {
  const [problem, setProblem] = useState(() =>
    generateStoichProblem(reactionIds, { kind: planKinds(options) })
  );
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [givenPicked, setGivenPicked] = useState([]); // given parts found so far
  const [msg, setMsg] = useState(null); // { ok, text } for the step in front of the student
  const [wrong, setWrong] = useState(null); // a rejected click, flashed on the map or stem
  const [inputs, setInputs] = useState(EMPTY_INPUTS);
  const [answer, setAnswer] = useState('');
  const [eqAnswer, setEqAnswer] = useState('');
  const [eqResult, setEqResult] = useState(null); // the gas law part, once checked
  const [result, setResult] = useState(null);
  const missed = useRef(false);
  const promptRef = useRef(null);
  const mapRef = useRef(null);
  const clearResult = useCallback(() => setResult(null), []);

  // A gas side's steps depend on the method chosen for it.
  const steps = useMemo(
    () => (problem ? planSteps(problem, { methodA: plan.methodA, methodB: plan.methodB }) : []),
    [problem, plan.methodA, plan.methodB]
  );

  // With PV = nRT, the gas law is a part of its own and the table does the rest.
  const gasFirst = problem?.kind === 'gas' && problem.direction === 'from' && plan.methodA === 'nRT';
  const gasLast = problem?.kind === 'gas' && problem.direction === 'to' && plan.methodB === 'nRT';
  // ...and a molarity question's table stops at moles: M = mol / L comes after.
  const eqLast = gasLast || problem?.kind === 'molarity';
  const tableProblem = useMemo(
    () =>
      problem
        ? gasTableProblem(problem, plan, gasFirst && eqResult?.ok ? { value: eqResult.value, raw: eqAnswer.trim() } : null)
        : null,
    // eqAnswer is locked once eqResult is ok, so it need not be a dependency
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [problem, plan.methodA, plan.methodB, gasFirst, eqResult]
  );

  // The student's own factors are what the table is built from, so its
  // analysis has to be able to look them up.
  const built = useMemo(
    () => FACTOR_STEPS.map((id) => plan[id]).filter(Boolean),
    [plan]
  );
  const domain = useMemo(
    () => ({ ...planDomain(STOICH_DOMAIN, built), truth: gasTableTruth }),
    [built]
  );

  const chain = useChain({
    targetUnit: tableProblem?.target ?? problem?.target,
    domain,
    prefix: 'P/',
    onNudge,
    onEdit: clearResult,
  });

  const reset = useCallback(() => {
    setPlan(EMPTY_PLAN);
    setGivenPicked([]);
    setMsg(null);
    setWrong(null);
    setInputs(EMPTY_INPUTS);
    setAnswer('');
    setEqAnswer('');
    setEqResult(null);
    setResult(null);
    missed.current = false;
    chain.reset();
  }, [chain]);

  const nextProblem = useCallback(() => {
    const p = generateStoichProblem(reactionIds, { kind: planKinds(options), avoid: problem });
    if (!p) return onNudge('Switch on a reaction or two first.');
    setProblem(p);
    reset();
  }, [reactionIds, options, problem, reset, onNudge]);

  // "Clear table" clears only the calculation; the plan was earned.
  const resetWork = useCallback(() => {
    chain.reset();
    setAnswer('');
    setEqAnswer('');
    setEqResult(null);
    setResult(null);
  }, [chain]);

  useEffect(() => {
    registerChain({ nextProblem, resetWork, handleDrop: chain.handleDrop, clearSlot: chain.clearSlot });
  }, [registerChain, nextProblem, resetWork, chain.handleDrop, chain.clearSlot]);

  // Bring whatever the next step acts on into view -- the question for a
  // "click a phrase" step, the map for a "click a box" step -- so on a phone
  // the student is never told to click something that is off screen.
  const step = steps.find((s) => plan[s.id] === null) ?? null;
  const stepId = step?.id ?? 'calc';
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    const target =
      stepId === 'given' || stepId === 'find' ? promptRef.current
        : stepId === 'start' || stepId === 'end' ? mapRef.current
          : null;
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [stepId]);

  useEffect(() => {
    if (!wrong) return undefined;
    const t = setTimeout(() => setWrong(null), 900);
    return () => clearTimeout(t);
  }, [wrong]);

  const valueCards = useMemo(() => {
    if (!tableProblem) return [];
    const list =
      tableProblem.kind === 'gas-table' && tableProblem.direction === 'from'
        ? [tableProblem.start] // the moles the student found
        : options.showDistractors
          ? stoichValueBank(tableProblem)
          : [tableProblem.start];
    return list.map((c, n) => ({
      ...valueCard(c.value, c.unit, `-p${n}`),
      ...(c.display ? { display: c.display } : {}),
    }));
  }, [tableProblem, options.showDistractors]);

  if (!problem) {
    return (
      <section className="prompt-card">
        <p className="prompt">No reactions are switched on. Open Instructor setup to enable some.</p>
      </section>
    );
  }

  const reaction = REACTIONS_BY_ID[problem.reactionId];
  const planned = !step;
  const isMolarity = problem.kind === 'molarity';
  const fA = unitSpecies(problem.start.unit);
  const fB = unitSpecies(problem.target);
  const named = (f) => formulaLabel(f);
  const done = (ids) => ids.every((id) => !steps.some((s) => s.id === id) || plan[id] !== null);
  const isGas = problem.kind === 'gas';
  /** The conditions of the gas on side A or B, if that side is the gas. */
  const condOf = (sideAB) =>
    isGas && (sideAB === 'A') === (problem.direction === 'from') ? problem.gas.cond : null;
  const tableDone = result?.status === 'correct' && chain.analysis.complete;

  /** Record an attempt at the current step. */
  const attempt = (verdict, value, flash) => {
    if (verdict.ok) {
      setPlan((p) => ({ ...p, [step.id]: value }));
      setMsg(null);
      setWrong(null);
      setInputs(EMPTY_INPUTS);
    } else if (verdict.partial) {
      // a right piece of a two-piece amount: not a mistake, just not finished
      setMsg({ ok: true, text: verdict.message });
    } else {
      missed.current = true;
      setMsg({ ok: false, text: verdict.message });
      if (flash) setWrong(flash);
    }
  };

  const pickPart = (part) => {
    if (step?.id === 'given') {
      if (givenPicked.includes(part.id)) return;
      const v = checkGivenPart(part, problem, givenPicked);
      if (v.ok || v.partial) setGivenPicked((g) => [...g, part.id]);
      attempt(v, [...givenPicked, part.id], { part: part.id });
    } else if (step?.id === 'find') {
      attempt(checkFindPart(part), part.id, { part: part.id });
    }
  };

  const pickRoute = (sideId, id) => attempt(checkRoute(problem, sideId, id), id, { side: sideId, id });

  const submitFactor = (e) => {
    e.preventDefault();
    const { x, y } = inputs;
    const formula = step.id.endsWith('A') ? fA : fB;
    switch (step.id) {
      case 'mmA':
      case 'mmB': {
        const v = checkMolarMass(formula, x);
        return attempt(v, v.ok ? builtMolarMass(formula, x) : null);
      }
      case 'ratio': {
        const v = checkRatio(problem, x, y);
        return attempt(v, v.ok ? builtRatio(problem, v.a, v.b) : null);
      }
      case 'volA':
      case 'volB': {
        const v = checkVolumeFactor(x, y);
        return attempt(v, v.ok ? builtVolume(formula, v.mL, v.L, { mL: x.trim(), L: y.trim() }) : null);
      }
      case 'MA':
      case 'MB': {
        const v = checkMolarityFactor(problem, formula, x, y);
        return attempt(v, v.ok ? builtMolarity(formula, v.mol, v.L, { mol: x.trim(), L: y.trim() }) : null);
      }
      case 'PA':
      case 'PB': {
        const v = checkPressure(condOf(step.id.slice(-1)), plan[`R${step.id.slice(-1)}`], x);
        return attempt(v, v.ok ? { raw: x.trim(), value: v.value } : null);
      }
      case 'VB': {
        const v = checkVolumeL(
          { value: problem.unknown.volumeML, unit: 'mL' },
          x,
          'Molarity is moles per liter'
        );
        return attempt(v, v.ok ? { raw: x.trim(), value: v.value } : null);
      }
      case 'VA': {
        const v = checkVolumeL(problem.gas.volume, x);
        return attempt(v, v.ok ? { raw: x.trim(), value: v.value } : null);
      }
      case 'TA':
      case 'TB': {
        const v = checkKelvin(condOf(step.id.slice(-1)), x);
        return attempt(v, v.ok ? { raw: x.trim(), value: v.value } : null);
      }
      case 'stpA': {
        const v = checkStpFactor(x, y); // x liters = y moles
        return attempt(v, v.ok ? builtStp(fA, v.L, v.mol, { L: x.trim(), mol: y.trim() }) : null);
      }
      case 'stpB': {
        const v = checkStpFactor(y, x); // x moles = y liters
        return attempt(v, v.ok ? builtStp(fB, v.L, v.mol, { L: y.trim(), mol: x.trim() }) : null);
      }
      default:
        return undefined;
    }
  };

  /** The PV = nRT part: n of gas A before the table, or V of gas B after it. */
  const gasValues = (sideAB) => {
    const R = R_BY_ID[plan[`R${sideAB}`]];
    return {
      R,
      raw: {
        R: R.value,
        P: plan[`P${sideAB}`].raw,
        V: plan.VA?.raw,
        T: plan[`T${sideAB}`].raw,
        n: answer.trim(),
      },
      num: {
        R: parseStudentNumber(R.value),
        P: plan[`P${sideAB}`].value,
        V: plan.VA?.value,
        T: plan[`T${sideAB}`].value,
        n: parseStudentNumber(answer),
      },
    };
  };

  const submitEq = (e) => {
    e.preventDefault();
    if (isMolarity) {
      const v = checkMolaritySolve({
        n: parseStudentNumber(answer),
        V: plan.VB.value,
        raw: eqAnswer,
        formula: fB,
      });
      setEqResult(v);
      if (!v.ok) missed.current = true;
      else onSolved?.(!missed.current, problem.id);
      return;
    }
    const sideAB = gasFirst ? 'A' : 'B';
    const { num } = gasValues(sideAB);
    const v = checkGasSolve({
      solveFor: gasFirst ? 'n' : 'V',
      ...num,
      raw: eqAnswer,
      formula: gasFirst ? fA : fB,
    });
    setEqResult(v);
    if (!v.ok) missed.current = true;
    else if (gasLast) onSolved?.(!missed.current, problem.id);
  };

  const submitAnswer = (e) => {
    e.preventDefault();
    const table = checkAnswer({ raw: answer, problem: tableProblem, table: chain.table, domain });
    const r = table;
    setResult(r);
    // A question that ends in an equation (PV = nRT, M = mol / L) is
    // finished by that part, not the table.
    const finished = r.status === 'correct' && chain.analysis.complete && !eqLast;
    if (finished) onSolved?.(!missed.current, problem.id);
    else if (r.status !== 'correct') missed.current = true;
  };

  const stemClickable = step?.id === 'given' || step?.id === 'find';
  const mapAwaiting = step?.id === 'start' || step?.id === 'end';
  const givenDone = [].concat(plan.given ?? givenPicked);
  const partClass = (p) =>
    [
      'stem-part',
      givenDone.includes(p.id) ? 'is-given' : '',
      p.id === plan.find ? 'is-find' : '',
      wrong?.part === p.id ? 'is-wrong' : '',
    ].filter(Boolean).join(' ');

  const species = speciesOf(reaction);
  const set = (k) => (e) => setInputs({ ...inputs, [k]: e.target.value });

  /** A number box inside a factor being built. */
  const box = (k, label, focus = false) => (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      value={inputs[k]}
      onChange={set(k)}
      autoFocus={focus}
    />
  );

  /** "[box] unit = [box] unit", with the check button. */
  const factorRow = (left, right) => (
    <div className="fb-row">
      <span className="fb-side">{left}</span>
      <span className="fb-eq">=</span>
      <span className="fb-side">{right}</span>
      <button type="submit" className="btn primary">Check</button>
    </div>
  );

  // Called as a function, not mounted as <Component/>: a component defined in
  // here would be a new type every render, and the inputs would lose focus.
  function stepControls() {
    const f = step.id.endsWith('A') ? fA : fB;
    switch (step.id) {
      case 'given':
      case 'find':
        return <p className="step-cue">↑ Click a phrase in the question above.</p>;
      case 'start':
      case 'end':
        // Named by letter, not side: on a phone the A boxes are on top.
        return <p className="step-cue">↓ Click one of the highlighted {step.id === 'start' ? 'A' : 'B'} boxes on the map below.</p>;
      case 'A':
      case 'B':
        return (
          <div className="seg species-pick">
            {species.map((t) => (
              <button
                key={t.formula}
                type="button"
                className="seg-btn"
                onClick={() => attempt(checkSpecies(problem, step.id, t.formula), t.formula)}
              >
                {named(t.formula)}
              </button>
            ))}
          </div>
        );
      case 'isStoich':
        return (
          <div className="seg">
            <button type="button" className="seg-btn" onClick={() => attempt(checkIsStoich(problem, true), true)}>
              Yes — B is a different substance
            </button>
            <button type="button" className="seg-btn" onClick={() => attempt(checkIsStoich(problem, false), false)}>
              No — B is the same substance as A
            </button>
          </div>
        );
      case 'mmA':
      case 'mmB':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <AtomicMasses formula={f} />
            {factorRow(
              <>1 mol {named(f)}</>,
              <>{box('x', `Grams in one mole of ${named(f)}`, true)} g {named(f)}</>
            )}
          </form>
        );
      case 'ratio':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            {factorRow(
              <>{box('x', `Moles of ${named(fA)}`, true)} mol {named(fA)}</>,
              <>{box('y', `Moles of ${named(fB)}`)} mol {named(fB)}</>
            )}
          </form>
        );
      case 'volA':
      case 'volB':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            {factorRow(
              <>{box('x', `Milliliters of ${named(f)} solution`, true)} mL {named(f)}</>,
              <>{box('y', `Liters of ${named(f)} solution`)} L {named(f)}</>
            )}
          </form>
        );
      case 'MA':
      case 'MB':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            {factorRow(
              <>{box('x', `Moles of ${named(f)}`, true)} mol {named(f)}</>,
              <>{box('y', `Liters of ${named(f)} solution`)} L {named(f)}</>
            )}
          </form>
        );
      case 'methodA':
      case 'methodB': {
        const cond = condOf(step.id.slice(-1));
        return (
          <>
            <p className="gas-given">
              The gas is {cond.stp ? <>at <strong>STP</strong> (0 °C and 1 atm)</> : <>at <strong>{cond.T.display}</strong> and <strong>{cond.P.display}</strong></>}.
            </p>
            <div className="seg">
              <button type="button" className="seg-btn" onClick={() => attempt(checkGasMethod(cond, 'nRT'), 'nRT')}>
                PV = nRT
              </button>
              <button type="button" className="seg-btn" onClick={() => attempt(checkGasMethod(cond, 'stp'), 'stp')}>
                22.4 L = 1 mol
              </button>
            </div>
            <p className="step-note">
              PV = nRT works at any temperature and pressure.
              {cond.stp ? ' This gas is at STP, so 22.4 L = 1 mol works too.' : ' 22.4 L = 1 mol is only true at STP.'}
            </p>
          </>
        );
      }
      case 'RA':
      case 'RB':
        return (
          <div className="seg r-pick">
            {R_OPTIONS.map((r) => (
              <button key={r.id} type="button" className="seg-btn" onClick={() => attempt({ ok: true }, r.id)}>
                {r.value} {r.units}
              </button>
            ))}
          </div>
        );
      case 'PA':
      case 'PB': {
        const cond = condOf(step.id.slice(-1));
        const p = R_BY_ID[plan[`R${step.id.slice(-1)}`]].pressure;
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <p className="step-note">
              Given: {cond.stp ? 'STP' : cond.P.display}. Your R uses {p}. 1 atm = 101.325 kPa = 760 mmHg; 1 mmHg = 1 torr.
            </p>
            <div className="fb-row">
              <span className="fb-side">P = {box('x', `Pressure in ${p}`, true)} {p}</span>
              <button type="submit" className="btn primary">Check</button>
            </div>
          </form>
        );
      }
      case 'VA':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <p className="step-note">Given: {problem.gas.volume.display} {problem.gas.volume.unit}. R uses liters.</p>
            <div className="fb-row">
              <span className="fb-side">V = {box('x', 'Volume in liters', true)} L</span>
              <button type="submit" className="btn primary">Check</button>
            </div>
          </form>
        );
      case 'VB':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <p className="step-note">
              Given: {problem.unknown.display} mL of {named(fB)} solution. 1000 mL = 1 L.
            </p>
            <div className="fb-row">
              <span className="fb-side">V = {box('x', `Volume of ${named(fB)} solution in liters`, true)} L</span>
              <button type="submit" className="btn primary">Check</button>
            </div>
          </form>
        );
      case 'TA':
      case 'TB': {
        const cond = condOf(step.id.slice(-1));
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <p className="step-note">
              Given: {cond.stp ? 'STP' : cond.T.display}. K = °C + 273.15.
            </p>
            <div className="fb-row">
              <span className="fb-side">T = {box('x', 'Temperature in kelvin', true)} K</span>
              <button type="submit" className="btn primary">Check</button>
            </div>
          </form>
        );
      }
      case 'stpA':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            {factorRow(
              <>{box('x', `Liters of ${named(fA)} gas`, true)} L {named(fA)}</>,
              <>{box('y', `Moles of ${named(fA)}`)} mol {named(fA)}</>
            )}
          </form>
        );
      case 'stpB':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            {factorRow(
              <>{box('x', `Moles of ${named(fB)}`, true)} mol {named(fB)}</>,
              <>{box('y', `Liters of ${named(fB)} gas`)} L {named(fB)}</>
            )}
          </form>
        );
      default:
        return null;
    }
  }

  /** The gas law part, with its own check and message. */
  const gasPart = (label) => {
    const sideAB = gasFirst ? 'A' : 'B';
    const { R, raw } = gasValues(sideAB);
    const solved = eqResult?.ok;
    return (
      <form onSubmit={submitEq}>
        <GasLawBox
          solveFor={gasFirst ? 'n' : 'V'}
          formula={gasFirst ? fA : fB}
          R={R}
          P={raw.P}
          V={raw.V}
          T={raw.T}
          n={raw.n}
          value={eqAnswer}
          locked={solved}
          title={label}
          onChange={(v) => {
            setEqAnswer(v);
            setEqResult(null);
          }}
        />
        {eqResult && (
          <div className={`msg ${solved ? 'msg-correct' : 'msg-incorrect'}`} role="status">
            <span>
              {solved
                ? gasFirst
                  ? `Right: ${eqAnswer.trim()} mol ${named(fA)}. Now the table takes it to ${stoichLabel(problem.target)}.`
                  : `Correct! ${eqAnswer.trim()} L of ${named(fB)}.`
                : eqResult.message}
            </span>
          </div>
        )}
      </form>
    );
  };

  /** M = mol / L, once the table has found the moles. */
  const molarityPart = () => {
    const solved = eqResult?.ok;
    return (
      <form onSubmit={submitEq}>
        <MolarityLawBox
          formula={fB}
          n={answer.trim()}
          V={plan.VB.raw}
          value={eqAnswer}
          locked={solved}
          title={`Part b: the molarity of the ${named(fB)}`}
          onChange={(v) => {
            setEqAnswer(v);
            setEqResult(null);
          }}
        />
        {eqResult && (
          <div className={`msg ${solved ? 'msg-correct' : 'msg-incorrect'}`} role="status">
            <span>{solved ? `Correct! The ${named(fB)} is ${eqAnswer.trim()} M.` : eqResult.message}</span>
          </div>
        )}
      </form>
    );
  };

  const groupState = (g) => {
    if (planned) return 'done';
    if (g < step.group) return 'done';
    if (g === step.group) return 'active';
    return 'locked';
  };

  return (
    <>
      <section ref={promptRef} className={`prompt-card${stemClickable ? ' awaiting' : ''}`}>
        <p className="equation" aria-label="balanced equation">{equationLabel(reaction)}</p>
        <p className={`prompt stem${stemClickable ? ' clickable' : ''}`}>
          {problem.parts.map((p) =>
            stemClickable && p.role !== 'punct' ? (
              // An inline span rather than a <button>: a button wraps as one
              // box, so a long phrase broke into a centred block mid-sentence.
              <span
                key={p.id}
                role="button"
                tabIndex={0}
                className={`${partClass(p)} is-clickable`}
                onClick={() => pickPart(p)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    pickPart(p);
                  }
                }}
              >
                {p.text}
              </span>
            ) : (
              <span key={p.id} className={partClass(p)}>{p.text}</span>
            )
          )}
        </p>
      </section>

      {[1, 2].map((g) => {
        const state = groupState(g);
        if (state === 'locked') return null;
        return (
          <section className={`plan-group ${state}`} key={g}>
            <h2 className="bank-title">{GROUPS[g].title}</h2>
            {state === 'active' && <p className="bank-sub">{GROUPS[g].sub}</p>}
            <ol className="plan-steps">
              {steps.filter((s) => s.group === g && plan[s.id] !== null).map((s) => (
                <li key={s.id} className="plan-done">
                  <span className="tick" aria-hidden="true">✓</span>
                  <span>{summary(s.id, plan, problem)}</span>
                </li>
              ))}
              {state === 'active' && (
                <li className="plan-current">
                  <p className="step-ask">
                    {step.id === 'end' && isMolarity
                      ? 'Molarity is moles per liter, and the liters are given. Where does the table need to end on the map?'
                      : ASK[step.id]}
                  </p>
                  {MAP_CUE[step.id] && (
                    <p className="map-cue">
                      <span className="now-swatch" aria-hidden="true" />
                      {MAP_CUE[step.id]}
                    </p>
                  )}
                  {stepControls()}
                  {msg && (
                    <div className={`msg ${msg.ok ? 'msg-correct' : 'msg-incorrect'}`} role="status">
                      <span>{msg.text}</span>
                    </div>
                  )}
                </li>
              )}
            </ol>
          </section>
        );
      })}

      {/* The map is not needed until there is an amount to place on it. */}
      {plan.given !== null && (
        <div ref={mapRef} className={`map-wrap${mapAwaiting ? ' awaiting' : ''}`}>
          <StoichMap
            A={plan.A ? named(fA) : null}
            B={plan.B ? named(fB) : null}
            start={plan.start}
            end={plan.end}
            pick={step?.id === 'start' ? 'start' : step?.id === 'end' ? 'end' : null}
            onPick={pickRoute}
            wrong={wrong?.side ? wrong : null}
            built={{
              start: plan.start && done(['mmA', 'volA', 'MA', 'methodA', 'RA', 'PA', 'VA', 'TA', 'stpA']) && (!gasFirst || Boolean(eqResult?.ok)),
              ratio: Boolean(plan.ratio),
              // a molarity question's last arrow is part b, ticked once it is right
              end:
                plan.end &&
                (isMolarity
                  ? false // ends at mol of B: no arrow to tick
                  : gasLast
                    ? Boolean(eqResult?.ok)
                    : done(['mmB', 'MB', 'volB', 'methodB', 'stpB'])),
            }}
            ratioOn={plan.isStoich === true}
            focus={step?.id}
          />
        </div>
      )}

      {planned && (
        <section className="plan-group active">
          <h2 className="bank-title">{GROUPS[3].title}</h2>
          <p className="bank-sub">
            {isMolarity
              ? 'Two parts: (a) the table takes you to moles of B, using only the factors you built; (b) molarity = moles ÷ liters, with the liters from step 2.'
              : gasFirst
                ? 'Two parts: (a) PV = nRT gives moles of A; (b) the table takes those moles to the answer, using only the factors you built.'
                : gasLast
                  ? 'Two parts: (a) the table takes you to moles of B, using only the factors you built; (b) PV = nRT turns those moles into liters.'
                  : GROUPS[3].sub}
          </p>

          {gasFirst && gasPart(`Part a: moles of ${named(fA)} from PV = nRT`)}

          {tableProblem && (
          <form onSubmit={submitAnswer}>
            <div className="chain">
              <section className="bank-section">
                <h3 className="bank-title">Values</h3>
                <p className="bank-sub">
                  {gasFirst
                    ? 'The moles you found in part a are where the table starts.'
                    : 'One of these is the amount the question gives you.'}
                </p>
                <div className="value-row">
                  {valueCards.map((card) => (
                    <DraggableCard key={card.id} card={card} tone="value" />
                  ))}
                </div>
              </section>

              <ConversionTable
                table={chain.table}
                analysis={chain.analysis}
                targetUnit={tableProblem.target}
                domain={domain}
                scope="P/"
                startLabel="given"
                answerLabel={
                  isMolarity || gasLast
                    ? `part a: moles of ${named(fB)}`
                    : gasFirst
                      ? 'part b: your answer'
                      : 'your answer'
                }
                showCancellation={options.showCancellation}
                showStatus={Boolean(result)}
                answer={answer}
                onAnswerChange={(v) => {
                  setAnswer(v);
                  setResult(null);
                  // part b is built on this answer, so it starts again
                  if (eqLast) {
                    setEqAnswer('');
                    setEqResult(null);
                  }
                }}
                onAddColumn={chain.addColumn}
                onRemoveColumn={chain.removeColumn}
              />
            </div>

          </form>
          )}

          <FeedbackPanel issues={[]} result={result} />

          {gasLast && tableDone && gasPart(`Part b: liters of ${named(fB)} from PV = nRT`)}
          {isMolarity && tableDone && molarityPart()}

          <section className="bank-section">
            <h3 className="bank-title">Your conversion factors</h3>
            <p className="bank-sub">
              The factors you built in steps 1 and 2. Drag either side into a numerator or
              denominator slot.
            </p>
            <div className="factor-list">
              {built.map((f) => (
                <StoichFactorCard key={f.id} factor={f} used={chain.used} />
              ))}
            </div>
          </section>
        </section>
      )}
    </>
  );
}
