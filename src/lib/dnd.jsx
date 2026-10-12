import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

/**
 * Pointer-event drag and drop.
 *
 * Built on pointer events rather than the HTML5 drag API so the same code path
 * works for mouse, trackpad, pen and touch (HTML5 drag is a no-op on iOS).
 *
 * Every draggable also supports tap-to-select, then tap-a-slot to place, which
 * is the fallback for touch users who find dragging fiddly.
 */

const DragContext = createContext(null);
export const useDrag = () => useContext(DragContext);

const DRAG_THRESHOLD = 6; // px of movement before a press counts as a drag

export function DragProvider({ children, onDrop, onClear, renderCard }) {
  const [dragging, setDragging] = useState(null); // { card, source }
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState(null); // { card, source }
  const [hoverSlot, setHoverSlot] = useState(null);

  // Latest values the window listeners need, without re-subscribing on move.
  const live = useRef({ dragging: null, selected: null, pointerAt: 0, onDrop, onClear });
  live.current.onDrop = onDrop;
  live.current.onClear = onClear;

  // Selection lives in a ref as well as in state: a second tap can land before
  // React has re-rendered, and the handler must still see the current pick.
  const select = useCallback((next) => {
    live.current.selected = next;
    setSelected(next);
  }, []);

  const slotAt = (x, y) =>
    document.elementFromPoint(x, y)?.closest?.('[data-slot-id]')?.getAttribute('data-slot-id') ??
    null;

  // Active-drag listeners: subscribed once when a drag begins.
  useEffect(() => {
    if (!dragging) return undefined;

    const move = (e) => {
      e.preventDefault();
      setPos({ x: e.clientX, y: e.clientY });
      setHoverSlot(slotAt(e.clientX, e.clientY));
    };
    const up = (e) => {
      const g = live.current.dragging;
      const target = slotAt(e.clientX, e.clientY);
      if (g) {
        if (target) live.current.onDrop?.(target, g.card, g.source);
        else if (g.source?.slotId) live.current.onClear?.(g.source.slotId);
      }
      finish();
    };
    const finish = () => {
      live.current.dragging = null;
      setDragging(null);
      setHoverSlot(null);
    };

    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', finish);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', finish);
    };
  }, [dragging]);

  /**
   * A card was tapped (or activated from the keyboard). From a slot that means
   * lift it out; from the bank it toggles the selection.
   */
  const activate = useCallback(
    (card, source) => {
      if (source?.slotId) {
        live.current.onClear?.(source.slotId);
        select(null);
      } else {
        const cur = live.current.selected;
        select(cur && cur.card.id === card.id ? null : { card, source });
      }
    },
    [select]
  );

  /**
   * Props for anything draggable. `source` is `{ slotId }` when the card is
   * being lifted out of the table, or omitted when it comes from the bank.
   */
  const dragHandlers = useCallback((card, source) => ({
    // Enter/Space on the button. A tap also produces a click, and browsers do
    // not agree on its `detail`, so the pointer path stamps the clock and this
    // handler stands down for anything that follows it closely.
    onClick: () => {
      if (Date.now() - live.current.pointerAt < 500) return;
      activate(card, source);
    },
    onPointerDown: (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      const startX = e.clientX;
      const startY = e.clientY;
      let started = false;

      const watch = (ev) => {
        if (started) return;
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) <= DRAG_THRESHOLD) return;
        started = true;
        live.current.dragging = { card, source };
        setPos({ x: ev.clientX, y: ev.clientY });
        setDragging({ card, source });
        select(null);
        live.current.pointerAt = Date.now();
        detach();
      };

      const release = () => {
        detach();
        live.current.pointerAt = Date.now();
        if (started) return;
        // A tap. From a slot: lift the card out. From the bank: toggle select.
        activate(card, source);
      };

      const detach = () => {
        window.removeEventListener('pointermove', watch);
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', detach);
      };

      window.addEventListener('pointermove', watch, { passive: true });
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', detach);
    },
  }), [activate, select]);

  /** Drop the current selection into a slot. */
  const place = useCallback(
    (slotId) => {
      const sel = live.current.selected;
      if (!sel) return;
      live.current.onDrop?.(slotId, sel.card, sel.source);
      select(null);
    },
    [select]
  );

  /** Props for anything that accepts a drop. */
  const slotHandlers = useCallback(
    (slotId) => ({
      'data-slot-id': slotId,
      role: 'button',
      tabIndex: 0,
      onClick: () => place(slotId),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          place(slotId);
        }
      },
    }),
    [place]
  );

  const value = useMemo(
    () => ({
      dragging,
      selected,
      hoverSlot,
      dragHandlers,
      slotHandlers,
      clearSelection: () => select(null),
      isSelected: (card) => selected?.card.id === card.id,
    }),
    [dragging, selected, hoverSlot, dragHandlers, slotHandlers]
  );

  return (
    <DragContext.Provider value={value}>
      {children}
      {dragging &&
        createPortal(
          <div className="drag-ghost" style={{ left: pos.x, top: pos.y }} aria-hidden="true">
            {renderCard?.(dragging.card)}
          </div>,
          document.body
        )}
    </DragContext.Provider>
  );
}
