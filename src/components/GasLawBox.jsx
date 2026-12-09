import { formulaLabel } from '../lib/formula.js';

/**
 * PV = nRT, solved for n or for V, with the student's own values substituted
 * and every unit written in, so they can watch the units cancel down to mol
 * (or L). The same idea as the conversion table, for an equation that will
 * not fit in one.
 *
 *          P atm × V L                       n mol × R L·atm/(mol·K) × T K
 *   n = ─────────────────────        V = ─────────────────────────────────
 *       R L·atm/(mol·K) × T K                         P atm
 */
const X = (u) => <s className="gl-x">{u}</s>; // a unit that cancels

/**
 * R's units, L·atm/(mol·K). Solving for n, the liters cancel and the mol is
 * what is left; solving for V it is the other way round.
 */
function RUnits({ p, solveFor }) {
  return (
    <span className="gl-r-units">
      <span className="gl-r-num">{solveFor === 'n' ? X('L') : 'L'}·{X(p)}</span>
      <span className="gl-r-bar" />
      <span className="gl-r-den">{solveFor === 'V' ? X('mol') : 'mol'}·{X('K')}</span>
    </span>
  );
}

const Q = ({ v, children }) => (
  <span className="gl-q">
    <span className="gl-v">{v}</span> {children}
  </span>
);

export default function GasLawBox({ solveFor, formula, R, P, V, T, n, value, onChange, title, note, locked = false }) {
  const f = formulaLabel(formula);
  const p = R.pressure;
  const top =
    solveFor === 'n' ? (
      <>
        <Q v={P}>{X(p)}</Q> × <Q v={V}>{X('L')}</Q>
      </>
    ) : (
      <>
        <Q v={n}>{X('mol')}</Q> × <Q v={R.value}><RUnits p={p} solveFor="V" /></Q> × <Q v={T}>{X('K')}</Q>
      </>
    );
  const bottom =
    solveFor === 'n' ? (
      <>
        <Q v={R.value}><RUnits p={p} solveFor="n" /></Q> × <Q v={T}>{X('K')}</Q>
      </>
    ) : (
      <Q v={P}>{X(p)}</Q>
    );
  const unit = solveFor === 'n' ? `mol ${f}` : `L ${f}`;

  return (
    <section className="limiting-step gas-law">
      <h2 className="bank-title">{title}</h2>
      <p className="bank-sub">
        {solveFor === 'n' ? 'PV = nRT, solved for n: n = PV ÷ RT.' : 'PV = nRT, solved for V: V = nRT ÷ P.'}{' '}
        Your values are in; the struck-through units cancel{solveFor === 'n' ? ', leaving moles' : ', leaving liters'}.
        {note ? <> {note}</> : null}
      </p>
      <div className="gl-row">
        <span className="gl-lhs">{solveFor}</span>
        <span className="gl-eq">=</span>
        <span className="gl-frac" aria-label={solveFor === 'n' ? 'P times V over R times T' : 'n times R times T over P'}>
          <span className="gl-top">{top}</span>
          <span className="gl-bar" />
          <span className="gl-bottom">{bottom}</span>
        </span>
        <span className="gl-eq">=</span>
        <span className="answer-input">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="answer"
            aria-label={`${solveFor === 'n' ? 'Moles' : 'Liters'} of ${f}`}
            value={value}
            readOnly={locked}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="answer-unit">{unit}</span>
        </span>
        {!locked && <button type="submit" className="btn primary">Check</button>}
      </div>
    </section>
  );
}

/**
 * Molarity = moles ÷ liters, with the student's moles (from the table) and
 * liters (from step 2) filled in -- the same kind of separate equation step
 * as the gas law, for a quantity the table does not reach.
 */
export function MolarityLawBox({ formula, n, V, value, onChange, title, locked = false }) {
  const f = formulaLabel(formula);
  return (
    <section className="limiting-step gas-law">
      <h2 className="bank-title">{title}</h2>
      <p className="bank-sub">
        Molarity is moles of solute per liter of solution: M = mol ÷ L. Your moles from the table
        and your liters from step 2 are in.
      </p>
      <div className="gl-row">
        <span className="gl-lhs">M</span>
        <span className="gl-eq">=</span>
        <span className="gl-frac" aria-label="moles over liters">
          <span className="gl-top"><Q v={n}>mol {f}</Q></span>
          <span className="gl-bar" />
          <span className="gl-bottom"><Q v={V}>L {f} solution</Q></span>
        </span>
        <span className="gl-eq">=</span>
        <span className="answer-input">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="answer"
            aria-label={`Molarity of the ${f}`}
            value={value}
            readOnly={locked}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="answer-unit">M {f}</span>
        </span>
        {!locked && <button type="submit" className="btn primary">Check</button>}
      </div>
    </section>
  );
}
