// L081-semver: semver.is_valid, semver.compare. Semantics follow OPA v1.23.0's internal/semver
// (Parse: one leading "v" stripped, metadata after "+", pre-release after "-", exactly
// major.minor.patch with no leading zeroes and 64-bit parts; Compare: SemVer 2.0.0 precedence,
// build metadata ignored). Error messages follow OPA v1.23.0's topdown/semver.go to the letter.

import { num } from '../core/number.js';
import { builtinError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { quote } from '../core/text.js';

const META_IDENT = /^[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*$/;
const DIGITS = /^[0-9]+$/;
const INT64_MAX = '9223372036854775807';

/** Whether every character of `s` is a decimal digit; the empty string is not all decimals. */
function isAllDecimals(s) {
  if (s === '') return false;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] < '0' || s[i] > '9') return false;
  }
  return true;
}

/** Whether every numeric pre-release identifier is free of leading zeroes (SemVer 2.0.0). */
function validPreRelease(pre) {
  const ids = pre.split('.');
  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    if (id.length > 1 && id[0] === '0' && isAllDecimals(id)) return false;
  }
  return true;
}

/**
 * The digits of a major, minor or patch identifier, or null when it is not one: empty, signed,
 * leading zero, non-digit, or past int64 (OPA's ParseInt, 64-bit, refuses it).
 */
function parseNumeric(s) {
  if (s === '' || s[0] === '+' || s[0] === '-' || (s.length > 1 && s[0] === '0')) return null;
  if (!DIGITS.test(s)) return null;
  if (s.length > 19 || (s.length === 19 && s > INT64_MAX)) return null;
  return s;
}

/** -1, 0 or 1 as the numeric text `a` is below, equal to or above `b` (no leading zeroes but "0"). */
function compareNumericText(a, b) {
  if (a.length !== b.length) return a.length < b.length ? -1 : 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** A numeric pre-release identifier as Go's Atoi reads it: past int64 it clamps to the maximum. */
function clampNumericText(s) {
  if (s.length > 19 || (s.length === 19 && s > INT64_MAX)) return INT64_MAX;
  return s;
}

/**
 * The parsed version, or null when the string is not one: {major, minor, patch} as digit texts
 * and `pre` the pre-release section ("" when absent). Build metadata is read and dropped.
 */
function parseSemver(input) {
  let version = input;
  if (version.startsWith('v')) version = version.slice(1);
  const plus = version.indexOf('+');
  if (plus !== -1) {
    if (!META_IDENT.test(version.slice(plus + 1))) return null;
    version = version.slice(0, plus);
  }
  let pre = '';
  const dash = version.indexOf('-');
  if (dash !== -1) {
    pre = version.slice(dash + 1);
    if (!META_IDENT.test(pre) || !validPreRelease(pre)) return null;
    version = version.slice(0, dash);
  }
  let dots = 0;
  for (let i = 0; i < version.length; i += 1) {
    if (version[i] === '.') dots += 1;
  }
  if (dots !== 2) return null;
  const parts = version.split('.');
  const major = parseNumeric(parts[0]);
  const minor = parseNumeric(parts[1]);
  const patch = parseNumeric(parts[2]);
  if (major === null || minor === null || patch === null) return null;
  return { major, minor, patch, pre };
}

/** -1, 0 or 1 as pre-release `a` is below, equal to or above `b` (both non-empty, not equal). */
function comparePreRelease(a, b) {
  const idsA = a.split('.');
  const idsB = b.split('.');
  const n = idsA.length > idsB.length ? idsA.length : idsB.length;
  for (let i = 0; i < n; i += 1) {
    if (i >= idsA.length) return -1;
    if (i >= idsB.length) return 1;
    const x = idsA[i];
    const y = idsB[i];
    const xInt = isAllDecimals(x);
    const yInt = isAllDecimals(y);
    if (xInt && !yInt) return -1;
    if (!xInt && yInt) return 1;
    if (xInt && yInt) {
      const order = compareNumericText(clampNumericText(x), clampNumericText(y));
      if (order !== 0) return order;
    } else {
      if (x > y) return 1;
      if (x < y) return -1;
    }
  }
  return 0;
}

/** -1, 0 or 1 as the parsed version `a` is below, equal to or above `b`. */
function compareVersions(a, b) {
  const major = compareNumericText(a.major, b.major);
  if (major !== 0) return major;
  const minor = compareNumericText(a.minor, b.minor);
  if (minor !== 0) return minor;
  const patch = compareNumericText(a.patch, b.patch);
  if (patch !== 0) return patch;
  if (a.pre === b.pre) return 0;
  if (a.pre === '') return 1;
  if (b.pre === '') return -1;
  return comparePreRelease(a.pre, b.pre);
}

/** semver.is_valid: false for a non-string, else whether the string parses. */
function semverIsValid(args) {
  const value = args[0];
  if (typeof value !== 'string') return false;
  return parseSemver(value) !== null;
}

/** semver.compare: -1, 0 or 1; a non-string operand is a type error, an unparsable one a builtin error. */
function semverCompare(args) {
  const a = operandOf('semver.compare', 1, args[0], 'string');
  const b = operandOf('semver.compare', 2, args[1], 'string');
  const va = parseSemver(a);
  if (va === null) throw builtinError('semver.compare', `operand 1: string ${quote(a)} is not a valid SemVer`);
  const vb = parseSemver(b);
  if (vb === null) throw builtinError('semver.compare', `operand 2: string ${quote(b)} is not a valid SemVer`);
  return num(compareVersions(va, vb));
}

defineBuiltin('semver.is_valid', { fn: semverIsValid });
defineBuiltin('semver.compare', { fn: semverCompare });
