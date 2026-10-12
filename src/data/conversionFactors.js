/**
 * The full library of conversion factors an instructor can switch on or off.
 *
 * Each factor is stored the way it is written on the board:
 *
 *      left.value left.unit  =  right.value right.unit
 *      1000       m          =  1           km
 *
 * Both sides are independently draggable in the UI. A conversion column is only
 * legitimate when its numerator and denominator are the two sides of the *same*
 * factor -- that is what makes the fraction equal to 1.
 *
 * `system`:  'metric'   both sides metric
 *            'imperial' both sides US/imperial
 *            'bridge'   crosses the two systems
 * `default`: whether the factor is in the starter set an instructor sees.
 */

const F = (id, quantity, system, lv, lu, rv, ru, opts = {}) => ({
  id,
  quantity,
  system,
  left: { value: lv, unit: lu },
  right: { value: rv, unit: ru },
  exact: opts.exact ?? true,
  default: opts.default ?? false,
});

export const CONVERSION_FACTORS = [
  // ============================ LENGTH ============================
  F('len-mm-cm', 'length', 'metric', 10, 'mm', 1, 'cm', { default: true }),
  F('len-cm-m', 'length', 'metric', 100, 'cm', 1, 'm', { default: true }),
  F('len-mm-m', 'length', 'metric', 1000, 'mm', 1, 'm', { default: true }),
  F('len-dm-m', 'length', 'metric', 10, 'dm', 1, 'm'),
  F('len-m-km', 'length', 'metric', 1000, 'm', 1, 'km', { default: true }),
  F('len-cm-km', 'length', 'metric', 100000, 'cm', 1, 'km'),
  F('len-um-mm', 'length', 'metric', 1000, 'µm', 1, 'mm'),
  F('len-nm-um', 'length', 'metric', 1000, 'nm', 1, 'µm'),

  F('len-in-ft', 'length', 'imperial', 12, 'in', 1, 'ft', { default: true }),
  F('len-ft-yd', 'length', 'imperial', 3, 'ft', 1, 'yd', { default: true }),
  F('len-in-yd', 'length', 'imperial', 36, 'in', 1, 'yd'),
  F('len-ft-mi', 'length', 'imperial', 5280, 'ft', 1, 'mi', { default: true }),
  F('len-yd-mi', 'length', 'imperial', 1760, 'yd', 1, 'mi'),
  F('len-in-mi', 'length', 'imperial', 63360, 'in', 1, 'mi'),

  F('len-cm-in', 'length', 'bridge', 2.54, 'cm', 1, 'in', { default: true }),
  F('len-mm-in', 'length', 'bridge', 25.4, 'mm', 1, 'in'),
  F('len-m-ft', 'length', 'bridge', 1, 'm', 3.28084, 'ft', { exact: false }),
  F('len-m-yd', 'length', 'bridge', 0.9144, 'm', 1, 'yd'),
  F('len-km-mi', 'length', 'bridge', 1.60934, 'km', 1, 'mi', { exact: false, default: true }),

  // ============================= MASS =============================
  F('mas-mg-g', 'mass', 'metric', 1000, 'mg', 1, 'g', { default: true }),
  F('mas-g-kg', 'mass', 'metric', 1000, 'g', 1, 'kg', { default: true }),
  F('mas-mg-kg', 'mass', 'metric', 1000000, 'mg', 1, 'kg'),
  F('mas-kg-t', 'mass', 'metric', 1000, 'kg', 1, 't'),

  F('mas-oz-lb', 'mass', 'imperial', 16, 'oz', 1, 'lb', { default: true }),
  F('mas-lb-ton', 'mass', 'imperial', 2000, 'lb', 1, 'ton', { default: true }),
  F('mas-lb-st', 'mass', 'imperial', 14, 'lb', 1, 'st'),

  F('mas-g-lb', 'mass', 'bridge', 453.592, 'g', 1, 'lb', { exact: false, default: true }),
  F('mas-kg-lb', 'mass', 'bridge', 1, 'kg', 2.20462, 'lb', { exact: false }),
  F('mas-g-oz', 'mass', 'bridge', 28.3495, 'g', 1, 'oz', { exact: false }),

  // ============================ VOLUME ============================
  F('vol-uL-mL', 'volume', 'metric', 1000, 'µL', 1, 'mL'),
  F('vol-mL-L', 'volume', 'metric', 1000, 'mL', 1, 'L', { default: true }),
  F('vol-cm3-mL', 'volume', 'metric', 1, 'cm3', 1, 'mL', { default: true }),
  F('vol-cm3-L', 'volume', 'metric', 1000, 'cm3', 1, 'L'),
  F('vol-L-m3', 'volume', 'metric', 1000, 'L', 1, 'm3'),

  F('vol-tsp-tbsp', 'volume', 'imperial', 3, 'tsp', 1, 'tbsp'),
  F('vol-tbsp-floz', 'volume', 'imperial', 2, 'tbsp', 1, 'fl oz'),
  F('vol-floz-cup', 'volume', 'imperial', 8, 'fl oz', 1, 'cup', { default: true }),
  F('vol-cup-pt', 'volume', 'imperial', 2, 'cup', 1, 'pt', { default: true }),
  F('vol-pt-qt', 'volume', 'imperial', 2, 'pt', 1, 'qt', { default: true }),
  F('vol-qt-gal', 'volume', 'imperial', 4, 'qt', 1, 'gal', { default: true }),
  F('vol-cup-gal', 'volume', 'imperial', 16, 'cup', 1, 'gal'),
  F('vol-floz-gal', 'volume', 'imperial', 128, 'fl oz', 1, 'gal'),

  F('vol-L-gal', 'volume', 'bridge', 3.78541, 'L', 1, 'gal', { exact: false, default: true }),
  F('vol-mL-floz', 'volume', 'bridge', 29.5735, 'mL', 1, 'fl oz', { exact: false }),
  F('vol-mL-qt', 'volume', 'bridge', 946.353, 'mL', 1, 'qt', { exact: false }),

  // ============================= TIME =============================
  F('tim-ms-s', 'time', 'metric', 1000, 'ms', 1, 's'),
  F('tim-s-min', 'time', 'metric', 60, 's', 1, 'min', { default: true }),
  F('tim-min-h', 'time', 'metric', 60, 'min', 1, 'h', { default: true }),
  F('tim-s-h', 'time', 'metric', 3600, 's', 1, 'h'),
  F('tim-h-d', 'time', 'metric', 24, 'h', 1, 'd', { default: true }),
  F('tim-min-d', 'time', 'metric', 1440, 'min', 1, 'd'),
  F('tim-d-wk', 'time', 'metric', 7, 'd', 1, 'wk', { default: true }),
  F('tim-d-yr', 'time', 'metric', 365, 'd', 1, 'yr', { default: true }),

  // ============================= AREA =============================
  F('are-cm2-m2', 'area', 'metric', 10000, 'cm2', 1, 'm2'),
  F('are-m2-ha', 'area', 'metric', 10000, 'm2', 1, 'ha'),
  F('are-m2-km2', 'area', 'metric', 1000000, 'm2', 1, 'km2'),
  F('are-ha-km2', 'area', 'metric', 100, 'ha', 1, 'km2'),

  F('are-in2-ft2', 'area', 'imperial', 144, 'in2', 1, 'ft2'),
  F('are-ft2-yd2', 'area', 'imperial', 9, 'ft2', 1, 'yd2'),
  F('are-ft2-acre', 'area', 'imperial', 43560, 'ft2', 1, 'acre'),
  F('are-yd2-acre', 'area', 'imperial', 4840, 'yd2', 1, 'acre'),
  F('are-acre-mi2', 'area', 'imperial', 640, 'acre', 1, 'mi2'),

  F('are-cm2-in2', 'area', 'bridge', 6.4516, 'cm2', 1, 'in2'),
  F('are-m2-ft2', 'area', 'bridge', 1, 'm2', 10.7639, 'ft2', { exact: false }),
  F('are-m2-acre', 'area', 'bridge', 4046.86, 'm2', 1, 'acre', { exact: false }),
  F('are-ha-acre', 'area', 'bridge', 1, 'ha', 2.47105, 'acre', { exact: false }),

  // ============================ ENERGY ============================
  F('ene-J-kJ', 'energy', 'metric', 1000, 'J', 1, 'kJ', { default: true }),
  F('ene-cal-kcal', 'energy', 'metric', 1000, 'cal', 1, 'kcal', { default: true }),
  F('ene-J-cal', 'energy', 'metric', 4.184, 'J', 1, 'cal', { default: true }),
  F('ene-kJ-kcal', 'energy', 'metric', 4.184, 'kJ', 1, 'kcal', { default: true }),
  F('ene-J-Wh', 'energy', 'metric', 3600, 'J', 1, 'Wh'),
  F('ene-Wh-kWh', 'energy', 'metric', 1000, 'Wh', 1, 'kWh'),
  F('ene-kJ-kWh', 'energy', 'metric', 3600, 'kJ', 1, 'kWh'),
  F('ene-J-BTU', 'energy', 'bridge', 1055.06, 'J', 1, 'BTU', { exact: false }),
];

export const FACTORS_BY_ID = Object.fromEntries(
  CONVERSION_FACTORS.map((f) => [f.id, f])
);

export const DEFAULT_ENABLED_IDS = CONVERSION_FACTORS.filter((f) => f.default).map(
  (f) => f.id
);

export const SYSTEM_LABELS = {
  metric: 'Metric',
  imperial: 'US / Imperial',
  bridge: 'Metric ↔ Imperial',
};
