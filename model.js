/* BENIKKOU Predictions — model
 * A venue-adjusted Poisson (attack/defence) model built only from each team's
 * own match statistics: goals scored and conceded at home and away, with
 * shrinkage toward the league average, plus a light recent-form adjustment.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Model = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAXG = 9;          // goals grid 0..9
  var K_SHRINK = 6;      // pseudo-matches pulling a rating toward the league average
  var FORM_W = 0.12;     // weight of the last-5 form adjustment
  var LAM_MIN = 0.25, LAM_MAX = 4.2;

  function poisson(k, lam) {
    var p = Math.exp(-lam);
    for (var i = 1; i <= k; i++) p *= lam / i;
    return p;
  }

  function newRow(t) {
    return {
      id: t.id, ar: t.ar || t.name, name: t.name, logo: t.logo, color: t.color,
      hn: 0, hgf: 0, hga: 0, an: 0, agf: 0, aga: 0,
      p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: []
    };
  }

  /* State of a league as of `cutoff` (ISO string): every finished match before it. */
  function buildState(league, cutoff) {
    var rows = {};
    league.teams.forEach(function (t) { rows[t.id] = newRow(t); });
    var played = league.matches.filter(function (m) {
      return m.state === 'post' && m.hg != null && m.ag != null && (!cutoff || m.date < cutoff);
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

    var totH = 0, totA = 0;
    played.forEach(function (m) {
      var H = rows[m.home], A = rows[m.away];
      if (!H || !A) return;
      H.hn++; H.hgf += m.hg; H.hga += m.ag;
      A.an++; A.agf += m.ag; A.aga += m.hg;
      H.gf += m.hg; H.ga += m.ag; A.gf += m.ag; A.ga += m.hg;
      H.p++; A.p++;
      if (m.hg > m.ag) { H.w++; A.l++; H.pts += 3; H.form.push('W'); A.form.push('L'); }
      else if (m.hg < m.ag) { A.w++; H.l++; A.pts += 3; A.form.push('W'); H.form.push('L'); }
      else { H.d++; A.d++; H.pts++; A.pts++; H.form.push('D'); A.form.push('D'); }
      totH += m.hg; totA += m.ag;
    });

    var n = played.length;
    var muH = n ? totH / n : 1.45;
    var muA = n ? totA / n : 1.15;
    var draws = played.filter(function (m) { return m.hg === m.ag; }).length;
    var lgPpg = n ? (3 * (n - draws) + draws) / n : 1.35;

    var teams = {};
    Object.keys(rows).forEach(function (id) {
      var r = rows[id];
      r.hAtt = (r.hgf / muH + K_SHRINK) / (r.hn + K_SHRINK);
      r.hDef = (r.hga / muA + K_SHRINK) / (r.hn + K_SHRINK);
      r.aAtt = (r.agf / muA + K_SHRINK) / (r.an + K_SHRINK);
      r.aDef = (r.aga / muH + K_SHRINK) / (r.an + K_SHRINK);
      var last = r.form.slice(-5);
      var fpts = last.reduce(function (s, x) { return s + (x === 'W' ? 3 : x === 'D' ? 1 : 0); }, 0);
      r.formPpg = last.length ? fpts / last.length : lgPpg;
      r.formStr = last.join('');
      r.gfPerGame = r.p ? r.gf / r.p : 0;
      r.gaPerGame = r.p ? r.ga / r.p : 0;
      r.hgfPerGame = r.hn ? r.hgf / r.hn : 0;
      r.hgaPerGame = r.hn ? r.hga / r.hn : 0;
      r.agfPerGame = r.an ? r.agf / r.an : 0;
      r.agaPerGame = r.an ? r.aga / r.an : 0;
      teams[id] = r;
    });

    return { teams: teams, muH: muH, muA: muA, lgPpg: lgPpg, n: n };
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function lambdas(state, homeId, awayId, useForm) {
    var H = state.teams[homeId], A = state.teams[awayId];
    if (!H || !A) return null;
    var lh = state.muH * H.hAtt * A.aDef;
    var la = state.muA * A.aAtt * H.hDef;
    if (useForm) {
      lh *= 1 + FORM_W * (H.formPpg - state.lgPpg) / 3;
      la *= 1 + FORM_W * (A.formPpg - state.lgPpg) / 3;
    }
    return [clamp(lh, LAM_MIN, LAM_MAX), clamp(la, LAM_MIN, LAM_MAX)];
  }

  /* Full forecast: 1X2 probabilities, goal expectations, likely scores, markets. */
  function predict(state, homeId, awayId, opts) {
    opts = opts || {};
    var L = lambdas(state, homeId, awayId, opts.useForm !== false);
    if (!L) return null;
    var lh = L[0], la = L[1];
    var ph = [], pa = [];
    for (var i = 0; i <= MAXG; i++) { ph[i] = poisson(i, lh); pa[i] = poisson(i, la); }
    var pH = 0, pD = 0, pA = 0, over25 = 0, btts = 0, best = { p: -1, h: 0, a: 0 };
    for (var x = 0; x <= MAXG; x++) {
      for (var y = 0; y <= MAXG; y++) {
        var p = ph[x] * pa[y];
        if (x > y) pH += p; else if (x === y) pD += p; else pA += p;
        if (x + y >= 3) over25 += p;
        if (x >= 1 && y >= 1) btts += p;
        if (p > best.p) best = { p: p, h: x, a: y };
      }
    }
    var s = pH + pD + pA;
    return {
      pH: pH / s, pD: pD / s, pA: pA / s,
      lamH: lh, lamA: la, over25: over25 / s, btts: btts / s,
      score: best.h + '-' + best.a, scoreP: best.p / s,
      home: state.teams[homeId], away: state.teams[awayId]
    };
  }

  /* Expected points per match for a team against a league-average opponent. */
  function strength(state, teamId) {
    var t = state.teams[teamId];
    if (!t) return 0;
    var lh = clamp(state.muH * t.hAtt, LAM_MIN, LAM_MAX);
    var la = clamp(state.muA * t.aDef, LAM_MIN, LAM_MAX);
    var pH = 0, pD = 0;
    for (var x = 0; x <= MAXG; x++) {
      var px = poisson(x, lh);
      for (var y = 0; y <= MAXG; y++) {
        var p = px * poisson(y, la);
        if (x > y) pH += p; else if (x === y) pD += p;
      }
    }
    return 3 * pH + pD;
  }

  function table(state) {
    var rows = Object.keys(state.teams).map(function (id) {
      var t = state.teams[id];
      t.xpts = strength(state, id);
      return t;
    });
    rows.sort(function (a, b) {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if ((b.gf - b.ga) !== (a.gf - a.ga)) return (b.gf - b.ga) - (a.gf - a.ga);
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.ar < b.ar ? -1 : 1;
    });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    return rows;
  }

  /* Walk-forward backtest: each match predicted from earlier matches only. */
  function backtest(league, opts) {
    opts = opts || {};
    var played = league.matches.filter(function (m) { return m.state === 'post' && m.hg != null; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var rows = [], correct = 0, brier = 0, logloss = 0, homeAcc = 0, baseAcc = 0, baseBrier = 0, sumP = 0;
    var minMatches = opts.minMatches || 3;

    for (var i = 0; i < played.length; i++) {
      var m = played[i];
      var state = buildState(league, m.date);
      var H = state.teams[m.home], A = state.teams[m.away];
      if (!H || !A || H.p < minMatches || A.p < minMatches) continue;
      var pr = predict(state, m.home, m.away, opts);
      if (!pr) continue;
      var y = m.hg > m.ag ? 0 : m.hg === m.ag ? 1 : 2;
      var probs = [pr.pH, pr.pD, pr.pA];
      var pick = probs.indexOf(Math.max(probs[0], probs[1], probs[2]));
      if (pick === y) correct++;
      if (y === 0) homeAcc++;
      brier += probs.reduce(function (s, p, k) { return s + Math.pow(p - (k === y ? 1 : 0), 2); }, 0);
      logloss += -Math.log(Math.max(probs[y], 1e-6));
      sumP += probs[y];
      rows.push({ date: m.date, home: H.ar, away: A.ar, hg: m.hg, ag: m.ag, probs: probs, pick: pick, y: y });
    }

    // League-average baseline: same Poisson engine with no team information.
    var full = buildState(league, null);
    var avgBrier = 0, avgLog = 0, avgCorrect = 0;
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var bp = baselineProbs(full.muH, full.muA);
      var by = r.y;
      avgBrier += bp.reduce(function (s, p, k) { return s + Math.pow(p - (k === by ? 1 : 0), 2); }, 0);
      avgLog += -Math.log(Math.max(bp[by], 1e-6));
      if (bp.indexOf(Math.max(bp[0], bp[1], bp[2])) === by) avgCorrect++;
    }

    var n = rows.length || 1;
    return {
      n: rows.length,
      acc: correct / n,
      brier: brier / n,
      logloss: logloss / n,
      avgP: sumP / n,
      homeAcc: homeAcc / n,
      baseAcc: avgCorrect / n,
      baseBrier: avgBrier / n,
      baseLog: avgLog / n,
      rows: rows
    };
  }

  function baselineProbs(muH, muA) {
    var pH = 0, pD = 0, pA = 0;
    for (var x = 0; x <= MAXG; x++) {
      var px = poisson(x, muH);
      for (var y = 0; y <= MAXG; y++) {
        var p = px * poisson(y, muA);
        if (x > y) pH += p; else if (x === y) pD += p; else pA += p;
      }
    }
    var s = pH + pD + pA;
    return [pH / s, pD / s, pA / s];
  }

  return {
    buildState: buildState, predict: predict, backtest: backtest,
    table: table, strength: strength, baselineProbs: baselineProbs, poisson: poisson
  };
});
