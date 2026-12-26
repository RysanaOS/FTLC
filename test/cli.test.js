import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cli = (...args) => spawnSync(process.execPath, ['bin/raycc.js', ...args],
  { encoding: 'utf8', timeout: 6000 });

function fixture(t, source) {
  const dir = mkdtempSync(join(tmpdir(), 'raycc-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'sample.c');
  writeFileSync(file, source);
  return file;
}

test('CLI commands keep diagnostics and statistics separate from stdout', () => {
  const file = 'examples/gcd.cpp';
  const result = cli('run', file, '--stats');
  assert.equal(result.status, 0);
  assert.match(result.stderr, /ms compile .* bytes/);
  assert.equal(result.stdout.trim(), '42');
  assert.equal(cli('check', file).stdout.trim(), 'OK');
  assert.match(cli('wat', file, '--no-opt').stdout, /i32.mul/);
});

test('build writes a usable binary and refuses to overwrite files', t => {
  const file = fixture(t, 'int main(){return -5;}');
  const out = file + '.wasm';
  assert.equal(cli('build', file, '-o', out).status, 0);
  const module = new WebAssembly.Module(readFileSync(out));
  assert.equal(new WebAssembly.Instance(module).exports.main(), -5);
  assert.equal(cli('build', file, '-o', file).status, 1);
  assert.equal(readFileSync(file, 'utf8'), 'int main(){return -5;}');
});

test('invalid code exits nonzero with a caret and no binary', t => {
  const file = fixture(t, 'int main(){return missing;}');
  const result = cli('build', file);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /sample.c:1:19: Unknown local missing/);
  assert.match(result.stderr, /\^/);
  assert.throws(() => readFileSync(file.replace(/\.c$/, '.wasm')), { code: 'ENOENT' });
});

test('run stops a nonterminating program', t => {
  const result = cli('run', fixture(t, 'int main(){while(1) {}}'));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /timed out/);
});
