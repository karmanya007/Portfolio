// Bounds every loop in a shader the visitor typed, so one that never ends
// cannot hang their graphics card. Diorama's editor makes the same promise.
//
// All loops share one budget per pixel: nesting them does not multiply it.

export const LOOP_BUDGET = 2048;

const PRELUDE = `int _steps = 0; bool _step() { return ++_steps < ${LOOP_BUDGET}; }`;

/** Same length as the source, with comments blanked out. */
function withoutComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, ' '));
}

function closing(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '(') depth++;
    else if (src[i] === ')' && --depth === 0) return i;
  }
  return -1;
}

/** Returns the source with bounded loops, on the same line numbers. */
export function boundLoops(source: string): string {
  const code = withoutComments(source);
  let out = '';
  let from = 0;
  for (const m of code.matchAll(/\b(for|while)\b\s*\(/g)) {
    const open = m.index + m[0].length - 1;
    const end = closing(code, open);
    if (end < 0) break; // Unbalanced: the compiler will say so.
    if (open < from) continue;
    let a = open + 1;
    let b = end;
    if (m[1] === 'for') {
      const first = code.indexOf(';', open);
      const second = code.indexOf(';', first + 1);
      if (first < 0 || second < 0 || second > end) continue;
      a = first + 1;
      b = second;
    }
    // Take the condition from the version without comments: a `//` in it
    // would otherwise swallow the bracket added here.
    const condition = code.slice(a, b);
    out += source.slice(from, a) + (condition.trim() ? `(${condition}) && _step()` : ' _step()');
    from = b;
  }
  return PRELUDE + ' ' + out + source.slice(from);
}
