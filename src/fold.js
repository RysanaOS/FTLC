// Only evaluate literal arithmetic. Leave operations that can trap to WebAssembly.
function calculate(op, a, b) {
  switch (op) {
    case '+': return a + b;
    case '-': return a - b;
    case '*': return Math.imul(a, b);
    case '/': if (b && !(a === -2147483648 && b === -1)) return a / b; break;
    case '%': if (b) return a % b; break;
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
    case '&&': return Boolean(a && b);
    case '||': return Boolean(a || b);
  }
}

export function fold(node) {
  if (node.kind === 'call') return { ...node, args: node.args.map(fold) };
  if (node.kind === 'unary') {
    const arg = fold(node.arg);
    if (arg.kind !== 'literal') return { ...node, arg };
    const value = node.op === '-' ? -arg.value : node.op === '!' ? !arg.value : arg.value;
    return { kind: 'literal', value: value | 0 };
  }
  if (node.kind !== 'binary') return node;
  const left = fold(node.left);
  const right = fold(node.right);
  if (left.kind === 'literal' && right.kind === 'literal') {
    const value = calculate(node.op, left.value, right.value);
    if (value !== undefined) return { kind: 'literal', value: value | 0 };
  }
  return { ...node, left, right };
}
