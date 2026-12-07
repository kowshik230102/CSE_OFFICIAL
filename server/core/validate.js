'use strict';
/**
 * Minimal declarative input validation. Every route validates its body with a schema;
 * unknown fields are dropped, strings are trimmed, and errors are reported per field.
 */
const { badRequest } = require('./errors');
const time = require('./time');

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const t = {
  string: (o = {}) => ({ kind: 'string', ...o }),
  text: (o = {}) => ({ kind: 'string', max: 20000, multiline: true, ...o }),
  int: (o = {}) => ({ kind: 'int', ...o }),
  number: (o = {}) => ({ kind: 'number', ...o }),
  bool: (o = {}) => ({ kind: 'bool', ...o }),
  date: (o = {}) => ({ kind: 'date', ...o }),
  time: (o = {}) => ({ kind: 'time', ...o }),
  enum: (values, o = {}) => ({ kind: 'enum', values, ...o }),
  array: (of, o = {}) => ({ kind: 'array', of, ...o }),
  object: (shape, o = {}) => ({ kind: 'object', shape, ...o }),
  any: (o = {}) => ({ kind: 'any', ...o }),
};

function check(spec, value, path, errors) {
  const empty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
  if (empty) {
    if (spec.required) errors[path] = spec.message || 'This field is required.';
    return spec.nullable === false ? undefined : (value === undefined ? undefined : null);
  }
  switch (spec.kind) {
    case 'string': {
      if (typeof value !== 'string' && typeof value !== 'number') { errors[path] = 'Must be text.'; return; }
      let s = String(value).replace(CONTROL_CHARS, '');
      s = spec.multiline ? s.trim() : s.replace(/\s+/g, ' ').trim();
      const max = spec.max ?? 500;
      if (s.length > max) { errors[path] = `Must be at most ${max} characters.`; return; }
      if (spec.min && s.length < spec.min) { errors[path] = `Must be at least ${spec.min} characters.`; return; }
      if (spec.pattern && !spec.pattern.test(s)) { errors[path] = spec.message || 'Invalid format.'; return; }
      return s;
    }
    case 'int':
    case 'number': {
      const n = typeof value === 'number' ? value : Number(String(value).trim());
      if (!Number.isFinite(n) || (spec.kind === 'int' && !Number.isInteger(n))) { errors[path] = spec.kind === 'int' ? 'Must be a whole number.' : 'Must be a number.'; return; }
      if (spec.min !== undefined && n < spec.min) { errors[path] = `Must be at least ${spec.min}.`; return; }
      if (spec.max !== undefined && n > spec.max) { errors[path] = `Must be at most ${spec.max}.`; return; }
      return n;
    }
    case 'bool':
      if (typeof value === 'boolean') return value;
      if (['true', '1', 1].includes(value)) return true;
      if (['false', '0', 0].includes(value)) return false;
      errors[path] = 'Must be true or false.'; return;
    case 'date':
      if (!time.isValidDate(String(value))) { errors[path] = 'Must be a valid date (YYYY-MM-DD).'; return; }
      return String(value);
    case 'time':
      if (!time.isValidTime(String(value))) { errors[path] = 'Must be a valid time (HH:MM).'; return; }
      return String(value);
    case 'enum':
      if (!spec.values.includes(value)) { errors[path] = `Must be one of: ${spec.values.join(', ')}.`; return; }
      return value;
    case 'array': {
      if (!Array.isArray(value)) { errors[path] = 'Must be a list.'; return; }
      if (spec.max !== undefined && value.length > spec.max) { errors[path] = `At most ${spec.max} items.`; return; }
      return value.map((v, i) => check(spec.of, v, `${path}[${i}]`, errors));
    }
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) { errors[path] = 'Must be an object.'; return; }
      const out = {};
      for (const [k, s] of Object.entries(spec.shape)) {
        const v = check(s, value[k], path ? `${path}.${k}` : k, errors);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    case 'any':
      return value;
    default:
      throw new Error('Unknown validator kind ' + spec.kind);
  }
}

/** Validate input against an object shape; throws 400 with field errors. */
function validate(shape, input) {
  const errors = {};
  const out = check({ kind: 'object', shape }, input || {}, '', errors);
  if (Object.keys(errors).length) throw badRequest('Please correct the highlighted fields.', { fields: errors });
  return out;
}

module.exports = { t, validate };
