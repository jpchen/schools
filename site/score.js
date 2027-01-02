// Scoring model. Pure functions, shared by the site and by scripts/build.mjs (sanity report).
// Every component is a 0..1 value built only from published, sourced data.
// Where a school publishes nothing for a component, a fixed conservative value is used and flagged `imputed`.

export const CRITERIA = [
  { k: 'A', label: 'Academics', hint: 'Test scores, National Merit, national and state rankings' },
  { k: 'F', label: 'Harvard · Stanford · MIT', hint: 'Students enrolling at the three, per year and per graduate' },
  { k: 'M', label: 'Math ceiling', hint: 'Highest math course a student can take' },
  { k: 'V', label: 'Athletics', hint: 'Alumni on current NCAA Division I rosters, in any sport' },
  { k: 'S', label: 'Small classes', hint: 'Average class size, or student–teacher ratio' },
  { k: 'R', label: 'Music & art', hint: 'Depth of the arts program' },
];

// Weight by position in the priority list: the first two count most, and equally; the rest step down.
// Defaults: academics 5, Harvard/Stanford/MIT 5, math ceiling 4, athletics 3, music & art 2, small classes 1.
export const POSITION_WEIGHTS = [5, 5, 4, 3, 2, 1];
export const DEFAULT_ORDER = ['A', 'F', 'M', 'V', 'R', 'S'];

const clamp = x => Math.max(0, Math.min(1, x));

// SAT bands that define academics levels 1..5 in the research rubric; used to place a school within its level.
const SAT_BANDS = { 1: [1000, 1200], 2: [1200, 1300], 3: [1300, 1400], 4: [1400, 1480], 5: [1480, 1560] };
const ACT_BANDS = { 1: [20, 25], 2: [25, 28.5], 3: [28.5, 31.5], 4: [31.5, 33.5], 5: [33.5, 35.5] };

export function hsmStats(s) {
  const h = s.hsm;
  if (!h || !h.years) return null;
  const parts = [h.harvard, h.stanford, h.mit];
  if (parts.every(v => v == null)) return null;
  const total = parts.reduce((a, v) => a + (v || 0), 0);
  const perYear = total / h.years;
  const rate = s.gradClassSize ? perYear / s.gradClassSize : null;
  return { total, perYear, rate, partial: parts.some(v => v == null) || !!h.floor, admit: h.kind === 'admit' };
}

// Division I: half by number of athletes, half by share of the student body that goes on to play
// (rosters span about four graduating classes). Square root, so that a few athletes still register.
export const D1_FULL = { count: 80, share: 0.12 };
export function d1Score(s) {
  const n = s.d1?.n || 0;
  const abs = clamp(n / D1_FULL.count);
  const students = s.enrollmentHS ?? (s.gradClassSize ? 4 * s.gradClassSize : null);
  const blend = students ? 0.5 * abs + 0.5 * clamp(n / students / D1_FULL.share) : abs;
  return Math.sqrt(blend);
}

export function components(s, level = 'hs', { vbOnly = false } = {}) {
  const out = {};

  // Academics: rubric level at mid-band, raised by where a published SAT/ACT average sits inside that band.
  // A published average can only help: levels may rest on other evidence (rankings, National Merit).
  const a = s.academics || {};
  if (a.level == null) out.A = { v: 0.4, imputed: true };
  else {
    let frac = 0.5;
    const sb = SAT_BANDS[a.level], ab = ACT_BANDS[a.level];
    if (a.satAvg != null) frac += 0.5 * clamp((a.satAvg - sb[0]) / (sb[1] - sb[0]));
    else if (a.actAvg != null) frac += 0.5 * clamp((a.actAvg - ab[0]) / (ab[1] - ab[0]));
    out.A = { v: (a.level - 1 + frac) / 5, imputed: false };
  }

  // Harvard + Stanford + MIT: half absolute pipeline (15 a year = full marks), half share of the class (10% = full marks).
  // Square root so that a few a year still registers. Admit counts overstate enrollment, so they are discounted.
  const h = hsmStats(s);
  if (!h) out.F = { v: 0.08, imputed: true };
  else {
    const abs = clamp(h.perYear / 15);
    const blend = h.rate == null ? abs : 0.5 * abs + 0.5 * clamp(h.rate / 0.10);
    out.F = { v: Math.sqrt(blend) * (h.admit ? 0.6 : 1), imputed: false };
  }

  // Math ceiling. Middle school tab uses the 8th-grade ceiling.
  if (level === 'ms' && s.math8 && s.math8.level != null) out.M = { v: s.math8.level / 4, imputed: false };
  else if (s.math && s.math.level != null && level !== 'ms') out.M = { v: s.math.level / 5, imputed: false };
  else out.M = { v: 0.4, imputed: true };

  // Athletics. Default: alumni on current Division I rosters. With `vbOnly`: the boys' volleyball level instead,
  // where unknown counts as none (no program is assumed).
  if (vbOnly) {
    const v = s.volleyball || {};
    out.V = v.level == null ? { v: 0, imputed: true } : { v: v.level / 4, imputed: false };
  } else out.V = { v: d1Score(s), imputed: false };

  // Small classes: 12 or fewer = full marks, 28 = zero. Falls back to student-teacher ratio (6:1 full, 20:1 zero).
  if (s.classSize != null) out.S = { v: clamp((28 - s.classSize) / 16), imputed: false };
  else if (s.studentTeacherRatio != null) out.S = { v: clamp((20 - s.studentTeacherRatio) / 14), imputed: false };
  else out.S = { v: 0.4, imputed: true };

  const r = s.arts || {};
  out.R = r.level == null ? { v: 0.5, imputed: true } : { v: r.level / 3, imputed: false };

  return out;
}

export function fit(comp, weights) {
  let num = 0, den = 0;
  for (const k in weights) { num += weights[k] * comp[k].v; den += weights[k]; }
  return den ? 100 * num / den : 0;
}

// A state's score is the mean fit of its five best schools. Nothing below fifth place counts.
export function stateScore(sortedFits, n = 5) {
  const top = sortedFits.slice(0, n);
  return top.length ? top.reduce((a, b) => a + b, 0) / top.length : null;
}
