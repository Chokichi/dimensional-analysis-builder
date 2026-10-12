# Dimensional Analysis Builder

A drag-and-drop scaffold for teaching unit conversion by dimensional analysis
(the "factor-label" method). Students assemble the conversion table themselves;
the app never does the arithmetic for them, but it checks the answer they type
and tells them what is wrong with their set-up.

```bash
npm install
npm run dev
```

## What a student sees

1. **A problem** — e.g. *A track is 1.5 miles around. Convert that distance to
   centimeters.*
2. **A conversion table** — a slot for the given value, then `×` and a
   horizontal fraction bar with a numerator and denominator slot. Extra
   conversion columns are added and removed with the buttons at the right end.
3. **A card bank** — candidate starting values (the real one plus distractors)
   and the conversion factors the instructor enabled, each written as
   `1000 m = 1 km` with **each side independently draggable**.
4. **An answer box** — checked when submitted. The number is never computed
   on screen.

Cards can be dragged, or tapped and then dropped by tapping a slot; slots are
also reachable with Tab and Enter. Tapping a card that is already in the table
takes it back out.

## Feedback

Structural feedback appears live as the table is built:

| Situation | What the student is told |
| --- | --- |
| `1 m` over `1000 g` | *…don't measure the same thing (length vs mass), so this fraction isn't equal to 1.* |
| `1000 m` over `1 cm` | *…come from two different conversion factors (1,000 m = 1 km and 10 mm = 1 cm), and they are not equal amounts.* |
| Same side twice | *…just cancels to 1 and nothing converts. Use the two different sides.* |
| Denominator does not cancel | *You are carrying km into it, but the denominator is m. Flip this factor.* |
| Units cancel to the wrong thing | *Your units cancel down to g, but the question asks for kg.* |
| The same factor used once each way | *Conversions 1 and 4 both use 1,000 m = 1 km, once each way: 1 converts km → m and 4 converts m → km, so they undo each other.* |

Answer feedback adds diagnosis: off by a power of ten, a factor used upside
down, or arithmetic that matches a table that is itself wrong.

A round trip is a note, not an error: the arithmetic still lands on the right
answer, so the verdict stays *Correct* and the wasted columns are marked in the
interaction blue rather than red. The two columns need not be adjacent — any
factor used once each way is caught, however far apart. A longer route through
*different* factors — mi → ft → in → cm rather than mi → km → cm — is left alone
entirely.

When "strike through units as they cancel" is on, each unit that divides out is
struck through — the standard hand-written scaffold, and it still reveals
nothing about the numeric answer.

## Instructor setup

Open **Instructor setup** in the header. Settings persist in `localStorage`.

- **Factor library** — 74 conversion factors across length, mass, volume, time,
  area and energy, each tagged metric / US-imperial / metric↔imperial. Enable
  exactly the ones a class has covered; only enabled factors appear in the bank,
  and problems that can no longer be solved are hidden.
- **Problem** — choose what **New problem** draws from: the written questions,
  generated ones, or both. The written set is dealt as a shuffled deck, so a
  class works through every one before any repeats. Generated questions are
  endless (see below). You can also pin a specific written question, or set how
  many conversions a generated one should need.
- **Options** — unit-cancellation strike-through, live warnings (turn off for
  assessment, so feedback only appears on *Check answer*), telling students the
  step count, and whether the value bank includes distractors.

## The question generator

Set the source to **Generated** (or **Both**) and every click of *New problem*
builds a fresh question from three independent choices:

- **Units** — a random start unit and a random target the enabled factors can
  actually reach, at the requested number of steps. Switch off imperial and
  students only ever see metric.
- **Numbers** — worksheet-shaped values: mostly tidy integers, some halves and
  quarters, occasionally something below 1.
- **Wording** — a stem drawn from a small set for that quantity, plus one of
  five ways of asking. Subjects are deliberately scale-free: a *cable* is
  plausible at millimetres or kilometres, where a *textbook* would silently
  imply kilograms and read as nonsense at 4.5 mg.

Two details keep the output usable rather than merely random. Unit symbols are
abbreviations and stay as written — *120 cm*, never *120 cms* — but a few units
are whole words used as their own symbol, so those agree with the number: *120
cups*, *5 tons*, *2.5 acres*. And a route and a number are drawn together and
re-drawn while the pair would give an answer outside 10⁻³–10⁷, which is what
stops *convert 7.5 minutes to years*.

To add a stem, edit `STEMS` in `src/data/problems.js`; `{q}` is replaced by the
value and its unit.

## Code map

| File | Contents |
| --- | --- |
| `src/data/units.js` | 54 units, each with its quantity and a factor to the quantity's base unit. This is what grades the typed answer, independently of the path the student took. |
| `src/data/conversionFactors.js` | The factor library. Add a row with the `F(...)` helper. |
| `src/data/problems.js` | The written problems, the question generator, and its stem templates. |
| `src/lib/engine.js` | Conversion, the factor graph (`findPath`, `reachableUnits`), table analysis, and answer grading. |
| `src/lib/dnd.jsx` | Pointer-event drag and drop with a tap-to-place and keyboard fallback. |
| `src/components/` | Table, card bank, feedback panel, instructor drawer. |

### Adding a conversion factor

```js
F('vol-mL-tsp', 'volume', 'bridge', 4.92892, 'mL', 1, 'tsp', { exact: false }),
```

Arguments are `id, quantity, system, leftValue, leftUnit, rightValue, rightUnit`.
Both units must already exist in `units.js`. Every factor is expected to agree
with the `toBase` values there — the check below catches typos:

```bash
node --input-type=module -e "const u=await import('./src/data/units.js'),c=await import('./src/data/conversionFactors.js');for(const f of c.CONVERSION_FACTORS){const a=f.left.value*u.UNITS[f.left.unit].toBase,b=f.right.value*u.UNITS[f.right.unit].toBase;const r=Math.abs(a-b)/b;if(r>(f.exact?1e-12:5e-5))console.log('OFF:',f.id,r)}console.log('checked',c.CONVERSION_FACTORS.length)"
```
