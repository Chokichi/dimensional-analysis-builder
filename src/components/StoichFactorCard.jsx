import { DraggableCard } from './Card.jsx';
import { stoichFactorCard } from '../data/stoichiometry.js';

/**
 * A stoichiometry factor as it is written on the board:
 *
 *     1 mol N₂  =  2 mol NH₃
 *
 * Molar masses and mole ratios look the same and behave the same; only the
 * accent colour distinguishes where each came from.
 */
export default function StoichFactorCard({ factor }) {
  return (
    <div className={`factor ${factor.kind === 'molar-mass' ? 'system-metric' : 'system-bridge'}`}>
      <DraggableCard card={stoichFactorCard(factor.id, 'left')} tone="factor" />
      <span className="factor-eq" aria-label="equals">=</span>
      <DraggableCard card={stoichFactorCard(factor.id, 'right')} tone="factor" />
    </div>
  );
}
