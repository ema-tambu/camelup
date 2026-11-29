#!/usr/bin/env node
// Bundle web/ into a single offline file: dist/index.html (also what Firebase Hosting serves)
// The engine source is also embedded as a string so the page can start a Web Worker
// from a Blob (works from file:// without a server).
const fs = require('fs');
const path = require('path');

const web = path.join(__dirname, '..', 'web');
const out = path.join(__dirname, '..', 'dist', 'index.html');
const read = (f) => fs.readFileSync(path.join(web, f), 'utf8');
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');

let html = read('index.html');
html = html.replace('<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}\n</style>`);
const workerSrc = read('rules.js') + '\n' + read('engine.js');
const scripts = [
  `<script>window.DD_WORKER_SRC = ${safe(JSON.stringify(workerSrc))};</script>`,
  ...['rules.js', 'engine.js', 'sprites.js', 'ui.js'].map((f) => `<script>\n${safe(read(f))}\n</script>`),
].join('\n');
html = html.replace(/(\s*<script src="[^"]+"><\/script>)+/, '\n' + scripts);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`wrote ${path.relative(process.cwd(), out)} (${(html.length / 1024).toFixed(0)} KB)`);
