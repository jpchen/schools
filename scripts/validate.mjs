#!/usr/bin/env node
// Validates research JSON files against the schema in data/RESEARCH_BRIEF.md.
import fs from 'node:fs';
const files = process.argv.slice(2);
if (!files.length) { console.error('usage: validate.mjs <file...>'); process.exit(2); }
let bad = 0;
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const nn = v => v === null || isNum(v);
const ns = v => v === null || typeof v === 'string';
const lvl = (v, lo, hi) => v === null || (Number.isInteger(v) && v >= lo && v <= hi);
const url = v => v === null || (typeof v === 'string' && /^https?:\/\//.test(v));
for (const f of files) {
  const errs = [];
  let j;
  try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { console.error(`${f}: invalid JSON: ${e.message}`); bad++; continue; }
  if (!/^[A-Z]{2}$/.test(j.state || '')) errs.push('state must be a 2-letter code');
  if (!Array.isArray(j.schools) || !j.schools.length) errs.push('schools must be a non-empty array');
  const ids = new Set();
  for (const s of j.schools || []) {
    const e = m => errs.push(`${s.id || s.name || '?'}: ${m}`);
    if (typeof s.id !== 'string' || !/^[a-z]{2}-[a-z0-9-]+$/.test(s.id)) e('bad id');
    if (ids.has(s.id)) e('duplicate id'); ids.add(s.id);
    for (const k of ['name', 'city', 'grades', 'kind']) if (typeof s[k] !== 'string' || !s[k]) e(`${k} required`);
    if (s.state !== j.state) e('state mismatch');
    if (!['private', 'public'].includes(s.control)) e('control must be private|public');
    if (!['Coed', 'Boys', 'Girls', 'Split'].includes(s.gender)) e('gender');
    if (!['day', 'boarding', 'day+boarding'].includes(s.boarding)) e('boarding');
    for (const k of ['hasHS', 'hasMS', 'hasES']) if (typeof s[k] !== 'boolean') e(`${k} must be boolean`);
    for (const k of ['enrollment', 'enrollmentHS', 'gradClassSize', 'classSize', 'studentTeacherRatio']) if (!nn(s[k] ?? null)) e(`${k} must be number|null`);
    if (!url(s.website ?? null)) e('website');
    const t = s.tuition;
    if (!t || !nn(t.day) || !nn(t.boarding ?? null) || !nn(t.lower ?? null) || !ns(t.year ?? null)) e('tuition shape');
    else if (s.control === 'private' && t.day !== null && t.day < 3000 && t.day !== 0) e('tuition.day looks wrong');
    const h = s.hsm;
    if (!h || !nn(h.harvard) || !nn(h.stanford) || !nn(h.mit) || !nn(h.years ?? null) || !ns(h.window ?? null) || ![null, 'matriculation', 'admit'].includes(h.kind ?? null) || !url(h.source ?? null)) e('hsm shape');
    else if ([h.harvard, h.stanford, h.mit].some(v => v !== null) && (!h.years || !h.window || !h.kind || !h.source)) e('hsm counts need years, window, kind and source');
    const a = s.academics;
    if (!a || !lvl(a.level ?? null, 1, 5) || !nn(a.satAvg ?? null) || !nn(a.actAvg ?? null) || !ns(a.text ?? null)) e('academics shape');
    else { if (a.satAvg !== null && (a.satAvg < 700 || a.satAvg > 1600)) e('satAvg range'); if (a.actAvg !== null && (a.actAvg < 10 || a.actAvg > 36)) e('actAvg range'); }
    const m = s.math;
    if (!m || !lvl(m.level ?? null, 0, 5) || !ns(m.courses ?? null) || !url(m.source ?? null)) e('math shape');
    else if (m.level !== null && !m.source) e('math level needs a source');
    if (s.math8 != null && (!lvl(s.math8.level ?? null, 1, 4) || !ns(s.math8.text ?? null))) e('math8 shape');
    const v = s.volleyball;
    if (!v || !lvl(v.level ?? null, 0, 4) || !ns(v.text ?? null) || !url(v.source ?? null)) e('volleyball shape');
    else if (v.level !== null && v.level >= 1 && !v.source) e('volleyball level >= 1 needs a source');
    const r = s.arts;
    if (!r || !lvl(r.level ?? null, 1, 3) || !ns(r.text ?? null)) e('arts shape');
    if (!s.admitRate || !nn(s.admitRate.pct ?? null)) e('admitRate shape');
    if (!Array.isArray(s.sources) || s.sources.some(x => !x || !url(x.url) || x.url === null)) e('sources must be [{label,url}]');
    else if (!s.sources.length) e('at least one source required');
    if (!Array.isArray(s.dated ?? [])) e('dated must be an array');
    if (!['high', 'medium', 'low'].includes(s.confidence)) e('confidence');
  }
  if (errs.length) { bad++; console.error(`${f}: ${errs.length} problem(s)`); for (const x of errs.slice(0, 60)) console.error('  - ' + x); }
  else console.log(`${f}: OK (${j.schools.length} schools)`);
}
process.exit(bad ? 1 : 0);
