'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { node } = require('./helpers');

test('overview by default, topic by keyword, all, unknown', () => {
  assert.match(node('help.js', []).out, /^## overview/);
  assert.match(node('help.js', ['l4']).out, /^## automation/);
  assert.match(node('help.js', ['pull', 'request']).out, /## git/);
  const all = node('help.js', ['all']).out;
  for (const t of ['workflow', 'budget', 'team', 'ci', 'testing']) assert.match(all, new RegExp(`## ${t}\\n`));
  assert.match(node('help.js', ['zzz']).out, /No help topic/);
});
