/* BENIKKOU Predictions — page logic (Arabic RTL, no framework) */
(function () {
  'use strict';

  var SOURCES = [
    'data/leagues.json',
    'https://raw.githubusercontent.com/marouane-benikkou/benikkou-predictions/main/data/leagues.json',
    'https://cdn.jsdelivr.net/gh/marouane-benikkou/benikkou-predictions@main/data/leagues.json'
  ];

  var DATA = null;
  var STATES = {};
  var BACKTEST = null;

  /* ---------- helpers ---------- */
  function pct(x) { return Math.round(x * 100) + '%'; }
  function num(x, d) { return (Math.round(x * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toFixed(d || 0); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function logo(t, size) {
    if (!t || !t.logo) return '';
    return '<img src="' + esc(t.logo) + '" alt="' + esc(t.ar) + '" loading="lazy" width="' + (size || 24) + '" height="' + (size || 24) + '">';
  }
  function formChips(s) {
    if (!s) return '<span style="color:var(--dim)">—</span>';
    return '<span class="form">' + s.split('').reverse().map(function (c) {
      var ar = c === 'W' ? 'ف' : c === 'D' ? 'ت' : 'خ';
      return '<i class="' + c + '">' + ar + '</i>';
    }).join('') + '</span>';
  }
  var DF = new Intl.DateTimeFormat('ar-MA-u-nu-latn', {
    timeZone: 'Africa/Casablanca', weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false
  });
  var DF_SHORT = new Intl.DateTimeFormat('ar-MA-u-nu-latn', {
    timeZone: 'Africa/Casablanca', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  });
  function when(iso, short) {
    try { return (short ? DF_SHORT : DF).format(new Date(iso)); } catch (e) { return iso; }
  }
  function leagueBySlug(slug) {
    for (var i = 0; i < DATA.leagues.length; i++) if (DATA.leagues[i].slug === slug) return DATA.leagues[i];
    return DATA.leagues[0];
  }
  function stateOf(league) {
    if (!STATES[league.slug]) {
      var st = Model.buildState(league, null);
      STATES[league.slug] = { st: st, table: Model.table(st) };
    }
    return STATES[league.slug];
  }
  function teamOf(league, id) {
    for (var i = 0; i < league.teams.length; i++) if (league.teams[i].id === id) return league.teams[i];
    return { id: id, ar: id, name: id };
  }
  function upcoming(league, limit) {
    var now = new Date().toISOString();
    return league.matches.filter(function (m) { return m.state !== 'post' && m.date >= now; })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, limit || 100);
  }
  function matchById(id) {
    for (var i = 0; i < DATA.leagues.length; i++) {
      var L = DATA.leagues[i];
      for (var j = 0; j < L.matches.length; j++) if (L.matches[j].id === id) return { league: L, match: L.matches[j] };
    }
    return null;
  }
  function totalPlayed() {
    return DATA.leagues.reduce(function (s, L) {
      return s + L.matches.filter(function (m) { return m.state === 'post'; }).length;
    }, 0);
  }
  function probBar(pH, pD, pA, labels) {
    var h = Math.max(4, Math.round(pH * 100)), d = Math.max(4, Math.round(pD * 100)), a = Math.max(4, Math.round(pA * 100));
    return '<div class="probbar">' +
      '<div class="h" style="flex:' + pH + '"><b>' + h + '%</b><span class="lbl">' + labels[0] + '</span></div>' +
      '<div class="d" style="flex:' + pD + '"><b>' + d + '%</b><span class="lbl">تعادل</span></div>' +
      '<div class="a" style="flex:' + pA + '"><b>' + a + '%</b><span class="lbl">' + labels[1] + '</span></div>' +
      '</div>';
  }

  /* ---------- views ---------- */
  function viewHome() {
    var cards = DATA.leagues.map(function (L) {
      var s = stateOf(L);
      var top = s.table.slice(0, 3);
      var nx = upcoming(L, 1)[0];
      var nxHtml = '';
      if (nx) {
        nxHtml = logo(teamOf(L, nx.home), 18) + '<span>' + esc(teamOf(L, nx.home).ar) + ' × ' + esc(teamOf(L, nx.away).ar) + '</span>' +
          logo(teamOf(L, nx.away), 18) + '<span style="color:var(--dim);margin-inline-start:auto">' + when(nx.date, true) + '</span>';
      }
      return '<article class="lg-card" data-go="#/league/' + L.slug + '">' +
        '<div class="lg-top"><div><div class="lg-name">' + esc(L.name_ar) + '</div>' +
        '<div class="lg-country">' + esc(L.country_ar) + ' · ' + L.teams.length + ' فريقًا</div></div>' +
        '<span class="go">التوقعات ←</span></div>' +
        '<div class="lg-leader">' + logo(top[0], 26) + '<span><b>' + esc(top[0].ar) + '</b> <span style="color:var(--dim)">· الصدارة بـ' + top[0].pts + ' نقطة</span></span></div>' +
        '<div class="lg-next">' + nxHtml + '</div>' +
        '</article>';
    }).join('');

    return '<section class="hero">' +
      '<div class="kicker">الموسم 2026-27 · الدوريات الخمسة الكبرى</div>' +
      '<h1>توقعات مبنية على <span class="hl">أرقام الفريقين</span>، لا على الحدس</h1>' +
      '<p class="lead">لكل مباراة: قوة الهجوم والدفاع عند كل فريق، محسوبة من نتائجه هذا الموسم — أهدافه سجلًا واستقبالًا داخل أرضه وخارجها — مع وزن للفورمة الأخيرة. النتيجة تُعرض نسبًا احتمالية، لا وعدًا.</p>' +
      '<div class="chips">' +
      '<div class="chip"><b>' + totalPlayed() + '</b><span>مباراة في الموديل</span></div>' +
      '<div class="chip"><b>' + DATA.leagues.reduce(function (s, L) { return s + L.teams.length; }, 0) + '</b><span>فريقًا</span></div>' +
      '<div class="chip"><b>5</b><span>دوريات كبرى</span></div>' +
      '<div class="chip"><b>' + when(DATA.generated_at, true) + '</b><span>آخر تحديث للأرقام</span></div>' +
      '</div>' +
      '<div class="honest"><div class="ico">!</div><p>أفضل الموديلات في العالم لا تتجاوز <b>50–55%</b> في تحديد الفائز، لأن كرة القدم فيها حظ وإصابات وتحكيم. هذا الموديل ينشر أرقامه الحقيقية على كل مباراة لعبت، بما فيها أخطاؤه. <a href="#/method">شاهد الأرقام والمنهج ←</a></p></div>' +
      '</section>' +
      '<section class="section"><div class="sec-head"><h2>الدوريات</h2><span class="sub">اضغط على أي دوري لترى جدول القوة والمباريات القادمة</span></div>' +
      '<div class="grid-leagues">' + cards + '</div></section>';
  }

  function viewLeague(slug) {
    var L = leagueBySlug(slug);
    var s = stateOf(L);
    var rows = s.table.map(function (t) {
      var gd = t.gf - t.ga;
      var rankCls = t.rank <= 4 ? 'top' : '';
      var w = Math.max(3, Math.round(t.xpts / 3 * 100));
      return '<tr data-go="#/team/' + L.slug + '/' + t.id + '" style="cursor:pointer">' +
        '<td><span class="rank ' + rankCls + '">' + t.rank + '</span></td>' +
        '<td><div class="team">' + logo(t, 22) + '<b>' + esc(t.ar) + '</b></div></td>' +
        '<td class="hide-sm">' + t.p + '</td>' +
        '<td class="hide-sm">' + t.w + '</td>' +
        '<td class="hide-sm">' + t.d + '</td>' +
        '<td class="hide-sm">' + t.l + '</td>' +
        '<td class="hide-sm">' + t.gf + '</td>' +
        '<td class="hide-sm">' + t.ga + '</td>' +
        '<td><span dir="ltr">' + (gd > 0 ? '+' : '') + gd + '</span></td>' +
        '<td><b>' + t.pts + '</b></td>' +
        '<td>' + formChips(t.formStr) + '</td>' +
        '<td><div class="bar" title="نقاط متوقعة لكل مباراة: ' + num(t.xpts, 2) + '"><i style="width:' + w + '%"></i></div></td>' +
        '</tr>';
    }).join('');

    var fxs = upcoming(L, 16).map(function (m) { return fxRow(L, m); }).join('');

    var bestAtt = s.table.slice().sort(function (a, b) { return b.gfPerGame - a.gfPerGame; })[0];
    var bestDef = s.table.slice().sort(function (a, b) { return a.gaPerGame - b.gaPerGame; })[0];
    var bestForm = s.table.slice().sort(function (a, b) { return b.formPpg - a.formPpg; })[0];
    var highlights = '<div class="stats-row">' +
      '<div class="stat"><b>' + num(bestAtt.gfPerGame, 2) + '</b><span>أقوى هجوم</span><small>' + esc(bestAtt.ar) + ' · هدفًا في المباراة</small></div>' +
      '<div class="stat"><b>' + num(bestDef.gaPerGame, 2) + '</b><span>أقوى دفاع</span><small>' + esc(bestDef.ar) + ' · هدفًا يستقبل في المباراة</small></div>' +
      '<div class="stat"><b>' + num(bestForm.formPpg, 2) + '</b><span>أفضل فورمة</span><small>' + esc(bestForm.ar) + ' · نقاط في آخر 5 مباريات</small></div>' +
      '<div class="stat"><b>' + num(s.table.reduce(function (a, t) { return a + t.xpts; }, 0) / s.table.length, 2) + '</b><span>متوسط نقاط الفريق المتوقعة</span><small>من الموديل، لكل مباراة</small></div>' +
      '</div>';

    return tabs(slug) +
      '<section class="section">' +
      '<div class="sec-head"><div><h2>' + esc(L.name_ar) + '</h2><span class="sub">' + esc(L.country_ar) + ' · ' + L.matches.filter(function (m) { return m.state === 'post'; }).length + ' مباراة لعبت هذا الموسم</span></div>' +
      '<span class="sub">عمود «القوة» = نقاط متوقعة لكل مباراة من الموديل</span></div>' +
      highlights +
      '<div class="card"><div class="card-h"><h2>قوة الفرق هذا الموسم</h2><span class="meta">آخر تحديث: ' + when(DATA.generated_at, true) + '</span></div>' +
      '<div class="card-b" style="overflow-x:auto"><table class="tbl"><thead><tr>' +
      '<th>#</th><th style="text-align:start">الفريق</th><th class="hide-sm">لعب</th><th class="hide-sm">ف</th><th class="hide-sm">ت</th><th class="hide-sm">خ</th>' +
      '<th class="hide-sm">له</th><th class="hide-sm">عليه</th><th>+/-</th><th>نقاط</th><th>آخر 5</th><th>القوة</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="tblnote">ف/ت/خ = فوز وتعادل وخسارة · له/عليه = أهداف سجلها واستقبلها · +/- = فارق الأهداف · «القوة» = نقاط متوقعة لكل مباراة من الموديل (أعلى = أقوى)</div>' +
      '</div></div>' +
      '</section>' +
      '<section class="section"><div class="sec-head"><h2>المباريات القادمة</h2><span class="sub">اضغط على المباراة لترى التوقع الكامل</span></div>' +
      '<div class="card"><div class="card-b" style="padding:0">' + (fxs || '<div class="note">لا مباريات مجدولة في المدى المتاح.</div>') + '</div></div></section>';
  }

  function fxRow(L, m) {
    var st = stateOf(L).st;
    var pr = Model.predict(st, m.home, m.away);
    var H = teamOf(L, m.home), A = teamOf(L, m.away);
    var bar = pr ? '<div class="fx-prob"><i class="p-home" style="width:' + (pr.pH * 100) + '%"></i><i class="p-draw" style="width:' + (pr.pD * 100) + '%"></i><i class="p-away" style="width:' + (pr.pA * 100) + '%"></i></div>' : '';
    return '<div class="fx" data-go="#/match/' + m.id + '">' +
      '<div class="fx-main">' + logo(H, 24) + '<span>' + esc(H.ar) + '</span><span class="vs">ضد</span><span>' + esc(A.ar) + '</span>' + logo(A, 24) + '</div>' +
      '<div class="fx-time"><span>' + when(m.date, true) + '</span>' + (pr ? '<span class="fx-p"><i class="p-home"></i>' + pct(pr.pH) + ' <i class="p-draw"></i>' + pct(pr.pD) + ' <i class="p-away"></i>' + pct(pr.pA) + '</span>' : '') + '</div>' +
      bar + '</div>';
  }

  function viewMatch(id) {
    var found = matchById(id);
    if (!found) return '<div class="err">لم أجد هذه المباراة.</div>';
    var L = found.league, m = found.match;
    var st = stateOf(L).st;
    var pr = Model.predict(st, m.home, m.away);
    var H = pr.home, A = pr.away;
    var Ht = teamOf(L, m.home), At = teamOf(L, m.away);

    function cmpRow(label, hv, av, betterHigh, sub) {
      var clsH = '', clsA = '';
      if (betterHigh !== null && hv !== av) {
        if (betterHigh ? hv > av : hv < av) clsH = ' better'; else clsA = ' better';
      }
      return '<tr><td class="val' + clsH + '">' + hv + '</td><td class="lab">' + label + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</td><td class="val' + clsA + '">' + av + '</td></tr>';
    }

    var cmp = '<table class="cmp"><thead><tr>' +
      '<th>' + esc(Ht.ar) + '</th><th></th><th>' + esc(At.ar) + '</th></tr></thead><tbody>' +
      cmpRow('الترتيب', H.rank, A.rank, false) +
      cmpRow('النقاط', H.pts, A.pts, true) +
      cmpRow('الأهداف المسجلة / مباراة', num(H.gfPerGame, 2), num(A.gfPerGame, 2), true) +
      cmpRow('الأهداف المستقبلة / مباراة', num(H.gaPerGame, 2), num(A.gaPerGame, 2), false) +
      cmpRow('التسجيل في أرضه', num(H.hgfPerGame, 2), num(A.agfPerGame, 2), true, 'المضيف في ملعبه · الضيف خارجه') +
      cmpRow('الاستقبال في أرضه', num(H.hgaPerGame, 2), num(A.agaPerGame, 2), false, 'المضيف في ملعبه · الضيف خارجه') +
      cmpRow('آخر 5 مباريات', formChips(H.formStr), formChips(A.formStr), null) +
      cmpRow('نقاط آخر 5 / مباراة', num(H.formPpg, 2), num(A.formPpg, 2), true) +
      cmpRow('قوة الهجوم', '×' + num(H.hAtt, 2), '×' + num(A.aAtt, 2), true, 'مقابل متوسط الدوري') +
      cmpRow('قوة الدفاع', '×' + num(H.hDef, 2), '×' + num(A.aDef, 2), false, 'أقل = أقوى') +
      '</tbody></table>';

    return '<a class="back" href="#/league/' + L.slug + '">→ ' + esc(L.name_ar) + '</a>' +
      '<div class="card"><div class="match-head">' +
      '<div class="mh-team">' + logo(Ht, 64) + '<b>' + esc(Ht.ar) + '</b><span>صاحب الأرض · الترتيب ' + H.rank + '</span></div>' +
      '<div class="mh-mid"><span>' + when(m.date) + '</span><span class="x">VS</span><span>' + esc(m.venue || '') + '</span></div>' +
      '<div class="mh-team">' + logo(At, 64) + '<b>' + esc(At.ar) + '</b><span>الضيف · الترتيب ' + A.rank + '</span></div>' +
      '</div>' +
      '<div style="padding:0 14px">' + probBar(pr.pH, pr.pD, pr.pA, ['فوز ' + Ht.ar, 'فوز ' + At.ar]) +
      '<div class="legend"><span>فوز ' + esc(Ht.ar) + ' ' + pct(pr.pH) + '</span><span>تعادل ' + pct(pr.pD) + '</span><span>فوز ' + esc(At.ar) + ' ' + pct(pr.pA) + '</span></div>' +
      '</div>' +
      '<div class="markets">' +
      '<div class="mk"><span>الأهداف المتوقعة</span><b style="display:flex;justify-content:space-between;gap:10px"><span>' + num(pr.lamH, 2) + '<small style="color:var(--dim);font-weight:400;font-size:11px"> للمضيف</small></span><span>' + num(pr.lamA, 2) + '<small style="color:var(--dim);font-weight:400;font-size:11px"> للضيف</small></span></b></div>' +
      '<div class="mk"><span>أكثر من 2.5 هدف</span><b>' + pct(pr.over25) + '</b></div>' +
      '<div class="mk"><span>كلا الفريقين يسجل</span><b>' + pct(pr.btts) + '</b></div>' +
      '<div class="mk"><span>النتيجة الأكثر احتمالًا</span><b><span dir="ltr">' + pr.score + '</span> <span style="font-size:12px;color:var(--dim)">(' + pct(pr.scoreP) + ')</span></b></div>' +
      '</div></div>' +
      '<section class="section"><div class="sec-head"><h2>أرقام الفريقين</h2><span class="sub">كل الأرقام من مباريات هذا الموسم فقط</span></div>' +
      '<div class="card"><div class="card-b" style="padding:0 8px 6px;overflow-x:auto">' + cmp + '</div></div></section>' +
      '<div class="note">النسب من موديل بواسون على معدلات التسجيل والاستقبال لكل فريق. ليست نصيحة مالية ولا ضمانًا، ولا توجد هنا أسعار رهان.</div>';
  }

  function viewMethod() {
    if (!BACKTEST) {
      var all = { n: 0, correct: 0, brier: 0, logloss: 0, baseCorrect: 0, baseBrier: 0, baseLog: 0, avgP: 0, rows: [] };
      BACKTEST = DATA.leagues.map(function (L) {
        var bt = Model.backtest(L, {});
        all.n += bt.n; all.correct += Math.round(bt.acc * bt.n); all.brier += bt.brier * bt.n;
        all.logloss += bt.logloss * bt.n; all.baseCorrect += Math.round(bt.baseAcc * bt.n);
        all.baseBrier += bt.baseBrier * bt.n; all.baseLog += bt.baseLog * bt.n; all.avgP += bt.avgP * bt.n;
        return { league: L, bt: bt };
      });
      all.acc = all.n ? all.correct / all.n : 0;
      all.baseAcc = all.n ? all.baseCorrect / all.n : 0;
      all.brier = all.n ? all.brier / all.n : 0;
      all.baseBrier = all.n ? all.baseBrier / all.n : 0;
      all.logloss = all.n ? all.logloss / all.n : 0;
      all.baseLog = all.n ? all.baseLog / all.n : 0;
      all.avgP = all.n ? all.avgP / all.n : 0;
      BACKTEST.all = all;
    }
    var A = BACKTEST.all;
    var rows = BACKTEST.map(function (x) {
      return '<tr><td style="text-align:start">' + esc(x.league.name_ar) + '</td>' +
        '<td>' + x.bt.n + '</td>' +
        '<td><b>' + pct(x.bt.acc) + '</b></td>' +
        '<td>' + pct(x.bt.baseAcc) + '</td>' +
        '<td>' + num(x.bt.brier, 3) + '</td>' +
        '<td class="hide-sm">' + num(x.bt.baseBrier, 3) + '</td>' +
        '<td class="hide-sm">' + num(x.bt.logloss, 3) + '</td></tr>';
    }).join('');

    return '<section class="hero"><div class="kicker">المنهج والأرقام</div>' +
      '<h1>كل توقع هنا قابل للفحص</h1>' +
      '<p class="lead">الموديل يُختبر بطريقة «المشي للأمام»: كل مباراة في هذا الموسم يُتوقَّع لها باستخدام المباريات التي سبقتها فقط، لا الموسم كاملًا. النتيجة: أرقام حقيقية، لا أرقام مختارة.</p></section>' +
      '<div class="stats-row">' +
      '<div class="stat"><b>' + A.n + '</b><span>مباراة مختبَرة</span><small>من الدوريات الخمسة هذا الموسم</small></div>' +
      '<div class="stat"><b>' + pct(A.acc) + '</b><span>دقة تحديد الفائز</span><small>أعلى احتمال من الثلاثة</small></div>' +
      '<div class="stat"><b>' + pct(A.baseAcc) + '</b><span>خط الأساس: فوز المضيف دائمًا</span><small>ما يجب تجاوزه ليكون للموديل معنى</small></div>' +
      '<div class="stat"><b>' + num(A.brier, 3) + '</b><span>معدل برير</span><small>أقل = أفضل · الأساس ' + num(A.baseBrier, 3) + '</small></div>' +
      '<div class="stat"><b>' + pct(A.avgP) + '</b><span>متوسط الاحتمال المعطى للنتيجة الصحيحة</span><small>مقياس للثقة في المحل</small></div>' +
      '</div>' +
      '<section class="section"><div class="sec-head"><h2>النتائج حسب الدوري</h2><span class="sub">«الأساس» = موديل بلا معلومات عن الفرق، فقط معدلات الدوري</span></div>' +
      '<div class="card"><div class="card-b" style="overflow-x:auto"><table class="tbl"><thead><tr>' +
      '<th style="text-align:start">الدوري</th><th>مباريات</th><th>دقة الموديل</th><th>دقة الأساس</th><th>برير</th><th class="hide-sm">برير الأساس</th><th class="hide-sm">لوغ-لوس</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></div></section>' +
      '<section class="section prose">' +
      '<h2>كيف يُحسب التوقع</h2>' +
      '<ol style="padding-inline-start:20px;color:#c6d5d0">' +
      '<li><b>إحصاء كل فريق من مبارياته:</b> أهداف سجلها واستقبلها في ملعبه وخارجه، عدد المباريات في كل حالة، النقاط، وسجل آخر خمس مباريات.</li>' +
      '<li><b>تحويلها إلى قوة نسبية:</b> قوة الهجوم في الملعب = (أهدافه ÷ ما يُتوقع له) مصحّحة نحو متوسط الدوري بوزن 6 مباريات، حتى لا يطير فريق من مباراتين. نفس الشيء للدفاع، وللعب خارج الأرض.</li>' +
      '<li><b>توقع أهداف المباراة:</b> أهداف المضيف المتوقعة = متوسط أهداف المضيفين في الدوري × هجوم المضيف × دفاع الضيف. والعكس للضيف، مع تعديل خفيف للفورمة (12% كحد أقصى).</li>' +
      '<li><b>توزيع بواسون:</b> من هذين الرقمين يُبنى جدول احتمالات لكل نتيجة من 0-0 إلى 9-9، ومنه نسب الفوز والتعادل والخسارة، وأكثر من 2.5 هدف، وكلا الفريقين يسجل، والنتيجة الأكثر احتمالًا.</li>' +
      '<li><b>الاختبار:</b> نفس الحساب يُعاد لكل مباراة من الموسم بمعرفة ما قبلها فقط، ثم تُقارن النتيجة بالمحل.</li>' +
      '</ol>' +
      '<h2>حدود يجب أن تعرفها</h2>' +
      '<ul>' +
      '<li>الأرقام من موسم واحد (حوالي 600 مباراة مختبَرة). موسم واحد لا يكفي للحكم على موديل، والموسم القادم هو الاختبار الحقيقي.</li>' +
      '<li>الموديل يعتمد على الأهداف فقط: لا يستعمل xG ولا الاستحواذ ولا التسديدات، ولا يعرف الإصابات ولا التشكيلات ولا الحكام ولا الأرضية.</li>' +
      '<li>التعادل أقل تمثيلًا في «التوقع الأول»، لأن الموديل يختار أعلى احتمال، والتعادل نادرًا ما يكون الأعلى حتى لو كان احتمالُه 28%.</li>' +
      '<li>اختيار طريقة الضبط (وزن التصحيح والفورمة) تم على بيانات هذا الموسم نفسه، وهذا نوع من التسريب. الرقم الأمين هو ما سيحققه الموسم القادم.</li>' +
      '<li>كرة القدم عالية التقلب: أفضل الموديلات العالمية عند 50–55% في 1X2. أي رقم أعلى بكثير من ذلك على عيّنة صغيرة غالبًا حظ.</li>' +
      '<li>هذه الصفحة ليست نصيحة مالية ولا دعوة للمراهنة، ولا تعرض أسعار رهان ولا روابط مراهنات.</li>' +
      '</ul>' +
      '<h2>المصدر والتحديث</h2>' +
      '<p>النتائج والمباريات القادمة تُسحب من ESPN (الموسم 2026-27)، ويُعاد بناء الأرقام يوميًا. آخر تحديث: <b>' + when(DATA.generated_at, true) + '</b>. الكود كامل ومفتوح في المستودع، ويمكن لأي أحد تشغيل نفس الحساب على نفس البيانات.</p>' +
      '</section>';
  }

  function viewTeam(slug, id) {
    var L = leagueBySlug(slug);
    var s = stateOf(L);
    var t = null;
    for (var i = 0; i < s.table.length; i++) if (s.table[i].id === id) t = s.table[i];
    if (!t) return '<div class="err">لم أجد هذا الفريق.</div>';
    var next = L.matches.filter(function (m) { return m.state !== 'post' && (m.home === id || m.away === id); })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 5);
    var last = L.matches.filter(function (m) { return m.state === 'post' && (m.home === id || m.away === id); })
      .sort(function (a, b) { return a.date > b.date ? -1 : 1; }).slice(0, 6);

    function resRow(m) {
      var isHome = m.home === id;
      var opp = teamOf(L, isHome ? m.away : m.home);
      var gf = isHome ? m.hg : m.ag, ga = isHome ? m.ag : m.hg;
      var cls = gf > ga ? 'W' : gf === ga ? 'D' : 'L';
      var label = gf > ga ? 'فوز' : gf === ga ? 'تعادل' : 'خسارة';
      return '<tr><td style="text-align:start">' + when(m.date, true) + '</td>' +
        '<td><div class="team" style="justify-content:flex-end">' + logo(opp, 20) + '<b>' + esc(opp.ar) + '</b></div></td>' +
        '<td>' + (isHome ? 'أرضه' : 'خارج') + '</td>' +
        '<td><b>' + gf + ' - ' + ga + '</b></td>' +
        '<td><i class="' + cls + '" style="font-style:normal;font-size:11px;padding:2px 7px;border-radius:6px;background:' +
        (cls === 'W' ? 'rgba(56,224,138,.16);color:var(--accent)' : cls === 'D' ? 'rgba(127,143,138,.18);color:#a9b8b3' : 'rgba(255,107,107,.14);color:#ff8f8f') + '">' + label + '</i></td></tr>';
    }

    return '<a class="back" href="#/league/' + L.slug + '">→ ' + esc(L.name_ar) + '</a>' +
      '<div class="card"><div class="match-head" style="grid-template-columns:1fr">' +
      '<div class="mh-team">' + logo(t, 72) + '<b style="font-size:1.4rem">' + esc(t.ar) + '</b>' +
      '<span>' + t.rank + ' في الترتيب · ' + t.pts + ' نقطة · ' + (t.gf - t.ga > 0 ? '+' : '') + (t.gf - t.ga) + '</span></div></div>' +
      '<div class="markets" style="padding:0 14px 16px">' +
      '<div class="mk"><span>قوة الهجوم (مقابل متوسط الدوري)</span><b>×' + num(t.hAtt, 2) + '</b></div>' +
      '<div class="mk"><span>قوة الدفاع (أقل = أقوى)</span><b>×' + num(t.hDef, 2) + '</b></div>' +
      '<div class="mk"><span>نقاط متوقعة/مباراة</span><b>' + num(t.xpts, 2) + '</b></div>' +
      '<div class="mk"><span>آخر 5</span><b>' + formChips(t.formStr) + '</b></div>' +
      '</div></div>' +
      '<section class="section"><div class="sec-head"><h2>آخر النتائج</h2></div><div class="card"><div class="card-b" style="overflow-x:auto"><table class="tbl"><thead><tr><th style="text-align:start">التاريخ</th><th>الخصم</th><th>الملعب</th><th>النتيجة</th><th>الحصيلة</th></tr></thead><tbody>' +
      (last.map(resRow).join('') || '<tr><td colspan="5" class="note">لا نتائج بعد.</td></tr>') + '</tbody></table></div></div></section>' +
      '<section class="section"><div class="sec-head"><h2>المباريات القادمة</h2></div><div class="card"><div class="card-b" style="padding:0">' +
      (next.map(function (m) { return fxRow(L, m); }).join('') || '<div class="note">لا مباريات قادمة في المدى المتاح.</div>') + '</div></div></section>';
  }

  function tabs(active) {
    return '<div class="tabs">' + DATA.leagues.map(function (L) {
      return '<button class="tab ' + (L.slug === active ? 'on' : '') + '" data-go="#/league/' + L.slug + '">' + esc(L.name_ar) + '</button>';
    }).join('') + '</div>';
  }

  /* ---------- router ---------- */
  function render() {
    var app = document.getElementById('app');
    if (!DATA) return;
    var h = (location.hash || '#/').replace(/^#/, '');
    var parts = h.split('/').filter(Boolean);
    var html;
    if (parts[0] === 'league' && parts[1]) html = viewLeague(parts[1]);
    else if (parts[0] === 'match' && parts[1]) html = viewMatch(parts[1]);
    else if (parts[0] === 'team' && parts[1] && parts[2]) html = viewTeam(parts[1], parts[2]);
    else if (parts[0] === 'method') html = viewMethod();
    else html = viewHome();
    app.innerHTML = html;
    document.querySelectorAll('nav.top-nav a').forEach(function (a) {
      a.classList.toggle('on', (a.getAttribute('data-nav') === 'method') === (parts[0] === 'method'));
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-go]');
    if (!el) return;
    location.hash = el.getAttribute('data-go');
  });
  window.addEventListener('hashchange', render);

  /* ---------- data ---------- */
  function setData(d, note) {
    DATA = d;
    STATES = {}; BACKTEST = null;
    var src = document.getElementById('src');
    if (src) src.textContent = 'المصدر: ' + (d.source || 'ESPN') + ' · الموسم ' + (d.season || '2026-27') + (note ? ' · ' + note : '');
    render();
  }

  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  }

  getJSON(SOURCES[0]).then(function (local) {
    setData(local);
    // then look for a fresher snapshot (daily refresh commits it to the repo)
    var i = 1;
    (function tryNext() {
      if (i >= SOURCES.length) return;
      var url = SOURCES[i++];
      getJSON(url).then(function (remote) {
        if (remote && remote.generated_at && local.generated_at && remote.generated_at > local.generated_at) setData(remote, 'نسخة محدّثة');
        else if (remote && remote.generated_at && !local.generated_at) setData(remote, 'نسخة محدّثة');
      }).catch(function () {}).then(tryNext);
    })();
  }).catch(function () {
    document.getElementById('app').innerHTML = '<div class="err">تعذّر تحميل بيانات المباريات. أعد تحميل الصفحة بعد قليل.</div>';
  });
})();
