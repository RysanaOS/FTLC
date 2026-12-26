import { compile, Diagnostic } from '../src/compiler.js';

self.onmessage = ({ data: { source, file, optimize } }) => {
  try {
    const start = performance.now();
    const { bytes, wat } = compile(source, { optimize });
    const ms = performance.now() - start;
    const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes));
    self.postMessage({ kind: 'compiled', bytes, wat, ms });
    self.postMessage({ kind: 'done', value: instance.exports.main() });
  } catch (error) {
    self.postMessage({ kind: 'error', message: error instanceof Diagnostic
      ? error.format(source, file) : error.message });
  }
};
