// Optional reference check. Only run this on trusted examples: it runs native code.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { compile } from '../src/compiler.js';

const dir = mkdtempSync(join(tmpdir(), 'raycc-reference-'));
try {
  for (const file of ['fibonacci.c', 'factorial.cpp', 'gcd.cpp', 'prime.c']) {
    const cpp = file.endsWith('.cpp');
    const compiler = cpp ? process.env.CXX || 'g++' : process.env.CC || 'gcc';
    const source = readFileSync('examples/' + file, 'utf8');
    const program = join(dir, file + '.exe');
    // Capture the whole i32 instead of truncating it to an OS exit status.
    const harness = '#include <stdio.h>\n#define main raycc_entry\n' + source +
      '\n#undef main\nint main(void) { printf("%d", raycc_entry()); return 0; }\n';
    execFileSync(compiler, ['-x', cpp ? 'c++' : 'c', cpp ? '-std=c++17' : '-std=c11',
      '-Wall', '-Werror', '-', '-o', program], { input: harness, timeout: 30000 });
    const expected = execFileSync(program, { encoding: 'utf8', timeout: 2000 });
    for (const optimize of [false, true]) {
      const { bytes } = compile(source, { optimize });
      const actual = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports.main();
      assert.equal(String(actual), expected, file + ' (optimize: ' + optimize + ')');
    }
    console.log(file + ' = ' + expected + ' (matches ' + compiler + ')');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
