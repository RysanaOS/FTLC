import { fold } from './fold.js';

// WebAssembly uses unsigned LEB128 for lengths/indices and signed LEB128 for i32.const.
function unsigned(n) {
  const out = [];
  do {
    const byte = n & 127;
    n >>>= 7;
    out.push(n ? byte | 128 : byte);
  } while (n);
  return out;
}

function signed(n) {
  const out = [];
  while (n < -64 || n > 63) {
    out.push((n & 127) | 128);
    n >>= 7;
  }
  out.push(n & 127);
  return out;
}

const sized = bytes => [...unsigned(bytes.length), ...bytes];
const section = (id, entries) => [id, ...sized([...unsigned(entries.length), ...entries.flat()])];
const i32 = 0x7f;
const binaryOps = {
  '+': ['i32.add', 0x6a], '-': ['i32.sub', 0x6b], '*': ['i32.mul', 0x6c],
  '/': ['i32.div_s', 0x6d], '%': ['i32.rem_s', 0x6f],
  '==': ['i32.eq', 0x46], '!=': ['i32.ne', 0x47],
  '<': ['i32.lt_s', 0x48], '>': ['i32.gt_s', 0x4a],
  '<=': ['i32.le_s', 0x4c], '>=': ['i32.ge_s', 0x4e],
};

function emitFunction(fn, optimize, lines) {
  const locals = fn.locals - fn.arity;
  const code = locals ? [1, ...unsigned(locals), i32] : [0];
  const exported = fn.name === 'main' ? ' (export "main")' : '';
  const parameters = ' (param i32)'.repeat(fn.arity);
  lines.push('  (func $' + fn.name + exported + parameters + ' (result i32)');
  if (locals) lines.push('    (local' + ' i32'.repeat(locals) + ')');
  let depth = 2;

  // Emit the human-readable listing alongside the binary instructions.
  function emit(text, opcode, ...args) {
    if (text === 'else' || text === 'end') depth--;
    lines.push('  '.repeat(depth) + text);
    code.push(opcode, ...args);
    if ([0x02, 0x03, 0x04, 0x05].includes(opcode)) depth++;
  }
  const literal = n => emit('i32.const ' + n, 0x41, ...signed(n));
  const end = () => emit('end', 0x0b);

  function expression(node) {
    switch (node.kind) {
      case 'literal': return literal(node.value);
      case 'get': return emit('local.get ' + node.index, 0x20, ...unsigned(node.index));
      case 'call':
        node.args.forEach(expression);
        return emit('call ' + node.index, 0x10, ...unsigned(node.index));
      case 'unary':
        if (node.op === '-') literal(0);
        expression(node.arg);
        if (node.op === '-') emit(...binaryOps['-']);
        if (node.op === '!') emit('i32.eqz', 0x45);
        return;
      case 'binary':
        expression(node.left);
        if (node.op === '&&' || node.op === '||') {
          // Evaluate the RHS only when necessary, normalizing truth to 0 or 1.
          const or = node.op === '||';
          if (or) emit('i32.eqz', 0x45);
          emit('if (result i32)', 0x04, i32);
          expression(node.right);
          emit('i32.eqz', 0x45);
          emit('i32.eqz', 0x45);
          emit('else', 0x05);
          literal(or ? 1 : 0);
          end();
        } else {
          expression(node.right);
          emit(...binaryOps[node.op]);
        }
        return;
      default: throw new Error('Unknown expression ' + node.kind);
    }
  }

  function statement(node) {
    if (node.value) expression(optimize ? fold(node.value) : node.value);
    switch (node.kind) {
      case 'return': return emit('return', 0x0f);
      case 'set': return emit('local.set ' + node.index, 0x21, ...unsigned(node.index));
      case 'block': return node.body.forEach(statement);
      case 'if':
        expression(optimize ? fold(node.test) : node.test);
        emit('if', 0x04, 0x40);
        statement(node.yes);
        if (node.no) {
          emit('else', 0x05);
          statement(node.no);
        }
        return end();
      case 'loop':
        emit('block', 0x02, 0x40);
        emit('loop', 0x03, 0x40);
        expression(optimize ? fold(node.test) : node.test);
        emit('i32.eqz', 0x45);
        emit('br_if 1', 0x0d, 1);
        statement(node.body);
        if (node.step) statement(node.step);
        emit('br 0', 0x0c, 0);
        end();
        return end();
      default: throw new Error('Unknown statement ' + node.kind);
    }
  }
  statement(fn.body);
  // After an if with two returning arms the validator still expects a result.
  if (fn.body.body.at(-1)?.kind !== 'return') emit('unreachable', 0x00);
  lines.push('  )');
  code.push(0x0b);
  return sized(code);
}

export function assemble(functions, optimize) {
  const lines = ['(module'];
  const arities = [...new Set(functions.map(fn => fn.arity))];
  const types = arities.map(n => [0x60, ...unsigned(n), ...Array(n).fill(i32), 1, i32]);
  const signatures = functions.map(fn => unsigned(arities.indexOf(fn.arity)));
  const main = functions.find(fn => fn.name === 'main');
  const entry = [...sized([...new TextEncoder().encode('main')]), 0, ...unsigned(main.index)];
  const bodies = functions.map(fn => emitFunction(fn, optimize, lines));
  const bytes = Uint8Array.from([
    0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
    ...section(1, types), ...section(3, signatures),
    ...section(7, [entry]), ...section(10, bodies),
  ]);
  lines.push(')');
  return { bytes, wat: lines.join('\n') };
}
