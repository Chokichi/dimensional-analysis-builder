import { UNITS, unitLabel, unitName } from '../data/units.js';
import { CONVERSION_FACTORS, FACTORS_BY_ID } from '../data/conversionFactors.js';

/* -------------------------------------------------------------------------- */
/*  numbers                                                                    */
/* -------------------------------------------------------------------------- */

/** Human-friendly number for card faces and feedback. */
export function formatNum(n, sig = 6) {
  if (!isFinite(n)) return '—';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e9 || abs < 1e-4) {
    return n.toExponential(3).replace(/e\+?(-?)(\d+)/, ' × 10^$1$2');
  }
  const rounded = Number(n.toPrecision(sig));
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 });
}

/**
 * Parse what a student typed. Accepts 1234, 1,234, .5, 3.2e4, "3.2 x 10^4",
 * "3.2 * 10^-4".
 */
export function parseStudentNumber(raw) {
  if (typeof raw !== 'string') return NaN;
  let s = raw.trim().toLowerCase().replace(/,/g, '').replace(/\s+/g, '');
  if (!s) return NaN;
  const sci = s.match(/^([+-]?[\d.]+)(?:[x*×]10\^?|e)([+-]?\d+)$/);
  if (sci) {
    const mant = Number(sci[1]);
    const exp = Number(sci[2]);
    return isFinite(mant) && isFinite(exp) ? mant * 10 ** exp : NaN;
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
  return Number(s);
}

/* -------------------------------------------------------------------------- */
/*  unit conversion                                                            */
/* -------------------------------------------------------------------------- */

export function convert(value, from, to) {
  const a = UNITS[from];
  const b = UNITS[to];
  if (!a || !b || a.quantity !== b.quantity) return NaN;
  return (value * a.toBase) / b.toBase;
}

/* -------------------------------------------------------------------------- */
/*  the graph of enabled factors                                               */
/* -------------------------------------------------------------------------- */

/** unit -> [{ to, factorId }] over the factors the instructor turned on. */
export function buildGraph(enabledIds) {
  const graph = {};
  const add = (from, to, factorId) => {
    (graph[from] ||= []).push({ to, factorId });
  };
  for (const id of enabledIds) {
    const f = FACTORS_BY_ID[id];
    if (!f) continue;
    add(f.left.unit, f.right.unit, id);
    add(f.right.unit, f.left.unit, id);
  }
  return graph;
}

/** Shortest chain of factors from one unit to another; null if unreachable. */
export function findPath(from, to, enabledIds) {
  if (from === to) return [];
  const graph = buildGraph(enabledIds);
  const seen = new Set([from]);
  const queue = [[from, []]];
  while (queue.length) {
    const [unit, path] = queue.shift();
    for (const edge of graph[unit] || []) {
      if (seen.has(edge.to)) continue;
      const next = [...path, edge.factorId];
      if (edge.to === to) return next;
      seen.add(edge.to);
      queue.push([edge.to, next]);
    }
  }
  return null;
}

/** Every unit reachable from `from`, with the number of steps it takes. */
export function reachableUnits(from, enabledIds) {
  const graph = buildGraph(enabledIds);
  const dist = { [from]: 0 };
  const queue = [from];
  while (queue.length) {
    const unit = queue.shift();
    for (const edge of graph[unit] || []) {
      if (dist[edge.to] === undefined) {
        dist[edge.to] = dist[unit] + 1;
        queue.push(edge.to);
      }
    }
  }
  delete dist[from];
  return dist;
}

/* -------------------------------------------------------------------------- */
/*  cards                                                                      */
/* -------------------------------------------------------------------------- */

export function factorCard(factorId, side) {
  const f = FACTORS_BY_ID[factorId];
  const s = f[side];
  return {
    kind: 'factor',
    id: `${factorId}:${side}`,
    factorId,
    side,
    value: s.value,
    unit: s.unit,
  };
}

export function valueCard(value, unit, tag = '') {
  return { kind: 'value', id: `val:${value}:${unit}${tag}`, value, unit };
}

/* -------------------------------------------------------------------------- */
/*  analysing the student's table                                              */
/* -------------------------------------------------------------------------- */

/**
 * The two modes differ only in where factors and units come from, so the table
 * analysis is written against this small interface and shared between them.
 *
 *   factor(id)   the factor a card belongs to, as { left, right, ... }
 *   label(unit)  how a unit prints
 *   quantity(u)  what a unit measures, for the "not the same thing" message
 *   describe(f)  the factor written out, e.g. "1000 m = 1 km"
 *   truth(p)     the correct answer to a problem, for grading
 */
export const UNIT_DOMAIN = {
  factor: (id) => FACTORS_BY_ID[id],
  label: unitLabel,
  quantity: (u) => UNITS[u]?.quantity,
  describe: (f) => describeFactor(f),
  truth: (p) => convert(p.start.value, p.start.unit, p.target),
  sig: 6,
  // How a right answer is announced. Unit conversion really is an equality;
  // stoichiometry is not, so the domain gets to word its own.
  correctLine: (p, truth, d) =>
    `${formatNum(p.start.value, d.sig)} ${d.label(p.start.unit)} = ${formatNum(
      truth,
      d.sig
    )} ${d.label(p.target)}.`,
};

const label = (c, domain) => `${formatNum(c.value)} ${domain.label(c.unit)}`;

/**
 * Inspect one conversion column on its own: are these two cards the two halves
 * of a single conversion factor?
 *
 * Returns { status, message } where status is
 *   'ok' | 'empty' | 'partial' | 'not-equivalent' | 'same-side' | 'not-a-factor'
 */
export function checkColumnPairing(column, domain = UNIT_DOMAIN) {
  const { num, den } = column;
  if (!num && !den) return { status: 'empty' };
  if (!num || !den) return { status: 'partial' };

  if (num.kind !== 'factor' || den.kind !== 'factor') {
    return {
      status: 'not-a-factor',
      message:
        'A conversion fraction has to be built from the two sides of a conversion factor, not from the starting value.',
    };
  }

  if (num.factorId === den.factorId) {
    if (num.side === den.side) {
      return {
        status: 'same-side',
        message: `Both slots hold the same side of the same factor, so ${label(
          num,
          domain
        )} / ${label(den, domain)} just cancels to 1 and nothing converts. Use the two different sides.`,
      };
    }
    return { status: 'ok', factorId: num.factorId, numSide: num.side };
  }

  const fa = domain.factor(num.factorId);
  const fb = domain.factor(den.factorId);

  // Two cards can carry the very same amount: "1 L NaOH" is a side of both
  // 1000 mL NaOH = 1 L NaOH and 0.250 mol NaOH = 1 L NaOH. If the bottom card
  // is exactly the other side of the top card's factor (or the other way
  // round), the column *is* that factor, whichever card it was dragged from.
  const other = (side) => (side === 'left' ? 'right' : 'left');
  const same = (card, s) =>
    s && card.unit === s.unit && Math.abs(card.value - s.value) <= 1e-9 * Math.abs(s.value);
  if (fa && same(den, fa[other(num.side)])) {
    return { status: 'ok', factorId: num.factorId, numSide: num.side };
  }
  if (fb && same(num, fb[other(den.side)])) {
    return { status: 'ok', factorId: den.factorId, numSide: other(den.side) };
  }
  const numQ = domain.quantity(num.unit);
  const denQ = domain.quantity(den.unit);

  let message;
  if (numQ !== denQ) {
    message =
      `${label(num, domain)} and ${label(den, domain)} don't measure the same thing ` +
      `(${numQ} vs ${denQ}), so this fraction isn't equal to 1. ` +
      `Both slots in one column must come from the same conversion factor.`;
  } else {
    message =
      `${label(num, domain)} and ${label(den, domain)} come from two different conversion factors ` +
      `(${domain.describe(fa)} and ${domain.describe(fb)}), and they are not equal amounts. ` +
      `A conversion fraction only works when the top and bottom are the two sides of one factor.`;
  }
  return { status: 'not-equivalent', message };
}

export function describeFactor(f) {
  return `${formatNum(f.left.value)} ${unitLabel(f.left.unit)} = ${formatNum(
    f.right.value
  )} ${unitLabel(f.right.unit)}`;
}

/**
 * Walk the whole table left to right: do units cancel, and what does it come
 * out to?
 *
 * Returns {
 *   complete, value, finalUnit,
 *   columns: [{ pairing, cancel }],   // per-column diagnostics
 *   issues: [{ level, columnIndex, message }]
 * }
 */
export function analyzeTable(table, targetUnit, domain = UNIT_DOMAIN) {
  const issues = [];
  const columns = [];

  if (!table.start) {
    issues.push({
      level: 'info',
      columnIndex: -1,
      message: 'Start by dragging the given value into the first slot.',
    });
  }

  let running = table.start ? table.start.unit : null;
  let value = table.start ? table.start.value : NaN;
  let complete = Boolean(table.start);

  table.columns.forEach((col, i) => {
    const pairing = checkColumnPairing(col, domain);
    let cancel = 'unknown';

    if (pairing.status === 'empty') {
      complete = false;
      columns.push({ pairing, cancel: 'empty' });
      return;
    }
    if (pairing.status === 'partial') {
      complete = false;
      issues.push({
        level: 'info',
        columnIndex: i,
        message: `Column ${i + 1} is only half filled.`,
      });
      columns.push({ pairing, cancel: 'unknown' });
      return;
    }
    if (pairing.status !== 'ok') {
      complete = false;
      issues.push({ level: 'error', columnIndex: i, message: pairing.message });
      columns.push({ pairing, cancel: 'unknown' });
      return;
    }

    // Pairing is fine -- now does the bottom unit cancel what came before?
    if (running && col.den.unit !== running) {
      cancel = 'no';
      complete = false;
      issues.push({
        level: 'error',
        columnIndex: i,
        message:
          `Nothing cancels in column ${i + 1}: you are carrying ${domain.label(
            running
          )} into it, but the denominator is ${domain.label(col.den.unit)}. ` +
          `Flip this factor so ${domain.label(running)} sits on the bottom.`,
      });
    } else if (running) {
      cancel = 'yes';
      running = col.num.unit;
      value = (value * col.num.value) / col.den.value;
    }
    columns.push({ pairing, cancel });
  });

  // A factor used once each way anywhere in the chain cancels itself out: the
  // route leaves a unit and later comes back to it, and the two columns
  // multiply to 1. Distance does not matter -- a longer route through
  // different factors is fine, a return trip through the same one is not.
  // Compared by the factor each column stands for, not the cards in it.
  const usable = [];
  table.columns.forEach((col, i) => {
    const p = columns[i]?.pairing;
    if (p?.status === 'ok') usable.push({ i, col, factorId: p.factorId, numSide: p.numSide });
  });

  for (let a = 0; a < usable.length; a++) {
    for (let b = a + 1; b < usable.length; b++) {
      const first = usable[a];
      const later = usable[b];
      if (first.factorId !== later.factorId) continue;
      if (first.numSide === later.numSide) continue; // same way round

      columns[first.i].redundant = true;
      columns[later.i].redundant = true;

      const from = domain.label(first.col.den.unit);
      const to = domain.label(first.col.num.unit);
      const adjacent = later.i === first.i + 1;
      issues.push({
        level: 'redundant',
        columnIndex: later.i,
        message:
          `Conversions ${first.i + 1} and ${later.i + 1} both use ${domain.describe(
            domain.factor(first.factorId)
          )}, once each way: ${first.i + 1} converts ${from} → ${to} and ${
            later.i + 1
          } converts ${to} → ${from}, so they undo each other` +
          (adjacent
            ? ` and you are straight back to ${from}.`
            : ` and the work in between is spent returning to ${from}.`) +
          ` Take both out, or replace one with the conversion you actually need.`,
      });
    }
  }

  const finalUnit = running;
  if (complete && targetUnit && finalUnit !== targetUnit) {
    issues.push({
      level: 'error',
      columnIndex: -1,
      message: `Your units cancel down to ${domain.label(
        finalUnit
      )}, but the question asks for ${domain.label(targetUnit)}. Add another conversion.`,
    });
    complete = false;
  }

  return { complete, value: complete ? value : NaN, finalUnit, columns, issues };
}

/* -------------------------------------------------------------------------- */
/*  grading the typed answer                                                   */
/* -------------------------------------------------------------------------- */

const REL_TOL = 0.01; // 1% -- roomy enough for rounded factors and sig figs

function closeTo(a, b, tol = REL_TOL) {
  if (!isFinite(a) || !isFinite(b) || b === 0) return false;
  return Math.abs(a - b) / Math.abs(b) <= tol;
}

/**
 * Grade a typed answer against the true conversion, using the student's own
 * table to explain *why* a wrong answer is wrong.
 */
export function checkAnswer({ raw, problem, table, domain = UNIT_DOMAIN }) {
  const typed = parseStudentNumber(raw);
  if (!isFinite(typed)) {
    return {
      status: 'invalid',
      title: 'That is not a number I can read',
      message: 'Enter a plain number like 4500, 0.25, or 4.5e3.',
    };
  }

  const truth = domain.truth(problem);
  const sig = domain.sig ?? 6;
  const analysis = analyzeTable(table, problem.target, domain);

  const redundancies = analysis.issues
    .filter((i) => i.level === 'redundant')
    .map((i) => i.message);

  if (closeTo(typed, truth)) {
    const setupOk = analysis.complete;
    return {
      status: 'correct',
      title: 'Correct!',
      message: !setupOk
        ? `${formatNum(truth, sig)} ${domain.label(
            problem.target
          )} is the right number — but your conversion table above is not finished, so make sure you can show the work.`
        : redundancies.length
          ? `${domain.correctLine(problem, truth, domain)} Your units cancel — but the table takes a detour it does not need.`
          : `${domain.correctLine(problem, truth, domain)} Your set-up cancels cleanly too.`,
      hints: redundancies.slice(0, 3),
      truth,
    };
  }

  const hints = [];

  // Does the answer match the table they actually built?
  if (isFinite(analysis.value) && closeTo(typed, analysis.value, 0.005)) {
    hints.push(
      'Your arithmetic matches the table you built, so the multiplying and dividing is fine — the set-up is what needs fixing.'
    );
  }

  // Off by a power of ten?
  const ratio = typed / truth;
  const log = Math.log10(Math.abs(ratio));
  if (isFinite(log) && Math.abs(log - Math.round(log)) < 0.02 && Math.round(log) !== 0) {
    const n = Math.round(log);
    hints.push(
      `You are off by a factor of ${n > 0 ? '' : '1/'}10^${Math.abs(n)} — check the decimal point and how many times you multiplied or divided by 1000.`
    );
  }

  // Upside-down factor somewhere? A flipped column shows up as the answer
  // being off by exactly that factor squared.
  if (isFinite(ratio)) {
    for (const col of table.columns) {
      if (!col.num || !col.den || col.num.kind !== 'factor') continue;
      const f = col.num.value / col.den.value;
      if (f !== 0 && (closeTo(ratio, f * f, 0.02) || closeTo(ratio, 1 / (f * f), 0.02))) {
        hints.push(
          'One of your conversion factors looks upside down — swap the numerator and denominator in that column.'
        );
        break;
      }
    }
  }

  // The table is right but the number typed is not, so the slip is in the
  // calculator. Only said when nothing sharper explains it -- if the answer is
  // a clean power of ten out, that hint already names the slip and this one
  // would just be noise. The right number is deliberately not given.
  const tableRight = analysis.complete && closeTo(analysis.value, truth);
  const typedMatchesTable = isFinite(analysis.value) && closeTo(typed, analysis.value, 0.005);
  if (tableRight && !typedMatchesTable && !hints.length) {
    hints.push(
      'Your table is set up correctly — the slip is in the arithmetic. Multiply everything on top, divide by everything underneath, and check again.'
    );
  }

  for (const issue of analysis.issues) {
    if (issue.level === 'error') hints.push(issue.message);
  }
  hints.push(...redundancies);

  return {
    status: 'incorrect',
    title: 'Not quite',
    message: `You entered ${formatNum(typed, sig)} ${domain.label(problem.target)}.`,
    hints: [...new Set(hints)].slice(0, 3),
  };
}

/* -------------------------------------------------------------------------- */
/*  building the card bank for a problem                                       */
/* -------------------------------------------------------------------------- */

/**
 * Starting-value cards: the real one plus plausible distractors (right number
 * with the wrong unit, wrong number with the right unit, the target unit).
 */
export function buildValueBank(problem, enabledIds) {
  const { value, unit } = problem.start;
  const cards = [valueCard(value, unit)];
  const used = new Set([`${value}|${unit}`]);
  const push = (v, u, tag) => {
    const key = `${v}|${u}`;
    if (used.has(key) || !UNITS[u]) return;
    used.add(key);
    cards.push(valueCard(v, u, tag));
  };

  // Same number, neighbouring units (the classic "grabbed the wrong unit" slip).
  const neighbours = Object.keys(reachableUnits(unit, enabledIds)).slice(0, 3);
  neighbours.forEach((u, i) => push(value, u, `-n${i}`));

  // Right unit, but the number already (incorrectly) converted or shifted.
  push(Number((value * 10).toPrecision(6)), unit, '-x10');
  push(Number((value / 10).toPrecision(6)), unit, '-d10');

  return shuffleStable(cards, problem.id);
}

/** Plain Fisher-Yates, for drawing problems in a random order. */
export function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Deterministic shuffle so the bank does not reorder on every render. */
export function shuffleStable(arr, seedStr = '') {
  let seed = 0;
  for (let i = 0; i < String(seedStr).length; i++) {
    seed = (seed * 31 + String(seedStr).charCodeAt(i)) >>> 0;
  }
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Factors offered for a problem: enabled, and relevant to its quantity. */
export function factorsForProblem(problem, enabledIds) {
  const q = UNITS[problem.start.unit]?.quantity;
  return CONVERSION_FACTORS.filter(
    (f) => enabledIds.includes(f.id) && f.quantity === q
  );
}

export { unitLabel, unitName };
