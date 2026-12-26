#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { runInNewContext } from 'node:vm';
import { compile, Diagnostic } from '../src/compiler.js';

const help = `raycc — compile integer C / C++ to WebAssembly

  raycc run   <file>              Print the signed result of main()
  raycc build <file> [-o file]    Write a standalone .wasm module
  raycc wat   <file>              Print WebAssembly text
  raycc check <file>              Compile and validate without running

Use --no-opt to disable constant folding, --stats for timing and size.
Existing files are preserved. Choose a new output path for each build.`;

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      output: { type: 'string', short: 'o' },
      stats: { type: 'boolean' },
      'no-opt': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help || positionals.length === 0) return console.log(help);
  const [command, file] = positionals;
  if (!['run', 'build', 'wat', 'check'].includes(command) || positionals.length !== 2 ||
      (values.output !== undefined && command !== 'build')) throw new Error(help);

  const source = readFileSync(file, 'utf8');
  const start = performance.now();
  let result;
  try {
    result = compile(source, { optimize: !values['no-opt'] });
  } catch (error) {
    if (error instanceof Diagnostic) throw new Error(error.format(source, file));
    throw error;
  }
  const elapsed = performance.now() - start;
  const { bytes, wat } = result;
  const module = new WebAssembly.Module(bytes);
  if (values.stats) console.error(elapsed.toFixed(3) + ' ms compile | ' + bytes.length + ' bytes');
  if (command === 'wat') return console.log(wat);
  if (command === 'check') return console.log('OK');
  if (command === 'build') {
    const path = values.output ?? file.replace(/\.(c|cc|cpp|cxx)$/i, '') + '.wasm';
    writeFileSync(path, bytes, { flag: 'wx' });
    return console.log(path);
  }
  // Only this fixed string is JavaScript. The source runs as import-free Wasm.
  const instance = new WebAssembly.Instance(module);
  const value = runInNewContext('main()', { main: instance.exports.main }, { timeout: 2000 });
  console.log(value);
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
