import { formulaLabel } from '../lib/formula.js';
import { parseStudentNumber } from '../lib/engine.js';

/**
 * Gases: PV = nRT, and 22.4 L/mol at STP.
 *
 * The gas law is not a conversion factor -- it relates four quantities at once,
 * and kelvin are reached by adding, not multiplying -- so it does not go in the
 * dimensional-analysis table. Instead the student substitutes into the
 * equation, getting P, V and T into the units of the R they chose, and the
 * equation is solved as its own small calculation with its units shown
 * cancelling.
 */

/** Exact enough for grading: every R a student might pick agrees to 0.01%. */
export const R_EXACT = 0.0820574; // L·atm/(mol·K)
export const ZERO_C = 273.15;
export const STP_MOLAR_VOLUME = 22.414; // L/mol at 0 °C and 1 atm

/** Atmospheres in one of each pressure unit. torr and mmHg are the same. */
export const ATM_PER = { atm: 1, kPa: 1 / 101.325, mmHg: 1 / 760, torr: 1 / 760 };

/** The R values on the reference sheet, and the pressure unit each expects. */
export const R_OPTIONS = [
  { id: 'atm', value: '0.08206', pressure: 'atm', units: 'L·atm/(mol·K)' },
  { id: 'kPa', value: '8.314', pressure: 'kPa', units: 'L·kPa/(mol·K)' },
  { id: 'mmHg', value: '62.36', pressure: 'mmHg', units: 'L·mmHg/(mol·K)' },
];
export const R_BY_ID = Object.fromEntries(R_OPTIONS.map((r) => [r.id, r]));

/** Substances in the reaction library that are gases at the conditions used. */
export const GASES = new Set(['N2', 'H2', 'O2', 'Cl2', 'CO2', 'CH4', 'C3H8', 'NH3', 'SO2', 'CO']);

/* ------------------------------ conditions -------------------------------- */

/** Written the way a problem set writes them, figures and all. */
export const TEMPERATURES = [
  { display: '25.0 °C', C: 25 }, { display: '22.0 °C', C: 22 }, { display: '37.0 °C', C: 37 },
  { display: '100.0 °C', C: 100 }, { display: '-10.0 °C', C: -10 }, { display: '50.0 °C', C: 50 },
  { display: '298 K', K: 298 }, { display: '310. K', K: 310 }, { display: '350. K', K: 350 },
];
export const PRESSURES = [
  { display: '1.00 atm', value: 1, unit: 'atm' }, { display: '0.950 atm', value: 0.95, unit: 'atm' },
  { display: '1.25 atm', value: 1.25, unit: 'atm' }, { display: '2.50 atm', value: 2.5, unit: 'atm' },
  { display: '745 mmHg', value: 745, unit: 'mmHg' }, { display: '752 mmHg', value: 752, unit: 'mmHg' },
  { display: '730. torr', value: 730, unit: 'torr' }, { display: '98.5 kPa', value: 98.5, unit: 'kPa' },
  { display: '101.3 kPa', value: 101.3, unit: 'kPa' }, { display: '150. kPa', value: 150, unit: 'kPa' },
];
export const STP = {
  stp: true,
  T: { display: '0 °C', C: 0 },
  P: { display: '1 atm', value: 1, unit: 'atm' },
};

export const kelvin = (T) => (T.K != null ? T.K : T.C + ZERO_C);
export const atm = (P) => P.value * ATM_PER[P.unit];

/** Moles of gas in `litres` at conditions { T, P }. */
export const molesOfGas = (litres, cond) => (atm(cond.P) * litres) / (R_EXACT * kelvin(cond.T));
/** Litres of `moles` of gas at conditions { T, P }. */
export const litresOfGas = (moles, cond) => (moles * R_EXACT * kelvin(cond.T)) / atm(cond.P);

/* ------------------------------ the checks -------------------------------- */

const near = (a, b, tol) => isFinite(a) && isFinite(b) && b !== 0 && Math.abs(a - b) / Math.abs(b) <= tol;
const PRESSURE_NAME = { atm: 'atm', kPa: 'kPa', mmHg: 'mmHg', torr: 'torr' };

/**
 * PV = nRT or 22.4 L/mol? The equation always works; 22.4 L/mol only at STP.
 */
export function checkGasMethod(cond, method) {
  if (method === 'nRT' || cond.stp) return { ok: true };
  return {
    ok: false,
    message: `22.4 L per mole is only true at STP — 0 °C and 1 atm. This gas is at ${cond.T.display} and ${cond.P.display}, so use PV = nRT.`,
  };
}

/** "__ L = __ mol" at STP. */
export function checkStpFactor(rawL, rawMol) {
  const L = parseStudentNumber(rawL);
  const mol = parseStudentNumber(rawMol);
  if (!(L > 0 && mol > 0)) return { ok: false, message: 'Fill in both numbers.' };
  if (near(L / mol, 22.41, 0.003)) return { ok: true, L, mol };
  if (near(mol / L, 22.41, 0.003)) {
    return { ok: false, message: 'Upside down: one mole of gas takes up 22.4 L at STP, so the 22.4 goes with the liters.' };
  }
  return { ok: false, message: 'At STP one mole of any gas takes up 22.4 L.' };
}

/** The pressure in the units of the chosen R. */
export function checkPressure(cond, rId, raw) {
  const want = R_BY_ID[rId].pressure;
  const truth = atm(cond.P) / ATM_PER[want];
  const typed = parseStudentNumber(raw);
  const given = cond.P;
  if (!isFinite(typed)) return { ok: false, message: `Type the pressure in ${want}.` };
  if (near(typed, truth, 0.005)) return { ok: true, value: typed };
  if (cond.stp && near(typed, given.value, 0.005)) {
    return { ok: false, message: `STP pressure is 1 atm, which is ${formatP(want)} in ${want}.` };
  }
  if (given.unit !== want && !(given.unit === 'torr' && want === 'mmHg') && near(typed, given.value, 0.005)) {
    return {
      ok: false,
      message: `That is the pressure as given, in ${PRESSURE_NAME[given.unit]}. Your R uses ${want}, so convert it: 1 atm = 101.325 kPa = 760 mmHg.`,
    };
  }
  const flipped = (given.value * ATM_PER[want]) / ATM_PER[given.unit];
  if (near(typed, flipped, 0.005)) {
    return { ok: false, message: `The conversion went the wrong way. Check which unit is bigger: 1 atm = 101.325 kPa = 760 mmHg.` };
  }
  return { ok: false, message: `Convert ${given.display} to ${want}: 1 atm = 101.325 kPa = 760 mmHg (and 1 torr = 1 mmHg).` };
}
const formatP = (unit) => ({ atm: '1', kPa: '101.325', mmHg: '760' })[unit];

/** The volume in liters. */
export function checkVolumeL(volume, raw, why = 'R uses liters') {
  const typed = parseStudentNumber(raw);
  const truth = volume.unit === 'mL' ? volume.value / 1000 : volume.value;
  if (!isFinite(typed)) return { ok: false, message: 'Type the volume in liters.' };
  if (near(typed, truth, 0.002)) return { ok: true, value: typed };
  if (volume.unit === 'mL' && near(typed, volume.value, 0.002)) {
    return { ok: false, message: `That is still milliliters. ${why}: 1000 mL = 1 L.` };
  }
  if (volume.unit === 'mL' && near(typed, volume.value * 1000, 0.002)) {
    return { ok: false, message: 'The conversion went the wrong way: a liter is bigger, so there are fewer liters than milliliters.' };
  }
  return { ok: false, message: 'Write the volume in liters: 1000 mL = 1 L.' };
}

/** Molarity = moles ÷ liters, from the student's own moles and liters. */
export function checkMolaritySolve({ n, V, raw, formula }) {
  const typed = parseStudentNumber(raw);
  const want = n / V;
  if (!isFinite(typed)) return { ok: false, message: 'Type the molarity you get.' };
  if (near(typed, want, 0.01)) return { ok: true, value: typed };
  if (near(typed, V / n, 0.01)) {
    return { ok: false, message: 'Upside down: molarity is moles ÷ liters, so the moles go on top.' };
  }
  if (near(typed, n * V, 0.01)) return { ok: false, message: 'Divide the moles by the liters, do not multiply.' };
  if (near(typed, n / (V * 1000), 0.01)) {
    return { ok: false, message: 'That divides by milliliters. Molarity is per liter: use the liters.' };
  }
  const log = Math.log10(Math.abs(typed / want));
  if (isFinite(log) && Math.abs(log - Math.round(log)) < 0.02 && Math.round(log) !== 0) {
    return { ok: false, message: 'Off by a power of ten — check the decimal point as you divide.' };
  }
  return { ok: false, message: `Work out moles ÷ liters with the values shown; the answer is in M ${formulaLabel(formula)}.` };
}

/** The temperature in kelvin; 273 is accepted as readily as 273.15. */
export function checkKelvin(cond, raw) {
  const typed = parseStudentNumber(raw);
  const truth = kelvin(cond.T);
  if (!isFinite(typed)) return { ok: false, message: 'Type the temperature in kelvin.' };
  if (Math.abs(typed - truth) <= 0.6) return { ok: true, value: typed };
  if (cond.T.C != null && Math.abs(typed - cond.T.C) < 0.01) {
    return {
      ok: false,
      message: cond.stp
        ? 'STP temperature is 0 °C — but the gas law needs kelvin: add 273.15.'
        : 'That is still degrees Celsius. The gas law needs kelvin: add 273.15.',
    };
  }
  if (cond.T.C != null && Math.abs(typed - (cond.T.C - ZERO_C)) <= 0.6) {
    return { ok: false, message: 'Add 273.15 to a Celsius temperature to get kelvin — do not subtract it.' };
  }
  return { ok: false, message: 'Kelvin = °C + 273.15.' };
}

/* ------------------------- solving the gas law ---------------------------- */

/**
 * Grade the solved equation against the student's own substituted values,
 * which were each checked when they were entered. A wrong answer is tested
 * against the usual slips in the algebra.
 */
export function checkGasSolve({ solveFor, R, P, V, T, n, raw, formula }) {
  const typed = parseStudentNumber(raw);
  const f = formulaLabel(formula);
  const want = solveFor === 'n' ? (P * V) / (R * T) : (n * R * T) / P;
  const unit = solveFor === 'n' ? `mol ${f}` : `L ${f}`;
  if (!isFinite(typed)) return { ok: false, message: `Type the ${solveFor === 'n' ? 'moles' : 'volume'} you get.` };
  if (near(typed, want, 0.01)) return { ok: true, value: typed };
  const slips =
    solveFor === 'n'
      ? [
          [(R * T) / (P * V), 'Upside down: n = PV ÷ RT, so P and V go on top.'],
          [(P * V * R) / T, 'R belongs underneath with T: n = PV ÷ (R × T).'],
          [P * V * R * T, 'Divide by R and T, do not multiply: n = PV ÷ (R × T).'],
        ]
      : [
          [P / (n * R * T), 'Upside down: V = nRT ÷ P, so n, R and T go on top.'],
          [(n * R * T) * P, 'Divide by the pressure, do not multiply: V = nRT ÷ P.'],
          [(n * R) / (T * P), 'T belongs on top with n and R: V = nRT ÷ P.'],
        ];
  for (const [x, message] of slips) if (near(typed, x, 0.01)) return { ok: false, message };
  const ratio = typed / want;
  const log = Math.log10(Math.abs(ratio));
  if (isFinite(log) && Math.abs(log - Math.round(log)) < 0.02 && Math.round(log) !== 0) {
    return { ok: false, message: 'Off by a power of ten — check the decimal point as you multiply and divide.' };
  }
  return { ok: false, message: `Work out ${solveFor === 'n' ? 'PV ÷ RT' : 'nRT ÷ P'} with the values shown; the answer is in ${unit}.` };
}
