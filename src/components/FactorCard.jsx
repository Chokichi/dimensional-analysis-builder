import { DraggableCard } from './Card.jsx';
import { factorCard } from '../lib/engine.js';

/**
 * One conversion factor as it is written on the board:
 *
 *     1000 m  =  1 km
 *
 * Each side is its own draggable card, so a student picks up half a factor at
 * a time and has to decide which half goes on top.
 */
export default function FactorCard({ factor, used = new Set() }) {
  const left = factorCard(factor.id, 'left');
  const right = factorCard(factor.id, 'right');
  return (
    <div className={`factor system-${factor.system}`}>
      <DraggableCard card={left} tone="factor" used={used.has(left.id)} />
      <span className="factor-eq" aria-label="equals">=</span>
      <DraggableCard card={right} tone="factor" used={used.has(right.id)} />
    </div>
  );
}
