'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { parse } = require('../scripts/lib/yaml');

test('maps, nesting, scalars and comments', () => {
  const y = parse(`# top
a: 1
b: "two # not a comment"
c: true
d: ~
nested:
  x: 0.85   # trailing
  y: 'it''s'
  url: http://example.com/a#b
`);
  assert.deepStrictEqual(y, { a: 1, b: 'two # not a comment', c: true, d: null, nested: { x: 0.85, y: "it's", url: 'http://example.com/a#b' } });
});

test('lists of maps and flow collections', () => {
  const y = parse(`items:
  - id: T-1
    deps: [T-0, "T-x"]
    est: {a: 1, b: 2}
    acc:
      - one
      - two
  - id: T-2
    empty: []
`);
  assert.deepStrictEqual(y.items, [
    { id: 'T-1', deps: ['T-0', 'T-x'], est: { a: 1, b: 2 }, acc: ['one', 'two'] },
    { id: 'T-2', empty: [] },
  ]);
});

test('block scalars', () => {
  const y = parse(`lit: |
  line one
  line two
fold: >-
  a
  b
next: 1
`);
  assert.strictEqual(y.lit, 'line one\nline two\n');
  assert.strictEqual(y.fold, 'a b');
  assert.strictEqual(y.next, 1);
});

test('bad indentation names the line', () => {
  assert.throws(() => parse('a: 1\n    b: 2\n'), /line 2/);
});

test('CRLF input', () => {
  assert.deepStrictEqual(parse('a: 1\r\nb:\r\n  c: x\r\n'), { a: 1, b: { c: 'x' } });
});
