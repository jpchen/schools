import { CRITERIA, POSITION_WEIGHTS, DEFAULT_ORDER, components, fit, stateScore, hsmStats } from './score.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (typeof u === 'string' && /^https?:\/\//i.test(u) ? esc(u) : null);
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const EASE = 'cubic-bezier(.2,.7,.2,1)';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CURRENT_YEAR = '2026-27';
const CALLOUTS = ['VT', 'NH', 'MA', 'RI', 'CT', 'NJ', 'DE', 'MD', 'DC'];
const PAGE = 40;

const S = {
  order: [...DEFAULT_ORDER], weights: {}, taxMin: 0, taxMax: 15,
  sel: null, lvl: 'hs', ctl: '', gender: '', board: '', span: '', vb: '', q: '', vbOnly: false,
  sortK: 'fit', sortD: -1, limit: PAGE, open: new Set(),
};
let DATA, MAP, stateStats = {}, detailCache = {}, hot = null;
const resetWeights = () => { S.order.forEach((k, i) => (S.weights[k] = POSITION_WEIGHTS[i])); };
resetWeights();

/* ---------- data ---------- */
const scoreAll = () => { for (const s of DATA.schools) s._c = { hs: components(s, 'hs', S), ms: components(s, 'ms', S), es: components(s, 'es', S) }; };
const labelOf = k => (k === 'V' && S.vbOnly ? 'Boys’ volleyball' : CRITERIA.find(c => c.k === k).label);
async function load() {
  const [d, m] = await Promise.all([fetch('data/schools.json').then(r => r.json()), fetch('data/map.json').then(r => r.json())]);
  DATA = d; MAP = m;
  DATA.states.DC.name = 'Washington, DC';
  scoreAll();
  const nStates = new Set(DATA.schools.map(s => s.state).filter(c => c !== 'DC')).size;
  const nPub = DATA.schools.filter(s => s.control === 'public').length;
  $('lede').textContent = `${DATA.schools.length} schools in ${nStates} states and DC: ${DATA.schools.length - nPub} private and ${nPub} public, ranked together on academics, Harvard / Stanford / MIT placement, math ceiling, class size, arts and athletics. Every figure is sourced. Reorder the priorities and the whole map re-ranks.`;
  $('compiled').textContent = `Research compiled ${fmtDate(DATA.generated)}. Tax rates: top marginal state rate on wage income${DATA.taxAsOf ? ', ' + DATA.taxAsOf : ''}.`;
  const at = DATA.athletics;
  if (at) $('d1Note').textContent = `Counted from ${at.teams.toLocaleString()} current team rosters at ${at.collegesRead} of ${at.collegesTotal} Division I colleges, read ${fmtDate(at.asOf)}, matching each athlete’s listed high school and hometown.${at.notRead.length ? ` Not readable: ${at.notRead.join(', ')}.` : ''} Some athletes list no high school, so counts are a floor.`;
  buildMap(); buildPrio(); bind();
  const h = location.hash.slice(1).toUpperCase();
  if (DATA.states[h]) S.sel = h;
  update();
}
const fmtDate = iso => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

/* ---------- compute ---------- */
const taxOK = code => { const t = DATA.states[code]?.tax; return !t || t.rate == null || (t.rate >= S.taxMin && t.rate <= S.taxMax); };
function compute() {
  for (const s of DATA.schools) { s._hs = fit(s._c.hs, S.weights); s._fit = S.lvl === 'hs' ? s._hs : fit(s._c[S.lvl], S.weights); }
  const by = {};
  for (const s of DATA.schools) if (s.hasHS && (!S.ctl || s.control === S.ctl)) (by[s.state] ||= []).push(s);
  stateStats = {};
  for (const code in DATA.states) {
    const list = (by[code] || []).sort((a, b) => b._hs - a._hs);
    stateStats[code] = { code, list, n: list.length, score: stateScore(list.map(s => s._hs)), in: taxOK(code), rank: null };
  }
  const ranked = Object.values(stateStats).filter(x => x.in && x.score != null).sort((a, b) => b.score - a.score);
  ranked.forEach((x, i) => (x.rank = i + 1));
  return ranked;
}

/* ---------- map ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent?.appendChild(e); return e; };
function buildMap() {
  const svg = $('map');
  svg.setAttribute('viewBox', '0 0 990 610');
  const gS = el('g', {}, svg), gL = el('g', {}, svg), gC = el('g', {}, svg);
  for (const [code, st] of Object.entries(MAP.states)) {
    el('path', { d: st.d, class: 'st', 'data-code': code, tabindex: 0, role: 'button', 'aria-label': st.name }, gS);
    if (!CALLOUTS.includes(code) && st.w > 30 && st.h > 22) {
      const dx = { FL: 12, LA: -8, MI: 12, ID: 0, CA: -4, KY: 6, HI: 0 }[code] || 0, dy = { FL: 0, LA: 0, MI: 22, ID: 16, HI: 0 }[code] || 0;
      el('text', { x: st.c[0] + dx, y: st.c[1] + dy, class: 'lbl', 'data-lbl': code }, gL).textContent = code;
    }
  }
  CALLOUTS.forEach((code, i) => {
    const st = MAP.states[code], x = 946, y = 150 + i * 27;
    el('line', { x1: st.c[0], y1: st.c[1], x2: x, y2: y + 10, class: 'lead' }, gC);
    const g = el('g', { class: 'co' }, gC);
    el('rect', { x, y, width: 38, height: 21, class: 'st', 'data-code': code, tabindex: -1, 'aria-hidden': 'true' }, g);
    el('text', { x: x + 19, y: y + 11, class: 'lbl', 'data-lbl': code }, g).textContent = code;
  });
  const frame = $('mapFrame'), tip = $('tip');
  const codeOf = e => e.target.closest?.('[data-code]')?.dataset.code;
  svg.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const c = codeOf(e);
    if (!c) return hideTip();
    showTip(c);
    const r = frame.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = e.clientX - r.left + 16, y = e.clientY - r.top + 16;
    if (x + tw > r.width) x = e.clientX - r.left - tw - 16;
    if (e.clientY + th + 24 > innerHeight) y = e.clientY - r.top - th - 12;
    tip.style.left = Math.max(0, x) + 'px'; tip.style.top = y + 'px';
  });
  svg.addEventListener('pointerleave', hideTip);
  svg.addEventListener('click', e => { const c = codeOf(e); if (c) selectState(c, true); });
  svg.addEventListener('keydown', e => { const c = codeOf(e); if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectState(c, true); } });
  svg.addEventListener('focusin', e => {
    const c = codeOf(e); if (!c || !e.target.matches(':focus-visible')) return;
    showTip(c);
    const r = frame.getBoundingClientRect(), b = e.target.getBoundingClientRect();
    tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, b.left - r.left + b.width / 2)) + 'px';
    tip.style.top = b.bottom - r.top + 8 + 'px';
  });
  svg.addEventListener('focusout', hideTip);
}
function setHot(code) {
  if (hot === code) return;
  document.querySelectorAll('.hot').forEach(n => n.classList.remove('hot'));
  hot = code;
  if (code) document.querySelectorAll(`[data-code="${code}"]`).forEach(n => n.classList.add('hot'));
}
function hideTip() { $('tip').hidden = true; setHot(null); }
function taxLine(t) {
  if (!t || t.rate == null) return 'Tax rate not available';
  if (t.rate === 0) return 'No state income tax on wages';
  return `Top income tax rate <b>${+t.rate.toFixed(2)}%</b>${t.starts ? ` over ${money(t.starts)}` : ''}`;
}
function showTip(code) {
  const tip = $('tip');
  if (hot === code && !tip.hidden) return;
  setHot(code);
  const st = DATA.states[code], x = stateStats[code];
  const top = x.list.slice(0, 3);
  tip.innerHTML = `<div class="tip-top"><h4>${esc(st.name)}</h4><span class="tip-rank">${x.rank ? `#${x.rank} · ${x.score.toFixed(0)}` : x.n ? 'Filtered out' : 'No data'}</span></div>
    <p class="tip-tax">${taxLine(st.tax)}</p>
    ${top.length ? `<ol>${top.map((s, i) => `<li><i>${i + 1}</i><span><b>${esc(s.name)}</b><small>${esc(s.city)} · ${s.control === 'public' ? 'Public' : 'Private'}</small></span><em>${s._hs.toFixed(0)}</em></li>`).join('')}</ol>` : '<p class="muted">No schools match the current filter.</p>'}`;
  tip.hidden = false;
}
function paintMap(ranked) {
  const lo = ranked.length ? ranked[ranked.length - 1].score : 0, hi = ranked.length ? ranked[0].score : 1;
  for (const code in stateStats) {
    const x = stateStats[code];
    const t = x.rank ? (hi > lo ? (x.score - lo) / (hi - lo) : 1) : null;
    document.querySelectorAll(`#map [data-code="${code}"]`).forEach(n => {
      n.classList.toggle('out', !x.in && x.n > 0);
      n.classList.toggle('nodata', x.n === 0);
      n.classList.toggle('sel', S.sel === code);
      n.style.fill = t == null ? '' : `color-mix(in oklab, var(--map-hi) ${(Math.pow(t, 1.15) * 100).toFixed(1)}%, var(--map-lo))`;
      if (n.tagName === 'path') n.setAttribute('aria-label', `${DATA.states[code].name}${x.rank ? `, ranked ${x.rank}` : ''}`);
    });
    document.querySelectorAll(`#map [data-lbl="${code}"]`).forEach(n => { n.classList.toggle('inv', t != null && t > 0.5); n.classList.toggle('dim', t == null); });
  }
}

/* ---------- FLIP list rendering ---------- */
function flipRender(container, html) {
  const before = new Map();
  if (!reduceMotion) for (const n of container.children) { const r = n.getBoundingClientRect(); before.set(n.dataset.id, { x: r.left, y: r.top, w: n.querySelector('[data-w]')?.style.width }); }
  container.innerHTML = html;
  if (reduceMotion) return;
  const vh = innerHeight;
  for (const n of container.children) {
    const b = before.get(n.dataset.id), r = n.getBoundingClientRect();
    if (r.top > vh + 200 || r.bottom < -200) continue;
    if (!b) { if (before.size) n.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE }); continue; }
    const dx = b.x - r.left, dy = b.y - r.top;
    if (dx || dy) n.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: EASE });
    const bar = n.querySelector('[data-w]');
    if (bar && b.w && b.w !== bar.style.width) bar.animate([{ width: b.w }, { width: bar.style.width }], { duration: 420, easing: EASE });
  }
}

/* ---------- state ranking list ---------- */
function paintStates(ranked) {
  const out = Object.values(stateStats).filter(x => !x.in && x.score != null).sort((a, b) => b.score - a.score);
  const hi = ranked[0]?.score || 100;
  const li = (x, dim) => `<li data-id="${x.code}" class="${dim ? 'out' : ''}"><button type="button" data-code="${x.code}" class="${S.sel === x.code ? 'sel' : ''}">
    <span class="si">${x.rank ?? '–'}</span><span class="sn">${esc(DATA.states[x.code].name)}<small>${taxShort(DATA.states[x.code].tax)}</small></span>
    <span class="sb"><i data-w style="width:${Math.max(3, (x.score / hi) * 100).toFixed(1)}%"></i></span><span class="ss">${x.score.toFixed(0)}</span></button></li>`;
  flipRender($('srank'), ranked.map(x => li(x)).join('') + out.map(x => li(x, true)).join(''));
  const who = S.ctl ? S.ctl + ' schools' : 'schools. Percentages are top income tax rates';
  $('statesNote').textContent = `Average fit of each state’s five best ${who}.${out.length ? ` ${out.length} outside the tax filter.` : ''}`;
  $('mapCaption').textContent = `${matchMedia('(hover: none)').matches ? 'Tap one to open it.' : 'Hover for top schools, click to open.'}`;
}
const taxShort = t => (!t || t.rate == null ? '' : `${+t.rate.toFixed(2)}%`);

/* ---------- priorities ---------- */
const GRIP = '<svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>';
function buildPrio() {
  const ol = $('prio');
  ol.innerHTML = S.order.map(k => { const c = CRITERIA.find(c => c.k === k); return `<li data-k="${k}" title="${esc(c.hint)}"><button class="hdl" type="button" aria-label="Reorder ${esc(c.label)}. Use arrow keys to move.">${GRIP}</button><span class="pl">${esc(c.label)}</span><input type="range" min="0" max="5" step="1" aria-label="${esc(c.label)} weight"><output></output>${k === 'V' ? '<label class="sw"><input type="checkbox" role="switch" id="vbOnly"><i aria-hidden="true"></i>Boys’ volleyball only</label>' : ''}</li>`; }).join('');
  syncPrio();
}
function syncPrio() {
  [...$('prio').children].forEach((li, i) => {
    const w = S.weights[li.dataset.k], inp = li.querySelector('input[type=range]');
    inp.value = w; inp.style.setProperty('--p', w * 20 + '%');
    li.querySelector('output').textContent = w;
    li.classList.toggle('primary', i < 2 && w === Math.max(...Object.values(S.weights)) && w > 0);
  });
}
function commitOrder() {
  S.order = [...$('prio').children].map(li => li.dataset.k);
  resetWeights(); syncPrio(); update();
}
function moveItem(li, dir) {
  const sib = dir < 0 ? li.previousElementSibling : li.nextElementSibling;
  if (!sib) return false;
  const s0 = sib.offsetTop;
  dir < 0 ? sib.before(li) : sib.after(li);
  if (!reduceMotion) sib.animate([{ transform: `translateY(${s0 - sib.offsetTop}px)` }, { transform: 'none' }], { duration: 200, easing: EASE });
  return true;
}
function bindPrio() {
  const ol = $('prio');
  let drag = null;
  ol.addEventListener('pointerdown', e => {
    const h = e.target.closest('.hdl'); if (!h) return;
    const li = h.closest('li');
    drag = { li, y: e.clientY, moved: false };
    h.setPointerCapture(e.pointerId); li.classList.add('drag'); e.preventDefault();
  });
  ol.addEventListener('pointermove', e => {
    if (!drag) return;
    const { li } = drag;
    let dy = e.clientY - drag.y;
    const prev = li.previousElementSibling, next = li.nextElementSibling;
    if (dy < 0 && prev && -dy > prev.offsetHeight / 2) { const t0 = li.offsetTop; moveItem(li, -1); drag.y += li.offsetTop - t0; drag.moved = true; }
    else if (dy > 0 && next && dy > next.offsetHeight / 2) { const t0 = li.offsetTop; moveItem(li, 1); drag.y += li.offsetTop - t0; drag.moved = true; }
    dy = e.clientY - drag.y;
    const max = ol.offsetHeight - li.offsetTop - li.offsetHeight, min = -li.offsetTop;
    li.style.transform = `translateY(${Math.max(min - 6, Math.min(max + 6, dy))}px)`;
  });
  const end = () => {
    if (!drag) return;
    const { li, moved } = drag; drag = null;
    const from = li.style.transform; li.style.transform = ''; li.classList.remove('drag');
    if (!reduceMotion) li.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: EASE });
    if (moved) commitOrder();
  };
  ol.addEventListener('pointerup', end); ol.addEventListener('pointercancel', end);
  ol.addEventListener('keydown', e => {
    const h = e.target.closest('.hdl'); if (!h || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (moveItem(h.closest('li'), e.key === 'ArrowUp' ? -1 : 1)) { commitOrder(); h.focus(); }
  });
  ol.addEventListener('input', e => {
    const li = e.target.closest('li'); if (!li || e.target.type !== 'range') return;
    S.weights[li.dataset.k] = +e.target.value; syncPrio(); schedule();
  });
  $('vbOnly').addEventListener('change', e => setVbOnly(e.target.checked));
  $('resetW').addEventListener('click', () => { if (S.vbOnly) { $('vbOnly').checked = false; S.vbOnly = false; scoreAll(); } S.order = [...DEFAULT_ORDER]; resetWeights(); flipPrioTo(S.order); update(); });
}
function setVbOnly(on) { S.vbOnly = on; scoreAll(); update(); }
function flipPrioTo(order) {
  const ol = $('prio'), tops = new Map([...ol.children].map(li => [li, li.offsetTop]));
  order.forEach(k => ol.appendChild(ol.querySelector(`[data-k="${k}"]`)));
  if (!reduceMotion) for (const [li, t] of tops) if (t !== li.offsetTop) li.animate([{ transform: `translateY(${t - li.offsetTop}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
  syncPrio();
}

/* ---------- tax filter ---------- */
function syncTax() {
  const { taxMin: a, taxMax: b } = S;
  $('taxMin').value = a; $('taxMax').value = b;
  $('taxFill').style.left = (a / 15) * 100 + '%'; $('taxFill').style.right = (1 - b / 15) * 100 + '%';
  $('taxOut').textContent = a === 0 && b >= 15 ? 'Any rate' : b === 0 ? 'No income tax' : a === 0 ? `Up to ${b}%` : b >= 15 ? `${a}% and up` : `${a}% to ${b}%`;
  for (const btn of $('taxChips').children) btn.setAttribute('aria-pressed', +btn.dataset.min === a && +btn.dataset.max === b);
}

/* ---------- explorer ---------- */
const pips = (n, of) => `<span class="lv" role="img" aria-label="${n} of ${of}">${Array.from({ length: of }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const none = t => `<span class="imp">${t}</span>`;
function visible() {
  const q = S.q.trim().toLowerCase();
  const flag = { hs: 'hasHS', ms: 'hasMS', es: 'hasES' }[S.lvl];
  return DATA.schools.filter(s => s[flag]
    && (S.sel ? s.state === S.sel : taxOK(s.state))
    && (!S.ctl || s.control === S.ctl)
    && (!S.gender || s.gender === S.gender || (s.gender === 'Split' && S.gender !== 'Coed'))
    && (!S.board || (S.board === 'day' ? s.boarding === 'day' : s.boarding !== 'day'))
    && (!S.span || (S.span === 'k12' ? s.hasES && s.hasHS : s.hasHS && !s.hasMS && !s.hasES))
    && (!S.vb || (s.volleyball?.level ?? 0) >= +S.vb)
    && (!q || `${s.name} ${s.city} ${s.state} ${DATA.states[s.state].name} ${s.kind}`.toLowerCase().includes(q)));
}
const sortVal = {
  rank: s => -s._fit, fit: s => s._fit, name: s => s.name,
  tuition: s => (s.control === 'public' ? 0 : s.tuition?.day ?? s.tuition?.boarding ?? null),
  A: s => (s._c.hs.A.imputed ? null : s._c.hs.A.v), F: s => { const h = hsmStats(s); return h ? h.perYear : null; },
  M: s => (S.lvl === 'ms' ? s.math8?.level : s.math?.level) ?? null, V: s => (S.vbOnly ? s.volleyball?.level ?? null : s.d1?.n ?? 0),
  S: s => (s.classSize != null ? -s.classSize : s.studentTeacherRatio != null ? -s.studentTeacherRatio - 100 : null), R: s => s.arts?.level ?? null,
};
function tuitionCell(s) {
  const t = s.tuition || {};
  if (s.control === 'public') return '<b>Free</b><span class="sub">public</span>';
  const main = S.lvl !== 'hs' && t.lower != null ? t.lower : t.day;
  const old = main == null && t.boarding == null ? '' : !t.year ? '<span class="old">year not stated</span>' : t.year === CURRENT_YEAR ? '' : `<span class="${t.year < CURRENT_YEAR ? 'old' : 'muted small'}">${esc(t.year)}</span>`;
  let h = main != null ? `<b>${money(main)}</b>` : t.boarding != null ? '' : none('Not published');
  if (S.lvl !== 'hs' && t.lower != null && t.day != null) h += `<span class="sub">lowest grade · ${money(t.day)} in 12th</span>`;
  if (t.boarding != null) h += `<span class="sub">${main != null ? 'Boarding ' : ''}<b>${money(t.boarding)}</b>${main != null ? '' : ' boarding'}</span>`;
  return h + (old ? ` ${old}` : '');
}
function hsmCell(s) {
  const h = hsmStats(s);
  if (!h) return none('Not published');
  const m = s.hsm, f = v => (v == null ? '–' : v);
  return `<b>${h.total}${h.partial ? '+' : ''}</b> <span class="muted">${f(m.harvard)} / ${f(m.stanford)} / ${f(m.mit)}</span><span class="sub">${esc(m.window || '')}${m.years > 1 ? ` · ${h.perYear.toFixed(1)} a year` : ''}${h.rate != null ? ` · ${(h.rate * 100).toFixed(1)}% of class` : ''}${h.admit ? ' · <span class="imp">admits, not enrolled</span>' : ''}</span>`;
}
function acadCell(s) {
  const a = s.academics || {};
  if (a.level == null) return none('No published data');
  const bits = [a.satAvg && `SAT ${a.satAvg}`, a.actAvg && `ACT ${a.actAvg}`, a.nationalMerit?.semifinalists != null && `${a.nationalMerit.semifinalists} Merit semifinalists${a.nationalMerit.year ? ` (${a.nationalMerit.year})` : ''}`].filter(Boolean).join(' · ');
  return `${pips(a.level, 5)}<span class="txt">${bits ? `<b>${esc(bits)}</b>. ` : ''}${esc(a.nicheRank || a.usNewsRank || a.text || '')}</span>`;
}
function mathCell(s) {
  if (S.lvl === 'ms') { const m = s.math8; return m && m.level != null ? `${pips(m.level, 4)}<span class="txt">${esc(m.text || '')}</span>` : none('8th-grade math not published'); }
  const m = s.math || {};
  if (m.level == null) return none('Catalog not found');
  return `${pips(m.level, 5)}<span class="txt">${esc(m.courses || '')}${m.via ? ` <span class="muted">(${esc(m.via)})</span>` : ''}</span>`;
}
function d1Cell(s) {
  const d = s.d1;
  if (!d?.n) return '<span class="muted txt">None found on current rosters</span>';
  const more = d.sports.length - 3;
  return `<b>${d.n}</b> <span class="muted">on D1 rosters</span><span class="sub">${esc(d.sports.slice(0, 3).map(([k, n]) => `${k} ${n}`).join(' · '))}${more > 0 ? ` · ${more} more` : ''}</span>`;
}
function vbCell(s) {
  const v = s.volleyball || {};
  if (v.level == null) return none('Could not confirm a team');
  if (v.level === 0) return `<span class="muted txt">${esc(v.text || 'No boys’ team')}</span>`;
  return `${pips(v.level, 4)}<span class="txt">${esc(v.text || 'Fields a team')}</span>`;
}
const classCell = s => (s.classSize != null ? `<b>${s.classSize}</b>${s.studentTeacherRatio != null ? `<span class="sub">${s.studentTeacherRatio}:1</span>` : ''}` : s.studentTeacherRatio != null ? `<span class="muted">${s.studentTeacherRatio}:1 ratio</span>` : none('–'));
const artsCell = s => { const r = s.arts || {}; return r.level == null ? none('Not found') : `${pips(r.level, 3)}<span class="txt">${esc(r.text || '')}</span>`; };
function tags(s) {
  const t = [`<span class="tag ${s.control}">${s.control === 'public' ? 'Public' : 'Private'}</span>`];
  if (s.gender !== 'Coed') t.push(`<span class="tag">${s.gender === 'Split' ? 'Boys / girls taught separately' : s.gender + ' only'}</span>`);
  if (s.boarding !== 'day') t.push(`<span class="tag">${s.boarding === 'boarding' ? 'Boarding' : 'Day + boarding'}</span>`);
  if (s.hasES && s.hasHS) t.push('<span class="tag">K-12</span>');
  return t.join('');
}
function rowHTML(s) {
  const open = S.open.has(s.id);
  return `<tr class="row${open ? ' open' : ''}" data-id="${esc(s.id)}" tabindex="0" aria-expanded="${open}">
    <td class="num rk">${s._rank}</td><td class="num fit"><b>${s._fit.toFixed(0)}</b></td>
    <td class="school"><b>${esc(s.name)}</b><span class="sub">${esc(s.city)}, ${s.state} · ${esc(s.kind)} · ${esc(s.grades)}</span><div class="tags">${tags(s)}</div></td>
    <td class="num tu" data-l="Tuition"><div>${tuitionCell(s)}</div></td>
    <td class="cell" data-l="Academics"><div>${acadCell(s)}</div></td>
    <td class="cell" data-l="Harvard / Stanford / MIT"><div>${hsmCell(s)}</div></td>
    <td class="cell" data-l="${S.lvl === 'ms' ? '8th-grade math' : 'Highest math'}"><div>${mathCell(s)}</div></td>
    <td class="cell" data-l="${S.vbOnly ? 'Boys’ volleyball' : 'D1 athletes'}"><div>${S.vbOnly ? vbCell(s) : d1Cell(s)}</div></td>
    <td class="num cs" data-l="Class size"><div>${classCell(s)}</div></td>
    <td class="cell" data-l="Music &amp; art"><div>${artsCell(s)}</div></td></tr>${open ? detailHTML(s) : ''}`;
}
function detailHTML(s) {
  const c = s._c[S.lvl], d = detailCache[s.state]?.[s.id];
  const meters = S.order.map(k => `<div class="meter${c[k].imputed ? ' imputed' : ''}"><span>${esc(labelOf(k))}</span><u><i style="width:${(c[k].v * 100).toFixed(0)}%"></i></u><em>${(c[k].v * 100).toFixed(0)}</em></div>`).join('');
  const a = s.academics || {}, facts = [];
  if (s.selective) facts.push(`Admission: ${s.selective}`);
  if (s.enrollment) facts.push(`${s.enrollment.toLocaleString()} students${s.enrollmentHS ? ` (${s.enrollmentHS.toLocaleString()} in grades 9-12)` : ''}`);
  if (s.gradClassSize) facts.push(`About ${s.gradClassSize} graduates a year`);
  if (s.religion) facts.push(s.religion);
  if (s.admitRate?.pct != null) facts.push(`Admit rate ${s.admitRate.pct}%${d?.admitNote ? ` (${d.admitNote})` : ''}`);
  if (a.apCount != null) facts.push(`${a.apCount} AP courses`);
  if (a.nicheRank) facts.push(`Niche: ${a.nicheRank}`);
  if (a.usNewsRank) facts.push(`US News: ${a.usNewsRank}`);
  if (s.hasMS && s.math8?.text && S.lvl !== 'ms') facts.push(`8th-grade math: ${s.math8.text}`);
  if (d?.tuitionNote) facts.push(`Tuition note: ${d.tuitionNote}`);
  if (d?.hsmNote) facts.push(`College counts: ${d.hsmNote}`);
  if (s.d1?.n) facts.push(`Division I athletes by sport: ${s.d1.sports.map(([k, n]) => `${k} ${n}`).join(', ')}`);
  if (d?.d1Colleges?.length) facts.push(`Playing at: ${d.d1Colleges.map(([c, n]) => (n > 1 ? `${c} (${n})` : c)).join(', ')}`);
  if (s.volleyball?.text) facts.push(`Boys’ volleyball: ${s.volleyball.text}`);
  if (s.dated?.length) facts.push(`Older data: ${s.dated.join(', ')}`);
  const site = safeUrl(s.website);
  const links = list => list.map(x => { const u = safeUrl(x.url); return u ? `<li><a href="${u}" target="_blank" rel="noopener noreferrer">${esc(x.label || x.url)}</a></li>` : ''; }).join('');
  const src = d ? links(d.sources) : '<li class="muted">Loading…</li>';
  const rosters = d?.d1Sources?.length ? `<details><summary>${d.d1Sources.length} Division I team roster${d.d1Sources.length > 1 ? 's' : ''}</summary><ul>${links(d.d1Sources)}</ul></details>` : '';
  const v = d?.verification;
  const ver = d ? (v ? `Independently re-checked against its sources${v.date ? ` on ${fmtDate(v.date)}` : ''}.${v.changes?.length ? ` ${v.changes.length} correction${v.changes.length > 1 ? 's' : ''} made.` : ''}` : 'Not yet independently re-checked.') : '';
  return `<tr class="detail" data-for="${esc(s.id)}"><td colspan="10"><div class="dt">
    <div><h5>Score breakdown</h5>${meters}<p class="muted small" style="margin-top:6px">Amber bars use a fixed value because nothing is published.</p></div>
    <div><h5>About</h5>${d?.highlights ? `<p>${esc(d.highlights)}</p>` : ''}${d?.academicsText ? `<p>${esc(d.academicsText)}</p>` : ''}<ul>${facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>${site ? `<p><a href="${site}" target="_blank" rel="noopener noreferrer">School website ↗</a></p>` : ''}</div>
    <div><h5>Sources</h5><ul>${src}</ul>${rosters}<p class="muted small" style="margin-top:6px">${ver}</p></div></div></td></tr>`;
}
async function toggleRow(id, forceOpen) {
  const s = DATA.schools.find(x => x.id === id); if (!s) return;
  if (S.open.has(id) && !forceOpen) S.open.delete(id); else S.open.add(id);
  paintTable();
  if (S.open.has(id) && !detailCache[s.state]) {
    try { detailCache[s.state] = await fetch(`data/detail/${s.state}.json`).then(r => r.json()); } catch { detailCache[s.state] = {}; }
    paintTable();
  }
}
let rowsCache = [];
function paintExplorer() {
  const rows = visible().sort((a, b) => b._fit - a._fit);
  rows.forEach((s, i) => (s._rank = i + 1));
  const st = S.sel ? DATA.states[S.sel] : null, x = S.sel ? stateStats[S.sel] : null;
  const lvlName = { hs: 'high schools', ms: 'middle schools', es: 'elementary schools' }[S.lvl];
  $('exEyebrow').textContent = st ? (x.rank ? `Ranked #${x.rank} of ${Object.values(stateStats).filter(v => v.rank).length} states` : 'State') : 'All states';
  $('exTitle').textContent = st ? `The best ${lvlName} in ${st.name}` : `The best ${lvlName} in the country`;
  $('allStates').hidden = !st;
  const facts = [];
  if (st) {
    if (x.score != null) facts.push([x.score.toFixed(0), `State score: average of its top ${Math.min(5, x.n)} ${S.ctl || ''} schools`]);
    const t = st.tax;
    if (t && t.rate != null) facts.push([t.rate === 0 ? 'No income tax' : `${+t.rate.toFixed(2)}%`, `${t.rate === 0 ? 'on wages' : `top marginal income tax rate${t.starts ? `, over ${money(t.starts)}` : ''}`}${t.year ? ` (${t.year})` : ''}`]);
    const v = st.volleyball;
    if (S.vbOnly && v && typeof v === 'object') facts.push([v.sanctioned ? 'Sanctioned' : 'Not sanctioned', `Boys’ volleyball as a state high school sport${v.association ? ` (${v.association})` : ''}${v.season ? `. Season: ${v.season}` : ''}`]);
    facts.push([String(rows.length), `${lvlName} researched here: ${rows.filter(s => s.control === 'private').length} private, ${rows.filter(s => s.control === 'public').length} public`]);
  }
  const fKey = JSON.stringify(facts);
  if ($('facts').dataset.k !== fKey) { $('facts').dataset.k = fKey; $('facts').innerHTML = facts.map(([b, t], i) => `<div class="fact" style="animation-delay:${i * 50}ms"><b>${esc(b)}</b><span>${esc(t)}</span></div>`).join(''); }
  const top = rows.slice(0, 10), hi = 100;
  flipRender($('rank'), top.map(s => { const h = hsmStats(s); return `<li data-id="${esc(s.id)}"><span class="i">${s._rank}</span><span class="nm"><b>${esc(s.name)}</b><small>${esc(s.city)}${S.sel ? '' : ', ' + s.state} · ${s.control === 'public' ? 'Public' : s.tuition?.day != null ? money(s.tuition.day) : s.tuition?.boarding != null ? money(s.tuition.boarding) + ' boarding' : 'Private'}${S.lvl === 'hs' && h ? ` · H/S/M ${h.perYear.toFixed(1)} a year` : ''}</small></span><span class="track"><div class="bar ${s.control}" data-w style="width:${Math.max(3, (s._fit / hi) * 100).toFixed(1)}%"></div></span><span class="sc">${s._fit.toFixed(0)}</span></li>`; }).join('') || '<li class="empty">No schools match these filters.</li>');
  $('rankNote').textContent = rows.length > 10 ? `Top 10 of ${rows.length} shown` : '';
  $('count').textContent = `${rows.length} ${rows.length === 1 ? 'school' : 'schools'}`;
  $('thMath').textContent = S.lvl === 'ms' ? '8th-grade math' : 'Highest math';
  $('thAth').textContent = S.vbOnly ? 'Boys’ volleyball' : 'D1 athletes';
  rowsCache = rows;
  paintTable();
}
function paintTable() {
  const f = sortVal[S.sortK], d = S.sortD;
  const rows = [...rowsCache].sort((a, b) => {
    const x = f(a), y = f(b);
    if (x == null || y == null) return x == null ? (y == null ? b._fit - a._fit : 1) : -1;
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * d || b._fit - a._fit;
  });
  $('tbl').tBodies[0].innerHTML = rows.slice(0, S.limit).map(rowHTML).join('');
  $('more').hidden = rows.length <= S.limit;
  $('more').textContent = `Show ${Math.min(PAGE, rows.length - S.limit)} more of ${rows.length - S.limit}`;
  for (const th of document.querySelectorAll('#tbl th')) th.setAttribute('aria-sort', th.dataset.k === S.sortK ? (d > 0 ? 'ascending' : 'descending') : 'none');
}

/* ---------- wiring ---------- */
let raf = 0;
const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
function update() {
  const ranked = compute();
  paintMap(ranked); paintStates(ranked); paintExplorer();
}
function selectState(code, scroll) {
  if (code && !stateStats[code]?.n) return;
  S.sel = code; S.limit = PAGE; S.open.clear();
  history.replaceState(null, '', code ? '#' + code : location.pathname + location.search);
  hideTip(); update();
  if (scroll) $('explore').scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}
function seg(id, key) {
  $(id).addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    S[key] = b.dataset.v; S.limit = PAGE;
    for (const x of $(id).children) x.setAttribute('aria-pressed', x === b);
    update();
  });
}
function bind() {
  bindPrio(); seg('lvl', 'lvl'); seg('ctl', 'ctl');
  for (const [id, key] of [['fGender', 'gender'], ['fBoard', 'board'], ['fSpan', 'span'], ['fVb', 'vb'], ['q', 'q']]) $(id).addEventListener('input', e => { S[key] = e.target.value; S.limit = PAGE; paintExplorer(); });
  $('taxChips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.taxMin = +b.dataset.min; S.taxMax = +b.dataset.max; syncTax(); update(); });
  $('taxMin').addEventListener('input', e => { S.taxMin = Math.min(+e.target.value, S.taxMax); syncTax(); schedule(); });
  $('taxMax').addEventListener('input', e => { S.taxMax = Math.max(+e.target.value, S.taxMin); syncTax(); schedule(); });
  syncTax();
  const sr = $('srank');
  sr.addEventListener('click', e => { const b = e.target.closest('button'); if (b) selectState(b.dataset.code, true); });
  sr.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && e.pointerType !== 'touch') setHot(b.dataset.code); });
  sr.addEventListener('pointerleave', () => setHot(null));
  $('allStates').addEventListener('click', () => selectState(null, false));
  $('more').addEventListener('click', () => { S.limit += PAGE; paintTable(); });
  document.querySelector('#tbl thead').addEventListener('click', e => {
    const th = e.target.closest('th'); if (!th) return;
    const k = th.dataset.k;
    if (S.sortK === k) S.sortD = -S.sortD; else { S.sortK = k; S.sortD = k === 'name' || k === 'tuition' ? 1 : -1; }
    paintTable();
  });
  const tb = $('tbl').tBodies[0];
  tb.addEventListener('click', e => { if (e.target.closest('a')) return; const r = e.target.closest('tr.row'); if (r) toggleRow(r.dataset.id); });
  tb.addEventListener('keydown', e => { const r = e.target.closest('tr.row'); if (r && e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleRow(r.dataset.id).then(() => tb.querySelector(`tr.row[data-id="${CSS.escape(r.dataset.id)}"]`)?.focus()); } });
  $('rank').addEventListener('click', async e => {
    const li = e.target.closest('li[data-id]'); if (!li) return;
    const id = li.dataset.id, idx = rowsCache.findIndex(s => s.id === id);
    S.sortK = 'fit'; S.sortD = -1; if (idx >= S.limit) S.limit = idx + 1;
    await toggleRow(id, true);
    const row = tb.querySelector(`tr.row[data-id="${CSS.escape(id)}"]`);
    if (row) { row.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' }); row.classList.add('flash'); }
  });
  addEventListener('hashchange', () => { const h = location.hash.slice(1).toUpperCase(); if ((DATA.states[h] ? h : null) !== S.sel) selectState(DATA.states[h] ? h : null, !!DATA.states[h]); });
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !e.target.closest('#map')) hideTip(); });
}

load().catch(err => { $('lede').textContent = 'Could not load the school data. Please reload.'; console.error(err); });
