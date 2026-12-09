import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ConversionTable from '../components/ConversionTable.jsx';
import { ValueBank, FactorBank } from '../components/Bank.jsx';
import FeedbackPanel from '../components/FeedbackPanel.jsx';
import { DEFAULT_ENABLED_IDS } from '../data/conversionFactors.js';
import {
  PRESET_PROBLEMS,
  generateProblem,
  minSteps,
  problemPrompt,
  solvablePresets,
} from '../data/problems.js';
import {
  UNIT_DOMAIN,
  buildValueBank,
  checkAnswer,
  factorsForProblem,
  shuffle,
  unitLabel,
  unitName,
  valueCard,
} from '../lib/engine.js';
import { useChain } from '../lib/useChain.js';

/** Unit-conversion practice: one chain, one answer. */
export default function ConvertMode({ enabledIds, options, registerChain, onNudge }) {
  const [problem, setProblem] = useState(() => {
    const pool = solvablePresets(enabledIds);
    if (options.source === 'generated' || !pool.length) {
      return generateProblem(enabledIds, { steps: options.genSteps ?? 0 }) ?? PRESET_PROBLEMS[0];
    }
    return shuffle(pool)[0];
  });
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);

  const chain = useChain({
    targetUnit: problem.target,
    domain: UNIT_DOMAIN,
    onNudge,
    onEdit: () => setResult(null),
  });

  const resetWork = useCallback(() => {
    chain.reset();
    setAnswer('');
    setResult(null);
  }, [chain]);

  const chooseProblem = useCallback(
    (p) => {
      setProblem(p);
      resetWork();
    },
    [resetWork]
  );

  const deck = useRef(null);

  const nextProblem = useCallback(() => {
    const pool = solvablePresets(enabledIds);
    const source = options.source ?? 'mixed';
    const wantGenerated = source === 'generated' || (source === 'mixed' && Math.random() < 0.5);

    if (wantGenerated || !pool.length) {
      const p = generateProblem(enabledIds, { steps: options.genSteps ?? 0, avoid: problem });
      if (p) return chooseProblem(p);
      if (!pool.length) return onNudge('Switch on a few conversion factors first.');
    }
    const key = enabledIds.join(',');
    if (!deck.current || deck.current.key !== key || !deck.current.ids.length) {
      const ids = shuffle(pool.map((p) => p.id));
      if (ids.length > 1 && ids[0] === problem.id) ids.push(ids.shift());
      deck.current = { key, ids };
    }
    chooseProblem(pool.find((p) => p.id === deck.current.ids.shift()) ?? pool[0]);
  }, [enabledIds, options.source, options.genSteps, problem, chooseProblem, onNudge]);

  // hand the shell the controls it renders in the header and the drawer
  useEffect(() => {
    registerChain({ nextProblem, resetWork, chooseProblem, problem, chain });
  }, [registerChain, nextProblem, resetWork, chooseProblem, problem, chain]);

  const valueCards = useMemo(
    () =>
      options.showDistractors
        ? buildValueBank(problem, enabledIds)
        : [valueCard(problem.start.value, problem.start.unit)],
    [problem, enabledIds, options.showDistractors]
  );
  const factors = useMemo(() => factorsForProblem(problem, enabledIds), [problem, enabledIds]);
  const steps = minSteps(problem, enabledIds);

  const showFeedback = options.liveFeedback || Boolean(result);
  const visibleIssues = result || !options.liveFeedback ? [] : chain.analysis.issues;

  const submit = (e) => {
    e.preventDefault();
    setResult(checkAnswer({ raw: answer, problem, table: chain.table, domain: UNIT_DOMAIN }));
  };

  return (
    <>
      <section className="prompt-card">
        <p className="prompt">{problemPrompt(problem)}</p>
        <div className="prompt-meta">
          <span className="chip">
            given <strong>{problem.start.value} {unitLabel(problem.start.unit)}</strong>
          </span>
          <span className="chip">
            answer in <strong>{unitName(problem.target)} ({unitLabel(problem.target)})</strong>
          </span>
          {options.showStepCount && steps != null && (
            <span className="chip subtle">
              {steps} conversion{steps === 1 ? '' : 's'} needed
            </span>
          )}
        </div>
      </section>

      <ValueBank valueCards={valueCards} />

      <form onSubmit={submit}>
        <ConversionTable
          table={chain.table}
          analysis={chain.analysis}
          targetUnit={problem.target}
          domain={UNIT_DOMAIN}
          showCancellation={options.showCancellation}
          showStatus={showFeedback}
          answer={answer}
          onAnswerChange={(v) => { setAnswer(v); setResult(null); }}
          onAddColumn={chain.addColumn}
          onRemoveColumn={chain.removeColumn}
        />
      </form>

      <FeedbackPanel issues={visibleIssues} result={result} />

      <FactorBank factors={factors} used={chain.used} />
    </>
  );
}
