// Calculation engine. Pure functions, field units (in, ft, bbl, ppg, psi).
// No DOM access here so it can be tested on its own (see tests.html).
(function (root) {
  'use strict';
  const C = {};
  const RAD = Math.PI / 180;
  const num = v => (typeof v === 'number' ? v : parseFloat(v)) || 0;
  C.num = num;

  // ---------- Capacities and pumps ----------
  C.cap = d => (num(d) ** 2) / 1029.4;                       // bbl/ft inside a pipe or hole
  C.annCap = (hole, pipe) => Math.max((num(hole) ** 2 - num(pipe) ** 2) / 1029.4, 0);
  C.displacement = (od, id) => Math.max((num(od) ** 2 - num(id) ** 2) / 1029.4, 0);
  C.pumpTriplex = (liner, stroke, effPct) => 0.000243 * num(liner) ** 2 * num(stroke) * num(effPct) / 100;
  C.pumpDuplex = (liner, rod, stroke, effPct) =>
    0.000162 * num(stroke) * (2 * num(liner) ** 2 - num(rod) ** 2) * num(effPct) / 100;
  C.hydro = (mw, tvd) => 0.052 * num(mw) * num(tvd);

  // ---------- Weight up / cut back ----------
  // Weighting materials: constant = 42 * SG * 8.33 * ... as used in the workbook.
  C.WEIGHT_MATERIALS = {
    barite:    { name: 'Barite',            k: 1470, max: 35,   sack: 100 },
    hematite:  { name: 'Hematite',          k: 1680, max: 40,   sack: 100 },
    carbonate: { name: 'Calcium carbonate', k: 945,  max: 22.5, sack: 100 }
  };
  C.weightUp = (mat, w1, w2, vol) => {
    const m = C.WEIGHT_MATERIALS[mat] || C.WEIGHT_MATERIALS.barite;
    w1 = num(w1); w2 = num(w2); vol = num(vol);
    if (w2 >= m.max) return null;
    const per100 = m.k * (w2 - w1) / (m.max - w2);              // sacks per 100 bbl
    const gainPer100 = 100 * (w2 - w1) / (m.max - w2);          // bbl per 100 bbl
    const startVol = vol * (m.max - w2) / (m.max - w1);         // starting bbl to end at vol
    return {
      per100, sacks: per100 * vol / 100, lbs: per100 * vol, gainPer100,
      gain: gainPer100 * vol / 100, finalVol: vol + gainPer100 * vol / 100,
      startVol, sacksForFinal: per100 * startVol / 100
    };
  };
  // Cut back with a base fluid (water 8.33, diesel ~7.0, etc.)
  C.cutBack = (w1, w2, vol, baseDens) => {
    w1 = num(w1); w2 = num(w2); vol = num(vol); baseDens = num(baseDens);
    if (w2 <= baseDens) return null;
    const add = vol * (w1 - w2) / (w2 - baseDens);
    return { add, finalVol: vol + add };
  };
  C.mixUnlimited = (v1, w1, v2, w2) => {
    v1 = num(v1); v2 = num(v2);
    const v = v1 + v2;
    return { vol: v, mw: v ? (v1 * num(w1) + v2 * num(w2)) / v : 0 };
  };
  // How much of fluid 1 and 2 to make a final volume at a final weight
  C.mixLimited = (vf, wf, w1, w2) => {
    vf = num(vf); wf = num(wf); w1 = num(w1); w2 = num(w2);
    if (w1 === w2) return null;
    const v1 = vf * (wf - w2) / (w1 - w2);
    return { v1, v2: vf - v1 };
  };

  // ---------- Slug ----------
  C.slugVolume = (dryFt, dpCap, mw, slugW) => {
    dryFt = num(dryFt); dpCap = num(dpCap); mw = num(mw); slugW = num(slugW);
    const hp = 0.052 * mw * dryFt, grad = 0.052 * (slugW - mw);
    if (grad <= 0) return null;
    const len = hp / grad;
    return { hp, grad, len, vol: len * dpCap, pitGain: dryFt * dpCap };
  };
  C.slugWeight = (dryFt, vol, dpCap, mw) => {
    dryFt = num(dryFt); vol = num(vol); dpCap = num(dpCap); mw = num(mw);
    if (!vol || !dpCap) return null;
    const len = vol / dpCap, hp = 0.052 * mw * dryFt;
    return { len, hp, weight: mw + hp / 0.052 / len };
  };

  // ---------- Rheology, hydraulics, well control ----------
  C.pvyp = (r600, r300) => { const pv = num(r600) - num(r300); return { pv, yp: num(r300) - pv }; };
  C.powerLaw = (r600, r300) => {
    r600 = num(r600); r300 = num(r300);
    if (!r600 || !r300) return null;
    const n = 3.32 * Math.log10(r600 / r300);
    return { n, k: r300 / Math.pow(511, n) };
  };
  C.av = (gpm, hole, pipe) => { const d = num(hole) ** 2 - num(pipe) ** 2; return d > 0 ? (1029.4 / 42) * num(gpm) / d : 0; };
  C.ecd = (mw, apl, tvd) => num(tvd) ? num(mw) + num(apl) / (0.052 * num(tvd)) : 0;
  C.kwm = (sidpp, tvd, omw) => num(tvd) ? num(omw) + num(sidpp) / (0.052 * num(tvd)) : 0;
  C.pressToMw = (psi, tvd) => num(tvd) ? num(psi) / (0.052 * num(tvd)) : 0;
  C.newPumpPressure = (p1, spm1, spm2, factor) => num(spm1) ? num(p1) * Math.pow(num(spm2) / num(spm1), num(factor) || 2) : 0;
  C.owr = (oilPct, waterPct) => { const t = num(oilPct) + num(waterPct); return t ? { oil: 100 * num(oilPct) / t, water: 100 * num(waterPct) / t } : null; };
  C.lagTime = (annVol, gpm, po) => ({ min: num(gpm) ? num(annVol) / (num(gpm) / 42) : 0, stks: num(po) ? num(annVol) / num(po) : 0 });
  C.cementSacks = (bbl, yieldCuft, waterGalSk) => {
    const sacks = num(yieldCuft) ? num(bbl) * 5.6146 / num(yieldCuft) : 0;
    return { sacks, waterBbl: sacks * num(waterGalSk) / 42 };
  };

  // ---------- Well model for strokes ----------
  // Integrate a piecewise-constant capacity function from a to b (ft).
  function integrate(fn, a, b, breaks) {
    if (b <= a) return 0;
    const pts = [a, b, ...breaks].filter(p => p >= a && p <= b).sort((x, y) => x - y);
    let v = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const m = (pts[i] + pts[i + 1]) / 2;
      v += fn(m) * (pts[i + 1] - pts[i]);
    }
    return v;
  }
  C.integrate = integrate;

  // Old single-string well -> setup with hole sections and a component list.
  C.setupFromLegacy = w => ({
    bitDepth: w.td, dpOd: w.dpOd, dpId: w.dpId,
    holes: [{ kind: 'casing', name: 'Casing', id: w.casingId, top: '', bottom: w.shoe },
      { kind: 'open', name: 'Open hole', id: w.holeSize, top: '', bottom: '' }],
    bha: [{ name: 'BHA', od: w.bhaOd, id: w.bhaId, len: w.bhaLen }]
  });

  // w: pits and pump. s: {bitDepth, dpOd, dpId, holes:[{kind:'casing'|'liner'|'open', name, id, top, bottom}],
  //   bha:[{name, od, id, len}] listed from the bit up}. Drill pipe fills from the last component to surface.
  C.wellModel = (w, s) => {
    s = s || C.setupFromLegacy(w);
    const td = num(s.bitDepth), issues = [];
    const add = t => { if (!issues.includes(t)) issues.push(t); };
    if (td <= 0) add('Enter the bit depth.');

    // Hole sections. Inside casing and liners, the smallest ID at a depth is the one that counts.
    const cased = [], open = [];
    (s.holes || []).forEach(h => {
      const nm = h.name || 'Hole section', id = num(h.id);
      if (id <= 0) { add(nm + ': enter the ID.'); return; }
      if (h.kind === 'open') { open.push({ name: nm, id, bottom: num(h.bottom) || null }); return; }
      const top = h.kind === 'liner' ? num(h.top) : 0, bottom = num(h.bottom);
      if (h.kind === 'liner' && top <= 0) { add(nm + ': enter the top depth.'); return; }
      if (bottom <= top) { add(nm + ': bottom must be deeper than the top.'); return; }
      cased.push({ name: nm, id, top, bottom });
    });
    let prev = cased.reduce((d, h) => Math.max(d, h.bottom), 0);
    const openSecs = [];
    open.sort((a, b) => (a.bottom || Infinity) - (b.bottom || Infinity)).forEach(h => {
      const bottom = h.bottom || Math.max(td, prev);
      if (bottom > prev) { openSecs.push({ name: h.name, id: h.id, top: prev, bottom }); prev = bottom; }
      else if (h.bottom) add(h.name + ': its bottom is not below the casing or section above it.');
    });
    const holeAt = x => {
      const c = cased.filter(h => x >= h.top && x <= h.bottom).sort((a, b) => a.id - b.id)[0];
      return c || openSecs.find(h => x >= h.top && x <= h.bottom) || null;
    };

    // String, from the bit up
    const str = [];
    let pos = td;
    (s.bha || []).forEach((p, i) => {
      const nm = p.name || 'Component ' + (i + 1), od = num(p.od), id = num(p.id), len = num(p.len);
      if (len <= 0) { add(nm + ': enter the length.'); return; }
      if (od <= 0 || id <= 0 || id >= od) { add(nm + ': check OD and ID.'); return; }
      if (len > pos + 1e-6) add('BHA is longer than the bit depth.');
      const top = Math.max(pos - len, 0);
      if (pos > top) str.push({ name: nm, od, id, top, bottom: pos });
      pos = top;
    });
    if (pos > 0) {
      const od = num(s.dpOd), id = num(s.dpId);
      if (od <= 0 || id <= 0 || id >= od) add('Drill pipe: check OD and ID.');
      else str.push({ name: 'Drill pipe', od, id, top: 0, bottom: pos });
    }

    // Split into intervals where both the hole and the pipe are constant
    const pts = [0, td];
    cased.concat(openSecs, str).forEach(x => pts.push(x.top, x.bottom));
    const cuts = [...new Set(pts.filter(p => p >= 0 && p <= td))].sort((a, b) => a - b);
    const segs = [];
    for (let i = 0; i < cuts.length - 1; i++) {
      const top = cuts[i], bottom = cuts[i + 1], mid = (top + bottom) / 2;
      const hole = holeAt(mid), pipe = str.find(p => mid >= p.top && mid <= p.bottom);
      if (!hole) { add('No hole size entered from ' + Math.round(top) + ' to ' + Math.round(bottom) + ' ft.'); continue; }
      if (!pipe) continue;
      if (pipe.od >= hole.id) add(pipe.name + ' (' + pipe.od + ' in) does not fit in ' + hole.name + ' (' + hole.id + ' in).');
      segs.push({ top, bottom, hole, pipe, ann: C.annCap(hole.id, pipe.od), str: C.cap(pipe.id) });
    }
    const sum = (k, a, b) => segs.reduce((v, g) => v + Math.max(0, Math.min(b, g.bottom) - Math.max(a, g.top)) * g[k], 0);
    const stringVol = (a, b) => sum('str', a, b), annVol = (a, b) => sum('ann', a, b);
    const deepest = Math.max(td, prev);
    const belowCuts = [td, deepest, ...cased.concat(openSecs).flatMap(h => [h.top, h.bottom])];
    const belowBit = integrate(x => { const h = holeAt(x); return h ? C.cap(h.id) : 0; }, td, deepest, belowCuts);

    const po = w.pumpType === 'duplex'
      ? C.pumpDuplex(w.liner, w.rod, w.stroke, w.eff)
      : C.pumpTriplex(w.liner, w.stroke, w.eff);
    const sv = stringVol(0, td), av = annVol(0, td);
    return {
      td, po, gpm: po * 42 * num(w.spm), stringVol, annVol, segs, issues, valid: !issues.length,
      bhaLen: td - pos, dpLen: pos, deepest, belowBit,
      surfaceToBit: sv, bottomsUp: av, holeVol: sv + av,
      suctionToSuction: sv + av + num(w.pits)
    };
  };

  // ---------- Survey / TVD ----------
  // stations: [{md, inc, azi}] in ft and degrees. Minimum curvature.
  C.parseSurvey = text => {
    const out = [];
    String(text || '').split(/\r?\n/).forEach(line => {
      const n = line.replace(/,/g, ' ').trim().split(/\s+/).map(parseFloat);
      if (n.length >= 2 && n.every(x => !isNaN(x))) out.push({ md: n[0], inc: n[1], azi: n.length > 2 ? n[2] : 0 });
    });
    out.sort((a, b) => a.md - b.md);
    return out;
  };
  C.surveyTvd = stations => {
    const st = stations.slice();
    if (!st.length || st[0].md > 0) st.unshift({ md: 0, inc: 0, azi: st.length ? st[0].azi : 0 });
    let tvd = 0;
    st[0].tvd = 0;
    for (let i = 1; i < st.length; i++) {
      const a = st[i - 1], b = st[i];
      const i1 = a.inc * RAD, i2 = b.inc * RAD, a1 = a.azi * RAD, a2 = b.azi * RAD;
      const cosDl = Math.cos(i2 - i1) - Math.sin(i1) * Math.sin(i2) * (1 - Math.cos(a2 - a1));
      const dl = Math.acos(Math.min(1, Math.max(-1, cosDl)));
      const rf = dl > 1e-9 ? 2 / dl * Math.tan(dl / 2) : 1;
      tvd += (b.md - a.md) / 2 * (Math.cos(i1) + Math.cos(i2)) * rf;
      b.tvd = tvd;
    }
    return md => {
      if (md <= 0) return 0;
      for (let i = 1; i < st.length; i++) {
        if (md <= st[i].md) {
          const a = st[i - 1], b = st[i], f = (md - a.md) / (b.md - a.md || 1);
          return a.tvd + f * (b.tvd - a.tvd);
        }
      }
      const last = st[st.length - 1];
      return last.tvd + (md - last.md) * Math.cos(last.inc * RAD);
    };
  };
  // Simple profile: vertical to KOP, constant build to inclination, then tangent.
  C.profileTvd = (kop, bur, inc) => {
    kop = num(kop); bur = num(bur); inc = num(inc);
    return md => {
      if (md <= kop || bur <= 0 || !inc) return md;
      const R = 5729.58 / bur, Lb = inc / bur * 100;
      if (md <= kop + Lb) return kop + R * Math.sin((md - kop) * bur / 100 * RAD);
      return kop + R * Math.sin(inc * RAD) + (md - kop - Lb) * Math.cos(inc * RAD);
    };
  };

  // ---------- Cement job ----------
  // job: {casingId, casingOd, holeSize, shoe, floatCollar, td, prevId, prevShoe, lines,
  //       mudWeight, washoutPct, profile:{mode:'vertical'|'simple'|'survey', kop, bur, inc, survey},
  //       stages:[{name, kind:'spacer'|'cement'|'water'|'other', bbl, ppg, bpm, yield, water}],
  //       dispBpm}
  C.KIND_COLORS = { spacer: '#378ADD', water: '#B5D4F4', other: '#7F77DD', mud: '#BA7517' };
  C.CEMENT_SHADES = ['#B4B2A9', '#5F5E5A', '#888780', '#444441', '#D3D1C7'];

  C.cementModel = job => {
    const cc = C.cap(job.casingId), L = num(job.lines);
    const SH = num(job.shoe), FC = Math.min(num(job.floatCollar) || SH, SH);
    const PS = Math.min(num(job.prevShoe), SH);
    const TD = Math.max(num(job.td), SH);
    const ao = C.annCap(job.holeSize, job.casingOd), ac = C.annCap(job.prevId, job.casingOd);
    const Vin = L + SH * cc, Vfc = L + FC * cc, Van = (SH - PS) * ao + PS * ac;
    const mud = num(job.mudWeight);
    const p = job.profile || {};
    let tvd = md => md;
    if (p.mode === 'survey') { const s = C.parseSurvey(p.survey); if (s.length) tvd = C.surveyTvd(s); }
    else if (p.mode === 'simple') tvd = C.profileTvd(p.kop, p.bur, p.inc);

    // Stages in pumping order, then auto mud displacement.
    let a = 0, cementIdx = 0, lastCement = -1, firstCement = -1;
    const S = (job.stages || []).map((s, i) => {
      const v = Math.max(num(s.bbl), 0);
      const st = { name: s.name || 'Stage ' + (i + 1), kind: s.kind || 'other', v, a, b: a + v, r: num(s.bpm), d: num(s.ppg),
        yield: num(s.yield), water: num(s.water) };
      if (st.kind === 'cement') { st.color = C.CEMENT_SHADES[cementIdx++ % C.CEMENT_SHADES.length]; lastCement = i; if (firstCement < 0) firstCement = i; }
      else st.color = C.KIND_COLORS[st.kind] || C.KIND_COLORS.other;
      a += v;
      return st;
    });
    // Top plug drops after the last cement stage. Stages after it are part of displacement.
    const topPlugAt = lastCement >= 0 ? S[lastCement].b : a;
    const afterPlug = a - topPlugAt;
    const dispMud = Math.max(Vfc - afterPlug, 0);
    S.push({ name: 'Mud displacement', kind: 'mud', v: dispMud, a, b: a + dispMud, r: num(job.dispBpm), d: mud, color: C.KIND_COLORS.mud, auto: true });
    const BUMP = topPlugAt + Vfc;
    const bottomPlugAt = firstCement >= 0 ? S[firstCement].a : null;

    const m = { cc, L, SH, FC, PS, TD, ao, ac, Vin, Vfc, Van, Vtot: Vin + Van, S, BUMP, topPlugAt, bottomPlugAt,
      firstCement, lastCement, mud, tvd, shoeTvd: tvd(SH), shoeTrack: { ft: SH - FC, bbl: (SH - FC) * cc } };

    // Burst sub. With air above it, the casing is filled with mud and the sub burst BEFORE spacer starts, so
    // stage positions and lift pressure (which start from a mud-filled casing) are unchanged.
    const bd = num(job.burstDepth);
    m.burst = bd > 0 ? { md: bd, valid: bd < FC, tvd: tvd(bd), toSub: bd * cc, subToFloat: Math.max(FC - bd, 0) * cc,
      hydro: C.hydro(mud, tvd(bd)), air: job.burstAir !== 'none', fill: job.burstAir !== 'none' ? L + bd * cc : 0 } : null;

    // Path position (bbl from start of lines) -> where the fluid is.
    m.depthAt = s => {
      if (s <= L) return { in: true, d: 0, surface: true };
      if (s <= Vin) return { in: true, d: (s - L) / cc };
      const y = s - Vin, V1 = (SH - PS) * ao;
      if (y <= V1) return { in: false, d: ao ? SH - y / ao : SH };
      const d = ac ? PS - (y - V1) / ac : 0;
      return { in: false, d: Math.max(d, 0), out: d < 0 };
    };
    // Pieces of a stage that are in the well at P bbl pumped: [{in, t, b}] in MD.
    m.pieces = (P, f) => {
      const out = [], s0 = Math.max(P - f.b, L), s1 = Math.min(P - f.a, m.Vtot);
      if (s1 <= s0) return out;
      const cuts = [s0, s1, Vin].filter(x => x >= s0 && x <= s1).sort((x, y) => x - y);
      for (let j = 0; j < cuts.length - 1; j++) {
        const inside = (cuts[j] + cuts[j + 1]) / 2 <= Vin;
        const d1 = m.depthAt(cuts[j]).d, d2 = m.depthAt(cuts[j + 1]).d;
        out.push({ in: inside, t: Math.min(d1, d2), b: Math.max(d1, d2) });
      }
      return out;
    };
    m.timeTo = P => S.reduce((t, s) => { const o = Math.max(0, Math.min(P, s.b) - s.a); return t + (s.r ? o / s.r : 0); }, 0);
    m.jobTime = () => m.timeTo(BUMP);
    // Static lift pressure: annulus hydrostatic minus casing hydrostatic at the shoe (TVD).
    m.lift = P => {
      let pin = 0, pan = 0;
      S.forEach(f => {
        const dd = f.d - mud;
        if (!dd) return;
        m.pieces(P, f).forEach(pc => {
          const h = 0.052 * dd * (tvd(pc.b) - tvd(pc.t));
          if (pc.in) pin += h; else pan += h;
        });
      });
      return pan - pin;
    };
    m.finalLift = () => m.lift(BUMP);
    m.liftCurve = (n = 200) => { const c = []; for (let i = 0; i <= n; i++) { const P = BUMP * i / n; c.push([P, m.lift(P)]); } return c; };
    // Volume pumped when the front of stage i reaches surface (gauge hole and with washout).
    m.toSurface = i => {
      if (i < 0 || !S[i]) return null;
      const wash = num(job.washoutPct) / 100;
      const gauge = S[i].a + m.Vtot;
      const washed = S[i].a + Vin + (SH - PS) * ao * (1 + wash) + PS * ac;
      const reaches = gauge <= BUMP + 0.01;
      return { gauge, washed, reaches, atBumpMd: reaches ? 0 : m.depthAt(BUMP - S[i].a).d, time: reaches ? m.timeTo(gauge) : null };
    };
    m.firstSpacer = S.findIndex((s, i) => i < (firstCement < 0 ? S.length : firstCement) && s.kind !== 'cement' && !s.auto);
    m.stageAt = P => S.findIndex(s => P < s.b - 1e-6);
    // Gauge annular volume between two MDs (for TOC-based slurry volumes).
    m.annVolBetween = (top, bottom) => {
      top = Math.max(num(top), 0); bottom = Math.min(num(bottom), TD);
      if (bottom <= top) return 0;
      const f = x => (x <= PS ? ac : x <= SH ? ao : C.cap(job.holeSize));
      return integrate(f, top, bottom, [PS, SH]);
    };
    return m;
  };

  // Slurry volume from top of cement on gauge hole. Excess applies to open hole only
  // (cased annulus is known). Bottom slurry also fills the shoe track and rathole.
  C.slurryFromToc = (model, top, bottom, excessPct, includeShoe) => {
    const e = 1 + num(excessPct) / 100, PS = model.PS;
    top = num(top); bottom = Math.min(num(bottom), model.SH);
    const cased = model.annVolBetween(top, Math.min(bottom, PS));
    const open = model.annVolBetween(Math.max(top, PS), bottom);
    let vol = cased + open * e;
    if (includeShoe) vol += model.shoeTrack.bbl + model.annVolBetween(model.SH, model.TD) * e;
    return vol;
  };

  root.Calc = C;
})(typeof window !== 'undefined' ? window : globalThis);
