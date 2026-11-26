'use strict';
// Small YAML subset reader so the plugin needs no third-party packages.
// Supports: maps, lists, "- key: v" list maps, flow [a, b] and {a: 1},
// quoted/plain scalars, numbers, booleans, null, comments, | and > blocks.
// Anchors, tags and multi-document files are not supported on purpose.

const KEY = /^("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'[{#-][^:]*?|-[^\s:][^:]*?):(?=\s|$)/;

function stripComment(line) {
  let q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

function unquote(s) {
  s = s.trim();
  if (s[0] === '"') return JSON.parse(s);
  if (s[0] === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

function scalar(s) {
  s = s.trim();
  if (s === '') return null;
  if (s[0] === '"' || s[0] === "'") return unquote(s);
  if (s[0] === '[' || s[0] === '{') return flow(s);
  if (s === 'true' || s === 'false') return s === 'true';
  if (s === 'null' || s === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^-?\d{1,3}(_\d{3})+$/.test(s)) return Number(s.replace(/_/g, ''));
  return s;
}

function flow(src) {
  let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const tok = (stop) => {
    ws();
    let s = '', q = null;
    while (i < src.length) {
      const c = src[i];
      if (q) { s += c; if (c === q) q = null; i++; continue; }
      if (c === '"' || c === "'") { q = c; s += c; i++; continue; }
      if (c === ',' || c === ']' || c === '}' || (stop && c === stop)) break;
      s += c; i++;
    }
    return s.trim();
  };
  const val = () => {
    ws();
    const c = src[i];
    if (c === '[') {
      i++; const a = []; ws();
      if (src[i] === ']') { i++; return a; }
      for (;;) {
        a.push(val()); ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === ']') { i++; return a; }
        throw new Error('bad flow list: ' + src);
      }
    }
    if (c === '{') {
      i++; const o = {}; ws();
      if (src[i] === '}') { i++; return o; }
      for (;;) {
        const k = tok(':');
        if (src[i] !== ':') throw new Error('bad flow map: ' + src);
        i++;
        o[unquote(k)] = val(); ws();
        if (src[i] === ',') { i++; continue; }
        if (src[i] === '}') { i++; return o; }
        throw new Error('bad flow map: ' + src);
      }
    }
    return scalar(tok());
  };
  return val();
}

function parse(text) {
  const raw = String(text).replace(/\r/g, '').split('\n');
  const lines = raw.map((r, n) => {
    const t = stripComment(r);
    if (!t.trim()) return { blank: true, raw: r, n: n + 1 };
    return { ind: t.search(/\S/), text: t.trim(), raw: r, n: n + 1 };
  });
  let i = 0;
  const skip = () => { while (i < lines.length && lines[i].blank) i++; };
  const isItem = (l) => l.text === '-' || l.text.startsWith('- ');
  const fail = (l, msg) => { throw new Error(`yaml line ${l.n}: ${msg}`); };

  function blockScalar(style, ind) {
    const out = [];
    let contentInd = -1;
    while (i < lines.length) {
      const r = lines[i].raw;
      const ri = r.search(/\S/);
      if (ri === -1) { out.push(''); i++; continue; }
      if (ri <= ind) break;
      if (contentInd < 0) contentInd = ri;
      out.push(r.slice(contentInd)); i++;
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    const body = style[0] === '>' ? out.join(' ').replace(/ {2,}/g, ' ') : out.join('\n');
    return style.endsWith('-') ? body : body + '\n';
  }

  function block() {
    skip();
    if (i >= lines.length) return null;
    const l = lines[i];
    return isItem(l) ? list(l.ind) : map(l.ind);
  }

  function list(ind) {
    const a = [];
    for (;;) {
      skip();
      if (i >= lines.length) break;
      const l = lines[i];
      if (l.ind !== ind || !isItem(l)) { if (l.ind > ind) fail(l, 'unexpected indent'); break; }
      const rest = l.text === '-' ? '' : l.text.slice(2).trim();
      if (rest === '') { i++; a.push(block()); continue; }
      if (KEY.test(rest)) {
        const off = l.text.indexOf(rest);
        lines[i] = { ind: ind + off, text: rest, raw: l.raw, n: l.n };
        a.push(map(ind + off));
        continue;
      }
      i++;
      a.push(rest === '|' || rest === '>' ? blockScalar(rest, ind) : scalar(rest));
    }
    return a;
  }

  function map(ind) {
    const o = {};
    for (;;) {
      skip();
      if (i >= lines.length) break;
      const l = lines[i];
      if (l.ind < ind || (l.ind === ind && isItem(l))) break;
      if (l.ind > ind) fail(l, 'unexpected indent');
      const m = l.text.match(KEY);
      if (!m) fail(l, 'expected "key: value"');
      const key = unquote(m[1]);
      const rest = l.text.slice(m[0].length).trim();
      i++;
      if (rest === '') {
        skip();
        const nx = lines[i];
        o[key] = nx && (nx.ind > ind || (nx.ind === ind && isItem(nx))) ? block() : null;
      } else if (/^[|>]-?$/.test(rest)) {
        o[key] = blockScalar(rest, ind);
      } else {
        o[key] = scalar(rest);
      }
    }
    return o;
  }

  const v = block();
  return v == null ? {} : v;
}

module.exports = { parse };
