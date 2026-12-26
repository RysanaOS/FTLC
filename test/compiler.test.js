import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, Diagnostic } from '../src/compiler.js';

function run(source, optimize = true) {
  const { bytes } = compile(source, { optimize });
  const module = new WebAssembly.Module(bytes);
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  assert.deepEqual(WebAssembly.Module.exports(module), [{ name: 'main', kind: 'function' }]);
  return new WebAssembly.Instance(module).exports.main();
}

const main = body => 'int main(void) { ' + body + ' }';
const cases = {
  'fibonacci.c': 144, 'prime.c': 25, 'gcd.cpp': 42, 'factorial.cpp': 5040,
};
for (const [file, expected] of Object.entries(cases)) {
  test(file, () => {
    const source = readFileSync(new URL('../examples/' + file, import.meta.url), 'utf8');
    assert.equal(run(source), expected);
    assert.equal(run(source, false), expected);
  });
}

test('signed arithmetic, precedence, associativity and short circuiting', () => {
  for (const [exp, result] of [
    ['8 - 3 - 1', 4], ['(8 - 3) * 2', 10], ['8 + 3 * 2', 14],
    ['-7 / 3', -2], ['-7 % 3', -1], ['!false && true', 1],
    ['1 || 1 / 0', 1], ['0 && 1 / 0', 0], ['2 && 42', 1], ['0 || -6', 1],
    ['2 > 1 == 3 >= 4', 0], ['1 || 0 && 0', 1], ['-1 <= 0 && 3 != 4', 1],
    ['2147483647 + 1', -2147483648], ['2147483647 * 2147483647', 1],
    ['(-2147483647 - 1) % -1', 0],
  ]) {
    for (const opt of [true, false]) assert.equal(run(main('return ' + exp + ';'), opt), result, exp);
  }
});

test('traps survive folding', () => {
  for (const exp of ['3 / 0', '3 % 0', '(-2147483647 - 1) / -1']) {
    for (const opt of [true, false]) assert.throws(() => run(main('return ' + exp + ';'), opt), WebAssembly.RuntimeError);
  }
});

test('folding shortens constant expressions and updates the listing', () => {
  const source = main('return 6 * 7;');
  const optimized = compile(source);
  const plain = compile(source, { optimize: false });
  assert.ok(optimized.bytes.length < plain.bytes.length);
  assert.match(optimized.wat, /i32.const 42/);
  assert.match(plain.wat, /i32.mul/);
});

test('local scope, comments, conditional returns and implicit main value', () => {
  assert.equal(run(main('int a = 7; {int a = 4; a--;} /* ignored */ return a;')), 7);
  assert.equal(run('int f(int x){ if(x) return -x; else return 4; }' + main('return f(2) + f(0);')), 2);
  assert.equal(run(main('// comment\r\n')), 0);
});

test('multibyte signed constants, section sizes and local indices', () => {
  const vars = Array.from({ length: 150 }, (_, i) => 'int x' + i + ' = ' + i + ';').join('');
  assert.equal(run(main(vars + 'return x149 - 8193;')), -8044);
  for (const n of [-8193, -65, -64, 63, 64, 8192, 2147483647]) {
    assert.equal(run(main('return ' + n + ';')), n);
  }
});

test('unsupported constructs and invalid programs fail during compilation', () => {
  for (const [source, message] of [
    ['', /Missing/], ['int main(int x){}', /no arguments/], ['int f(){}' + main(''), /without returning/],
    [main('int i = i;'), /own initializer/], [main('int i=1; int i=2;'), /Duplicate/],
    [main('const int i=1; i++;'), /const/], [main('return f();'), /Unknown function/],
    [main('return main(1);'), /expects 0/], [main('return 42'), /Expected ';'/],
    [main('for(int i=0;i<1;i++) {} return i;'), /Unknown local/],
    [main('return 010;'), /decimal/], [main('return 2147483648;'), /decimal/],
    [main('int *p = 0;'), /identifier/], [main('/*/'), /Unclosed/],
    [main('return "test";'), /Unsupported/], [main('return constructor;'), /Unknown local/],
  ]) assert.throws(() => compile(source), message, source);
});

test('diagnostics point into the original file', () => {
  const source = '/* a\r\nb */\r\nint main() {\r\n  return nope;\r\n}';
  assert.throws(() => compile(source), error => {
    assert.ok(error instanceof Diagnostic);
    assert.equal(error.format(source, 'bad.c'), 'bad.c:4:10: Unknown local nope\n  return nope;\n         ^');
    return true;
  });
});
