'use strict';
// Markdown section extraction, so skills and agents read one section instead of a whole document.
const fs = require('fs');
const path = require('path');

const slug = (s) => String(s).toLowerCase().replace(/[`*_]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Return the text under the heading whose slug matches (or starts with) `anchor`,
// up to the next heading of the same or higher level. null when not found.
function section(text, anchor) {
  const want = slug(anchor);
  const lines = String(text).replace(/\r/g, '').split('\n');
  let start = -1, level = 0, fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = lines[i].match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (!m) continue;
    if (start >= 0 && m[1].length <= level) return lines.slice(start, i).join('\n').trim();
    if (start < 0) {
      const s = slug(m[2]);
      if (s === want || s.startsWith(want + '-') || s.endsWith('-' + want)) { start = i; level = m[1].length; }
    }
  }
  return start >= 0 ? lines.slice(start).join('\n').trim() : null;
}

function headings(text) {
  return String(text).replace(/\r/g, '').split('\n').filter((l) => /^#{1,3}\s/.test(l));
}

// Resolve "file#anchor" relative to the project root. Small files without an anchor are
// returned whole; large ones return their heading outline so the reader can pick a section.
function resolve(root, ref, maxWhole = 120) {
  const [rel, anchor] = String(ref).split('#');
  const file = path.resolve(root, rel);
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return { ref, missing: true }; }
  if (anchor) {
    const body = section(text, anchor);
    return body == null ? { ref, error: `no heading matching "${anchor}"`, outline: headings(text) } : { ref, body };
  }
  const n = text.split('\n').length;
  if (n <= maxWhole) return { ref, body: text.trim() };
  return { ref, outline: headings(text), note: `${n} lines; ask for a section with ${rel}#<heading>` };
}

module.exports = { section, headings, resolve, slug };
