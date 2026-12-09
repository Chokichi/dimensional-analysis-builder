import { useEffect, useState } from 'react';
import { MAP_ROUTES } from '../data/plan.js';

/**
 * The stoichiometry map, drawn the way it goes on the board:
 *
 *   L of A(g)  ─┐                         ┌─  L of B(g)
 *   g of A     ─┼─ mol A ── mol B ────────┼─  g of B
 *   L of A(aq) ─┘                         └─  L of B(aq)
 *
 * The student builds it: clicks the box their given amount starts in and the
 * box the answer ends in, and A and B are replaced by real formulas as they are
 * named. Edges light up as the conversion factor for each is built.
 *
 * On a narrow screen the same map is drawn top to bottom, so the boxes keep a
 * readable size instead of shrinking with the width.
 */

const WIDE = {
  view: '0 0 1000 330',
  node: { w: 180, h: 60 },
  mol: { w: 160, h: 60 },
  left: { gas: [0, 10], g: [0, 135], aq: [0, 260] },
  right: { gas: [820, 10], g: [820, 135], aq: [820, 260] },
  molA: [290, 135],
  molB: [550, 135],
  twoLine: false,
};

const NARROW = {
  // a little margin either side, so the outer edge labels are not clipped
  view: '-12 0 384 560',
  node: { w: 112, h: 58 },
  mol: { w: 150, h: 58 },
  left: { gas: [0, 0], g: [124, 0], aq: [248, 0] },
  right: { gas: [0, 502], g: [124, 502], aq: [248, 502] },
  molA: [105, 150],
  molB: [105, 352],
  twoLine: true,
};

function useNarrow(query = '(max-width: 640px)') {
  const get = () => typeof window !== 'undefined' && window.matchMedia?.(query).matches;
  const [narrow, setNarrow] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return narrow;
}

/** Centre of a box's edge facing `toward`. */
function port([x, y], { w, h }, side) {
  return {
    left: [x, y + h / 2],
    right: [x + w, y + h / 2],
    top: [x + w / 2, y],
    bottom: [x + w / 2, y + h],
  }[side];
}

/**
 * A corner of a box, pulled in a little so an arrowhead lands on the rounded
 * outline rather than in the empty square corner. The diagonal routes meet the
 * mol box at its corners, as on the board, so the three arrows arrive at three
 * different points and each still reads as an arrow.
 */
function corner([x, y], { w, h }, which, inset = 4) {
  const cx = which.includes('l') ? x + inset : x + w - inset;
  const cy = which.includes('t') ? y + inset : y + h - inset;
  return [cx, cy];
}

/** Where a route meets its mol box: the middle for grams, a corner for the others. */
const MEET = {
  wide: {
    start: { gas: 'tl', g: 'left', aq: 'bl' },
    end: { gas: 'tr', g: 'right', aq: 'br' },
  },
  narrow: {
    start: { gas: 'tl', g: 'top', aq: 'tr' },
    end: { gas: 'bl', g: 'bottom', aq: 'br' },
  },
};

function meet(at, size, where) {
  return where.length === 2 ? corner(at, size, where) : port(at, size, where);
}

function Box({ at, size, lines, state, onPick, label }) {
  const [x, y] = at;
  const { w, h } = size;
  const clickable = Boolean(onPick);
  const lineGap = 18;
  return (
    <g
      className={`map-node ${state}`}
      {...(clickable
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': label,
            onClick: onPick,
            onKeyDown: (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick();
              }
            },
          }
        : { 'aria-label': label })}
    >
      <rect x={x} y={y} width={w} height={h} rx="12" />
      <text x={x + w / 2} y={y + h / 2 - ((lines.length - 1) * lineGap) / 2} dominantBaseline="central" textAnchor="middle">
        {lines.map((t, i) => (
          <tspan key={i} x={x + w / 2} dy={i === 0 ? 0 : lineGap}>
            {t}
          </tspan>
        ))}
      </text>
    </g>
  );
}

function Edge({ from, to, label, state, labelAt = 0.5, anchor = 'middle', dx = 0, dy = -10 }) {
  const lx = from[0] + (to[0] - from[0]) * labelAt + dx;
  const ly = from[1] + (to[1] - from[1]) * labelAt + dy;
  return (
    <g className={`map-edge ${state}`}>
      <line x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} markerEnd={`url(#map-arrow${state === 'now' ? '-now' : state === 'built' ? '-built' : ''})`} />
      <text x={lx} y={ly} textAnchor={anchor}>
        {label}
        {state === 'built' && <tspan className="map-tick"> ✓</tspan>}
      </text>
    </g>
  );
}

/**
 * Props
 *   A, B          formula labels once named, else null (drawn as "A", "B")
 *   start, end    chosen route ids ('g' | 'aq' | 'gas'; end may also be 'mol') or null
 *   pick          'start' | 'end' | null -- which side is waiting for a click
 *   onPick        (side, routeId) => void
 *   wrong         { side, id } of a rejected click, shown briefly
 *   built         { start, ratio, end } -- which factors exist yet
 *   ratioOn       the mole-ratio edge is part of the route (it is stoichiometry)
 *   focus         the planner step being answered; the part of the map that
 *                 step fills in is drawn in the "now" highlight
 */

/**
 * Which part of the map each step fills in. Boxes are 'start:*' / 'end:*'
 * (every box on that side), 'start' / 'end' (the chosen one), 'molA', 'molB';
 * edges are 'start' / 'end' (the chosen route's arrow) and 'ratio'.
 */
const FOCUS = {
  start: { boxes: ['start:*'] },
  A: { boxes: ['start', 'molA'] },
  mmA: { edges: ['start'] },
  volA: { boxes: ['start'] }, // mL into the liters the box is drawn in
  MA: { edges: ['start'] },
  B: { boxes: ['molB'] },
  isStoich: { edges: ['ratio'], boxes: ['molB'] },
  end: { boxes: ['end:*'] },
  ratio: { edges: ['ratio'] },
  mmB: { edges: ['end'] },
  MB: { edges: ['end'] },
  volB: { boxes: ['end'] }, // out of the box's liters into the mL asked for
  // the gas law's pieces are all the PV = nRT arrow
  ...Object.fromEntries(['methodA', 'RA', 'PA', 'VA', 'TA', 'stpA'].map((id) => [id, { edges: ['start'] }])),
  ...Object.fromEntries(['methodB', 'RB', 'PB', 'TB', 'stpB'].map((id) => [id, { edges: ['end'] }])),
};

export default function StoichMap({ A, B, start, end, pick, onPick, wrong, built = {}, ratioOn, focus }) {
  const narrow = useNarrow();
  const L = narrow ? NARROW : WIDE;
  const a = A ?? 'A';
  const b = B ?? 'B';

  const f = FOCUS[focus] ?? {};
  const nowBox = (key) => (f.boxes ?? []).includes(key);
  const nowEdge = (key) => (f.edges ?? []).includes(key);

  const nodeState = (side, id) => {
    const chosen = side === 'start' ? start : end;
    if (wrong && wrong.side === side && wrong.id === id) return 'wrong';
    if (chosen === id) return nowBox(side) ? 'chosen now' : 'chosen';
    if (pick === side) return nowBox(`${side}:*`) ? 'pickable now' : 'pickable';
    if (chosen) return 'muted';
    return '';
  };

  const lines = (route, s) => {
    const text = route.label(s);
    if (!L.twoLine) return [text];
    const [dim, ...rest] = text.split(' of ');
    return [`${dim} of`, rest.join(' of ')];
  };

  const molAt = { A: L.molA, B: L.molB };

  // where each side's edges meet the mol boxes
  const sideEdge = (side, route) => {
    const at = (side === 'start' ? L.left : L.right)[route.id];
    const mol = side === 'start' ? molAt.A : molAt.B;
    const molP = meet(mol, L.mol, MEET[narrow ? 'narrow' : 'wide'][side][route.id]);
    const facing = narrow
      ? side === 'start' ? 'bottom' : 'top'
      : side === 'start' ? 'right' : 'left';
    const nodeP = port(at, L.node, facing);
    return side === 'start' ? [nodeP, molP] : [molP, nodeP];
  };

  const edgeState = (side, id) => {
    const chosen = side === 'start' ? start : end;
    if (chosen !== id) return chosen ? 'muted' : '';
    if (nowEdge(side)) return 'now';
    return built[side] ? 'built' : 'chosen';
  };

  // label placement, so diagonal labels sit clear of their lines
  const labelProps = (side, id) => {
    if (narrow) {
      // All three sit near the outer boxes, where the lines are furthest
      // apart; the straight one drops a line lower so they never touch.
      const outer = side === 'start' ? 0.3 : 0.7;
      if (id === 'g') return { labelAt: outer, anchor: 'start', dx: 8, dy: side === 'start' ? 22 : -14 };
      return id === 'gas'
        ? { labelAt: outer, anchor: 'end', dx: -6, dy: 4 }
        : { labelAt: outer, anchor: 'start', dx: 6, dy: 4 };
    }
    if (id === 'g') return { labelAt: 0.5, anchor: 'middle', dy: -10 };
    // Diagonals: sit the label on the outer side of the line, clear of it --
    // above a line that climbs away from the mol box, below one that drops.
    const outward = side === 'start' ? 'start' : 'end';
    const dx = side === 'start' ? 10 : -10;
    return { labelAt: 0.5, anchor: outward, dx, dy: id === 'gas' ? -8 : 20 };
  };

  const ratioFrom = narrow ? port(L.molA, L.mol, 'bottom') : port(L.molA, L.mol, 'right');
  const ratioTo = narrow ? port(L.molB, L.mol, 'top') : port(L.molB, L.mol, 'left');

  return (
    <figure className="stoich-map">
      <svg viewBox={L.view} role="group" aria-label="Stoichiometry map">
        <defs>
          {/* one marker per colour: a marker cannot inherit its line's stroke */}
          {['', '-now', '-built'].map((v) => (
            <marker key={v} id={`map-arrow${v}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" className={`map-arrowhead${v}`} />
            </marker>
          ))}
        </defs>

        {['start', 'end'].map((side) =>
          MAP_ROUTES.map((route) => {
            const [from, to] = sideEdge(side, route);
            return (
              <Edge
                key={`${side}-${route.id}`}
                from={from}
                to={to}
                label={route.edge}
                state={edgeState(side, route.id)}
                {...labelProps(side, route.id)}
              />
            );
          })
        )}
        <Edge
          from={ratioFrom}
          to={ratioTo}
          label="Mole ratio"
          state={nowEdge('ratio') ? 'now' : ratioOn ? (built.ratio ? 'built' : 'chosen') : ''}
          {...(narrow ? { anchor: 'start', dx: 10, dy: 4 } : {})}
        />

        {MAP_ROUTES.map((route) => (
          <Box
            key={`l-${route.id}`}
            at={L.left[route.id]}
            size={L.node}
            lines={lines(route, a)}
            label={route.label(a)}
            state={nodeState('start', route.id)}
            onPick={pick === 'start' ? () => onPick('start', route.id) : null}
          />
        ))}
        <Box at={L.molA} size={L.mol} lines={[`mol of ${a}`]} label={`mol of ${a}`} state={[start ? 'chosen' : '', nowBox('molA') ? 'now' : ''].join(' ')} />
        {/* mol of B is an end too: a molarity question's table stops there */}
        <Box
          at={L.molB}
          size={L.mol}
          lines={[`mol of ${b}`]}
          label={`mol of ${b}`}
          state={
            wrong && wrong.side === 'end' && wrong.id === 'mol'
              ? 'wrong'
              : pick === 'end'
                ? nowBox('end:*') ? 'pickable now' : 'pickable'
                : [ratioOn || end === 'mol' ? 'chosen' : '', nowBox('molB') || (end === 'mol' && nowBox('end')) ? 'now' : ''].join(' ')
          }
          onPick={pick === 'end' ? () => onPick('end', 'mol') : null}
        />
        {MAP_ROUTES.map((route) => (
          <Box
            key={`r-${route.id}`}
            at={L.right[route.id]}
            size={L.node}
            lines={lines(route, b)}
            label={route.label(b)}
            state={nodeState('end', route.id)}
            onPick={pick === 'end' ? () => onPick('end', route.id) : null}
          />
        ))}
      </svg>
    </figure>
  );
}
