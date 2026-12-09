import { useCallback, useMemo, useRef, useState } from 'react';
import { analyzeTable, UNIT_DOMAIN } from './engine.js';

let uidCounter = 0;
const newColumn = () => ({ uid: `c${++uidCounter}`, num: null, den: null });
export const emptyTable = () => ({ start: null, columns: [newColumn()] });

/**
 * The halves of conversion factors a table holds, by card id. Each half is
 * used once per table: the two halves of a factor belong together, so a
 * column is built from one factor's pair rather than look-alike halves of two.
 */
export function usedCardIds(table) {
  const ids = new Set();
  for (const c of table.columns) {
    if (c.num?.kind === 'factor') ids.add(c.num.id);
    if (c.den?.kind === 'factor') ids.add(c.den.id);
  }
  return ids;
}

/** Cards used up in every one of `chains` -- greyed out in the bank. */
export function usedEverywhere(chains) {
  const [first, ...rest] = chains.map((c) => c.used);
  return new Set([...first].filter((id) => rest.every((s) => s.has(id))));
}

/** Immutably write a card (or null) into `start`, `col:<uid>:num`, `...:den`. */
function writeSlot(table, slotId, card) {
  if (slotId === 'start') return { ...table, start: card };
  const [, uid, side] = slotId.split(':');
  return {
    ...table,
    columns: table.columns.map((c) => (c.uid === uid ? { ...c, [side]: card } : c)),
  };
}

/**
 * One conversion chain: the table, its analysis, and the handlers that edit it.
 *
 * A limiting-reactant question runs two of these side by side, which is the
 * reason this is a hook rather than state inside a mode component.
 *
 * `prefix` namespaces the slot ids so two chains on one page never collide.
 */
export function useChain({ targetUnit, domain = UNIT_DOMAIN, prefix = '', onNudge, onEdit }) {
  const [table, setTable] = useState(emptyTable);
  const tableRef = useRef(table);
  tableRef.current = table;
  const used = useMemo(() => usedCardIds(table), [table]);

  const scoped = useCallback((slotId) => `${prefix}${slotId}`, [prefix]);
  const owns = useCallback(
    (slotId) => (prefix ? String(slotId).startsWith(prefix) : !String(slotId).includes('/')),
    [prefix]
  );
  const strip = useCallback(
    (slotId) => (prefix ? String(slotId).slice(prefix.length) : slotId),
    [prefix]
  );

  const reset = useCallback(() => setTable(emptyTable()), []);

  const clearSlot = useCallback(
    (slotId) => {
      if (!owns(slotId)) return;
      setTable((t) => writeSlot(t, strip(slotId), null));
    },
    [owns, strip]
  );

  const handleDrop = useCallback(
    (slotId, card, source) => {
      if (!owns(slotId)) return;
      if (source?.slotId === slotId) return;

      const local = strip(slotId);
      if (local === 'start' && card.kind !== 'value') {
        onNudge?.(
          'The first slot holds the amount the question gives you. Conversion factors belong in the fractions to its right.'
        );
        return;
      }
      if (local !== 'start' && card.kind !== 'factor') {
        onNudge?.(
          'Only the two sides of a conversion factor go in a fraction — the given amount starts the table.'
        );
        return;
      }

      // From the bank, a half already in this table cannot go in again.
      const fromBank = !(source?.slotId && owns(source.slotId));
      if (fromBank && card.kind === 'factor' && usedCardIds(tableRef.current).has(card.id)) {
        onNudge?.(
          'That half of the conversion factor is already in this table. Each half is used once — tap it in the table to take it back out.'
        );
        return;
      }

      setTable((t) => {
        let next = t;
        if (source?.slotId && owns(source.slotId)) next = writeSlot(next, strip(source.slotId), null);
        return writeSlot(next, local, card);
      });
      onEdit?.();
    },
    [owns, strip, onNudge, onEdit]
  );

  const addColumn = useCallback(() => {
    setTable((t) => ({ ...t, columns: [...t.columns, newColumn()] }));
  }, []);

  const removeColumn = useCallback((uid) => {
    setTable((t) => ({
      ...t,
      columns: t.columns.length > 1 ? t.columns.filter((c) => c.uid !== uid) : t.columns,
    }));
  }, []);

  const analysis = useMemo(
    () => analyzeTable(table, targetUnit, domain),
    [table, targetUnit, domain]
  );

  return { table, analysis, used, scoped, handleDrop, clearSlot, addColumn, removeColumn, reset };
}
