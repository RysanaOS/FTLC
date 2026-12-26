import { lex, Diagnostic } from './lexer.js';

const precedence = new Map([
  ['||', 1], ['&&', 2], ['==', 3], ['!=', 3],
  ['<', 4], ['<=', 4], ['>', 4], ['>=', 4],
  ['+', 5], ['-', 5], ['*', 6], ['/', 6], ['%', 6],
]);

export function parse(source) {
  const tokens = lex(source);
  const functions = new Map();
  const scopes = [];
  let position = 0;
  let current;
  const peek = () => tokens[position];
  const next = () => tokens[position++];
  const take = text => peek().text === text && next();
  function expect(text) {
    if (!take(text)) throw new Diagnostic(peek(), "Expected '" + text + "', found '" + peek().text + "'");
  }
  function name() {
    if (peek().kind !== 'name') throw new Diagnostic(peek(), 'Expected an identifier');
    return next();
  }

  function declare(token, constant) {
    const scope = scopes.at(-1);
    if (scope.has(token.text)) throw new Diagnostic(token, 'Duplicate local ' + token.text);
    const local = { index: current.locals++, constant, initialized: false };
    scope.set(token.text, local);
    return local;
  }

  function lookup(token) {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const local = scopes[i].get(token.text);
      if (local) return local;
    }
  }

  function primary() {
    const token = peek();
    if (take('(')) {
      const value = expression();
      expect(')');
      return value;
    }
    if (take('-') || take('!') || take('+')) {
      return { kind: 'unary', op: token.text, arg: primary() };
    }
    if (take('true') || take('false')) return { kind: 'literal', value: Number(token.text === 'true') };
    if (token.kind === 'number') {
      const value = Number(next().text);
      if (value > 2147483647 || /^0./.test(token.text)) {
        throw new Diagnostic(token, 'Expected a decimal integer from 0 to 2147483647 without leading zeros');
      }
      return { kind: 'literal', value };
    }
    if (token.kind !== 'name') throw new Diagnostic(token, 'Expected an expression');
    next();
    const local = lookup(token);
    if (take('(')) {
      if (local) throw new Diagnostic(token, 'Cannot call local ' + token.text);
      const fn = functions.get(token.text);
      if (!fn) throw new Diagnostic(token, 'Unknown function ' + token.text + ' (define it before use)');
      const args = [];
      if (!take(')')) {
        do { args.push(expression()); } while (take(','));
        expect(')');
      }
      if (args.length !== fn.arity) throw new Diagnostic(token, fn.name + ' expects ' + fn.arity + ' argument(s)');
      return { kind: 'call', index: fn.index, args };
    }
    if (!local) throw new Diagnostic(token, 'Unknown local ' + token.text);
    if (!local.initialized) throw new Diagnostic(token, 'Cannot read ' + token.text + ' in its own initializer');
    return { kind: 'get', index: local.index };
  }

  function expression(min = 1) {
    let left = primary();
    while (precedence.get(peek().text) >= min) {
      const op = next().text;
      const right = expression(precedence.get(op) + 1);
      left = { kind: 'binary', op, left, right };
    }
    return left;
  }

  const startsDeclaration = () => ['const', 'int', 'auto'].includes(peek().text);
  function assignment(allowDeclaration) {
    const declaration = allowDeclaration && startsDeclaration();
    const constant = declaration && Boolean(take('const'));
    if (declaration && !take('auto')) expect('int');
    const token = name();
    const local = declaration ? declare(token, constant) : lookup(token);
    if (!local) throw new Diagnostic(token, 'Unknown local ' + token.text);
    if (!declaration && local.constant) throw new Diagnostic(token, 'Cannot assign to const ' + token.text);
    const index = local.index;
    let value;
    if (!declaration && (take('++') || take('--'))) {
      value = { kind: 'binary', op: tokens[position - 1].text[0],
        left: { kind: 'get', index }, right: { kind: 'literal', value: 1 } };
    } else {
      expect('=');
      value = expression();
    }
    local.initialized = true;
    return { kind: 'set', index, value };
  }

  function block() {
    expect('{');
    const body = [];
    while (!take('}')) {
      if (peek().kind === 'end') throw new Diagnostic(peek(), "Expected '}'");
      body.push(statement(true));
    }
    return { kind: 'block', body };
  }

  function statement(allowDeclaration = false) {
    if (peek().text === '{') {
      scopes.push(new Map());
      const body = block();
      scopes.pop();
      return body;
    }
    if (take('return')) {
      const value = expression();
      expect(';');
      return { kind: 'return', value };
    }
    if (take('if')) {
      expect('(');
      const test = expression();
      expect(')');
      const yes = statement();
      return { kind: 'if', test, yes, no: take('else') ? statement() : null };
    }
    if (take('while')) {
      expect('(');
      const test = expression();
      expect(')');
      return { kind: 'loop', test, body: statement() };
    }
    if (take('for')) {
      scopes.push(new Map());
      expect('(');
      const init = assignment(true);
      expect(';');
      const test = expression();
      expect(';');
      const step = assignment(false);
      expect(')');
      const body = statement();
      scopes.pop();
      return { kind: 'block', body: [init, { kind: 'loop', test, body, step }] };
    }
    const set = assignment(allowDeclaration);
    expect(';');
    return set;
  }

  while (peek().kind !== 'end') {
    expect('int');
    const token = name();
    if (functions.has(token.text)) throw new Diagnostic(token, 'Duplicate function ' + token.text);
    current = { name: token.text, index: functions.size, locals: 0 };
    scopes.push(new Map());
    expect('(');
    if (take('void')) expect(')');
    else if (!take(')')) {
      do {
        const constant = Boolean(take('const'));
        expect('int');
        declare(name(), constant).initialized = true;
      } while (take(','));
      expect(')');
    }
    current.arity = current.locals;
    if (token.text === 'main' && current.arity) throw new Diagnostic(token, 'main must take no arguments');
    functions.set(token.text, current); // A function can call itself.
    current.body = block();
    scopes.pop();
    if (!returns(current.body)) {
      if (token.text !== 'main') throw new Diagnostic(token, token.text + ' may finish without returning an int');
      current.body.body.push({ kind: 'return', value: { kind: 'literal', value: 0 } });
    }
  }
  if (!functions.has('main')) throw new Diagnostic(peek(), 'Missing int main()');
  return [...functions.values()];
}

function returns(node) {
  if (node.kind === 'block') return node.body.some(returns);
  if (node.kind === 'if') return node.no && returns(node.yes) && returns(node.no);
  return node.kind === 'return';
}
