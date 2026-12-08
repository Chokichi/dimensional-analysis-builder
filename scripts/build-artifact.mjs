/**
 * Bundle the built app into one self-contained HTML file.
 *
 * Claude Artifacts serve a page under a strict CSP with no external requests
 * (Google Fonts is the exception), so the stylesheet and script are inlined.
 * The server publishes the file as it is, so it has to be a complete document:
 * a doctype (or it is refused, and would render in quirks mode anyway), a
 * viewport meta, a title, and a claude:search description for the gallery.
 *
 *   npm run build:artifact [outputPath] [pageTitle]
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = process.argv[2] ?? join(dist, 'artifact.html');
const title = process.argv[3] ?? 'Dimensional Analysis Builder';

// What the gallery and search see. Plain sentences about what the page is and
// does; nothing about any particular class or person.
const SEARCH =
  'An interactive practice tool for unit conversion and stoichiometry by the ' +
  'factor-label method. Students drag conversion-factor cards into a table with ' +
  'fraction bars, type their answer, and get feedback on the set-up: mismatched ' +
  'factors, units that do not cancel, molarity and limiting-reactant mistakes. ' +
  'Also known as a dimensional analysis worksheet or factor-label trainer.';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

const assets = readdirSync(join(dist, 'assets'));
const pick = (ext) => {
  const hit = assets.filter((f) => f.endsWith(ext));
  if (hit.length !== 1) {
    throw new Error(
      `expected exactly one ${ext} in dist/assets, found ${hit.length}. ` +
        `Delete dist/ and rebuild, and keep the bundle un-split.`
    );
  }
  return readFileSync(join(dist, 'assets', hit[0]), 'utf8');
};

const css = pick('.css');
// A literal </script> anywhere in the bundle would close the inline tag early.
const js = pick('.js').replace(/<\/script/gi, '<\\/script');

writeFileSync(
  out,
  `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="claude:search" content="${esc(SEARCH)}">
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<script type="module">
${js}
</script>
</body>
</html>
`
);;

console.log(`wrote ${out} (${(readFileSync(out).length / 1024).toFixed(0)} kB)`);
