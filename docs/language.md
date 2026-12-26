# Raycc language reference

Raycc accepts one translation unit. The filename is for display and output naming only. C and C++ examples share the same parser. There is one value type, a signed 32-bit integer.

## Functions and scope

Define `int main()` or `int main(void)` once. Falling off the end of `main` returns zero. Other functions must explicitly return a value on every path. This check is conservative and assumes every loop might execute zero times.

Declare functions before calling them. A function can call itself. Arguments are evaluated left to right. Each block introduces a scope, and a `for` initializer is visible only inside its loop. Parameters and the outermost function block share a scope.

```cpp
int clamp(int x, const int limit) {
    if (x < 0) return 0;
    if (x > limit) return limit;
    return x;
}

int main() {
    const auto limit = 5 * 2;
    return clamp(17, limit);
}
```

This returns 10. The `const` qualifier prevents reassignment. Both `auto` and `int` declare an integer and require an initializer.

## Grammar

```ebnf
program     = function, { function } ;
function    = "int", name, "(", [ "void" | params ], ")", block ;
params      = param, { ",", param } ;
param       = [ "const" ], "int", name ;
block       = "{", { declaration, ";" | statement }, "}" ;
declaration = [ "const" ], ( "int" | "auto" ), name, "=", expr ;
update      = name, ( "=", expr | "++" | "--" ) ;
statement   = block | update, ";" | "return", expr, ";"
            | "if", "(", expr, ")", statement, [ "else", statement ]
            | "while", "(", expr, ")", statement
            | "for", "(", ( declaration | update ), ";", expr, ";", update, ")", statement ;
expr        = unary, { binary_op, unary } ;
unary       = ( "+" | "-" | "!" ), unary | primary ;
primary     = decimal | "true" | "false" | "(", expr, ")"
            | name, [ "(", [ expr, { ",", expr } ], ")" ] ;
```

Names start with an ASCII letter or underscore, followed by letters, digits or underscores. Reserved keywords cannot be names. Both `//` line comments and `/* ... */` block comments are supported. Decimal literals run from 0 to 2147483647 with no leading zeros. Write the minimum signed value as `-2147483647 - 1`.

## Operators

From highest to lowest precedence, binary operators associate to the left.

| Operators | Behavior |
| --- | --- |
| `+` `-` `!` (unary) | Identity, negation, logical negation |
| `*` `/` `%` | Multiplication, signed division, signed remainder |
| `+` `-` | Addition, subtraction |
| `<` `<=` `>` `>=` | Signed comparison |
| `==` `!=` | Equality and inequality |
| `&&` | Logical AND with short circuiting |
| `\|\|` | Logical OR with short circuiting |

Zero is false. Comparisons and logical operators produce 0 or 1. For example, `0 && (1 / 0)` returns 0 without evaluating the division.

Raycc uses WebAssembly arithmetic. Addition, subtraction, multiplication and negation wrap modulo 2³². Division truncates toward zero. Division or remainder by zero traps, as does dividing the minimum signed integer by −1. Signed overflow can have different semantics in a full C or C++ compiler.

## Limits and errors

Assignments and postfix updates are statements, so `return i++;` is invalid. Each `for` loop requires all three clauses. Standalone function calls, prototypes, globals, headers, I/O, strings, pointers, arrays, floating point, user-defined types, `break` and `continue` are outside this subset.

Diagnostics show the first error and a one-based line and column.

```text
bad.c:1:21: Unknown local missing
int main() { return missing; }
                    ^
```

The compiler targets small programs. Large or deeply nested inputs may hit the JavaScript stack limit. A compiled program can also trap at runtime, for example through unbounded recursion. The downloaded binary does not contain an execution timer.
