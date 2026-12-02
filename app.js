// Mud Calc UI. Vanilla JS, no build step. State lives in localStorage on the phone.
(function () {
  'use strict';
  const C = window.Calc, num = C.num;
  const $ = s => document.querySelector(s);
  const main = $('#main');
  const KEY = 'mudcalc.v1';
  const APP_VERSION = '1.3.0';

  // ---------- Formatting ----------
  const fmt = (n, dp = 0) => (isFinite(n) ? Number(n).toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp }) : '--');
  const tm = m => (!isFinite(m) || m < 0 ? '--' : m >= 60 ? Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min' : Math.round(m) + ' min');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);

  // ---------- State ----------
  const DEFAULT_WELL = { casingId: 8.535, shoe: 8320, holeSize: 8.5, td: 10500, dpOd: 5, dpId: 4.276, bhaOd: 6.5, bhaId: 2.813, bhaLen: 600,
    pits: 450, pumpType: 'triplex', liner: 6, rod: 2, stroke: 12, eff: 97, spm: 90, depth: 5000 };
  const MAX_BHA = 10;
  const PUMP_DEFAULTS = { pits: 450, pumpType: 'triplex', liner: 6, rod: 2, stroke: 12, eff: 97, spm: 90, depth: 5000 };
  const clone = o => JSON.parse(JSON.stringify(o));
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
  function blankSetup(name) {
    return { id: uid(), name: name || 'String 1', bitDepth: '', dpOd: '', dpId: '',
      holes: [{ kind: 'casing', name: 'Casing', id: '', top: '', bottom: '' }, { kind: 'open', name: 'Open hole', id: '', top: '', bottom: '' }],
      bha: [{ name: 'BHA 1', od: '', id: '', len: '' }] };
  }
  function newWell(name, pump) {
    const s = blankSetup();
    return Object.assign({ id: uid(), name }, PUMP_DEFAULTS, pump || {}, { depth: '', setups: [s], setupId: s.id });
  }
  // Wells saved by version 1.1 and earlier had one casing, one open hole and one BHA.
  function wellFromLegacy(old, name) {
    const w = Object.assign({}, DEFAULT_WELL, old), s = Object.assign({ id: uid(), name: 'String 1' }, C.setupFromLegacy(w));
    return Object.assign({ id: uid(), name }, pick(w, Object.keys(PUMP_DEFAULTS)), { setups: [s], setupId: s.id });
  }
  function fixWell(w) {
    w = Object.assign({ id: uid(), name: 'Well' }, PUMP_DEFAULTS, w);
    w.setups = (Array.isArray(w.setups) ? w.setups : []).map(s => Object.assign(blankSetup(), s, {
      holes: Array.isArray(s.holes) ? s.holes : [], bha: (Array.isArray(s.bha) ? s.bha : []).slice(0, MAX_BHA) }));
    if (!w.setups.length) w.setups.push(blankSetup());
    if (!w.setups.find(s => s.id === w.setupId)) w.setupId = w.setups[0].id;
    return w;
  }
  const JOB_DEFAULTS = { casingId: 4.778, casingOd: 5.5, holeSize: 8.75, shoe: 18000, floatCollar: 17900, td: 18050, prevId: 8.835, prevShoe: 9000,
    lines: 2, mudWeight: 10, washoutPct: 30, dispBpm: 8, bumpOver: 500, pumped: 0, burstDepth: '', burstAir: 'above', burstPsi: '', burstBbl: '' };
  function newJob(name, example) {
    const j = Object.assign({ id: uid(), name: name || 'New cement job' }, JOB_DEFAULTS);
    j.profile = { mode: 'simple', kop: 9500, bur: 10, inc: 90, survey: '' };
    j.stages = example === false ? [
      { name: 'Spacer', kind: 'spacer', bbl: '', ppg: '', bpm: '' },
      { name: 'Lead', kind: 'cement', bbl: '', ppg: '', bpm: '', yield: '', water: '', toc: '', excess: 30 },
      { name: 'Tail', kind: 'cement', bbl: '', ppg: '', bpm: '', yield: '', water: '', toc: '', excess: 30 },
      { name: 'Water', kind: 'water', bbl: 10, ppg: 8.33, bpm: '' }] : [
      { name: 'Spacer', kind: 'spacer', bbl: 60, ppg: 11, bpm: 5 },
      { name: 'Lead', kind: 'cement', bbl: 524.6, ppg: 12, bpm: 7, yield: 2.1, water: 11.6, toc: 4000, excess: 30 },
      { name: 'Tail', kind: 'cement', bbl: 241, ppg: 15, bpm: 6, yield: 1.32, water: 6.3, toc: 14000, excess: 30 },
      { name: 'Water', kind: 'water', bbl: 10, ppg: 8.33, bpm: 6 }];
    return j;
  }
  function freshState() {
    const j = newJob('Example: 5-1/2" production');
    const w = wellFromLegacy(DEFAULT_WELL, 'Example well');
    return { v: 2, wells: [w], wellId: w.id, calc: {}, jobs: [j], jobId: j.id, ui: { tab: 'well', cement: 'setup', calc: null } };
  }
  function migrate(s) {
    if (!Array.isArray(s.wells) || !s.wells.length) s.wells = [wellFromLegacy(s.well || {}, 'My well')];
    s.wells = s.wells.map(fixWell);
    if (!s.wells.find(w => w.id === s.wellId)) s.wellId = s.wells[0].id;
    s.v = 2;
    s.calc = s.calc || {};
    s.ui = Object.assign({ tab: 'well', cement: 'setup', calc: null }, s.ui);
    s.jobs = (s.jobs || []).map(j => Object.assign({}, JOB_DEFAULTS, j, {
      profile: Object.assign({ mode: 'vertical', kop: '', bur: '', inc: 90, survey: '' }, j.profile), stages: j.stages || [] }));
    if (!s.jobs.length) s.jobs.push(newJob('New cement job', false));
    if (!s.jobs.find(j => j.id === s.jobId)) s.jobId = s.jobs[0].id;
    return s;
  }
  let S;
  const rawText = localStorage.getItem(KEY);
  try {
    const raw = JSON.parse(rawText);
    // Keep an untouched copy of older saved data before upgrading it.
    if (raw && raw.well && !raw.wells) localStorage.setItem(KEY + '.before-1.2', rawText);
    S = raw && (raw.wells || raw.well) ? migrate(raw) : freshState();
  } catch (e) {
    try { if (rawText) localStorage.setItem(KEY + '.unreadable', rawText); } catch (e2) { /* storage full */ }
    S = freshState();
  }
  const saveNow = () => { clearTimeout(save.t); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Couldn\'t save on this phone'); } };
  const save = () => { clearTimeout(save.t); save.t = setTimeout(saveNow, 250); };
  window.addEventListener('pagehide', saveNow);
  const well = () => S.wells.find(w => w.id === S.wellId) || S.wells[0];
  const setup = () => { const w = well(); return w.setups.find(s => s.id === w.setupId) || w.setups[0]; };
  const job = () => S.jobs.find(j => j.id === S.jobId) || S.jobs[0];
  const calcVals = id => (S.calc[id] = S.calc[id] || {});
  function obj(o) {
    if (o === 'well') return well();
    if (o === 'set') return setup();
    if (/^ho\d+$/.test(o)) return setup().holes[+o.slice(2)];
    if (/^bh\d+$/.test(o)) return setup().bha[+o.slice(2)];
    if (o === 'job') return job();
    if (o === 'prof') return job().profile;
    if (o.startsWith('st')) return job().stages[+o.slice(2)];
    if (o.startsWith('c:')) return calcVals(o.slice(2));
    return {};
  }

  // ---------- UI helpers ----------
  function toast(msg) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }
  let fid = 0;
  // Numeric field row
  function field(o, k, label, unit, sub) {
    const id = 'f' + (fid++), v = obj(o)[k];
    return `<div class="row"><label for="${id}">${label}${sub ? `<span class="sub">${sub}</span>` : ''}</label>
      <div class="in"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" data-o="${o}" data-k="${k}" value="${esc(v)}"><span class="u">${unit || ''}</span></div></div>`;
  }
  function selectRow(o, k, label, options, rerender) {
    const id = 'f' + (fid++), v = obj(o)[k];
    return `<div class="row"><label for="${id}">${label}</label><select id="${id}" data-o="${o}" data-k="${k}"${rerender ? ' data-rr="1"' : ''}>
      ${options.map(([val, t]) => `<option value="${val}"${String(v) === String(val) ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
  }
  const res = (id, label, cls) => `<div class="res ${cls || ''}" id="${id}-box"><div class="l">${label}</div><div class="v" id="${id}"></div><div class="s" id="${id}-s"></div></div>`;
  function set(id, v, s) {
    const e = document.getElementById(id); if (e) e.textContent = v;
    if (s !== undefined) { const e2 = document.getElementById(id + '-s'); if (e2) e2.textContent = s; }
  }
  const card = (title, body) => `<div class="card">${title ? `<h2>${title}</h2>` : ''}${body}</div>`;

  // ---------- Icons ----------
  const ic = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const TABS = [
    ['well', 'Well', ic('<path d="M9 3h6M10 3v18M14 3v18M7 21h10M10 8h4M10 13h4"/>')],
    ['strokes', 'Strokes', ic('<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>')],
    ['mud', 'Mud', ic('<path d="M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z"/>')],
    ['cement', 'Cement', ic('<path d="M6 3v18M18 3v18M6 9h12M6 15h12"/><path d="M9 3v6M15 3v6" opacity=".6"/>')],
    ['more', 'More', ic('<path d="M5 6h14M5 12h14M5 18h14"/>')]
  ];
  $('#tabs').innerHTML = TABS.map(([id, t, svg]) => `<button data-tab="${id}">${svg}<span>${t}</span></button>`).join('');

  // ---------- Calculator specs (Mud and More tabs) ----------
  const MATS = Object.entries(C.WEIGHT_MATERIALS).map(([k, m]) => [k, m.name]);
  const CALCS = [
    { id: 'weightup', tab: 'mud', title: 'Weight up', sub: 'Barite, hematite or calcium carbonate',
      inputs: [['mat', 'Material', MATS, 'barite'], ['w1', 'Current mud weight', 'ppg', 10], ['w2', 'Target mud weight', 'ppg', 11], ['vol', 'Mud volume', 'bbl', 800]],
      out: v => { const r = C.weightUp(v.mat, v.w1, v.w2, v.vol); if (!r) return [['Check the weights', '--', 'Target is above what this material can reach']];
        return [['Sacks needed (100 lb)', fmt(r.sacks) + ' sx', fmt(r.lbs) + ' lb · ' + fmt(r.per100, 1) + ' sx per 100 bbl', 1],
          ['Volume gain', fmt(r.gain, 1) + ' bbl', 'Final volume ' + fmt(r.finalVol, 1) + ' bbl'],
          ['To finish at ' + fmt(num(v.vol)) + ' bbl', 'Start with ' + fmt(r.startVol, 1) + ' bbl', 'and add ' + fmt(r.sacksForFinal) + ' sx']]; } },
    { id: 'cutback', tab: 'mud', title: 'Cut back mud weight', sub: 'Dilute with water or base oil',
      inputs: [['w1', 'Current mud weight', 'ppg', 11], ['w2', 'Target mud weight', 'ppg', 10.5], ['vol', 'Mud volume', 'bbl', 800], ['base', 'Dilution fluid weight', 'ppg', 8.33, 'Water 8.33, diesel about 7.0']],
      out: v => { const r = C.cutBack(v.w1, v.w2, v.vol, v.base); if (!r) return [['Check the weights', '--', 'Target must be heavier than the dilution fluid']];
        return [['Dilution fluid to add', fmt(r.add, 1) + ' bbl', '', 1], ['Final volume', fmt(r.finalVol, 1) + ' bbl']]; } },
    { id: 'mix', tab: 'mud', title: 'Mix two fluids', sub: 'Resulting weight and volume',
      inputs: [['v1', 'Fluid 1 volume', 'bbl', 300], ['w1', 'Fluid 1 weight', 'ppg', 12], ['v2', 'Fluid 2 volume', 'bbl', 200], ['w2', 'Fluid 2 weight', 'ppg', 10]],
      out: v => { const r = C.mixUnlimited(v.v1, v.w1, v.v2, v.w2); return [['Mixed weight', fmt(r.mw, 2) + ' ppg', '', 1], ['Total volume', fmt(r.vol, 1) + ' bbl']]; } },
    { id: 'blend', tab: 'mud', title: 'Blend to a target', sub: 'How much of each fluid for a final volume',
      inputs: [['vf', 'Final volume', 'bbl', 500], ['wf', 'Final weight', 'ppg', 11], ['w1', 'Fluid 1 weight', 'ppg', 12], ['w2', 'Fluid 2 weight', 'ppg', 10]],
      out: v => { const r = C.mixLimited(v.vf, v.wf, v.w1, v.w2); if (!r || r.v1 < 0 || r.v2 < 0) return [['Can\'t make it', '--', 'Final weight must be between the two fluids']];
        return [['Fluid 1', fmt(r.v1, 1) + ' bbl', '', 1], ['Fluid 2', fmt(r.v2, 1) + ' bbl']]; } },
    { id: 'slug', tab: 'mud', title: 'Slug volume', sub: 'Barrels of slug for a length of dry pipe',
      inputs: [['dry', 'Dry pipe wanted', 'ft', 400], ['dpid', 'Drill pipe ID', 'in', () => setup().dpId], ['mw', 'Mud weight', 'ppg', 12.4], ['sw', 'Slug weight', 'ppg', 14.4]],
      out: v => { const r = C.slugVolume(v.dry, C.cap(v.dpid), v.mw, v.sw); if (!r) return [['Check the weights', '--', 'Slug must be heavier than the mud']];
        return [['Slug volume', fmt(r.vol, 1) + ' bbl', 'Slug length ' + fmt(r.len) + ' ft', 1], ['Pit gain when slug falls', fmt(r.pitGain, 1) + ' bbl'], ['Pressure needed', fmt(r.hp) + ' psi']]; } },
    { id: 'slugwt', tab: 'mud', title: 'Slug weight', sub: 'Weight for a set slug volume',
      inputs: [['dry', 'Dry pipe wanted', 'ft', 400], ['vol', 'Slug volume', 'bbl', 25], ['dpid', 'Drill pipe ID', 'in', () => setup().dpId], ['mw', 'Mud weight', 'ppg', 12.4]],
      out: v => { const r = C.slugWeight(v.dry, v.vol, C.cap(v.dpid), v.mw); if (!r) return [['Enter volume and pipe ID', '--', '']];
        return [['Slug weight', fmt(r.weight, 2) + ' ppg', 'Slug length ' + fmt(r.len) + ' ft', 1]]; } },
    { id: 'pvyp', tab: 'mud', title: 'PV, YP, n and K', sub: 'From 600 and 300 readings',
      inputs: [['r600', '600 rpm reading', '', 56], ['r300', '300 rpm reading', '', 35]],
      out: v => { const r = C.pvyp(v.r600, v.r300), p = C.powerLaw(v.r600, v.r300);
        return [['Plastic viscosity', fmt(r.pv, 1) + ' cP', '', 1], ['Yield point', fmt(r.yp, 1) + ' lb/100 ft²', ''], ['Power law', p ? 'n ' + fmt(p.n, 3) + ' · K ' + fmt(p.k, 3) : '--', 'K in lb·sⁿ/100 ft²']]; } },
    { id: 'owr', tab: 'mud', title: 'Oil/water ratio', sub: 'From retort',
      inputs: [['oil', 'Oil by volume', '%', 60], ['water', 'Water by volume', '%', 15]],
      out: v => { const r = C.owr(v.oil, v.water); return r ? [['Oil/water ratio', fmt(r.oil) + ' / ' + fmt(r.water), '', 1]] : [['Enter retort values', '--', '']]; } },

    { id: 'hydro', tab: 'more', title: 'Hydrostatic pressure', sub: 'psi from mud weight and TVD',
      inputs: [['mw', 'Mud weight', 'ppg', 10], ['tvd', 'TVD', 'ft', 10000]],
      out: v => [['Hydrostatic', fmt(C.hydro(v.mw, v.tvd)) + ' psi', 'Gradient ' + fmt(0.052 * num(v.mw), 3) + ' psi/ft', 1]] },
    { id: 'p2mw', tab: 'more', title: 'Pressure to mud weight', sub: 'Equivalent ppg',
      inputs: [['psi', 'Pressure', 'psi', 5200], ['tvd', 'TVD', 'ft', 10000]],
      out: v => [['Equivalent mud weight', fmt(C.pressToMw(v.psi, v.tvd), 2) + ' ppg', '', 1]] },
    { id: 'ecd', tab: 'more', title: 'ECD', sub: 'From annular pressure loss',
      inputs: [['mw', 'Mud weight', 'ppg', 10], ['apl', 'Annular pressure loss', 'psi', 200], ['tvd', 'TVD', 'ft', 10000]],
      out: v => [['ECD', fmt(C.ecd(v.mw, v.apl, v.tvd), 2) + ' ppg', '', 1]] },
    { id: 'kwm', tab: 'more', title: 'Kill mud weight', sub: 'From SIDPP',
      inputs: [['sidpp', 'SIDPP', 'psi', 500], ['tvd', 'TVD', 'ft', 10000], ['omw', 'Original mud weight', 'ppg', 9.5]],
      out: v => [['Kill mud weight', fmt(C.kwm(v.sidpp, v.tvd, v.omw), 2) + ' ppg', 'Round up to the next tenth to mix', 1]] },
    { id: 'av', tab: 'more', title: 'Annular velocity', sub: 'ft/min',
      inputs: [['gpm', 'Flow rate', 'gpm', 500], ['hole', 'Hole size or casing ID', 'in', 8.5], ['pipe', 'Pipe OD', 'in', 5]],
      out: v => [['Annular velocity', fmt(C.av(v.gpm, v.hole, v.pipe)) + ' ft/min', '', 1]] },
    { id: 'capacity', tab: 'more', title: 'Capacity', sub: 'Hole, casing or pipe inside',
      inputs: [['id', 'Inside diameter', 'in', 8.5]],
      out: v => { const c = C.cap(v.id); return [['Capacity', fmt(c, 5) + ' bbl/ft', fmt(c ? 1 / c : 0, 2) + ' ft/bbl · ' + fmt(c * 42, 3) + ' gal/ft', 1]]; } },
    { id: 'anncap', tab: 'more', title: 'Annular capacity', sub: 'Between hole and pipe',
      inputs: [['hole', 'Hole size or casing ID', 'in', 8.5], ['pipe', 'Pipe OD', 'in', 5]],
      out: v => { const c = C.annCap(v.hole, v.pipe); return [['Annular capacity', fmt(c, 5) + ' bbl/ft', fmt(c ? 1 / c : 0, 2) + ' ft/bbl · ' + fmt(c * 42, 3) + ' gal/ft', 1]]; } },
    { id: 'disp', tab: 'more', title: 'Pipe displacement', sub: 'Steel volume, open-ended',
      inputs: [['od', 'Pipe OD', 'in', 5], ['id', 'Pipe ID', 'in', 4.276]],
      out: v => [['Displacement', fmt(C.displacement(v.od, v.id), 5) + ' bbl/ft', 'Closed-end: ' + fmt(C.cap(v.od), 5) + ' bbl/ft', 1]] },
    { id: 'pumpout', tab: 'more', title: 'Pump output', sub: 'Triplex or duplex',
      inputs: [['type', 'Pump type', [['triplex', 'Triplex'], ['duplex', 'Duplex']], 'triplex'], ['liner', 'Liner', 'in', 6], ['rod', 'Rod (duplex)', 'in', 2], ['stroke', 'Stroke length', 'in', 12], ['eff', 'Efficiency', '%', 97], ['spm', 'Pump rate', 'spm', 90]],
      out: v => { const po = v.type === 'duplex' ? C.pumpDuplex(v.liner, v.rod, v.stroke, v.eff) : C.pumpTriplex(v.liner, v.stroke, v.eff);
        return [['Pump output', fmt(po, 4) + ' bbl/stk', fmt(po * 42, 2) + ' gal/stk', 1], ['Flow rate', fmt(po * 42 * num(v.spm)) + ' gpm', fmt(po * num(v.spm), 2) + ' bbl/min']]; } },
    { id: 'pumpp', tab: 'more', title: 'Pump pressure at new rate', sub: 'Pressure changes with SPM²',
      inputs: [['p1', 'Current pressure', 'psi', 2500], ['s1', 'Current rate', 'spm', 40], ['s2', 'New rate', 'spm', 25]],
      out: v => [['New pressure', fmt(C.newPumpPressure(v.p1, v.s1, v.s2)) + ' psi', 'Rule of thumb, exponent 2', 1]] },
    { id: 'lag', tab: 'more', title: 'Lag time', sub: 'Annular volume and pump rate',
      inputs: [['ann', 'Annular volume', 'bbl', 250], ['gpm', 'Flow rate', 'gpm', 300], ['po', 'Pump output', 'bbl/stk', 0.102]],
      out: v => { const r = C.lagTime(v.ann, v.gpm, v.po); return [['Lag time', tm(r.min), fmt(r.stks) + ' strokes', 1]]; } }
  ];
  function calcValues(spec) {
    const v = calcVals(spec.id);
    spec.inputs.forEach(([k, , , def]) => { if (v[k] === undefined) v[k] = typeof def === 'function' ? def() : def; });
    return v;
  }

  // ---------- Screens ----------
  const screens = {};

  function wellPicker(full) {
    const w = well(), s = setup();
    const opts = (arr, id) => arr.map(x => `<option value="${x.id}"${x.id === id ? ' selected' : ''}>${esc(x.name || 'Unnamed')}</option>`).join('');
    const pickRow = (label, act, o) => `<div class="pickrow"><span>${label}</span><select data-act="${act}" aria-label="${label}">${o}</select></div>`;
    return `<div class="card" style="padding:10px 14px">${pickRow('Well', 'pickwell', opts(S.wells, w.id))}
      ${full ? `<div class="btns tight"><button data-act="newwell">New</button><button data-act="copywell">Copy</button><button data-act="sharewell">Share</button><button class="danger" data-act="delwell">Delete</button></div>` : ''}
      ${pickRow('String', 'picksetup', opts(w.setups, s.id))}
      ${full ? `<div class="btns tight"><button data-act="newsetup">New</button><button data-act="copysetup">Copy</button><button class="danger" data-act="delsetup">Delete</button></div>` : ''}</div>`;
  }
  const HOLE_KINDS = [['casing', 'Casing'], ['liner', 'Liner'], ['open', 'Open hole']];
  const cell = (o, k, l) => `<label>${l}<input type="text" inputmode="decimal" autocomplete="off" data-o="${o}" data-k="${k}" value="${esc(obj(o)[k])}"></label>`;
  function holeBlock(h, i) {
    const o = 'ho' + i;
    return `<div class="stage"><div class="top"><input type="text" data-o="${o}" data-k="name" value="${esc(h.name)}" aria-label="Section name">
      <select data-o="${o}" data-k="kind" data-rr="1" aria-label="Section type">${HOLE_KINDS.map(([v, t]) => `<option value="${v}"${h.kind === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="fields">${cell(o, 'id', h.kind === 'open' ? 'Size in' : 'ID in')}${h.kind === 'liner' ? cell(o, 'top', 'Top ft') : ''}${cell(o, 'bottom', h.kind === 'open' ? 'Bottom ft*' : 'Shoe ft')}</div>
      <div class="btns tight"><button class="ghost danger" data-act="horm" data-i="${i}">Remove</button></div></div>`;
  }
  function bhaBlock(p, i, n) {
    const o = 'bh' + i;
    return `<div class="stage"><div class="top"><b>${i + 1}</b><input type="text" data-o="${o}" data-k="name" value="${esc(p.name)}" aria-label="Component name">
      <button class="sq" data-act="bhup" data-i="${i}" aria-label="Move toward bit"${i ? '' : ' disabled'}>↑</button>
      <button class="sq" data-act="bhdn" data-i="${i}" aria-label="Move away from bit"${i < n - 1 ? '' : ' disabled'}>↓</button>
      <button class="sq danger" data-act="bhrm" data-i="${i}" aria-label="Delete component">−</button></div>
      <div class="fields">${cell(o, 'od', 'OD in')}${cell(o, 'id', 'ID in')}${cell(o, 'len', 'Length ft')}</div></div>`;
  }
  const issueBox = '<div class="res warn hidden" id="w-issues"></div>';
  function showIssues(m) {
    const e = $('#w-issues'); if (!e) return;
    e.classList.toggle('hidden', m.valid);
    e.innerHTML = m.valid ? '' : '<div class="l"><b>Fix these to see volumes</b></div>' + m.issues.map(t => `<div class="s">${esc(t)}</div>`).join('');
  }

  screens.well = {
    title: 'Well setup',
    render() {
      const w = well(), s = setup();
      const nameRow = (o, label) => `<div class="row"><label for="nm-${o}">${label}</label><input id="nm-${o}" type="text" style="width:60%;text-align:left;font-size:16px" data-o="${o}" data-k="name" data-rr="1" value="${esc(obj(o).name)}"></div>`;
      return wellPicker(true) + card('Names', nameRow('well', 'Well name') + nameRow('set', 'String name')) + issueBox +
        card('Hole sections', s.holes.map(holeBlock).join('') +
          `<div class="btns"><button data-act="hoadd" data-k="casing">+ Casing</button><button data-act="hoadd" data-k="liner">+ Liner</button><button data-act="hoadd" data-k="open">+ Open hole</button></div>
          <p class="note">The smallest casing or liner at each depth is used. *Leave the open hole bottom blank to use the bit depth.</p>`) +
        card('String', field('set', 'bitDepth', 'Bit depth', 'ft', 'Or bottom of the string') + field('set', 'dpOd', 'Drill pipe OD', 'in') + field('set', 'dpId', 'Drill pipe ID', 'in') +
          `<div class="row"><span class="lbl">Drill pipe length</span><b id="w-dp"></b></div>`) +
        card('BHA, from the bit up (' + s.bha.length + ' of ' + MAX_BHA + ')', s.bha.map((p, i) => bhaBlock(p, i, s.bha.length)).join('') +
          `<div class="btns"><button data-act="bhadd"${s.bha.length >= MAX_BHA ? ' disabled' : ''}>+ Add component</button></div>
          <div class="row"><span class="lbl">BHA length</span><b id="w-bl"></b></div>`) +
        card('Pits and pump', field('well', 'pits', 'Active pit volume', 'bbl') +
          selectRow('well', 'pumpType', 'Pump type', [['triplex', 'Triplex'], ['duplex', 'Duplex']], true) +
          field('well', 'liner', 'Pump liner size', 'in') + (w.pumpType === 'duplex' ? field('well', 'rod', 'Rod', 'in') : '') +
          field('well', 'stroke', 'Stroke length', 'in') + field('well', 'eff', 'Efficiency', '%') +
          `<div class="row"><span class="lbl">Pump output</span><b id="w-po"></b></div>`) +
        card('Volumes', [['w-sv', 'String'], ['w-av', 'Annulus'], ['w-hv', 'Hole with string in'], ['w-tv', 'Hole + active pits'], ['w-bb', 'Below the bit (not included)']]
          .map(([id, l]) => `<div class="row"><span class="lbl">${l}</span><b id="${id}"></b></div>`).join('')) +
        `<p class="note">Saved on this phone. The Strokes tab uses the well and string picked here.</p>`;
    },
    update() {
      const m = C.wellModel(well(), setup()), b = v => (m.valid ? fmt(v, 1) + ' bbl' : '--');
      showIssues(m);
      set('w-po', m.po > 0 ? fmt(m.po, 4) + ' bbl/stk' : '--'); set('w-dp', m.valid ? fmt(m.dpLen, 1) + ' ft' : '--'); set('w-bl', m.valid ? fmt(m.bhaLen, 1) + ' ft' : '--');
      set('w-sv', b(m.surfaceToBit)); set('w-av', b(m.bottomsUp)); set('w-hv', b(m.holeVol)); set('w-tv', b(m.suctionToSuction)); set('w-bb', b(m.belowBit));
    }
  };

  screens.strokes = {
    title: 'Strokes',
    render() {
      return wellPicker(false) + issueBox + card('Pump', field('well', 'spm', 'Pump rate', 'spm') +
          `<div class="row"><span class="lbl">Pump output</span><b id="s-po"></b></div><div class="row"><span class="lbl">Flow rate</span><b id="s-gpm"></b></div>`) +
        card('Strokes at a depth', field('well', 'depth', 'Depth', 'ft') + '<p class="note" id="s-dnote"></p>' +
          res('s-r1', 'Pumped down the string to this depth') + res('s-r2', 'Coming up the annulus from the bit to this depth')) +
        card('Circulation', res('s-r3', 'Surface to bit') + res('s-r4', 'Bottoms up') + res('s-r5', 'Suction to suction (hole + active pits)')) +
        card('Annulus by section, from the bit up', '<div id="s-secs"></div>') +
        `<p class="note">Edit hole sections, string and pump on the Well tab.</p>`;
    },
    update() {
      const w = well(), m = C.wellModel(w, setup()), spm = num(w.spm), ok = m.valid && m.po > 0;
      showIssues(m);
      set('s-po', m.po > 0 ? fmt(m.po, 4) + ' bbl/stk' : '--'); set('s-gpm', m.po > 0 ? fmt(m.gpm) + ' gpm · ' + fmt(m.po * spm, 2) + ' bbl/min' : '--');
      const want = num(w.depth), dep = Math.min(Math.max(want, 0), m.td);
      set('s-dnote', m.valid && want > m.td ? 'Deeper than the bit. Showing the bit depth, ' + fmt(m.td) + ' ft.' : '');
      const line = bbl => fmt(bbl, 1) + ' bbl · ' + (spm ? tm(bbl / m.po / spm) : 'enter SPM for time');
      const out = (id, bbl) => set(id, ok ? fmt(bbl / m.po) + ' stks' : '--', ok ? line(bbl) : m.valid ? 'Enter the pump details on the Well tab' : 'Finish the well setup');
      out('s-r1', m.stringVol(0, dep)); out('s-r2', m.annVol(dep, m.td));
      out('s-r3', m.surfaceToBit); out('s-r4', m.bottomsUp); out('s-r5', m.suctionToSuction);
      let cum = 0;
      $('#s-secs').innerHTML = !ok ? '<p class="note">--</p>' : m.segs.slice().reverse().map(g => {
        const v = (g.bottom - g.top) * g.ann; cum += v;
        return `<div class="row"><span class="lbl">${esc(g.hole.name)} × ${esc(g.pipe.name)}<span class="sub">${fmt(g.bottom)}–${fmt(g.top)} ft · ${fmt(v, 1)} bbl</span></span><span style="text-align:right"><b>${fmt(v / m.po)} stks</b><span class="sub">${fmt(cum / m.po)} from bit</span></span></div>`;
      }).join('');
    }
  };

  function listScreen(tab, title, extra) {
    return {
      title,
      render() {
        const items = CALCS.filter(c => c.tab === tab);
        return card('', `<div class="list">${items.map(c => `<button class="item" data-act="opencalc" data-id="${c.id}"><span>${c.title}<span class="sub">${c.sub}</span></span><span class="chev">›</span></button>`).join('')}</div>`) + (extra ? extra() : '');
      },
      update() {}
    };
  }
  screens.mud = listScreen('mud', 'Mud');
  screens.more = listScreen('more', 'More', () =>
    card('Your data', `<p class="note" style="margin-top:8px">Everything is saved on this phone only. Back it up to a file, or move it to another phone.</p>
      <div class="btns"><button data-act="export">Back up to file</button><button data-act="import">Restore from file</button><button class="danger" data-act="reset">Reset</button></div>`) +
    card('About', `<p class="note" style="margin-top:8px">Mud Calc ${APP_VERSION}. A field aid for quick checks. Verify critical numbers, and on cement jobs the cementers' figures govern. Volumes assume gauge hole unless noted.</p>`));

  screens.calc = {
    get title() { const s = CALCS.find(c => c.id === S.ui.calc); return s ? s.title : ''; },
    render() {
      const spec = CALCS.find(c => c.id === S.ui.calc); if (!spec) return '';
      calcValues(spec);
      const o = 'c:' + spec.id;
      const rows = spec.inputs.map(([k, label, unit, , sub]) => Array.isArray(unit) ? selectRow(o, k, label, unit) : field(o, k, label, unit, sub)).join('');
      return card('', rows) + `<div id="calc-out"></div>`;
    },
    update() {
      const spec = CALCS.find(c => c.id === S.ui.calc); if (!spec) return;
      const out = spec.out(calcValues(spec));
      $('#calc-out').innerHTML = out.map(([l, v, s, big]) => `<div class="res"><div class="l">${l}</div><div class="v${big ? '' : ' md'}">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`).join('');
    }
  };

  // ---------- Cement ----------
  const STAGE_KINDS = [['spacer', 'Spacer'], ['cement', 'Cement'], ['water', 'Water'], ['other', 'Other']];
  function cementBar() {
    const j = job();
    return `<div class="card" style="padding:10px 14px"><div class="row" style="border:0;min-height:0;gap:8px">
      <select data-act="pickjob" aria-label="Cement job" style="flex:1;max-width:none">${S.jobs.map(x => `<option value="${x.id}"${x.id === j.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
      <div class="btns" style="margin:8px 0 2px"><button data-act="newjob">New</button><button data-act="copyjob">Copy</button><button data-act="sharejob">Share</button><button class="danger" data-act="deljob">Delete</button></div></div>
      <div class="seg">${[['setup', 'Setup'], ['job', 'Job view'], ['lift', 'Lift pressure']].map(([k, t]) => `<button data-act="cview" data-v="${k}" class="${S.ui.cement === k ? 'on' : ''}">${t}</button>`).join('')}</div>`;
  }
  function tocBottom(j, i) {
    for (let k = i + 1; k < j.stages.length; k++) if (j.stages[k].kind === 'cement' && num(j.stages[k].toc)) return { md: num(j.stages[k].toc), shoe: false };
    return { md: num(j.shoe), shoe: true };
  }
  function stageBlock(s, i, n, color) {
    const o = 'st' + i, isC = s.kind === 'cement';
    const f = (k, l) => `<label>${l}<input type="text" inputmode="decimal" autocomplete="off" data-o="${o}" data-k="${k}" value="${esc(s[k])}"></label>`;
    return `<div class="stage"><div class="top"><span class="sw" style="background:${color}"></span>
      <input type="text" class="n" data-o="${o}" data-k="name" value="${esc(s.name)}" aria-label="Stage name">
      <select data-o="${o}" data-k="kind" data-rr="1" aria-label="Stage type">${STAGE_KINDS.map(([v, t]) => `<option value="${v}"${s.kind === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="fields">${f('bbl', 'bbl')}${f('ppg', 'ppg')}${f('bpm', 'bpm')}${isC ? f('yield', 'Yield ft³/sk') + f('water', 'Water gal/sk') + '<span></span>' + f('toc', 'Top of cement ft') + f('excess', 'Excess % (OH)') : ''}</div>
      ${isC ? `<div class="calc" id="st-calc-${i}"></div>` : ''}
      <div class="btns" style="margin:6px 0 0">${i > 0 ? `<button class="ghost" data-act="stup" data-i="${i}">Move up</button>` : ''}<button class="ghost danger" data-act="strm" data-i="${i}">Remove</button></div></div>`;
  }
  screens.cement = {
    title: 'Cement',
    render() {
      const j = job(), v = S.ui.cement, m0 = C.cementModel(j);
      let h = cementBar();
      if (v === 'setup') {
        const m = C.cementModel(j);
        h += card('Job', `<div class="row"><label for="jobname">Job name</label><input id="jobname" type="text" class="w" style="width:60%;text-align:left;font-size:16px" data-o="job" data-k="name" data-rr="name" value="${esc(j.name)}"></div>`);
        h += card('Casing and hole', field('job', 'casingOd', 'Casing OD', 'in') + field('job', 'casingId', 'Casing ID', 'in') +
          field('job', 'holeSize', 'Hole size (gauge)', 'in') + field('job', 'shoe', 'Shoe depth', 'ft MD') +
          field('job', 'floatCollar', 'Float collar', 'ft MD') + `<div class="row"><span class="lbl">Shoe track</span><b id="c-trk"></b></div>` +
          field('job', 'td', 'TD', 'ft MD', 'Rathole below shoe gets tail cement') +
          field('job', 'prevId', 'Previous casing ID', 'in') + field('job', 'prevShoe', 'Previous casing shoe', 'ft MD') +
          field('job', 'lines', 'Surface lines', 'bbl'));
        h += card('Burst sub', field('job', 'burstDepth', 'Burst sub depth', 'ft MD', 'Leave blank if not run') +
          selectRow('job', 'burstAir', 'Above the sub', [['above', 'Air'], ['none', 'Mud']]) +
          field('job', 'burstPsi', 'Pressure to burst', 'psi', 'Surface pressure') + field('job', 'burstBbl', 'Volume to burst', 'bbl') +
          `<p class="note" id="c-burst"></p>`);
        const p = j.profile;
        h += card('Well profile (for lift pressure)', selectRow('prof', 'mode', 'Profile', [['vertical', 'Vertical'], ['simple', 'Kick-off and build'], ['survey', 'Paste survey']], true) +
          (p.mode === 'simple' ? field('prof', 'kop', 'Kick-off point', 'ft MD') + field('prof', 'bur', 'Build rate', '°/100') + field('prof', 'inc', 'Lateral inclination', '°') : '') +
          (p.mode === 'survey' ? `<p class="note">One station per line: MD, inclination, azimuth. Spaces, tabs or commas. Copy and paste from the survey sheet works.</p>
            <textarea data-o="prof" data-k="survey" placeholder="0 0 0&#10;9500 0.5 180&#10;10400 90 182">${esc(p.survey)}</textarea>` : '') +
          `<div class="row"><span class="lbl">Shoe TVD</span><b id="c-tvd"></b></div>`);
        h += card('Mud', field('job', 'mudWeight', 'Mud weight in hole', 'ppg', 'Also used for displacement') +
          field('job', 'washoutPct', 'Washout for to-surface range', '%', 'Usually the open-hole excess'));
        h += card('Stages in pumping order', j.stages.map((s, i) => stageBlock(s, i, j.stages.length, m.S[i] ? m.S[i].color : '#888')).join('') +
          `<div class="btns"><button data-act="stadd" data-k="spacer">+ Spacer</button><button data-act="stadd" data-k="cement">+ Cement</button><button data-act="stadd" data-k="water">+ Water</button></div>
          <div class="stage"><div class="top"><span class="sw" style="background:${C.KIND_COLORS.mud}"></span><b style="flex:1">Mud displacement</b><span id="c-disp"></span></div>
          <div class="fields"><label>bpm<input type="text" inputmode="decimal" data-o="job" data-k="dispBpm" value="${esc(j.dispBpm)}"></label></div>
          <p class="note">Fills itself in from the float collar. The top plug drops after the last cement stage.</p></div>`);
      } else if (v === 'job') {
        h += res('c-bump', 'Volume to bump (behind top plug)') +
          `<div class="grid2">${res('c-sp', 'Spacer to surface')}${res('c-ce', 'Cement to surface')}</div>` +
          (m0.burst ? res('c-bs', 'Burst sub') : '') +
          `<div class="card" style="margin-top:12px"><div class="status" id="c-status"></div><div class="status-sub" id="c-status-s"></div>
          <svg id="c-well" viewBox="0 0 320 330" width="100%" role="img" aria-label="Wellbore with fluid positions, drawn by measured depth"></svg>
          <div class="legend" id="c-legend"></div>
          <div class="row"><label for="pumped">Barrels pumped</label><div class="in"><input id="pumped" type="text" inputmode="decimal" data-o="job" data-k="pumped" value="${esc(j.pumped)}"><span class="u">bbl</span></div></div>
          <input type="range" id="c-range" min="0" max="1000" step="1" aria-label="Barrels pumped">
          <div class="phase" id="c-phase"></div><p class="note">Drawn by measured depth. Gauge hole.</p></div>`;
      } else {
        h += res('c-fl', 'Final lift pressure at bump') + card('', field('job', 'bumpOver', 'Bump over final', 'psi')) +
          res('c-bp', 'Bump the plug to') + res('c-now', 'Expected lift pressure now') +
          `<div class="card"><svg id="c-chart" viewBox="0 0 320 230" width="100%" role="img" aria-label="Expected lift pressure against barrels pumped"></svg>
          <div class="row"><label for="pumped2">Barrels pumped</label><div class="in"><input id="pumped2" type="text" inputmode="decimal" data-o="job" data-k="pumped" value="${esc(j.pumped)}"><span class="u">bbl</span></div></div>
          <input type="range" id="c-range" min="0" max="1000" step="1" aria-label="Barrels pumped"></div>
          <p class="note">Static pressure only: annulus hydrostatic minus casing hydrostatic at the shoe, using TVD from the well profile. The gauge reads higher by friction, which is small at the slow rate you bump at. In the shaded free-fall stretch the casing side is heavier, so the gauge reads about zero and returns can run ahead of the pumps.</p>`;
      }
      return h;
    },
    update() {
      const j = job(), m = C.cementModel(j), v = S.ui.cement;
      if (v === 'setup') {
        set('c-trk', fmt(m.shoeTrack.ft) + ' ft · ' + fmt(m.shoeTrack.bbl, 1) + ' bbl');
        const bs = m.burst;
        set('c-burst', !bs ? 'Enter a depth to see casing volumes at the sub.' : !bs.valid ? 'Check the depth: the burst sub should be above the float collar.' :
          'TVD ' + fmt(bs.tvd) + ' ft · ' + (bs.air ? 'Mud to fill the air, including lines: ' + fmt(bs.fill, 1) + ' bbl' : 'No air to fill') + ' · Casing to sub ' + fmt(bs.toSub, 1) + ' bbl · Sub to float collar ' + fmt(bs.subToFloat, 1) + ' bbl · Mud hydrostatic at sub ' + fmt(bs.hydro) + ' psi with mud to surface. Mud is assumed from the sub to the shoe.');
        const nS = m.S.length - 1;
        set('c-tvd', fmt(m.shoeTvd) + ' ft' + (j.profile.mode === 'survey' ? ' (' + C.parseSurvey(j.profile.survey).length + ' stations)' : ''));
        set('c-disp', fmt(m.S[nS].v, 1) + ' bbl at ' + fmt(m.mud, 1) + ' ppg');
        j.stages.forEach((s, i) => {
          const el = document.getElementById('st-calc-' + i); if (!el) return;
          const sk = C.cementSacks(s.bbl, s.yield, s.water);
          let t = sk.sacks ? fmt(sk.sacks) + ' sx · ' + fmt(sk.waterBbl, 1) + ' bbl mix water' : 'Enter yield for sacks';
          if (num(s.toc)) {
            const bot = tocBottom(j, i), vol = C.slurryFromToc(m, num(s.toc), bot.md, s.excess, bot.shoe);
            t += `<br>From top of cement to ${bot.shoe ? 'shoe' : fmt(bot.md) + ' ft'}: <b>${fmt(vol, 1)} bbl</b> <button class="ghost" data-act="usetoc" data-i="${i}" data-v="${vol.toFixed(1)}" style="padding:4px 8px">Use</button>`;
          }
          el.innerHTML = t;
        });
        return;
      }
      const P = Math.min(Math.max(num(j.pumped), 0), m.BUMP);
      const rng = $('#c-range');
      if (rng) { rng.max = Math.ceil(m.BUMP); if (document.activeElement !== rng) rng.value = P; }
      ['pumped', 'pumped2'].forEach(id => { const e = document.getElementById(id); if (e && document.activeElement !== e) e.value = Math.round(P); });
      if (v === 'job') {
        set('c-bump', fmt(m.Vfc, 1) + ' bbl', fmt(m.BUMP) + ' bbl total job · ' + tm(m.jobTime()) + ' at planned rates');
        const tile = (id, idx, what) => {
          const r = m.toSurface(idx);
          if (!r) { set(id, '--', 'No ' + what + ' stage'); return; }
          set(id, fmt(r.gauge) + '–' + fmt(r.washed) + ' bbl', r.reaches ? 'Gauge hole, at ' + tm(r.time) + ' into job' : 'Won\'t reach. At bump: ' + fmt(r.atBumpMd) + ' ft MD');
        };
        tile('c-sp', m.firstSpacer, 'spacer'); tile('c-ce', m.firstCement, 'cement');
        if (m.burst) set('c-bs', (num(j.burstPsi) ? fmt(num(j.burstPsi)) + ' psi' : '-- psi') + ' · ' + (num(j.burstBbl) ? fmt(num(j.burstBbl), 1) + ' bbl' : '-- bbl'),
          m.burst.valid ? (m.burst.air ? 'Fill air first: ' + fmt(m.burst.fill, 1) + ' bbl mud, before spacer · ' : '') + 'At ' + fmt(m.burst.md) + ' ft MD, ' + fmt(m.burst.tvd) + ' ft TVD' : 'Check the depth: should be above the float collar');
        const i = m.stageAt(P);
        let st, ss;
        if (P <= 0) { st = 'Ready to pump'; ss = (m.burst && m.burst.valid && m.burst.air ? 'After filling ' + fmt(m.burst.fill, 1) + ' bbl and bursting the sub: well' : 'Well') + ' full of ' + fmt(m.mud, 1) + ' ppg mud'; }
        else if (i < 0) { st = 'Plug bumped'; ss = fmt(m.BUMP) + ' bbl pumped · ' + tm(m.jobTime()); }
        else {
          const s = m.S[i];
          st = 'Pumping ' + s.name.toLowerCase() + (s.r ? ' at ' + fmt(s.r, 1) + ' bpm' : '');
          const bl = m.bottomPlugAt !== null && P - m.bottomPlugAt - m.L >= m.FC * m.cc ? 'Bottom plug landed · ' : '';
          ss = bl + fmt(s.b - P) + ' bbl left in stage · ' + fmt(m.BUMP - P) + ' bbl to bump · ' + tm(m.jobTime() - m.timeTo(P));
        }
        set('c-status', st); set('c-status-s', ss);
        drawWell(m, P);
        $('#c-legend').innerHTML = m.S.filter(s => s.v > 0).map(s => `<span><i class="sw" style="background:${s.color}"></i>${esc(s.name)}${s.d ? ' ' + fmt(s.d, 1) : ''}</span>`).join('');
        phaseButtons(m, P);
      } else {
        const fin = m.finalLift();
        set('c-fl', fmt(fin) + ' psi', 'Static, with all cement in place · shoe TVD ' + fmt(m.shoeTvd) + ' ft');
        set('c-bp', fmt(fin + num(j.bumpOver)) + ' psi');
        const L = m.lift(P), ff = L < -25;
        set('c-now', fmt(Math.max(L, 0)) + ' psi', ff ? 'Free-fall: casing side heavier by ' + fmt(-L) + ' psi. Expect a vacuum and returns faster than the pump rate.' : 'at ' + fmt(P) + ' bbl pumped');
        const box = document.getElementById('c-now-box'); if (box) box.classList.toggle('warn', ff);
        drawChart(m, P);
      }
    }
  };

  function phaseButtons(m, P) {
    const ph = [['Start', 0]];
    m.S.forEach(s => { if (!s.auto && s.v > 0) ph.push([s.name, s.b]); });
    ph.push(['Half disp.', m.topPlugAt + m.Vfc / 2], ['Bump', m.BUMP]);
    $('#c-phase').innerHTML = ph.map(([n, v]) => `<button data-act="setp" data-v="${v}" class="${Math.abs(P - v) < 0.6 ? 'on' : ''}">${esc(n)}</button>`).join('');
  }

  function drawWell(m, P) {
    const TD = Math.max(m.TD, m.SH + 1), k = 300 / TD, Y = d => 14 + d * k;
    const R = (x, y, w, hh, f, ex) => `<rect x="${x}" y="${y.toFixed(1)}" width="${w}" height="${Math.max(hh, 0.6).toFixed(1)}" fill="${f}" ${ex || ''}/>`;
    let h = R(70, Y(0), 100, Y(TD) - Y(0), C.KIND_COLORS.mud);
    m.S.forEach(f => m.pieces(P, f).forEach(pc => {
      const t = Y(pc.t), hh = Y(pc.b) - t;
      if (pc.in) h += R(98, t, 44, hh, f.color); else { h += R(70, t, 24, hh, f.color); h += R(146, t, 24, hh, f.color); }
    }));
    const st = 'currentColor';
    h += R(94, Y(0), 4, Y(m.SH) - Y(0), st) + R(142, Y(0), 4, Y(m.SH) - Y(0), st);
    if (m.PS > 0) h += R(67, Y(0), 3, Y(m.PS) - Y(0), st) + R(170, Y(0), 3, Y(m.PS) - Y(0), st);
    h += `<line x1="70" y1="${Y(TD)}" x2="170" y2="${Y(TD)}" stroke="${st}" stroke-opacity=".4"/>`;
    h += R(98, Y(m.FC) - 1, 44, 3, st);
    const plug = s => { if (s < m.L) return; const d = Math.min((s - m.L) / m.cc, m.FC); h += R(100, Y(d) - 3, 40, 6, st, 'rx="1"'); };
    if (m.bottomPlugAt !== null) plug(P - m.bottomPlugAt);
    if (m.lastCement >= 0) plug(P - m.topPlugAt);
    // Depth labels, pushed apart so they don't overlap
    const labels = [[0, 'Surface']];
    if (m.PS > 0) labels.push([m.PS, 'Prev. shoe ' + fmt(m.PS)]);
    const p = job().profile; if (p.mode === 'simple' && num(p.kop) > 0 && num(p.kop) < m.SH) labels.push([num(p.kop), 'KOP ' + fmt(num(p.kop))]);
    if (m.burst && m.burst.valid) {
      labels.push([m.burst.md, 'Burst sub ' + fmt(m.burst.md)]);
      const by = Y(m.burst.md);
      h += R(91, by - 3, 7, 6, '#F47B44') + R(142, by - 3, 7, 6, '#F47B44') + `<line x1="98" y1="${by}" x2="142" y2="${by}" stroke="#F47B44" stroke-width="1.5" stroke-dasharray="4 3"/>`;
    }
    labels.push([m.FC, 'Float ' + fmt(m.FC)], [m.SH, 'Shoe ' + fmt(m.SH)]);
    labels.sort((a, b) => a[0] - b[0]);
    const ty = labels.map(l => Y(l[0]) + 4);
    for (let i = 1; i < ty.length; i++) ty[i] = Math.max(ty[i], ty[i - 1] + 13);
    for (let i = ty.length - 1; i > 0; i--) { if (ty[i] > 326) ty[i] = 326; if (ty[i - 1] > ty[i] - 13) ty[i - 1] = ty[i] - 13; }
    labels.forEach(([d, t], i) => {
      h += `<polyline points="174,${Y(d)} 180,${Y(d)} 182,${ty[i] - 4}" fill="none" stroke="${st}" stroke-opacity=".35"/><text x="185" y="${ty[i]}" font-size="11" fill="${st}" fill-opacity=".7">${t}</text>`;
    });
    $('#c-well').innerHTML = h;
  }

  function drawChart(m, P) {
    const curve = m.liftCurve(200), x0 = 46, x1 = 310, y0 = 14, y1 = 180;
    let yMax = Math.max(100, ...curve.map(c => c[1]));
    const step = yMax > 3000 ? 1000 : yMax > 1200 ? 500 : yMax > 400 ? 250 : 100;
    yMax = Math.ceil(yMax / step) * step;
    const X = v => x0 + (x1 - x0) * v / (m.BUMP || 1), Yp = p => y1 - (y1 - y0) * Math.max(p, 0) / yMax;
    const c = 'currentColor';
    let h = '', ff = null;
    curve.forEach((pt, i) => {
      const neg = pt[1] < -25;
      if (neg && ff === null) ff = pt[0];
      if ((!neg || i === curve.length - 1) && ff !== null) {
        h += `<rect x="${X(ff)}" y="${y0}" width="${Math.max(X(pt[0]) - X(ff), 1)}" height="${y1 - y0}" fill="#EF9F27" fill-opacity=".22"/>`;
        if (X(pt[0]) - X(ff) > 50) h += `<text x="${(X(ff) + X(pt[0])) / 2}" y="${y0 + 14}" text-anchor="middle" font-size="11" fill="#BA7517">free-fall</text>`;
        ff = null;
      }
    });
    for (let p = 0; p <= yMax; p += step) h += `<line x1="${x0}" y1="${Yp(p)}" x2="${x1}" y2="${Yp(p)}" stroke="${c}" stroke-opacity="${p ? .12 : .35}"/><text x="${x0 - 5}" y="${Yp(p) + 4}" text-anchor="end" font-size="11" fill="${c}" fill-opacity=".7">${fmt(p)}</text>`;
    m.S.forEach(s => { if (s.v > 0) h += `<rect x="${X(s.a)}" y="${y1 + 3}" width="${Math.max(X(Math.min(s.b, m.BUMP)) - X(s.a), 0.6)}" height="7" fill="${s.color}"/>`; });
    [0, .25, .5, .75, 1].forEach(t => { h += `<text x="${X(m.BUMP * t)}" y="${y1 + 24}" text-anchor="${t === 1 ? 'end' : t ? 'middle' : 'start'}" font-size="11" fill="${c}" fill-opacity=".7">${fmt(m.BUMP * t)}</text>`; });
    h += `<text x="${(x0 + x1) / 2}" y="${y1 + 40}" text-anchor="middle" font-size="11" fill="${c}" fill-opacity=".55">bbl pumped</text><text x="${x0}" y="${y0 - 3}" font-size="11" fill="${c}" fill-opacity=".55">psi</text>`;
    h += `<polyline fill="none" stroke="#378ADD" stroke-width="2.2" stroke-linejoin="round" points="${curve.map(pt => X(pt[0]).toFixed(1) + ',' + Yp(pt[1]).toFixed(1)).join(' ')}"/>`;
    const L = m.lift(P), fin = curve[curve.length - 1];
    h += `<line x1="${X(P)}" y1="${y0}" x2="${X(P)}" y2="${y1}" stroke="${c}" stroke-opacity=".4" stroke-dasharray="3 3"/><circle cx="${X(P)}" cy="${Yp(L)}" r="5" fill="#378ADD"/>`;
    h += `<circle cx="${X(fin[0])}" cy="${Yp(fin[1])}" r="5" fill="none" stroke="${c}" stroke-width="1.6"/>`;
    $('#c-chart').innerHTML = h;
  }

  // ---------- Routing and rendering ----------
  function current() {
    if ((S.ui.tab === 'mud' || S.ui.tab === 'more') && S.ui.calc && CALCS.find(c => c.id === S.ui.calc && c.tab === S.ui.tab)) return screens.calc;
    return screens[S.ui.tab] || screens.well;
  }
  function render() {
    fid = 0;
    const scr = current();
    $('#title').textContent = scr.title;
    $('#back').classList.toggle('hidden', scr !== screens.calc);
    main.innerHTML = scr.render();
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.ui.tab));
    scr.update();
  }
  const update = () => current().update();

  // Inputs
  function onInput(e) {
    const el = e.target;
    if (el.id === 'c-range') { job().pumped = el.value; save(); update(); return; }
    if (!el.dataset.k) return;
    obj(el.dataset.o)[el.dataset.k] = el.value;
    save();
    if (el.dataset.rr && e.type === 'change') render();
    else update();
  }
  main.addEventListener('input', onInput);
  main.addEventListener('change', e => {
    if (e.target.dataset.act === 'pickjob') { S.jobId = e.target.value; save(); render(); return; }
    if (e.target.dataset.act === 'pickwell') { S.wellId = e.target.value; save(); render(); return; }
    if (e.target.dataset.act === 'picksetup') { well().setupId = e.target.value; save(); render(); return; }
    if (e.target.dataset.rr) onInput(e);
  });
  // Select all on focus so a new number can be typed straight away
  main.addEventListener('focusin', e => { if (e.target.matches('input[inputmode=decimal]')) setTimeout(() => e.target.select(), 0); });

  // Buttons
  main.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
    const a = b.dataset.act, j = job();
    if (a === 'opencalc') { S.ui.calc = b.dataset.id; save(); render(); window.scrollTo(0, 0); }
    else if (a === 'cview') { S.ui.cement = b.dataset.v; save(); render(); }
    else if (a === 'setp') { j.pumped = Math.round(+b.dataset.v * 10) / 10; save(); update(); }
    else if (a === 'usetoc') { j.stages[+b.dataset.i].bbl = b.dataset.v; save(); render(); toast('Volume updated'); }
    else if (a === 'stadd') {
      const k = b.dataset.k, names = { spacer: 'Spacer', cement: 'Cement', water: 'Water' };
      const s = { name: names[k], kind: k, bbl: '', ppg: k === 'water' ? 8.33 : '', bpm: '' };
      if (k === 'cement') Object.assign(s, { yield: '', water: '', toc: '', excess: j.washoutPct });
      j.stages.push(s); save(); render();
    }
    else if (a === 'strm') { const i = +b.dataset.i; if (confirm('Remove ' + (j.stages[i].name || 'this stage') + '?')) { j.stages.splice(i, 1); save(); render(); } }
    else if (a === 'stup') { const i = +b.dataset.i; [j.stages[i - 1], j.stages[i]] = [j.stages[i], j.stages[i - 1]]; save(); render(); }
    else if (a === 'newwell') { const n = newWell('Well ' + (S.wells.length + 1), pick(well(), Object.keys(PUMP_DEFAULTS))); S.wells.push(n); S.wellId = n.id; save(); render(); toast('New well added'); }
    else if (a === 'copywell') {
      const n = clone(well()); n.id = uid(); n.name += ' (copy)'; const cur = n.setups.findIndex(s => s.id === n.setupId);
      n.setups.forEach(s => { s.id = uid(); }); n.setupId = n.setups[Math.max(cur, 0)].id;
      S.wells.push(n); S.wellId = n.id; save(); render(); toast('Well copied');
    }
    else if (a === 'delwell') {
      const w = well(); if (!confirm('Delete "' + w.name + '" and its ' + w.setups.length + ' string(s)? This can\'t be undone.')) return;
      S.wells = S.wells.filter(x => x.id !== w.id); if (!S.wells.length) S.wells.push(newWell('Well 1', pick(w, Object.keys(PUMP_DEFAULTS))));
      S.wellId = S.wells[0].id; save(); render();
    }
    else if (a === 'sharewell') shareFile(well().name.replace(/[^\w\- ]+/g, '').trim() || 'well', { type: 'mudcalc-well', version: 1, well: well() });
    else if (a === 'newsetup') { const w = well(), n = blankSetup('String ' + (w.setups.length + 1)); w.setups.push(n); w.setupId = n.id; save(); render(); toast('New string added'); }
    else if (a === 'copysetup') { const w = well(), n = clone(setup()); n.id = uid(); n.name += ' (copy)'; w.setups.push(n); w.setupId = n.id; save(); render(); toast('String copied'); }
    else if (a === 'delsetup') {
      const w = well(), s = setup(); if (!confirm('Delete string "' + s.name + '"? This can\'t be undone.')) return;
      w.setups = w.setups.filter(x => x.id !== s.id); if (!w.setups.length) w.setups.push(blankSetup());
      w.setupId = w.setups[0].id; save(); render();
    }
    else if (a === 'hoadd') { const k = b.dataset.k; setup().holes.push({ kind: k, name: { casing: 'Casing', liner: 'Liner', open: 'Open hole' }[k], id: '', top: '', bottom: '' }); save(); render(); }
    else if (a === 'horm') { const h = setup().holes, i = +b.dataset.i; if (confirm('Remove ' + (h[i].name || 'this section') + '?')) { h.splice(i, 1); save(); render(); } }
    else if (a === 'bhadd') { const l = setup().bha; if (l.length < MAX_BHA) { l.push({ name: 'BHA ' + (l.length + 1), od: '', id: '', len: '' }); save(); render(); } }
    else if (a === 'bhrm') { const l = setup().bha, i = +b.dataset.i; if (confirm('Delete ' + (l[i].name || 'this component') + '?')) { l.splice(i, 1); save(); render(); } }
    else if (a === 'bhup' || a === 'bhdn') { const l = setup().bha, i = +b.dataset.i, k = i + (a === 'bhup' ? -1 : 1); if (l[k]) { [l[i], l[k]] = [l[k], l[i]]; save(); render(); } }
    else if (a === 'newjob') { const n = newJob('Cement job ' + (S.jobs.length + 1), false); S.jobs.push(n); S.jobId = n.id; S.ui.cement = 'setup'; save(); render(); }
    else if (a === 'copyjob') { const n = JSON.parse(JSON.stringify(j)); n.id = uid(); n.name = j.name + ' (copy)'; n.pumped = 0; S.jobs.push(n); S.jobId = n.id; save(); render(); toast('Job copied'); }
    else if (a === 'deljob') {
      if (!confirm('Delete "' + j.name + '"? This can\'t be undone.')) return;
      S.jobs = S.jobs.filter(x => x.id !== j.id);
      if (!S.jobs.length) S.jobs.push(newJob('New cement job', false));
      S.jobId = S.jobs[0].id; save(); render();
    }
    else if (a === 'sharejob') shareFile(j.name.replace(/[^\w\- ]+/g, '').trim() || 'cement-job', { type: 'mudcalc-job', version: 1, job: j });
    else if (a === 'export') shareFile('mudcalc-backup-' + new Date().toISOString().slice(0, 10), { type: 'mudcalc-backup', version: 1, state: S });
    else if (a === 'import') $('#importFile').click();
    else if (a === 'reset') { if (confirm('Reset everything to the examples? Your saved wells, jobs and numbers on this phone will be erased.')) { S = freshState(); save(); render(); } }
  });

  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (S.ui.tab === b.dataset.tab) S.ui.calc = null;
    S.ui.tab = b.dataset.tab;
    if (b.dataset.tab !== 'mud' && b.dataset.tab !== 'more') S.ui.calc = null;
    save(); render(); window.scrollTo(0, 0);
  });
  $('#back').addEventListener('click', () => { S.ui.calc = null; save(); render(); });

  // ---------- Files ----------
  async function shareFile(name, data) {
    const text = JSON.stringify(data, null, 1), fname = name + '.json';
    try {
      const file = new File([text], fname, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = fname;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('Saved ' + fname);
  }
  $('#importFile').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.type === 'mudcalc-job' && d.job) {
        const j = migrate({ well: {}, jobs: [d.job] }).jobs[0]; j.id = uid();
        S.jobs.push(j); S.jobId = j.id; S.ui.tab = 'cement'; S.ui.cement = 'setup'; S.ui.calc = null;
        save(); render(); toast('Added "' + j.name + '"');
      } else if (d.type === 'mudcalc-well' && d.well) {
        const w = fixWell(d.well); w.id = uid(); S.wells.push(w); S.wellId = w.id; S.ui.tab = 'well'; S.ui.calc = null;
        save(); render(); toast('Added "' + w.name + '"');
      } else if (d.type === 'mudcalc-backup' && d.state) {
        if (!confirm('Replace everything on this phone with this backup?')) return;
        S = migrate(d.state); save(); render(); toast('Backup restored');
      } else toast('That file isn\'t a Mud Calc file');
    } catch (err) { toast('Couldn\'t read that file'); }
  });

  render();

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
