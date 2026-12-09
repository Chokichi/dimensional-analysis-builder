import FactorCard from './FactorCard.jsx';
import { DraggableCard } from './Card.jsx';
import { SYSTEM_LABELS } from '../data/conversionFactors.js';

/**
 * The given value and its distractors. Sits above the table, since it is the
 * first thing a student places.
 */
export function ValueBank({ valueCards }) {
  return (
    <section className="bank-section">
      <h2 className="bank-title">Values</h2>
      <p className="bank-sub">One of these is the value the question gives you.</p>
      <div className="value-row">
        {valueCards.map((card) => (
          <DraggableCard key={card.id} card={card} tone="value" />
        ))}
      </div>
    </section>
  );
}

/** The conversion factors the instructor has made available for this problem. */
export function FactorBank({ factors, used }) {
  const bySystem = ['metric', 'imperial', 'bridge']
    .map((system) => [system, factors.filter((f) => f.system === system)])
    .filter(([, list]) => list.length > 0);

  return (
    <section className="bank-section">
      <h2 className="bank-title">Conversion factors</h2>
      <p className="bank-sub">
        Drag either side of a factor into a numerator or denominator slot.
      </p>
      {bySystem.map(([system, list]) => (
        <div className="factor-group" key={system}>
          <h3 className={`group-label sys-${system}`}>{SYSTEM_LABELS[system]}</h3>
          <div className="factor-list">
            {list.map((f) => (
              <FactorCard key={f.id} factor={f} used={used} />
            ))}
          </div>
        </div>
      ))}
      {factors.length === 0 && (
        <p className="empty-note">
          No conversion factors are switched on for this quantity. Open{' '}
          <strong>Instructor setup</strong> to enable some.
        </p>
      )}
    </section>
  );
}
