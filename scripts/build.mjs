#!/usr/bin/env node
// Merges data/research/*.json, data/selection/*.json and data/tax.json into the files the site loads,
// then copies site/ to dist/. Prints a ranking sanity report with --report.
import fs from 'node:fs';
import path from 'node:path';
import { components, fit, stateScore, POSITION_WEIGHTS, DEFAULT_ORDER } from '../site/score.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const R = p => path.join(root, p);
const readJSON = p => JSON.parse(fs.readFileSync(p, 'utf8'));

const map = readJSON(R('site/data/map.json'));
const tax = fs.existsSync(R('data/tax.json')) ? readJSON(R('data/tax.json')) : { states: {} };

// Alumni on Division I rosters, counted from the colleges' own roster pages (see the file's `method`).
const ath = fs.existsSync(R('data/athletics.json')) ? readJSON(R('data/athletics.json')) : { schools: {} };

const schools = [], details = {}, seen = new Map();
for (const f of fs.readdirSync(R('data/research')).filter(f => f.endsWith('.json')).sort()) {
  let j;
  try { j = readJSON(R('data/research/' + f)); } catch (e) { console.warn(`skip ${f}: ${e.message}`); continue; }
  for (const s of j.schools || []) {
    if (!s.hasHS && !s.hasMS && !s.hasES) continue;
    if (seen.has(s.id)) { console.warn(`duplicate ${s.id} in ${f} (already in ${seen.get(s.id)})`); continue; }
    seen.set(s.id, f);
    const { sources, verification, ...core } = s;
    // Long prose is only needed when a row is opened, so it ships in the per-state detail file.
    const more = { highlights: s.highlights ?? null, academicsText: s.academics?.text ?? null, tuitionNote: s.tuition?.note ?? null, hsmNote: s.hsm?.note ?? null, admitNote: s.admitRate?.note ?? null };
    const a = core.academics || {};
    delete core.highlights;
    core.academics = { ...a, text: a.nicheRank || a.usNewsRank || a.satAvg || a.actAvg ? undefined : a.text };
    core.tuition = { ...core.tuition, note: undefined };
    core.hsm = { ...core.hsm, note: undefined, source: undefined };
    core.admitRate = { pct: core.admitRate?.pct ?? null };
    for (const k of ['math', 'math8', 'volleyball', 'arts']) if (core[k]) core[k] = { ...core[k], source: undefined };
    delete core.confidence;
    const d1 = ath.schools[s.id];
    core.d1 = d1 ? { n: d1.n, sports: d1.sports } : { n: 0, sports: [] };
    schools.push(core);
    (details[s.state] ||= {})[s.id] = { ...more, d1Colleges: d1?.colleges || [], sources: sources || [], d1Sources: d1?.sources || [], verification: verification || null };
  }
}

const states = {};
for (const code of Object.keys(map.states)) {
  const selFile = R(`data/selection/${code}.json`);
  const sel = fs.existsSync(selFile) ? readJSON(selFile) : null;
  const t = tax.states?.[code] || null;
  states[code] = {
    name: map.states[code].name,
    tax: t ? { rate: t.topRate, starts: t.bracketStarts ?? null, year: t.taxYear ?? null, note: t.note ?? null, source: t.source ?? null } : null,
    volleyball: sel?.volleyballContext ? (({ sanctioned, association, season, source }) => ({ sanctioned, association, season, source }))(sel.volleyballContext) : null,
  };
}

// Empty dist/ in place (rather than removing it) so a running preview server keeps working.
fs.mkdirSync(R('dist'), { recursive: true });
for (const f of fs.readdirSync(R('dist'))) fs.rmSync(R('dist/' + f), { recursive: true, force: true });
fs.cpSync(R('site'), R('dist'), { recursive: true });
fs.mkdirSync(R('dist/data/detail'), { recursive: true });
// The date shown on the page is when the data was last checked, not when the site was built.
const generated = Object.values(details).flatMap(d => Object.values(d)).map(d => d.verification?.date).filter(d => /^\d{4}-\d\d-\d\d$/.test(d || '')).sort().at(-1);
fs.writeFileSync(R('dist/data/schools.json'), JSON.stringify({ generated, athletics: ath.coverage || null, taxSource: tax.source || null, taxAsOf: tax.asOf || null, states, schools }));
for (const [code, d] of Object.entries(details)) fs.writeFileSync(R(`dist/data/detail/${code}.json`), JSON.stringify(d));
const kb = (fs.statSync(R('dist/data/schools.json')).size / 1024).toFixed(0);
console.log(`built dist/: ${schools.length} schools in ${Object.keys(details).length} states, schools.json ${kb} kB`);

if (process.argv.includes('--report')) {
  const w = Object.fromEntries(DEFAULT_ORDER.map((k, i) => [k, POSITION_WEIGHTS[i]]));
  const scored = schools.filter(s => s.hasHS).map(s => ({ s, f: fit(components(s), w) })).sort((a, b) => b.f - a.f);
  console.log('\nTop 30 nationally (default weights):');
  scored.slice(0, 30).forEach((x, i) => console.log(`${String(i + 1).padStart(3)} ${x.f.toFixed(1)}  ${x.s.name} (${x.s.city}, ${x.s.state})`));
  const by = {};
  for (const x of scored) (by[x.s.state] ||= []).push(x.f);
  const st = Object.entries(by).map(([c, fs]) => [c, stateScore(fs), fs.length]).sort((a, b) => b[1] - a[1]);
  console.log('\nStates by top-5 mean:');
  console.log(st.map(([c, v, n], i) => `${i + 1}. ${c} ${v.toFixed(1)} (${n})`).join('  '));
  const miss = k => schools.filter(s => s.hasHS && components(s)[k].imputed).length;
  console.log('\nSchools with no published data, by criterion:', Object.fromEntries(DEFAULT_ORDER.map(k => [k, miss(k)])));
}
