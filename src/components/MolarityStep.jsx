import {
  molarityTruth,
  sigfig,
  sigfigsIn,
  speciesLabel,
  stoichTruth,
} from '../data/stoichiometry.js';
import { parseStudentNumber } from '../lib/engine.js';

/**
 * The second calculation of a "find the molarity" question: the moles from the
 * chain, divided by the volume of the unknown solution in liters. Shared by
 * both help levels; `labels` names the two calculations the way the level
 * around it numbers them.
 */

const REL_TOL = 0.015;
const close = (a, b) => isFinite(a) && isFinite(b) && b !== 0 && Math.abs(a - b) / Math.abs(b) <= REL_TOL;

export const DEFAULT_LABELS = { moles: 'Step 1', molarity: 'Step 2' };

/**
 * Name the slip behind a wrong molarity.
 *
 * "Carried" comes first: if the moles were wrong but the division of the
 * student's own moles by the right volume is right, the division is sound and
 * saying anything else would send them to fix the wrong calculation. The traps
 * are then tried against both the true moles and the student's own, so a wrong
 * moles answer followed by a mL slip is still recognised as a mL slip.
 */
function diagnose(typedM, { moles, typedMoles, litres, volumeML, otherLitres }) {
  const ownMoles = isFinite(typedMoles) && !close(typedMoles, moles);
  if (ownMoles && close(typedM, typedMoles / litres)) return 'carried';
  for (const m of ownMoles ? [moles, typedMoles] : [moles]) {
    if (close(typedM, m / volumeML)) return 'mL';
    if (close(typedM, m / otherLitres)) return 'other';
    if (close(typedM, litres / m)) return 'inverted';
  }
  return null;
}

/**
 * Grade both calculations together. `step1` is the table's own result from
 * checkAnswer. The molarity is checked against the true value, and a wrong one
 * is tested against the common wrong routes so the feedback names the slip.
 * With the molarity still blank, the moles are graded on their own.
 */
export function gradeMolarityQuestion({ problem, step1, rawMoles, rawM, labels = DEFAULT_LABELS }) {
  const { moles: S1, molarity: S2 } = labels;
  const moles = stoichTruth(problem);
  const M = molarityTruth(problem);
  const litres = problem.unknown.volumeML / 1000;
  // the volume in litres keeps the figures the volume was measured to
  const litresText = sigfig(litres, sigfigsIn(problem.unknown.display));
  const otherLitres = problem.start.value / 1000;
  const B = speciesLabel(problem.target);
  const A = speciesLabel(problem.start.unit);
  const typedMoles = parseStudentNumber(rawMoles);
  const typedM = parseStudentNumber(rawM);
  const hints = [];

  if (!String(rawM).trim()) {
    if (step1.status === 'correct') {
      return {
        status: 'correct',
        title: `${S1} is right`,
        message: `${sigfig(moles, 3)} mol ${B}. Now use it in ${S2.toLowerCase()} to find the molarity.`,
        hints: step1.hints ?? [],
      };
    }
    return { ...step1, title: `${S1}: not quite` };
  }

  if (step1.status !== 'correct') hints.push(`${S1}: ${step1.hints?.[0] ?? step1.message}`);

  const step2Ok = close(typedM, M);
  if (!isFinite(typedM)) {
    hints.push(`${S2}: divide the moles of ${B} by the volume of the ${B} solution in liters.`);
  } else if (!step2Ok) {
    const why = diagnose(typedM, {
      moles,
      typedMoles,
      litres,
      volumeML: problem.unknown.volumeML,
      otherLitres,
    });
    const MESSAGES = {
      carried: `${S2} follows correctly from your moles — the division is right. Fix ${S1.toLowerCase()} and this will come right too.`,
      mL: `${S2} is 1000 times too small: you divided by milliliters. Molarity is moles per liter, so ${problem.unknown.display} mL has to become ${litresText} L first.`,
      other: `${S2} used the volume of the ${A}. The molarity of ${B} is moles of ${B} per liter of the ${B} solution — ${problem.unknown.display} mL.`,
      inverted: `${S2} is upside down: molarity is moles ÷ liters, not liters ÷ moles.`,
    };
    hints.push(MESSAGES[why] ?? `${S2}: molarity = moles of ${B} ÷ liters of ${B} solution.`);
  }

  if (step1.status === 'correct' && step2Ok) {
    return {
      status: 'correct',
      title: 'Correct!',
      message: `${sigfig(moles, 3)} mol ${B} in ${litresText} L of solution is ${sigfig(M, 3)} M ${B}.`,
      hints: step1.hints ?? [], // a round-trip note can still apply
    };
  }
  return {
    status: 'incorrect',
    title: step2Ok ? `Right molarity, but check ${S1.toLowerCase()}` : 'Not quite',
    message: step2Ok
      ? 'The final molarity is right — tidy up the moles calculation and you have a complete answer.'
      : 'Here is where it comes apart:',
    hints: [...new Set(hints)].slice(0, 3),
  };
}

/** The molarity box, with the definition written out as a fraction above it. */
export default function MolarityStep({ problem, value, onChange, title }) {
  const B = speciesLabel(problem.target);
  return (
    <section className="limiting-step molarity-step">
      <h2 className="bank-title">{title ?? `Step 2: the molarity of the ${B}`}</h2>
      <p className="bank-sub">
        Molarity is moles of solute per liter of solution. You have the moles from the table;
        the {B} solution measured <strong>{problem.unknown.display} mL</strong>.
      </p>
      <div className="molarity-frame" aria-hidden="true">
        <span className="mf-lhs">molarity</span>
        <span className="mf-eq">=</span>
        <span className="mf-frac">
          <span className="mf-num">mol {B}</span>
          <span className="mf-bar" />
          <span className="mf-den">L of {B} solution</span>
        </span>
      </div>
      <div className="limiting-row">
        <span className="limiting-label">Molarity of the {B}</span>
        <div className="answer-input">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="answer"
            aria-label={`Molarity of the ${B}`}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="answer-unit">M {B}</span>
        </div>
        <button type="submit" className="btn primary">Check answer</button>
      </div>
    </section>
  );
}
