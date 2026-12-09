import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConversionTable from '../components/ConversionTable.jsx';
import StoichFactorCard from '../components/StoichFactorCard.jsx';
import StoichMap from '../components/StoichMap.jsx';
import { DraggableCard } from '../components/Card.jsx';
import FeedbackPanel from '../components/FeedbackPanel.jsx';
import MolarityStep, { gradeMolarityQuestion } from '../components/MolarityStep.jsx';
import { REACTIONS_BY_ID, speciesOf } from '../data/reactions.js';
import { STOICH_DOMAIN, equationLabel, formulaLabel, stoichLabel, unitSpecies } from '../data/stoichiometry.js';
import { generateStoichProblem, stoichValueBank } from '../data/stoichProblems.js';
import {
  ROUTES_BY_ID,
  builtMolarMass,
  builtMolarity,
  builtRatio,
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
  planDomain,
  planSteps,
} from '../data/plan.js';
import { ATOMIC_MASS, parseFormula } from '../lib/formula.js';
import { checkAnswer, valueCard } from '../lib/engine.js';
import { useChain } from '../lib/useChain.js';

/** The question types level 2 can plan so far. */
export const PLAN_KINDS = ['basic', 'molarity', 'volume'];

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
};

const GROUPS = {
  1: { title: 'Step 1 · What can you find moles of?', sub: 'You cannot do stoichiometry without a way to get moles of something.' },
  2: { title: 'Step 2 · What are you asked to find?', sub: 'If it is a different substance, the route crosses the mole ratio.' },
  3: { title: 'Step 3 · Calculate', sub: 'Set up the table using only the conversion factors you built.' },
};

const FACTOR_STEPS = ['mmA', 'volA', 'MA', 'ratio', 'mmB', 'MB', 'volB'];
const EMPTY_PLAN = Object.fromEntries(Object.keys(ASK).map((id) => [id, null]));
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
  const [molarityAnswer, setMolarityAnswer] = useState('');
  const [result, setResult] = useState(null);
  const missed = useRef(false);
  const promptRef = useRef(null);
  const mapRef = useRef(null);
  const clearResult = useCallback(() => setResult(null), []);

  const steps = useMemo(() => (problem ? planSteps(problem) : []), [problem]);

  // The student's own factors are what the table is built from, so its
  // analysis has to be able to look them up.
  const built = useMemo(
    () => FACTOR_STEPS.map((id) => plan[id]).filter(Boolean),
    [plan]
  );
  const domain = useMemo(() => planDomain(STOICH_DOMAIN, built), [built]);

  const chain = useChain({
    targetUnit: problem?.target,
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
    setMolarityAnswer('');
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
    setMolarityAnswer('');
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
    if (!problem) return [];
    const list = options.showDistractors ? stoichValueBank(problem) : [problem.start];
    return list.map((c, n) => ({
      ...valueCard(c.value, c.unit, `-p${n}`),
      ...(c.display ? { display: c.display } : {}),
    }));
  }, [problem, options.showDistractors]);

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
      default:
        return undefined;
    }
  };

  const submitAnswer = (e) => {
    e.preventDefault();
    const table = checkAnswer({ raw: answer, problem, table: chain.table, domain });
    const r = isMolarity
      ? gradeMolarityQuestion({
          problem,
          step1: table,
          rawMoles: answer,
          rawM: molarityAnswer,
          labels: { moles: 'Part a', molarity: 'Part b' },
        })
      : table;
    setResult(r);
    const finished = isMolarity ? r.title === 'Correct!' : r.status === 'correct' && chain.analysis.complete;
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
      default:
        return null;
    }
  }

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
                  <p className="step-ask">{ASK[step.id]}</p>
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
              start: plan.start && done(['mmA', 'volA', 'MA']),
              ratio: Boolean(plan.ratio),
              // a molarity question's last arrow is part b, ticked once it is right
              end: plan.end && (isMolarity ? result?.title === 'Correct!' : done(['mmB', 'MB', 'volB'])),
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
              ? 'Two parts: (a) the table takes you to moles of B, using only the factors you built; (b) divide by the liters of B solution.'
              : GROUPS[3].sub}
          </p>

          <form onSubmit={submitAnswer}>
            <div className="chain">
              <section className="bank-section">
                <h3 className="bank-title">Values</h3>
                <p className="bank-sub">One of these is the amount the question gives you.</p>
                <div className="value-row">
                  {valueCards.map((card) => (
                    <DraggableCard key={card.id} card={card} tone="value" />
                  ))}
                </div>
              </section>

              <ConversionTable
                table={chain.table}
                analysis={chain.analysis}
                targetUnit={problem.target}
                domain={domain}
                scope="P/"
                startLabel="given"
                answerLabel={isMolarity ? `part a: moles of ${named(fB)}` : 'your answer'}
                showCancellation={options.showCancellation}
                showStatus={Boolean(result)}
                answer={answer}
                onAnswerChange={(v) => {
                  setAnswer(v);
                  setResult(null);
                }}
                onAddColumn={chain.addColumn}
                onRemoveColumn={chain.removeColumn}
              />
            </div>

            {isMolarity && (
              <MolarityStep
                problem={problem}
                title={`Part b: the molarity of the ${named(fB)}`}
                value={molarityAnswer}
                onChange={(v) => {
                  setMolarityAnswer(v);
                  setResult(null);
                }}
              />
            )}
          </form>

          <FeedbackPanel issues={[]} result={result} />

          <section className="bank-section">
            <h3 className="bank-title">Your conversion factors</h3>
            <p className="bank-sub">
              The factors you built in steps 1 and 2. Drag either side into a numerator or
              denominator slot.
            </p>
            <div className="factor-list">
              {built.map((f) => (
                <StoichFactorCard key={f.id} factor={f} />
              ))}
            </div>
          </section>
        </section>
      )}
    </>
  );
}
