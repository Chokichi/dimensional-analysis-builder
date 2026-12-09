import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConversionTable from '../components/ConversionTable.jsx';
import StoichFactorCard from '../components/StoichFactorCard.jsx';
import { DraggableCard } from '../components/Card.jsx';
import FeedbackPanel from '../components/FeedbackPanel.jsx';
import MolarityStep, { gradeMolarityQuestion } from '../components/MolarityStep.jsx';
import { REACTIONS_BY_ID } from '../data/reactions.js';
import {
  STOICH_DOMAIN,
  equationLabel,
  factorsForProblem,
  limitingIndex,
  speciesLabel,
  stoichLabel,
  stoichTruth,
  yieldFrom,
} from '../data/stoichiometry.js';
import { generateStoichProblem, stoichValueBank, LEVEL1_KINDS } from '../data/stoichProblems.js';
import { analyzeTable, checkAnswer, formatNum, parseStudentNumber, valueCard } from '../lib/engine.js';
import { useChain, usedEverywhere } from '../lib/useChain.js';

const REL_TOL = 0.015; // a little roomier than unit conversion: molar masses are rounded
const fmt = (x) => formatNum(x, 4); // molar masses are 4 sig figs; answers follow
const close = (a, b) => isFinite(a) && isFinite(b) && b !== 0 && Math.abs(a - b) / Math.abs(b) <= REL_TOL;

/** How the factor bank is grouped, in the order a chain usually uses them. */
const FACTOR_GROUPS = [
  { kind: 'volume', label: 'Milliliters and liters', tone: 'sys-imperial' },
  { kind: 'molarity', label: 'Molarity', tone: 'sys-metric' },
  { kind: 'molar-mass', label: 'Molar mass', tone: 'sys-metric' },
  { kind: 'mole-ratio', label: 'Mole ratios from the equation', tone: 'sys-bridge' },
];

const level1Kinds = (options) => {
  const kinds = (options.stoichKinds ?? []).filter((k) => LEVEL1_KINDS.includes(k));
  return kinds.length ? kinds : ['basic'];
};

/** Stoichiometry practice: one chain for a basic question, two for limiting. */
export default function StoichMode({ reactionIds, options, registerChain, onNudge, onSolved }) {
  const [problem, setProblem] = useState(
    () =>
      generateStoichProblem(reactionIds, { kind: level1Kinds(options) }) ??
      generateStoichProblem(reactionIds, { kind: 'basic' })
  );
  const [answers, setAnswers] = useState(['', '']);
  const [finalAnswer, setFinalAnswer] = useState('');
  const [limitingPick, setLimitingPick] = useState(null);
  const [molarityAnswer, setMolarityAnswer] = useState('');
  const [result, setResult] = useState(null);
  // Any wrong check on this problem; a question only counts towards moving up
  // a level if it was solved without one.
  const missed = useRef(false);
  useEffect(() => {
    missed.current = false;
  }, [problem]);

  const isLimiting = problem?.kind === 'limiting';
  const isMolarity = problem?.kind === 'molarity';
  const reaction = problem ? REACTIONS_BY_ID[problem.reactionId] : null;
  const clearResult = useCallback(() => setResult(null), []);

  // A basic question runs chain A alone; chain B exists either way so the hook
  // order stays fixed across renders.
  const chainA = useChain({ targetUnit: problem?.target, domain: STOICH_DOMAIN, prefix: 'A/', onNudge, onEdit: clearResult });
  const chainB = useChain({ targetUnit: problem?.target, domain: STOICH_DOMAIN, prefix: 'B/', onNudge, onEdit: clearResult });
  const chains = isLimiting ? [chainA, chainB] : [chainA];
  // A limiting question's two tables share one bank: a half is used up once
  // it is in both (the product's molar mass is needed in each).
  const usedUp = usedEverywhere(chains);

  const resetWork = useCallback(() => {
    chainA.reset();
    chainB.reset();
    setAnswers(['', '']);
    setFinalAnswer('');
    setLimitingPick(null);
    setMolarityAnswer('');
    setResult(null);
  }, [chainA, chainB]);

  const nextProblem = useCallback(() => {
    const p = generateStoichProblem(reactionIds, {
      kind: level1Kinds(options),
      avoid: problem,
    });
    if (!p) return onNudge('Switch on a reaction or two first.');
    setProblem(p);
    resetWork();
  }, [reactionIds, options.stoichKinds, problem, resetWork, onNudge]);

  // Both chains see every drop; each ignores the slots that are not its own
  // (the prefix check in useChain). A card dragged across from the other chain
  // has to be lifted out of it explicitly, since neither chain owns both ends.
  const chainOf = (slotId) => String(slotId).split('/')[0];
  const handleDrop = useCallback(
    (slotId, card, source) => {
      if (source?.slotId && chainOf(source.slotId) !== chainOf(slotId)) {
        chainA.clearSlot(source.slotId);
        chainB.clearSlot(source.slotId);
      }
      chainA.handleDrop(slotId, card, source);
      chainB.handleDrop(slotId, card, source);
    },
    [chainA, chainB]
  );
  const clearSlot = useCallback(
    (slotId) => {
      chainA.clearSlot(slotId);
      chainB.clearSlot(slotId);
    },
    [chainA, chainB]
  );

  useEffect(() => {
    registerChain({ nextProblem, resetWork, handleDrop, clearSlot });
  }, [registerChain, nextProblem, resetWork, handleDrop, clearSlot]);

  const factors = useMemo(() => (problem ? factorsForProblem(problem) : []), [problem]);

  const valueBanks = useMemo(() => {
    if (!problem) return [];
    const banks = isLimiting ? [0, 1] : [0];
    return banks.map((i) =>
      options.showDistractors
        ? stoichValueBank(problem, i).map((c, n) => ({
            ...valueCard(c.value, c.unit, `-${i}${n}`),
            ...(c.display ? { display: c.display } : {}),
          }))
        : [
            {
              ...valueCard(
                (isLimiting ? problem.given[i] : problem.start).value,
                (isLimiting ? problem.given[i] : problem.start).unit
              ),
              ...(problem.start?.display && !isLimiting ? { display: problem.start.display } : {}),
            },
          ]
    );
  }, [problem, isLimiting, options.showDistractors]);

  if (!problem) {
    return (
      <section className="prompt-card">
        <p className="prompt">No reactions are switched on. Open Instructor setup to enable some.</p>
      </section>
    );
  }

  const submit = (e) => {
    e.preventDefault();
    const r = isLimiting ? gradeLimiting() : isMolarity ? gradeMolarity() : gradeBasic();
    setResult(r);
    if (r.status !== 'correct') {
      missed.current = true;
      return;
    }
    // "Correct" can also mean step 1 of a molarity question, or the right
    // number from an unfinished table; only a finished question counts.
    const finished = isMolarity
      ? r.title === 'Correct!'
      : isLimiting || chainA.analysis.complete;
    if (finished) onSolved?.(!missed.current, problem.id);
  };

  function gradeBasic() {
    return checkAnswer({
      raw: answers[0],
      problem,
      table: chainA.table,
      domain: STOICH_DOMAIN,
    });
  }

  function gradeMolarity() {
    const step1 = checkAnswer({ raw: answers[0], problem, table: chainA.table, domain: STOICH_DOMAIN });
    return gradeMolarityQuestion({ problem, step1, rawMoles: answers[0], rawM: molarityAnswer });
  }

  function gradeLimiting() {
    const yields = problem.given.map((g) =>
      yieldFrom(reaction, g.value, g.unit, problem.target)
    );
    const truth = stoichTruth(problem);
    const limIdx = limitingIndex(problem);
    const hints = [];

    // 1. each chain's own yield
    problem.given.forEach((g, i) => {
      const typed = parseStudentNumber(answers[i]);
      if (!isFinite(typed)) {
        hints.push(
          `Work out how much ${stoichLabel(problem.target)} the ${speciesLabel(g.unit)} alone could make, and put it in box ${i + 1}.`
        );
      } else if (!close(typed, yields[i])) {
        hints.push(
          `Box ${i + 1} is not right: ${fmt(g.value)} ${stoichLabel(g.unit)} on its own would make ${fmt(yields[i])} ${stoichLabel(problem.target)}.`
        );
      }
      const a = analyzeTable(chains[i].table, problem.target, STOICH_DOMAIN);
      for (const issue of a.issues) if (issue.level === 'error') hints.push(`Table ${i + 1}: ${issue.message}`);
    });

    // 2. the comparison
    if (limitingPick === null) {
      hints.push('Say which reactant runs out first — it is the one that makes less product.');
    } else if (limitingPick !== limIdx) {
      hints.push(
        `${speciesLabel(problem.given[limitingPick].unit)} is not the limiting reactant. The limiting one is whichever makes the smaller amount of ${stoichLabel(problem.target)}.`
      );
    }

    // 3. the answer
    const typedFinal = parseStudentNumber(finalAnswer);
    const finalOk = close(typedFinal, truth);

    if (finalOk && limitingPick === limIdx && !hints.length) {
      return {
        status: 'correct',
        title: 'Correct!',
        message: `The ${speciesLabel(problem.given[limIdx].unit)} runs out first, so only ${fmt(truth)} ${stoichLabel(problem.target)} can form.`,
      };
    }
    if (!isFinite(typedFinal)) {
      hints.unshift('Enter the mass of product that actually forms — the smaller of your two boxes.');
    } else if (!finalOk) {
      hints.unshift(
        `${fmt(typedFinal)} ${stoichLabel(problem.target)} is not the amount that forms. Once a reactant runs out the reaction stops, so the answer is the smaller of the two yields, not the larger or their sum.`
      );
    }
    return {
      status: finalOk ? 'incorrect' : 'incorrect',
      title: finalOk ? 'Right number, but check the working' : 'Not quite',
      message: finalOk
        ? 'The final mass is right — tidy up the parts below and you have a complete answer.'
        : 'Here is where it comes apart:',
      hints: [...new Set(hints)].slice(0, 4),
    };
  }

  const showFeedback = options.liveFeedback || Boolean(result);
  const visibleIssues =
    result || !options.liveFeedback || isLimiting ? [] : chainA.analysis.issues;

  const givens = isLimiting ? problem.given : [problem.start];

  return (
    <>
      <section className="prompt-card">
        <p className="equation" aria-label="balanced equation">{equationLabel(reaction)}</p>
        <p className="prompt">{problem.context}</p>
        <div className="prompt-meta">
          {problem.solutions ? (
            <>
              <span className="chip">
                given <strong>{problem.start.display} mL of {problem.solutions[0].molarity} M {speciesLabel(problem.start.unit)}</strong>
              </span>
              {isMolarity ? (
                <span className="chip">
                  given <strong>{problem.unknown.display} mL of {speciesLabel(problem.target)}</strong>, molarity unknown
                </span>
              ) : (
                <span className="chip">
                  given <strong>{problem.solutions[1].molarity} M {speciesLabel(problem.target)}</strong>, volume unknown
                </span>
              )}
              <span className="chip">
                {isMolarity ? 'first find' : 'answer in'} <strong>{stoichLabel(problem.target)}</strong>
              </span>
            </>
          ) : (
            <>
              {givens.map((g, i) => (
                <span className="chip" key={i}>
                  given <strong>{g.value} {stoichLabel(g.unit)}</strong>
                </span>
              ))}
              <span className="chip">
                answer in <strong>{stoichLabel(problem.target)}</strong>
              </span>
            </>
          )}
          {isLimiting && <span className="chip subtle">limiting reactant</span>}
          {isMolarity && <span className="chip subtle">two steps</span>}
        </div>
      </section>

      <form onSubmit={submit}>
        {givens.map((g, i) => (
          <div className="chain" key={i}>
            <section className="bank-section">
              <h2 className="bank-title">
                {isLimiting ? `Start ${i + 1}: the ${speciesLabel(g.unit)}` : 'Values'}
              </h2>
              <p className="bank-sub">One of these is the amount the question gives you.</p>
              <div className="value-row">
                {valueBanks[i]?.map((card) => (
                  <DraggableCard key={card.id} card={card} tone="value" />
                ))}
              </div>
            </section>

            <ConversionTable
              table={chains[i].table}
              analysis={chains[i].analysis}
              targetUnit={problem.target}
              domain={STOICH_DOMAIN}
              scope={i === 0 ? 'A/' : 'B/'}
              startLabel="given"
              answerLabel={
                isLimiting
                  ? `yield from ${speciesLabel(g.unit)}`
                  : isMolarity
                    ? `step 1: moles of ${speciesLabel(problem.target)}`
                    : 'your answer'
              }
              submitLabel="Check"
              showCancellation={options.showCancellation}
              showStatus={showFeedback}
              answer={answers[i]}
              onAnswerChange={(v) => {
                setAnswers((a) => a.map((x, n) => (n === i ? v : x)));
                setResult(null);
              }}
              onAddColumn={chains[i].addColumn}
              onRemoveColumn={chains[i].removeColumn}
            />
          </div>
        ))}

        {isLimiting && (
          <section className="limiting-step">
            <h2 className="bank-title">Compare</h2>
            <p className="bank-sub">
              Each reactant on its own would make a different amount. Whichever makes less runs
              out first, and the reaction stops there.
            </p>
            <div className="limiting-row">
              <span className="limiting-label">Which reactant runs out first?</span>
              <div className="seg">
                {problem.given.map((g, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`seg-btn${limitingPick === i ? ' active' : ''}`}
                    onClick={() => { setLimitingPick(i); setResult(null); }}
                  >
                    {speciesLabel(g.unit)}
                  </button>
                ))}
              </div>
            </div>
            <div className="limiting-row">
              <span className="limiting-label">
                So what mass of {stoichLabel(problem.target)} forms?
              </span>
              <div className="answer-input">
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="answer"
                  aria-label={`Mass of ${stoichLabel(problem.target)} formed`}
                  value={finalAnswer}
                  onChange={(e) => { setFinalAnswer(e.target.value); setResult(null); }}
                />
                <span className="answer-unit">{stoichLabel(problem.target)}</span>
              </div>
              <button type="submit" className="btn primary">Check answer</button>
            </div>
          </section>
        )}
        {isMolarity && (
          <MolarityStep
            problem={problem}
            value={molarityAnswer}
            onChange={(v) => { setMolarityAnswer(v); setResult(null); }}
          />
        )}
      </form>

      <FeedbackPanel issues={visibleIssues} result={result} />

      <section className="bank-section">
        <h2 className="bank-title">Conversion factors</h2>
        <p className="bank-sub">
          {problem.solutions
            ? 'Molarities come from the labels on the solutions; mole ratios come from the coefficients in the balanced equation. Drag either side into a numerator or denominator slot.'
            : 'Molar masses come from the periodic table; mole ratios come from the coefficients in the balanced equation. Drag either side into a numerator or denominator slot.'}
        </p>
        {FACTOR_GROUPS.map(({ kind, label, tone }) => {
          const list = factors.filter((f) => f.kind === kind);
          if (!list.length) return null;
          return (
            <div className="factor-group" key={kind}>
              <h3 className={`group-label ${tone}`}>{label}</h3>
              <div className="factor-list">
                {list.map((f) => (
                  <StoichFactorCard key={f.id} factor={f} used={usedUp} />
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </>
  );
}
