import { parse } from './parser.js';
import { assemble } from './wasm.js';
import { Diagnostic } from './lexer.js';

export { Diagnostic };

export function compile(source, { optimize = true } = {}) {
  try {
    return assemble(parse(source), optimize);
  } catch (error) {
    if (error instanceof RangeError) {
      throw new Diagnostic({ line: 1, column: 1 }, 'Program too large or deeply nested');
    }
    throw error;
  }
}
