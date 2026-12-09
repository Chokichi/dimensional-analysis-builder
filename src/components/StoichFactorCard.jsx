import { DraggableCard } from './Card.jsx';
import { factorSideCard } from '../data/stoichiometry.js';

/**
 * A stoichiometry factor as it is written on the board:
 *
 *     1 mol N₂  =  2 mol NH₃
 *
 * Molar masses and mole ratios look the same and behave the same; only the
 * accent colour distinguishes where each came from.
 */
const TONE = {
  'molar-mass': 'system-metric',
  molarity: 'system-metric',
  'molar-volume': 'system-metric',
  volume: 'system-imperial',
  'mole-ratio': 'system-bridge',
};

export default function StoichFactorCard({ factor }) {
  return (
    <div className={`factor ${TONE[factor.kind] ?? 'system-bridge'}`}>
      <DraggableCard card={factorSideCard(factor, 'left')} tone="factor" />
      <span className="factor-eq" aria-label="equals">=</span>
      <DraggableCard card={factorSideCard(factor, 'right')} tone="factor" />
    </div>
  );
}
