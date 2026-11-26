#!/usr/bin/env node
'use strict';
// Print sweet help. No argument: overview. "all": everything. Otherwise the topic whose
// name or keywords match each word given, so help text never has to be read into context first.
const fs = require('fs');
const path = require('path');

const text = fs.readFileSync(path.join(__dirname, '..', 'references', 'help.md'), 'utf8').replace(/\r/g, '');
const sections = text.split(/^## /m).slice(1).map((s) => {
  const [head, ...rest] = s.split('\n');
  const kw = (rest[0] || '').startsWith('keywords:') ? rest.shift().slice(9).split(',').map((k) => k.trim().toLowerCase()) : [];
  return { name: head.trim().toLowerCase(), kw, body: rest.join('\n').trim() };
});
const words = process.argv.slice(2).join(' ').toLowerCase().replace(/^\/?sweet:?/, '').split(/[\s,]+/).filter(Boolean);
const show = (s) => console.log(`## ${s.name}\n${s.body}\n`);

if (!words.length) show(sections[0]);
else if (words[0] === 'all') sections.forEach(show);
else {
  const hits = sections.filter((s) => words.some((w) => s.name === w || s.kw.includes(w)));
  const loose = hits.length ? hits : sections.filter((s) => words.some((w) => s.name.includes(w) || s.kw.some((k) => k.includes(w))));
  if (loose.length) loose.forEach(show);
  else console.log(`No help topic for "${words.join(' ')}". Topics: ${sections.map((s) => s.name).join(', ')}`);
}
