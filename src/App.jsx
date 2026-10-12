import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DragProvider } from './lib/dnd.jsx';
import { CardFace } from './components/Card.jsx';
import ConversionTable from './components/ConversionTable.jsx';
import { ValueBank, FactorBank } from './components/Bank.jsx';
import FeedbackPanel from './components/FeedbackPanel.jsx';
import InstructorPanel from './components/InstructorPanel.jsx';
import { DEFAULT_ENABLED_IDS } from './data/conversionFactors.js';
import {
  PRESET_PROBLEMS,
  generateProblem,
  minSteps,
  problemPrompt,
  solvablePresets,
} from './data/problems.js';
import {
  analyzeTable,
  buildValueBank,
  checkAnswer,
  factorsForProblem,
  shuffle,
  unitLabel,
  unitName,
  valueCard,
} from './lib/engine.js';

const STORE_KEY = 'dimensional-analysis-builder.v1';

const DEFAULT_OPTIONS = {
  showCancellation: true,
  liveFeedback: false,
  showStepCount: false,
  showDistractors: true,
  source: 'mixed', // 'presets' | 'generated' | 'mixed'
  genSteps: 0, // 0 = any length
};

function loadStored() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) ?? {};
  } catch {
    return {};
  }
}

let uidCounter = 0;
const newColumn = () => ({ uid: `c${++uidCounter}`, num: null, den: null });
const emptyTable = () => ({ start: null, columns: [newColumn()] });

export default function App() {
  const stored = useRef(loadStored()).current;

  const [enabledIds, setEnabledIds] = useState(stored.enabledIds ?? DEFAULT_ENABLED_IDS);
  const [options, setOptions] = useState({ ...DEFAULT_OPTIONS, ...(stored.options ?? {}) });
  const [problem, setProblem] = useState(() => {
    const ids = stored.enabledIds ?? DEFAULT_ENABLED_IDS;
    const pool = solvablePresets(ids);
    if (stored.options?.source === 'generated' || !pool.length) {
      return generateProblem(ids, { steps: stored.options?.genSteps ?? 0 }) ?? PRESET_PROBLEMS[0];
    }
    return shuffle(pool)[0];
  });
  const [table, setTable] = useState(emptyTable);
  const [answer, setAnswer] = useState('');
  const [result, setResult] = useState(null);
  const [nudge, setNudge] = useState(null);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ enabledIds, options }));
    } catch {
      /* private browsing, quota, etc. -- settings just will not persist */
    }
  }, [enabledIds, options]);

  // Transient coaching messages fade on their own.
  useEffect(() => {
    if (!nudge) return undefined;
    const t = setTimeout(() => setNudge(null), 5000);
    return () => clearTimeout(t);
  }, [nudge]);

  const resetWork = useCallback(() => {
    setTable(emptyTable());
    setAnswer('');
    setResult(null);
    setNudge(null);
  }, []);

  const chooseProblem = useCallback(
    (p) => {
      setProblem(p);
      resetWork();
      setPanelOpen(false);
    },
    [resetWork]
  );

  const generate = useCallback(
    (steps) => {
      const p = generateProblem(enabledIds, { steps, avoid: problem });
      if (p) chooseProblem(p);
      else setNudge('Switch on a few conversion factors first.');
    },
    [enabledIds, problem, chooseProblem]
  );

  /**
   * Draw the next problem.
   *
   * Hand-written presets are dealt as a shuffled deck, so a class works through
   * every one before any repeats; generated problems are endless. Which of the
   * two a click gives you is the instructor's `source` setting.
   */
  const deck = useRef(null); // { key, ids }

  const nextProblem = useCallback(() => {
    const pool = solvablePresets(enabledIds);
    const source = options.source ?? 'mixed';
    const wantGenerated =
      source === 'generated' || (source === 'mixed' && Math.random() < 0.5);

    if (wantGenerated || !pool.length) {
      const p = generateProblem(enabledIds, {
        steps: options.genSteps ?? 0,
        avoid: problem,
      });
      if (p) {
        chooseProblem(p);
        return;
      }
      if (!pool.length) {
        setNudge('Switch on a few conversion factors first.');
        return;
      }
    }

    const key = enabledIds.join(',');
    if (!deck.current || deck.current.key !== key || !deck.current.ids.length) {
      const ids = shuffle(pool.map((p) => p.id));
      // never deal the question already on screen straight back
      if (ids.length > 1 && ids[0] === problem.id) ids.push(ids.shift());
      deck.current = { key, ids };
    }
    const id = deck.current.ids.shift();
    chooseProblem(pool.find((p) => p.id === id) ?? pool[0]);
  }, [enabledIds, options.source, options.genSteps, problem, chooseProblem]);

  /* ---------------------------- drop handling ---------------------------- */

  const clearSlot = useCallback((slotId) => {
    setTable((t) => writeSlot(t, slotId, null));
  }, []);

  const handleDrop = useCallback((slotId, card, source) => {
    if (source?.slotId === slotId) return;

    if (slotId === 'start' && card.kind !== 'value') {
      setNudge(
        'The first slot holds the value the question gives you. Conversion factors belong in the fractions to its right.'
      );
      return;
    }
    if (slotId !== 'start' && card.kind !== 'factor') {
      setNudge(
        'Only the two sides of a conversion factor go in a fraction — the given value starts the table.'
      );
      return;
    }

    setTable((t) => {
      let next = t;
      if (source?.slotId) next = writeSlot(next, source.slotId, null);
      return writeSlot(next, slotId, card);
    });
    setResult(null);
  }, []);

  const addColumn = () => setTable((t) => ({ ...t, columns: [...t.columns, newColumn()] }));

  const removeColumn = (uid) =>
    setTable((t) => ({
      ...t,
      columns: t.columns.length > 1 ? t.columns.filter((c) => c.uid !== uid) : t.columns,
    }));

  /* ------------------------------ derived -------------------------------- */

  const analysis = useMemo(() => analyzeTable(table, problem.target), [table, problem]);

  const valueCards = useMemo(
    () =>
      options.showDistractors
        ? buildValueBank(problem, enabledIds)
        : [valueCard(problem.start.value, problem.start.unit)],
    [problem, enabledIds, options.showDistractors]
  );

  const factors = useMemo(
    () => factorsForProblem(problem, enabledIds),
    [problem, enabledIds]
  );

  const steps = minSteps(problem, enabledIds);

  // Structural notes are held back until the student submits, unless the
  // instructor has switched live warnings back on for practice. Once a verdict
  // is on screen it already carries those notes as hints, so they are not
  // listed a second time underneath it.
  const showFeedback = options.liveFeedback || Boolean(result);
  const visibleIssues = result || !options.liveFeedback ? [] : analysis.issues;

  const submit = (e) => {
    e.preventDefault();
    setResult(checkAnswer({ raw: answer, problem, table }));
  };

  const changeAnswer = (value) => {
    setAnswer(value);
    setResult(null);
  };

  return (
    <DragProvider
      onDrop={handleDrop}
      onClear={clearSlot}
      renderCard={(card) => (
        <CardFace card={card} tone={card.kind === 'value' ? 'value' : 'factor'} />
      )}
    >
      <div className="app">
        <header className="app-head">
          <div>
            <h1>Dimensional Analysis Builder</h1>
            <p className="tagline">Set up the conversion, then work out the answer yourself.</p>
          </div>
          <div className="head-actions">
            <button type="button" className="btn" onClick={nextProblem}>
              New problem
            </button>
            <button type="button" className="btn" onClick={resetWork}>
              Clear table
            </button>
            <button type="button" className="btn primary" onClick={() => setPanelOpen(true)}>
              Instructor setup
            </button>
          </div>
        </header>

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
            table={table}
            analysis={analysis}
            problem={problem}
            showCancellation={options.showCancellation}
            showStatus={showFeedback}
            answer={answer}
            onAnswerChange={changeAnswer}
            onAddColumn={addColumn}
            onRemoveColumn={removeColumn}
          />
        </form>

        <FeedbackPanel issues={visibleIssues} result={result} nudge={nudge} />

        <FactorBank factors={factors} />

        <footer className="app-foot">
          Drag a card, or tap it and then tap a slot. Tap a card already in the table to take
          it back out.
        </footer>

        <InstructorPanel
          open={panelOpen}
          onClose={() => setPanelOpen(false)}
          enabledIds={enabledIds}
          setEnabledIds={setEnabledIds}
          options={options}
          setOptions={setOptions}
          problem={problem}
          onSelectProblem={chooseProblem}
          onGenerate={generate}
        />
      </div>
    </DragProvider>
  );
}

/** Immutably write a card (or null) into `start`, `col:<uid>:num`, `...:den`. */
function writeSlot(table, slotId, card) {
  if (slotId === 'start') return { ...table, start: card };
  const [, uid, side] = slotId.split(':');
  return {
    ...table,
    columns: table.columns.map((c) => (c.uid === uid ? { ...c, [side]: card } : c)),
  };
}
