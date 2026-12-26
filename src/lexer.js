export class Diagnostic extends SyntaxError {
  constructor(token, message) {
    super(message);
    this.name = 'Diagnostic';
    this.line = token.line;
    this.column = token.column;
  }

  format(source, file = 'input.c') {
    const line = source.split(/\r?\n/)[this.line - 1];
    const indent = line.slice(0, this.column - 1).replace(/[^\t]/g, ' ');
    return file + ':' + this.line + ':' + this.column + ': ' + this.message +
      '\n' + line + '\n' + indent + '^';
  }
}

const reserved = new Set((
  'int void if else return while for const auto true false ' +
  'break continue do switch case default char float double long short signed unsigned ' +
  'struct class enum union sizeof static extern typedef goto inline volatile restrict ' +
  'bool constexpr namespace using template public private protected new delete throw ' +
  'try catch this virtual operator friend register mutable nullptr alignas alignof asm ' +
  'and or not xor bitand bitor compl and_eq or_eq xor_eq not_eq static_assert export ' +
  'consteval constinit typeid typename decltype explicit noexcept thread_local wchar_t ' +
  'char8_t char16_t char32_t const_cast dynamic_cast static_cast reinterpret_cast ' +
  'co_await co_return co_yield concept requires _Bool _Atomic _Static_assert'
).split(' '));

// Order matters: comments and two-character operators take precedence.
const pattern = /\s+|\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|[A-Za-z_]\w*|[0-9]+|<=|>=|==|!=|&&|\|\||\+\+|--|[(){};,+\-*/%!=<>]|./gy;

export function lex(source) {
  const tokens = [];
  let line = 1, column = 1;
  for (const [text] of source.matchAll(pattern)) {
    const token = { text, line, column };
    if (text.startsWith('/*') && (text.length < 4 || !text.endsWith('*/'))) {
      throw new Diagnostic(token, 'Unclosed block comment');
    }
    if (!/^\s|^\/\/|^\/\*/.test(text)) {
      if (/^[a-z_]/i.test(text)) token.kind = reserved.has(text) ? 'keyword' : 'name';
      else if (/^\d/.test(text)) token.kind = 'number';
      else if (/^[(){};,+\-*/%!=<>&|]/.test(text)) token.kind = 'symbol';
      else throw new Diagnostic(token, "Unsupported character '" + text + "'");
      tokens.push(token);
    }
    const lines = text.split('\n');
    line += lines.length - 1;
    column = lines.length === 1 ? column + text.length : lines.at(-1).length + 1;
  }
  tokens.push({ text: '<end>', kind: 'end', line, column });
  return tokens;
}
