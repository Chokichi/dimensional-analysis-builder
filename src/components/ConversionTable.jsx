import { DraggableCard } from './Card.jsx';
import { useDrag } from '../lib/dnd.jsx';
import { unitLabel } from '../lib/engine.js';

function Slot({ slotId, card, placeholder, label, tone, cancelled, big = false }) {
  const { slotHandlers, hoverSlot, selected } = useDrag();
  const isHover = hoverSlot === slotId;
  const awaiting = Boolean(selected) && !card;

  return (
    <div
      className={[
        'slot',
        big ? 'slot-big' : '',
        card ? 'filled' : 'empty',
        isHover ? 'hover' : '',
        awaiting ? 'awaiting' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={
        card ? `${label}, holding ${card.value} ${unitLabel(card.unit)}` : `${label}, empty`
      }
      {...slotHandlers(slotId)}
    >
      {card ? (
        <DraggableCard card={card} source={{ slotId }} tone={tone} cancelled={cancelled} />
      ) : (
        <span className="slot-hint">{placeholder}</span>
      )}
    </div>
  );
}

/**
 * The dimensional-analysis table:
 *
 *    [ given ]  ×  [ num ]  ×  [ num ]  =  [ answer ] cm
 *                  ------      ------
 *                  [ den ]     [ den ]
 *
 * The answer is typed at the end of the line, where it would be written by
 * hand. Columns are added and removed with the buttons between the terms.
 *
 * `showStatus` gates the per-column colouring: correctness only lights up once
 * an answer has been submitted, so the table itself does not give the game away.
 */
export default function ConversionTable({
  table,
  analysis,
  problem,
  showCancellation,
  showStatus,
  answer,
  onAnswerChange,
  onAddColumn,
  onRemoveColumn,
}) {
  // Which slots hold a unit that has divided out? Walk the chain left to right.
  const cancelled = new Set();
  if (showCancellation) {
    let producer = table.start ? 'start' : null;
    table.columns.forEach((col, i) => {
      if (analysis.columns[i]?.cancel === 'yes') {
        cancelled.add(`col:${col.uid}:den`);
        if (producer) cancelled.add(producer);
        producer = `col:${col.uid}:num`;
      } else {
        producer = null;
      }
    });
  }

  const statusClass = (i) => {
    if (!showStatus) return '';
    const c = analysis.columns[i];
    if (!c) return '';
    if (['not-equivalent', 'same-side', 'not-a-factor'].includes(c.pairing.status)) return 'bad';
    if (c.cancel === 'no') return 'warn';
    if (c.redundant) return 'redundant'; // correct, but it undoes its neighbour
    if (c.pairing.status === 'ok' && c.cancel === 'yes') return 'good';
    return '';
  };

  return (
    <div className="table-scroll">
      <div className="conv-table">
        <div className="term term-start">
          <span className="term-label">given</span>
          <Slot
            slotId="start"
            card={table.start}
            placeholder="drop the given value"
            label="Given value"
            tone="value"
            cancelled={cancelled.has('start')}
            big
          />
        </div>

        {table.columns.map((col, i) => (
          <div className="column-group" key={col.uid}>
            <span className="times" aria-label="multiplied by">×</span>
            <div className={`term term-fraction ${statusClass(i)}`}>
              <span className="term-label">
                conversion {i + 1}
                {table.columns.length > 1 && (
                  <button
                    type="button"
                    className="chip-btn remove"
                    onClick={() => onRemoveColumn(col.uid)}
                    aria-label={`Remove conversion ${i + 1}`}
                  >
                    ✕
                  </button>
                )}
              </span>
              <Slot
                slotId={`col:${col.uid}:num`}
                card={col.num}
                placeholder="numerator"
                label={`Conversion ${i + 1} numerator`}
                cancelled={cancelled.has(`col:${col.uid}:num`)}
              />
              <div className="fraction-bar" />
              <Slot
                slotId={`col:${col.uid}:den`}
                card={col.den}
                placeholder="denominator"
                label={`Conversion ${i + 1} denominator`}
                cancelled={cancelled.has(`col:${col.uid}:den`)}
              />
            </div>
          </div>
        ))}

        <button
          type="button"
          className="add-col"
          onClick={onAddColumn}
          title="Add a conversion"
          aria-label="Add a conversion"
        >
          <span aria-hidden="true">+</span>
        </button>

        <div className="term term-result">
          <span className="term-label">your answer</span>
          <div className="answer-entry">
            <span className="equals" aria-hidden="true">=</span>
            <div className="answer-input">
              <input
                id="answer"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="answer"
                aria-label={`Your answer in ${unitLabel(problem.target)}`}
                value={answer}
                onChange={(e) => onAnswerChange(e.target.value)}
              />
              <span className="answer-unit">{unitLabel(problem.target)}</span>
            </div>
            <button type="submit" className="btn primary check-btn">
              Check
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
