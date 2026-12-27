// Bundles src/ into one self-contained dist/index.html (font and three.js included).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const js = (await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', write: false, legalComments: 'none' })).outputFiles[0].text.replaceAll('</script', '<\\/script');
const font = readFileSync('node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2').toString('base64');
const css = `@font-face{font-family:"Mona Sans Variable";font-weight:200 900;font-stretch:75% 125%;font-display:swap;src:url(data:font/woff2;base64,${font}) format("woff2")}` + readFileSync('src/style.css', 'utf8');
mkdirSync('dist', { recursive: true });
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync('dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
