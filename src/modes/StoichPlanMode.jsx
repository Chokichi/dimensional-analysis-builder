import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConversionTable from '../components/ConversionTable.jsx';
import StoichFactorCard from '../components/StoichFactorCard.jsx';
import StoichMap from '../components/StoichMap.jsx';
import { DraggableCard } from '../components/Card.jsx';
import FeedbackPanel from '../components/FeedbackPanel.jsx';
import { REACTIONS_BY_ID, speciesOf } from '../data/reactions.js';
import { STOICH_DOMAIN, equationLabel, formulaLabel, unitSpecies } from '../data/stoichiometry.js';
import { generateStoichProblem, stoichValueBank } from '../data/stoichProblems.js';
import {
  ROUTES_BY_ID,
  builtMolarMass,
  builtRatio,
  checkFindPart,
  checkGivenPart,
  checkIsStoich,
  checkMolarMass,
  checkRatio,
  checkRoute,
  checkSpecies,
  planDomain,
} from '../data/plan.js';
import { ATOMIC_MASS, parseFormula } from '../lib/formula.js';
import { checkAnswer, valueCard } from '../lib/engine.js';
import { useChain } from '../lib/useChain.js';

/**
 * The steps of a plan, in order. Each one is answered once and then locked;
 * the next appears only when it is right, so a student is never building a
 * factor for a route they have not yet worked out.
 */
const STEPS = [
  { id: 'given', group: 1, ask: 'Click the part of the question that gives you an amount you can turn into moles.' },
  { id: 'start', group: 1, ask: 'Where does that amount sit on the map?' },
  { id: 'A', group: 1, ask: 'Which substance is A?' },
  { id: 'mmA', group: 1, ask: 'Build the conversion factor between grams and moles of A: its molar mass.' },
  { id: 'find', group: 2, ask: 'Click the part of the question that tells you what to find.' },
  { id: 'B', group: 2, ask: 'Which substance does the question ask about? That is B.' },
  { id: 'isStoich', group: 2, ask: 'Is this a stoichiometry problem?' },
  { id: 'end', group: 2, ask: 'Where does the answer sit on the map?' },
  { id: 'ratio', group: 2, ask: 'Build the mole ratio from the coefficients in the balanced equation.' },
  { id: 'mmB', group: 2, ask: 'Build the conversion factor between moles and grams of B.' },
];

/** Where on the map the current step lands, said in words beside the swatch. */
const MAP_CUE = {
  A: 'A goes in the highlighted boxes.',
  mmA: 'This factor is the highlighted arrow.',
  B: 'B goes in the highlighted box.',
  isStoich: 'Stoichiometry means crossing the highlighted mole ratio.',
  ratio: 'This factor is the highlighted arrow between the mol boxes.',
  mmB: 'This factor is the highlighted arrow.',
};

const GROUPS = {
  1: { title: 'Step 1 · What can you find moles of?', sub: 'You cannot do stoichiometry without a way to get moles of something.' },
  2: { title: 'Step 2 · What are you asked to find?', sub: 'If it is a different substance, the route crosses the mole ratio.' },
  3: { title: 'Step 3 · Calculate', sub: 'Set up the table using only the conversion factors you built.' },
};

const EMPTY_PLAN = Object.fromEntries(STEPS.map((s) => [s.id, null]));

/** One answered step, as a line in the plan so far. */
function summary(step, plan, problem) {
  const A = formulaLabel(unitSpecies(problem.start.unit));
  const B = formulaLabel(unitSpecies(problem.target));
  const part = (id) => problem.parts.find((p) => p.id === id)?.text;
  switch (step.id) {
    case 'given': return <>Given: <strong>{part(plan.given)}</strong></>;
    case 'start': return <>Starts at <strong>{ROUTES_BY_ID[plan.start].label(plan.A ? A : 'A')}</strong></>;
    case 'A': return <>A is <strong>{A}</strong></>;
    case 'mmA': return <>Molar mass: <strong>1 mol {A} = {plan.mmA.right.display} g {A}</strong></>;
    case 'find': return <>Find: <strong>{part(plan.find)}</strong></>;
    case 'B': return <>B is <strong>{B}</strong></>;
    case 'isStoich': return <>{plan.isStoich ? 'Yes — A and B are different substances, so it is stoichiometry' : 'Not stoichiometry'}</>;
    case 'end': return <>Ends at <strong>{ROUTES_BY_ID[plan.end].label(plan.B ? B : 'B')}</strong></>;
    case 'ratio': return <>Mole ratio: <strong>{plan.ratio.left.value} mol {A} = {plan.ratio.right.value} mol {B}</strong></>;
    case 'mmB': return <>Molar mass: <strong>1 mol {B} = {plan.mmB.right.display} g {B}</strong></>;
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

/** Level 2: plan the route on the stoichiometry map, build the factors, then calculate. */
export default function StoichPlanMode({ reactionIds, options, registerChain, onNudge, onSolved }) {
  const [problem, setProblem] = useState(() => generateStoichProblem(reactionIds, { kind: 'basic' }));
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [msg, setMsg] = useState(null); // { ok, text } for the step in front of the student
  const [wrong, setWrong] = useState(null); // a rejected click, flashed on the map or stem
  const [inputs, setInputs] = useState({ mm: '', a: '', b: '' });
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const missed = useRef(false);
  const promptRef = useRef(null);
  const mapRef = useRef(null);
  const clearResult = useCallback(() => setResult(null), []);

  // The student's own factors are what the table is built from, so its
  // analysis has to be able to look them up.
  const built = useMemo(
    () => [plan.mmA, plan.ratio, plan.mmB].filter(Boolean),
    [plan.mmA, plan.ratio, plan.mmB]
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
    setMsg(null);
    setWrong(null);
    setInputs({ mm: '', a: '', b: '' });
    setAnswer('');
    setResult(null);
    missed.current = false;
    chain.reset();
  }, [chain]);

  const nextProblem = useCallback(() => {
    const p = generateStoichProblem(reactionIds, { kind: 'basic', avoid: problem });
    if (!p) return onNudge('Switch on a reaction or two first.');
    setProblem(p);
    reset();
  }, [reactionIds, problem, reset, onNudge]);

  // "Clear table" clears only the calculation; the plan was earned.
  const resetWork = useCallback(() => {
    chain.reset();
    setAnswer('');
    setResult(null);
  }, [chain]);

  useEffect(() => {
    registerChain({ nextProblem, resetWork, handleDrop: chain.handleDrop, clearSlot: chain.clearSlot });
  }, [registerChain, nextProblem, resetWork, chain.handleDrop, chain.clearSlot]);

  // Bring whatever the next step acts on into view -- the question for a
  // "click a phrase" step, the map for a "click a box" step -- so on a phone
  // the student is never told to click something that is off screen.
  const stepId = STEPS.find((s) => plan[s.id] === null)?.id ?? 'calc';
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
    return list.map((c, n) => valueCard(c.value, c.unit, `-p${n}`));
  }, [problem, options.showDistractors]);

  if (!problem) {
    return (
      <section className="prompt-card">
        <p className="prompt">No reactions are switched on. Open Instructor setup to enable some.</p>
      </section>
    );
  }

  const reaction = REACTIONS_BY_ID[problem.reactionId];
  const step = STEPS.find((s) => plan[s.id] === null) ?? null;
  const planned = !step;
  const fA = unitSpecies(problem.start.unit);
  const fB = unitSpecies(problem.target);

  /** Record an attempt at the current step. */
  const attempt = (verdict, value, flash) => {
    if (verdict.ok) {
      setPlan((p) => ({ ...p, [step.id]: value }));
      setMsg(null);
      setWrong(null);
      setInputs({ mm: '', a: '', b: '' });
    } else {
      missed.current = true;
      setMsg({ ok: false, text: verdict.message });
      if (flash) setWrong(flash);
    }
  };

  const pickPart = (part) => {
    if (step?.id === 'given') attempt(checkGivenPart(part), part.id, { part: part.id });
    else if (step?.id === 'find') attempt(checkFindPart(part), part.id, { part: part.id });
  };

  const pickRoute = (side, id) => attempt(checkRoute(problem, side, id), id, { side, id });

  const submitFactor = (e) => {
    e.preventDefault();
    if (step.id === 'mmA' || step.id === 'mmB') {
      const formula = step.id === 'mmA' ? fA : fB;
      const v = checkMolarMass(formula, inputs.mm);
      attempt(v, v.ok ? builtMolarMass(formula, inputs.mm) : null);
    } else if (step.id === 'ratio') {
      const v = checkRatio(problem, inputs.a, inputs.b);
      attempt(v, v.ok ? builtRatio(problem, v.a, v.b) : null);
    }
  };

  const submitAnswer = (e) => {
    e.preventDefault();
    const r = checkAnswer({ raw: answer, problem, table: chain.table, domain });
    setResult(r);
    if (r.status === 'correct' && chain.analysis.complete) onSolved?.(!missed.current, problem.id);
    else missed.current = true;
  };

  const stemClickable = step?.id === 'given' || step?.id === 'find';
  const mapAwaiting = step?.id === 'start' || step?.id === 'end';
  const partClass = (p) =>
    [
      'stem-part',
      p.id === plan.given ? 'is-given' : '',
      p.id === plan.find ? 'is-find' : '',
      wrong?.part === p.id ? 'is-wrong' : '',
    ].filter(Boolean).join(' ');

  const species = speciesOf(reaction);
  const named = (f) => formulaLabel(f);

  /** The controls for the step in front of the student. */
  // Called as a function, not mounted as <Component/>: a component defined in
  // here would be a new type every render, and the inputs would lose focus.
  function stepControls() {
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
      case 'mmB': {
        const f = step.id === 'mmA' ? fA : fB;
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <AtomicMasses formula={f} />
            <div className="fb-row">
              <span className="fb-side">1 mol {named(f)}</span>
              <span className="fb-eq">=</span>
              <span className="fb-side">
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={`Grams in one mole of ${named(f)}`}
                  value={inputs.mm}
                  onChange={(e) => setInputs({ ...inputs, mm: e.target.value })}
                  autoFocus
                />{' '}
                g {named(f)}
              </span>
              <button type="submit" className="btn primary">Check</button>
            </div>
          </form>
        );
      }
      case 'ratio':
        return (
          <form className="factor-build" onSubmit={submitFactor}>
            <div className="fb-row">
              <span className="fb-side">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`Moles of ${named(fA)}`}
                  value={inputs.a}
                  onChange={(e) => setInputs({ ...inputs, a: e.target.value })}
                  autoFocus
                />{' '}
                mol {named(fA)}
              </span>
              <span className="fb-eq">=</span>
              <span className="fb-side">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label={`Moles of ${named(fB)}`}
                  value={inputs.b}
                  onChange={(e) => setInputs({ ...inputs, b: e.target.value })}
                />{' '}
                mol {named(fB)}
              </span>
              <button type="submit" className="btn primary">Check</button>
            </div>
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
              <button key={p.id} type="button" className={partClass(p)} onClick={() => pickPart(p)}>
                {p.text}
              </button>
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
              {STEPS.filter((s) => s.group === g && plan[s.id] !== null).map((s) => (
                <li key={s.id} className="plan-done">
                  <span className="tick" aria-hidden="true">✓</span>
                  <span>{summary(s, plan, problem)}</span>
                </li>
              ))}
              {state === 'active' && (
                <li className="plan-current">
                  <p className="step-ask">{step.ask}</p>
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
            built={{ start: Boolean(plan.mmA), ratio: Boolean(plan.ratio), end: Boolean(plan.mmB) }}
            ratioOn={plan.isStoich === true}
            focus={step?.id}
          />
        </div>
      )}

      {planned && (
        <section className="plan-group active">
          <h2 className="bank-title">{GROUPS[3].title}</h2>
          <p className="bank-sub">{GROUPS[3].sub}</p>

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
                answerLabel="your answer"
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

