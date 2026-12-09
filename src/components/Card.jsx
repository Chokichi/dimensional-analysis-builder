import { formatNum, unitLabel, unitName } from '../lib/engine.js';
import { useDrag } from '../lib/dnd.jsx';

/**
 * The face of a draggable quantity: a number and a unit.
 * `cancelled` strikes the unit through to show it divided out.
 */
export function CardFace({ card, cancelled = false, tone = 'factor', compact = false }) {
  return (
    <span className={`card-face tone-${tone}${compact ? ' compact' : ''}`}>
      {/* A card can carry its written form, so 0.100 M stays 0.100 rather than
          collapsing to 0.1 -- in chemistry the trailing zeros are information. */}
      <span className="card-num">{card.display ?? formatNum(card.value)}</span>
      <span className={`card-unit${cancelled ? ' cancelled' : ''}`}>
        {unitLabel(card.unit)}
      </span>
    </span>
  );
}

/** A draggable card. `source` is `{ slotId }` when it currently sits in a slot. */
export function DraggableCard({ card, source, tone = 'factor', cancelled = false, title, used = false }) {
  const { dragHandlers, isSelected, dragging } = useDrag();
  const selected = isSelected(card);
  const beingDragged = dragging?.card.id === card.id && !source;

  // A half already placed stays in the bank, greyed out, so the factor still
  // reads as a pair -- but it cannot be picked up again from here.
  if (used) {
    return (
      <button
        type="button"
        className="card used"
        disabled
        title="Already in the table. Tap it there to take it back out."
      >
        <CardFace card={card} tone={tone} />
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`card${selected ? ' selected' : ''}${beingDragged ? ' source-dim' : ''}`}
      title={title ?? `${card.display ?? formatNum(card.value)} ${unitName(card.unit)}`}
      aria-pressed={selected}
      {...dragHandlers(card, source)}
    >
      <CardFace card={card} tone={tone} cancelled={cancelled} />
    </button>
  );
}
