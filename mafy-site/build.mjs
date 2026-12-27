// Bundles src/ into dist/: one page (font and three.js included) plus ar/, the face tracker.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'none' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = readFileSync('node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2').toString('base64');
const css = `@font-face{font-family:"Mona Sans Variable";font-weight:200 900;font-stretch:75% 125%;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}` + readFileSync('src/style.css', 'utf8');
mkdirSync('dist', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('dist/index.html', html);
// Face tracking, loaded only when someone taps Try it on. Some hosts refuse .data and .binarypb files, so those two travel as JSON.
rmSync('dist/ar', { recursive: true, force: true }); mkdirSync('dist/ar');
const packed = {};
for (const f of readdirSync('vendor/face_mesh'))
  if (/\.(data|binarypb)$/.test(f)) packed[f] = readFileSync('vendor/face_mesh/' + f).toString('base64');
  else copyFileSync('vendor/face_mesh/' + f, 'dist/ar/' + f);
writeFileSync('dist/ar/model.json', JSON.stringify(packed));
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
