import { readFileSync, readdirSync } from 'node:fs';
import { compile } from '../src/compiler.js';

const rows = [];
for (const file of readdirSync('examples').filter(name => /\.(c|cpp)$/.test(name))) {
  const source = readFileSync('examples/' + file, 'utf8');
  for (const optimize of [false, true]) {
    const build = () => compile(source, { optimize });
    const { bytes } = build();
    const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes));
    for (let i = 0; i < 50; i++) build();
    const samples = Array.from({ length: 301 }, () => {
      const start = performance.now();
      build();
      return performance.now() - start;
    }).sort((a, b) => a - b);
    rows.push({ file, folding: optimize, 'median compile (ms)': samples[150].toFixed(4),
      bytes: bytes.length, result: instance.exports.main() });
  }
}
console.log('Raycc | ' + process.version + ' | ' + process.platform + ' ' + process.arch);
console.table(rows);
