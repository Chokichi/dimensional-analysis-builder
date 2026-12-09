# Dimensional Analysis Builder

A drag-and-drop scaffold for teaching the factor-label method. Students assemble
the conversion table themselves; the app never does the arithmetic for them, but
it checks the answer they type and tells them what is wrong with their set-up.

Two modes share one table, one feedback engine and one set of rules:

| Mode | What a student converts |
| --- | --- |
| **Unit conversion** | 4.5 km to metres, 1.5 mi to cm, 250 kcal to kJ |
| **Stoichiometry** | g of one substance to g of another through moles, including limiting-reactant questions |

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
down, arithmetic that matches a table that is itself wrong — or the reverse, a
correct table with a slip on the calculator, which is said only when nothing
sharper explains the answer.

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

## Light and dark

The **Auto · Light · Dark** switch in the header sets the colour theme. Auto
follows the device's appearance setting; Light or Dark forces one, which helps
on a projector. The choice is remembered on that device only, separately from
the instructor settings.

## Starting in a particular mode

| Link ends in | Opens in |
| --- | --- |
| `#c` or `?m=c` | Unit conversion |
| `#s` or `?m=s` | Stoichiometry |

Use the **hash** (`#s`) for a Claude artifact link. The artifact runs the page in
a frame that receives only a plain `#name` from its URL, never a query string,
so `?m=` cannot reach it there. On ordinary hosting — GitHub Pages, a static
host — either works.

`convert`, `conversion`, `unit`, `units` and `stoich`, `stoichiometry`, `chem`
work in both places too. The link beats whatever mode was last used on that
device, which is what makes it useful for handing a class. Switching mode
rewrites the URL in place without adding history entries — the hash inside a
frame, `?m=` at the top level — so the address bar always matches the screen.
An unrecognised value is ignored rather than treated as an error.

## Stoichiometry

Stoichiometry *is* dimensional analysis — the only new idea is that a unit now
carries a substance. Units are written `g|H2O` and `mol|O2`, and because
cancellation in the table is a comparison on the unit, `mol H₂` can no more
cancel `mol O₂` than grams could cancel seconds:

> 1 mol Mg and 1 mol O₂ don't measure the same thing (moles of Mg vs moles of
> O₂), so this fraction isn't equal to 1.

That is the whole cancelling framework, and it falls out of the existing engine
rather than being bolted on beside it.

Two kinds of card come from the reaction:

- **Molar mass**, from the periodic table — `1 mol H₂O = 18.02 g H₂O`
- **Mole ratio**, from the balanced equation's coefficients — `2 mol H₂ = 1 mol O₂`

Every pair of species in the reaction gets a ratio card, so choosing the right
one is part of the exercise. Distractor values offer the right number attached
to the wrong substance, which is the slip the species tagging is there to catch.

### Limiting reactant

A limiting-reactant question lays out two chains, one per starting amount, each
with its own yield box. Below them the student says which reactant runs out
first and what mass actually forms. All of it is graded together, and taking the
larger yield — the standard mistake — is named directly:

> Once a reactant runs out the reaction stops, so the answer is the smaller of
> the two yields, not the larger or their sum.

### Solution stoichiometry

Volumes join grams and moles as units, and they are tagged by solution too, so
the cancelling framework extends without new rules:

> 25.0 mL HCl and 25.0 mL NaOH don't measure the same thing (milliliters of HCl
> solution vs milliliters of NaOH solution).

Two more kinds of card appear: **molarity**, read off the solution's label —
`1 L HCl = 0.100 mol HCl` — and **milliliters to liters** for each solution.
Molar masses are left out, since nothing is weighed. Values keep the figures
they were written with: a card says `0.100`, not `0.1`, and the feedback keeps
its zeros (`0.0750 M`), because in chemistry a trailing zero is information.

**Find a molarity** is two calculations, deliberately kept apart:

1. The chain runs from the known solution to *moles* of the other —
   mL → L → mol → mol — and stops there. It can be checked on its own.
2. A separate step divides those moles by the other solution's volume, with the
   definition shown as a fraction above the answer box.

Step 2's feedback tests a wrong molarity against the usual wrong routes and
names the one taken: dividing by milliliters (1000× too small), dividing by the
*other* solution's volume, inverting the ratio, or — if step 1 was wrong but the
division of the student's own moles is right — *"Step 2 follows correctly from
your step 1; fix the moles"*, so nobody rebuilds a correct step.

**Find a volume** is one chain end to end: mL A → L A → mol A → mol B → L B →
mL B. Five columns, which is exactly the length of the honest calculation.

Only reactions that happen in water are used — the neutralisations and double
replacements — and Ca(OH)₂ is never offered as a solution, since at about
0.02 M a question about 1.50 M limewater would teach something false. Answers
stay in burette-readable bands (5–100 mL, 0.02–2.5 M). The distractors are the
real traps: the right number on the wrong solution, the number read as liters
instead of milliliters, and — in a molarity question — the other volume.

### Help levels

Stoichiometry has two levels of help, chosen from the **Help** switch under the
mode tabs:

1. **Factors given.** Every molar mass, mole ratio and molarity is on a card;
   the student sets up the table. Everything above describes this level.
2. **Build the map.** The student plans the problem on the stoichiometry map
   first, and builds each conversion factor before calculating:
   - **Step 1, what can you find moles of?** Click the phrase in the question
     that gives an amount, click where it sits on the map (g of A, L of A(aq)
     or L of A(g)), name A, and type its molar mass from the atomic masses
     shown.
   - **Step 2, what are you asked to find?** Click the phrase that asks, name
     B, say whether it is a stoichiometry problem (is B a different
     substance?), click where the answer sits on the map, and build the mole
     ratio and B's molar mass.
   - **Step 3, calculate.** The table is set up from the student's own
     factors only, so a factor they built wrong would show up in the answer.

   Each step is checked as it is answered and names the likely slip: an amount
   picked from the "find" phrase, a substance that is only "in excess", a route
   for gases or solutions when the question gives grams, subscripts counted
   once or ignored after a bracket, a swapped mole ratio, or subscripts read
   as coefficients. The map fills in as the student goes: A and B are replaced
   by the formulas, the route lights up, and each edge gets a tick when its
   factor is built.

   Solution questions plan the same way along the L(aq) route. The amount
   can be told in two places (*"titrated with 0.400 M NaOH … endpoint after
   75.0 mL"*), and both pieces have to be clicked; one alone is answered with
   what is still missing. The factors to build are milliliters to liters
   (the map's box is in liters) and the molarity rewritten as `0.400 mol = 1 L`.
   Slips named: mL and L swapped, molarity upside down or per milliliter, the
   other solution's molarity, and clicking the volume of the solution whose
   molarity is unknown. In *Find a molarity* the table ends at **mol of B**,
   not L of B(aq): the liters of B are given, so it is the moles that need
   stoichiometry (clicking L of B(aq) is answered with exactly that). Step 2
   adds writing the volume of B solution in liters. Step 3 has two parts:
   (a) the table to moles of B, then (b) M = mol ÷ L, shown with the
   student's moles and liters filled in (slips named: upside down,
   multiplied, divided by milliliters). Mol of B is clickable as an end on
   every question; anywhere else it is answered with where the route
   still has to go.

   **Gases** (level 2 only) go along the L(g) route, in either direction: a
   volume of gas A at a temperature and pressure, to grams of B; or grams of
   A, to the volume of gas B at given conditions. About 40% are at STP. A gas
   amount has three pieces — volume, temperature, pressure (or "at STP") —
   and all have to be clicked. The student then picks a method:
   - **PV = nRT**, always allowed. They pick an R (0.08206, 8.314 or 62.36),
     then write P in that R's pressure unit, V in liters and T in kelvin, each
     checked (pressure left in the given unit, mL not converted, °C not
     converted, 273.15 subtracted, STP read as 0 K or the wrong pressure).
     The gas law is its own part of step 3, since it relates four quantities
     and kelvin are reached by adding: the equation is shown with the
     student's values and units filled in and the units cancelling, and they
     solve it (slips named: upside down, R or T on the wrong side). For gas A
     it comes first, and the table starts from the moles they found; for gas
     B the table goes to moles of B first, then the gas law gives liters.
   - **22.4 L = 1 mol**, only at STP — offered with a note when the question
     is at STP, and refused with the reason when it is not. It is built as a
     conversion factor and goes in the table like any other.

   Level 2 draws from the ticked question types it supports — grams to grams,
   find a molarity, find a volume, gases. Gases never appear at level 1, even
   if ticked. Limiting reactant and the non-stoichiometry types (dilution,
   mass percent, grams to moles) are next.

**Suggesting less help.** When a student solves several questions in a row
with no wrong check (3 by default, set under Instructor setup → Options), a
banner offers the next level. It is only a suggestion: *Not yet* restarts the
count, and the Help switch is always there.

### The reaction library

27 balanced equations across synthesis, combustion, decomposition, single and
double replacement, and neutralisation, each toggleable per class. Every
equation is parsed from the string it is written in, so the coefficients a
student reads and the ones the mole-ratio cards are built from cannot drift
apart, and every entry is checked to balance:

```bash
node --input-type=module -e "const r=await import('./src/data/reactions.js');let bad=0;for(const x of r.REACTIONS){const c=r.checkBalanced(x);if(!c.balanced){bad++;console.log('UNBALANCED',x.id,x.equation,c.offending)}}console.log('checked',r.REACTIONS.length,'| unbalanced',bad)"
```

Molar masses are computed from a formula parser that handles nested groups
(`Al2(SO4)3`, `Ca(OH)2`) and quoted to 4 significant figures, matching the
periodic table on the wall.

## Code map

| File | Contents |
| --- | --- |
| `src/data/units.js` | 54 units, each with its quantity and a factor to the quantity's base unit. This is what grades the typed answer, independently of the path the student took. |
| `src/data/conversionFactors.js` | The factor library. Add a row with the `F(...)` helper. |
| `src/data/problems.js` | The written problems, the question generator, and its stem templates. |
| `src/lib/engine.js` | The shared engine: table analysis, cancellation, redundancy detection and grading, written against a small `domain` interface so both modes use it unchanged. |
| `src/lib/useChain.js` | One conversion chain as a hook — a limiting-reactant question runs two side by side. |
| `src/lib/formula.js` | Formula parsing and molar mass. |
| `src/data/reactions.js` | The balanced-equation library and its balance check. |
| `src/data/stoichiometry.js` | Species-tagged units, molar-mass and mole-ratio factors, and the stoichiometry domain. |
| `src/data/stoichProblems.js` | Question generators: grams to grams, limiting reactant, find a molarity, find a volume. |
| `src/modes/` | The mode components: unit conversion, stoichiometry level 1, and `StoichPlanMode.jsx` for level 2; `App.jsx` is the shell, and holds the help level and streak. |
| `src/data/plan.js` | Level 2's checks: each step of the plan, with the slip a wrong answer most likely came from. |
| `src/data/gas.js` | Gas conditions, R values, PV = nRT and the gas checks (method, pressure, liters, kelvin, solving). `GasLawBox.jsx` draws the substituted equation. |
| `src/lib/stem.js` | Question stems that mark their parts (`[[given\|…]]`, `[[find\|…]]`), so a student can be asked to point at them. |
| `src/components/StoichMap.jsx` | The stoichiometry map, drawn wide or stacked for phones. |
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
