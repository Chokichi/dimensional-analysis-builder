/**
 * Question stems that know their own parts.
 *
 * A template marks the phrases a student may be asked to point at:
 *
 *   '[[find|How many grams of {B}]] are produced when [[given|{qA} of {A}]] reacts?'
 *
 * `parseStem` turns the filled-in template into a list of parts, each with a
 * role: 'given' (an amount that leads to moles), 'find' (what is asked for),
 * 'excess' (a substance mentioned with no amount), or 'other' for the plain
 * words between. Every part is clickable in the planner, so a wrong click
 * lands on something and can be explained rather than ignored.
 */
const MARK = /\[\[(\w+)\|([^\]]+)\]\]/g;

export function parseStem(text) {
  const parts = [];
  let last = 0;
  for (const m of String(text).matchAll(MARK)) {
    if (m.index > last) pushPlain(parts, text.slice(last, m.index));
    parts.push({ text: m[2], role: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) pushPlain(parts, text.slice(last));
  return parts.map((p, i) => ({ ...p, id: i }));
}

// Plain stretches keep their spaces but only become a clickable part if they
// hold a word; a lone ", " between two marked phrases is just punctuation.
function pushPlain(parts, text) {
  parts.push({ text, role: /\w/.test(text) ? 'other' : 'punct' });
}

/** The stem as one plain sentence, for the modes that do not click on it. */
export const stemText = (parts) => parts.map((p) => p.text).join('');

/** Fill {placeholders} in a template. */
export const fill = (template, values) =>
  Object.entries(values).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), template);
