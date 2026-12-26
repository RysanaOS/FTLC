import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Keep the playground's relative URLs intact under any project path.
const assets = [
  'index.html', '.nojekyll',
  'playground/app.js', 'playground/worker.js', 'playground/ray.svg', 'playground/style.css',
  'src/compiler.js', 'src/lexer.js', 'src/parser.js', 'src/fold.js', 'src/wasm.js',
  'examples/factorial.cpp', 'examples/fibonacci.c', 'examples/gcd.cpp', 'examples/prime.c',
];

for (const file of assets) {
  const target = 'deploy/Website/' + file;
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}
console.log('Copied ' + assets.length + ' files to deploy/Website');
