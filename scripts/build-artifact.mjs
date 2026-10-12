/**
 * Bundle the built app into one self-contained HTML file.
 *
 * Claude Artifacts serve a page under a strict CSP with no external requests
 * (Google Fonts is the single exception) and wrap the file in their own
 * <!doctype>/<head>/<body>, so the output here is body-level content with the
 * stylesheet and the script inlined.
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
  `<title>${title}</title>
<style>
${css}
</style>
<div id="root"></div>
<script type="module">
${js}
</script>
`
);

console.log(`wrote ${out} (${(readFileSync(out).length / 1024).toFixed(0)} kB)`);
