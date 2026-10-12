import { formulaLabel } from '../lib/formula.js';

/**
 * Master unit table.
 *
 * Every unit maps to a base unit for its quantity so that a student's typed
 * answer can be graded independently of the path they took through the
 * conversion table.
 *
 *   length -> m     mass -> g       volume -> L
 *   time   -> s     area -> m^2     energy -> J
 */

export const QUANTITIES = {
  length: { id: 'length', label: 'Length', base: 'm' },
  mass: { id: 'mass', label: 'Mass', base: 'g' },
  volume: { id: 'volume', label: 'Volume', base: 'L' },
  time: { id: 'time', label: 'Time', base: 's' },
  area: { id: 'area', label: 'Area', base: 'm2' },
  energy: { id: 'energy', label: 'Energy', base: 'J' },
};

// symbol -> { name, quantity, toBase, system }
export const UNITS = {
  // ---------- length ----------
  nm: { name: 'nanometer', quantity: 'length', toBase: 1e-9, system: 'metric' },
  µm: { name: 'micrometer', quantity: 'length', toBase: 1e-6, system: 'metric' },
  mm: { name: 'millimeter', quantity: 'length', toBase: 1e-3, system: 'metric' },
  cm: { name: 'centimeter', quantity: 'length', toBase: 1e-2, system: 'metric' },
  dm: { name: 'decimeter', quantity: 'length', toBase: 1e-1, system: 'metric' },
  m: { name: 'meter', quantity: 'length', toBase: 1, system: 'metric' },
  km: { name: 'kilometer', quantity: 'length', toBase: 1e3, system: 'metric' },
  in: { name: 'inch', quantity: 'length', toBase: 0.0254, system: 'imperial' },
  ft: { name: 'foot', quantity: 'length', toBase: 0.3048, system: 'imperial' },
  yd: { name: 'yard', quantity: 'length', toBase: 0.9144, system: 'imperial' },
  mi: { name: 'mile', quantity: 'length', toBase: 1609.344, system: 'imperial' },

  // ---------- mass ----------
  mg: { name: 'milligram', quantity: 'mass', toBase: 1e-3, system: 'metric' },
  g: { name: 'gram', quantity: 'mass', toBase: 1, system: 'metric' },
  kg: { name: 'kilogram', quantity: 'mass', toBase: 1e3, system: 'metric' },
  t: { name: 'metric ton', quantity: 'mass', toBase: 1e6, system: 'metric' },
  oz: { name: 'ounce', quantity: 'mass', toBase: 28.349523125, system: 'imperial' },
  lb: { name: 'pound', quantity: 'mass', toBase: 453.59237, system: 'imperial' },
  ton: { name: 'US ton', quantity: 'mass', toBase: 907184.74, system: 'imperial' },
  st: { name: 'stone', quantity: 'mass', toBase: 6350.29318, system: 'imperial' },

  // ---------- volume ----------
  µL: { name: 'microliter', quantity: 'volume', toBase: 1e-6, system: 'metric' },
  mL: { name: 'milliliter', quantity: 'volume', toBase: 1e-3, system: 'metric' },
  cm3: { name: 'cubic centimeter', quantity: 'volume', toBase: 1e-3, system: 'metric' },
  L: { name: 'liter', quantity: 'volume', toBase: 1, system: 'metric' },
  m3: { name: 'cubic meter', quantity: 'volume', toBase: 1e3, system: 'metric' },
  tsp: { name: 'teaspoon', quantity: 'volume', toBase: 0.00492892159375, system: 'imperial' },
  tbsp: { name: 'tablespoon', quantity: 'volume', toBase: 0.01478676478125, system: 'imperial' },
  'fl oz': { name: 'fluid ounce', quantity: 'volume', toBase: 0.0295735295625, system: 'imperial' },
  cup: { name: 'cup', quantity: 'volume', toBase: 0.2365882365, system: 'imperial' },
  pt: { name: 'pint', quantity: 'volume', toBase: 0.473176473, system: 'imperial' },
  qt: { name: 'quart', quantity: 'volume', toBase: 0.946352946, system: 'imperial' },
  gal: { name: 'gallon', quantity: 'volume', toBase: 3.785411784, system: 'imperial' },

  // ---------- time ----------
  ms: { name: 'millisecond', quantity: 'time', toBase: 1e-3, system: 'metric' },
  s: { name: 'second', quantity: 'time', toBase: 1, system: 'metric' },
  min: { name: 'minute', quantity: 'time', toBase: 60, system: 'metric' },
  h: { name: 'hour', quantity: 'time', toBase: 3600, system: 'metric' },
  d: { name: 'day', quantity: 'time', toBase: 86400, system: 'metric' },
  wk: { name: 'week', quantity: 'time', toBase: 604800, system: 'metric' },
  yr: { name: 'year', quantity: 'time', toBase: 31536000, system: 'metric' },

  // ---------- area ----------
  cm2: { name: 'square centimeter', quantity: 'area', toBase: 1e-4, system: 'metric' },
  m2: { name: 'square meter', quantity: 'area', toBase: 1, system: 'metric' },
  ha: { name: 'hectare', quantity: 'area', toBase: 1e4, system: 'metric' },
  km2: { name: 'square kilometer', quantity: 'area', toBase: 1e6, system: 'metric' },
  in2: { name: 'square inch', quantity: 'area', toBase: 0.00064516, system: 'imperial' },
  ft2: { name: 'square foot', quantity: 'area', toBase: 0.09290304, system: 'imperial' },
  yd2: { name: 'square yard', quantity: 'area', toBase: 0.83612736, system: 'imperial' },
  acre: { name: 'acre', quantity: 'area', toBase: 4046.8564224, system: 'imperial' },
  mi2: { name: 'square mile', quantity: 'area', toBase: 2589988.110336, system: 'imperial' },

  // ---------- energy ----------
  J: { name: 'joule', quantity: 'energy', toBase: 1, system: 'metric' },
  kJ: { name: 'kilojoule', quantity: 'energy', toBase: 1e3, system: 'metric' },
  cal: { name: 'calorie', quantity: 'energy', toBase: 4.184, system: 'metric' },
  kcal: { name: 'kilocalorie (Cal)', quantity: 'energy', toBase: 4184, system: 'metric' },
  BTU: { name: 'British thermal unit', quantity: 'energy', toBase: 1055.05585262, system: 'imperial' },
  Wh: { name: 'watt-hour', quantity: 'energy', toBase: 3600, system: 'metric' },
  kWh: { name: 'kilowatt-hour', quantity: 'energy', toBase: 3.6e6, system: 'metric' },
};

/**
 * How a unit prints.
 *
 * Plain units get their trailing exponent raised (cm3 -> cm³). Stoichiometry
 * units carry a substance after a pipe ("mol|H2O"), and there every digit is a
 * subscript instead: mol H₂O. Handling both here means cards, drag ghosts,
 * screen-reader labels and feedback all read correctly without each of them
 * having to know which mode is on screen.
 */
export function unitLabel(symbol) {
  const s = String(symbol);
  if (s.includes('|')) {
    const [dim, formula] = s.split('|');
    return `${dim} ${formulaLabel(formula)}`;
  }
  return s.replace(/2$/, '²').replace(/3$/, '³');
}

export function unitName(symbol) {
  return UNITS[symbol]?.name ?? symbol;
}

export function quantityOf(symbol) {
  return UNITS[symbol]?.quantity ?? null;
}
