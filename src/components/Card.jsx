import { formatNum, unitLabel, unitName } from '../lib/engine.js';
import { useDrag } from '../lib/dnd.jsx';

/**
 * The face of a draggable quantity: a number and a unit.
 * `cancelled` strikes the unit through to show it divided out.
 */
export function CardFace({ card, cancelled = false, tone = 'factor', compact = false }) {
  return (
    <span className={`card-face tone-${tone}${compact ? ' compact' : ''}`}>
      <span className="card-num">{formatNum(card.value)}</span>
      <span className={`card-unit${cancelled ? ' cancelled' : ''}`}>
        {unitLabel(card.unit)}
      </span>
    </span>
  );
}

/** A draggable card. `source` is `{ slotId }` when it currently sits in a slot. */
export function DraggableCard({ card, source, tone = 'factor', cancelled = false, title }) {
  const { dragHandlers, isSelected, dragging } = useDrag();
  const selected = isSelected(card);
  const beingDragged = dragging?.card.id === card.id && !source;

  return (
    <button
      type="button"
      className={`card${selected ? ' selected' : ''}${beingDragged ? ' source-dim' : ''}`}
      title={title ?? `${formatNum(card.value)} ${unitName(card.unit)}`}
      aria-pressed={selected}
      {...dragHandlers(card, source)}
    >
      <CardFace card={card} tone={tone} cancelled={cancelled} />
    </button>
  );
}
