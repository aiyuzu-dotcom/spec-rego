// L058-case-reverse: lower, upper (Go's per-rune case maps), strings.reverse. Its row is in DESIGN.md "Leaves".
//
// OPA's lower/upper are Go's strings.ToLower/strings.ToUpper: unicode.ToLower/ToUpper per rune, a simple
// case map, one rune in and one rune out. JavaScript's toLowerCase/toUpperCase are full case maps and can
// widen one rune into several (ß -> SS, ﬁ -> FI, İ -> i + combining dot): where the JavaScript map of one
// rune widens, Go's simple map leaves the rune alone, so this file keeps the rune. A lone rune is mapped in
// isolation on purpose: Go has no context in its maps, so a sigma never becomes a final sigma. strings.reverse
// is Go's reversal over runes, which is JavaScript's code-point order.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';

/** Go's simple case map of one rune: JavaScript's full map, unless it widens the rune. */
function simpleMap(rune, toCase) {
  const mapped = toCase(rune);
  return [...mapped].length === 1 ? mapped : rune;
}

/** Go's strings.ToLower/ToUpper of `s`, rune by rune. */
function mapRunes(s, toCase) {
  let out = '';
  for (const rune of s) out += simpleMap(rune, toCase);
  return out;
}

defineBuiltin('lower', { fn: ([value]) => mapRunes(operandOf('lower', 1, value, 'string'), (r) => r.toLowerCase()) });
defineBuiltin('upper', { fn: ([value]) => mapRunes(operandOf('upper', 1, value, 'string'), (r) => r.toUpperCase()) });
defineBuiltin('strings.reverse', { fn: ([value]) => [...operandOf('reverse', 1, value, 'string')].reverse().join('') });
