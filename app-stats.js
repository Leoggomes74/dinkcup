// Player score card: performance over every tournament a player played in this club.
// Built only from public data (teams, results, player names), so the same card is
// shown to organizers (Club players -> a player -> Score card) and to the player
// through its share link (?player=<id>). No contact details are used.

function psPlayer(pid) {
  return ((S.db && S.db.players) || []).filter(function (p) { return p.id === pid; })[0] || null;
}
function psNorm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function psPct(w, n) { return n ? Math.round(w * 100 / n) : 0; }

// Every finished match the player played, plus one entry per division entered.
function psCollect(pid) {
  var p = psPlayer(pid); if (!p) return null;
  var key = psNorm(p.name), entries = [], matches = [];
  (S.db.tournaments || []).forEach(function (t) {
    evsOf(t).forEach(function (e) {
      var team = (e.teams || []).filter(function (x) {
        var i = (x.pids || []).indexOf(pid);
        return i >= 0 || (!(x.pids || []).length && (x.players || []).some(function (n) { return psNorm(n) === key; }));
      })[0];
      if (!team) return;
      var mixer = e.format === "mixer";
      var idx = (team.pids || []).indexOf(pid), me = idx >= 0 ? team.players[idx] : (team.players || []).filter(function (n) { return psNorm(n) === key; })[0];
      var byName = {}; (e.teams || []).forEach(function (x) { byName[x.name] = x; });
      var v = TModel.build(e);
      var ent = { t: t, e: e, team: team, me: me, mixer: mixer, w: 0, l: 0, place: 0, open: true, div: typeName(e.eventTypeId) };
      v.done.forEach(function (m) {
        var side = mixer ? ((m.pa || []).indexOf(me) >= 0 ? "A" : (m.pb || []).indexOf(me) >= 0 ? "B" : "")
          : (m.teamA === team.name ? "A" : m.teamB === team.name ? "B" : "");
        if (!side) return;
        var A = side === "A", won = m.winner === (A ? m.teamA : m.teamB);
        var partner = mixer ? ((A ? m.pa : m.pb) || []).filter(function (x) { return x !== me; })[0] || ""
          : (team.players || []).filter(function (x) { return x !== me; })[0] || "";
        var oppTeam = mixer ? null : byName[A ? m.teamB : m.teamA];
        var opps = mixer ? ((A ? m.pb : m.pa) || []).slice() : (oppTeam ? (oppTeam.players || []).slice() : [A ? m.teamB : m.teamA]);
        var gw = 0, gl = 0, close = 0, closeW = 0;
        (m.games || []).forEach(function (g) {
          var mine = A ? g.a : g.b, theirs = A ? g.b : g.a;
          if (mine > theirs) gw++; else if (theirs > mine) gl++;
          if (Math.abs(mine - theirs) <= 2) { close++; if (mine > theirs) closeW++; }
        });
        if (won) ent.w++; else ent.l++;
        matches.push({ t: t, ent: ent, no: m.no || 0, won: won, pf: A ? m.ptsA : m.ptsB, pa: A ? m.ptsB : m.ptsA,
          gw: gw, gl: gl, close: close, closeW: closeW, partner: partner, opps: opps,
          oppLabel: mixer ? opps.join(" & ") : (A ? m.teamB : m.teamA), playoff: m.stage !== "pool" && m.stage !== "mix",
          stage: m.stage_label || "" });
      });
      var pl = icPlaces(e, v).filter(function (x) { return mixer ? x.name === me : x.name === team.name; })[0];
      ent.place = pl ? pl.place : 0;
      ent.open = !v.all.length || v.done.length < v.all.length;
      if (ent.w + ent.l || !ent.open) entries.push(ent);
    });
  });
  var when = function (t) { return (t.date || "") + "|" + (t.createdAt || 0); };
  entries.sort(function (a, b) { return when(a.t) < when(b.t) ? -1 : when(a.t) > when(b.t) ? 1 : 0; });
  matches.sort(function (a, b) { return when(a.t) < when(b.t) ? -1 : when(a.t) > when(b.t) ? 1 : a.no - b.no; });
  return { p: p, entries: entries, matches: matches };
}

// Totals, records by situation, partners, opponents and streaks.
function psStats(pid) {
  var c = psCollect(pid); if (!c) return null;
  var M = c.matches, s = { p: c.p, entries: c.entries, matches: M };
  var sum = function (f) { return M.reduce(function (a, m) { return a + f(m); }, 0); };
  s.w = M.filter(function (m) { return m.won; }).length; s.l = M.length - s.w; s.n = M.length;
  s.gw = sum(function (m) { return m.gw; }); s.gl = sum(function (m) { return m.gl; });
  s.pf = sum(function (m) { return m.pf; }); s.pa = sum(function (m) { return m.pa; });
  s.games = s.gw + s.gl;
  s.close = sum(function (m) { return m.close; }); s.closeW = sum(function (m) { return m.closeW; });
  var po = M.filter(function (m) { return m.playoff; }), gp = M.filter(function (m) { return !m.playoff; });
  s.po = { n: po.length, w: po.filter(function (m) { return m.won; }).length };
  s.gp = { n: gp.length, w: gp.filter(function (m) { return m.won; }).length };
  var tours = {}; c.entries.forEach(function (e) { tours[e.t.id] = e.t; });
  s.tours = Object.keys(tours).length;
  s.first = c.entries.length ? c.entries[0].t.date || "" : "";
  s.medals = [0, 0, 0, 0]; s.titles = [];
  c.entries.forEach(function (e) { if (e.place >= 1 && e.place <= 4) { s.medals[e.place - 1]++; if (e.place === 1) s.titles.push(e); } });
  // streaks
  var run = 0, best = 0; M.forEach(function (m) { run = m.won ? run + 1 : 0; if (run > best) best = run; });
  s.bestRun = best;
  var cur = 0, curWon = M.length ? M[M.length - 1].won : false;
  for (var i = M.length - 1; i >= 0 && M[i].won === curWon; i--) cur++;
  s.streak = { n: cur, won: curWon };
  s.form = M.slice(-10);
  // partners (doubles) and opponents (each opponent player counted)
  var part = {}, opp = {};
  M.forEach(function (m) {
    if (m.partner) { var q = part[m.partner] || (part[m.partner] = { name: m.partner, n: 0, w: 0 }); q.n++; if (m.won) q.w++; }
    m.opps.forEach(function (o) { var r = opp[o] || (opp[o] = { name: o, n: 0, w: 0 }); r.n++; if (m.won) r.w++; });
  });
  var pl = Object.keys(part).map(function (k) { return part[k]; }), ol = Object.keys(opp).map(function (k) { return opp[k]; });
  s.partnerMost = pl.slice().sort(function (a, b) { return b.n - a.n || b.w - a.w; })[0] || null;
  s.partnerBest = pl.filter(function (x) { return x.n >= 2; }).sort(function (a, b) { return b.w / b.n - a.w / a.n || b.n - a.n; })[0] || null;
  s.oppBeat = ol.filter(function (x) { return x.w > 0; }).sort(function (a, b) { return b.w - a.w || (a.n - a.w) - (b.n - b.w); })[0] || null;
  s.oppTough = ol.filter(function (x) { return x.n - x.w > 0; }).sort(function (a, b) { return (b.n - b.w) - (a.n - a.w) || a.w - b.w; })[0] || null;
  s.partners = pl.length;
  return s;
}

// Plain-language highlights, only where the numbers say something.
function psInsights(s) {
  var out = [];
  if (s.titles.length) out.push("\uD83C\uDFC6 " + s.titles.length + (s.titles.length === 1 ? " title" : " titles") + ": " + s.titles.map(function (e) { return e.t.name + " (" + e.div + ")"; }).join(", ") + ".");
  if (s.po.n >= 2 && s.gp.n >= 2) {
    var a = psPct(s.po.w, s.po.n), b = psPct(s.gp.w, s.gp.n);
    if (a - b >= 10) out.push("Steps up in the playoffs: " + a + "% wins in playoff games against " + b + "% in group play.");
    else if (b - a >= 10) out.push("Group play is the strength: " + b + "% wins there, " + a + "% in the playoffs \u2014 room to grow when it counts.");
  }
  if (s.close >= 3) {
    var cp = psPct(s.closeW, s.close);
    out.push(cp >= 60 ? "Clutch: won " + s.closeW + " of " + s.close + " close games (decided by 2 points or less)." :
      cp <= 40 ? "Close games are slipping away: " + s.closeW + " of " + s.close + " won by 2 points or less." :
      "Even in tight games: " + s.closeW + " of " + s.close + " close games won.");
  }
  if (s.games) out.push("Scores " + (s.pf / s.games).toFixed(1) + " points a game and allows " + (s.pa / s.games).toFixed(1) + ".");
  if (s.bestRun >= 3) out.push("Best run: " + s.bestRun + " wins in a row.");
  if (s.streak.n >= 2) out.push("Current streak: " + s.streak.n + (s.streak.won ? " wins" : " losses") + " in a row.");
  if (s.partnerBest && s.partnerBest.w > 0) out.push("Best partnership: with " + s.partnerBest.name + " \u2014 " + s.partnerBest.w + "\u2013" + (s.partnerBest.n - s.partnerBest.w) + ".");
  return out.slice(0, 5);
}

function psPlaceLabel(n) { return ["", "1st", "2nd", "3rd", "4th"][n] || ""; }
function psBar(label, w, n) {
  var pct = psPct(w, n);
  return '<div class="psbar" title="' + esc(label + ": " + w + " won of " + n + " (" + pct + "%)") + '"><span class="psbl">' + esc(label) + '</span>' +
    '<span class="psbt"><i style="width:' + (pct > 0 ? Math.max(3, pct) : 0) + '%"></i></span><b>' + (n ? pct + '%' : '\u2014') + '</b><em>' + w + '\u2013' + (n - w) + '</em></div>';
}

// The score card.
function viewScoreCard() {
  var pid = S.pcard, s = pid && S.db ? psStats(pid) : null;
  var share = S.pcardFrom !== "public";
  var h = masthead(s ? esc(s.p.name) : "Score card", esc(DC.name || "Club") + " \u00b7 score card", share);
  if (!s) return h + '<div class="empty">' + (S.db && (S.db.tournaments || []).length ? 'This player isn\u2019t on the club\u2019s list.' : 'Loading\u2026') + '</div><div class="pad"></div>';
  if (share) h += '<div class="facts noprint" style="display:grid;grid-template-columns:1fr 1fr"><button class="fbtn ghost" data-pcact="back">\u2039 Player</button><button class="fbtn" data-pcact="share">Share with player</button></div>';
  if (!s.n && !s.entries.length) return h + '<div class="empty">No finished games yet. The score card fills in as ' + esc(s.p.name) + ' plays in this club\u2019s tournaments.</div><div class="pad"></div>';
  var pct = psPct(s.w, s.n), diff = s.pf - s.pa;
  // hero
  h += '<div class="pshero"><div class="pshl"><div class="psk">Win rate</div><div class="psbig">' + pct + '<span>%</span></div>' +
    '<div class="psrec">' + s.w + ' won \u00b7 ' + s.l + ' lost</div></div>' +
    '<div class="pshr"><div><b>' + s.tours + '</b><span>tournament' + (s.tours === 1 ? '' : 's') + '</span></div><div><b>' + s.entries.length + '</b><span>division' + (s.entries.length === 1 ? '' : 's') + '</span></div>' +
    '<div><b>' + s.n + '</b><span>match' + (s.n === 1 ? '' : 'es') + '</span></div></div>' +
    (s.first ? '<div class="psfoot">Playing here since ' + esc(fmtDate(s.first)) + '</div>' : '') + '</div>';
  // medals
  if (s.medals.some(function (x) { return x; })) {
    h += '<div class="psmedals">' + [0, 1, 2, 3].filter(function (i) { return s.medals[i]; }).map(function (i) {
      return '<div class="psmed m' + (i + 1) + '"><i>' + psPlaceLabel(i + 1) + '</i><b>\u00d7' + s.medals[i] + '</b></div>';
    }).join('') + '</div>';
  }
  // key numbers
  var tile = function (v, k, sub) { return '<div><b>' + v + '</b><span>' + k + '</span>' + (sub ? '<em>' + sub + '</em>' : '') + '</div>'; };
  h += '<div class="pstiles">' +
    tile(s.gw + '\u2013' + s.gl, 'Games', s.games ? psPct(s.gw, s.games) + '% won' : '') +
    tile((diff > 0 ? '+' : '') + diff, 'Point difference', s.pf + ' for \u00b7 ' + s.pa + ' against') +
    tile(s.games ? (s.pf / s.games).toFixed(1) : '\u2014', 'Points per game', s.games ? 'allows ' + (s.pa / s.games).toFixed(1) : '') +
    tile(s.close ? s.closeW + '\u2013' + (s.close - s.closeW) : '\u2014', 'Close games', 'decided by 2 or less') + '</div>';
  // insights
  var ins = psInsights(s);
  if (ins.length) h += '<div class="pscard"><div class="psh">Highlights</div><ul class="psins">' + ins.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>';
  // form
  if (s.form.length) {
    h += '<div class="pscard"><div class="psh">Last ' + s.form.length + ' match' + (s.form.length === 1 ? '' : 'es') + '<span>oldest \u2192 newest</span></div><div class="psform">' +
      s.form.map(function (m) {
        return '<i class="' + (m.won ? 'w' : 'l') + '" title="' + esc((m.won ? 'Won ' : 'Lost ') + m.pf + '\u2013' + m.pa + ' vs ' + m.oppLabel + ' \u00b7 ' + m.t.name) + '">' + (m.won ? 'W' : 'L') + '</i>';
      }).join('') + '</div></div>';
  }
  // situations
  h += '<div class="pscard"><div class="psh">Win rate by situation</div>' +
    psBar('Group play', s.gp.w, s.gp.n) + psBar('Playoffs', s.po.w, s.po.n) + (s.close ? psBar('Close games', s.closeW, s.close) : '') + '</div>';
  // by tournament
  h += '<div class="pscard"><div class="psh">Win rate by tournament</div>' + s.entries.map(function (e) {
    return psBar(e.t.name + ' \u00b7 ' + e.div, e.w, e.w + e.l);
  }).join('') + '</div>';
  // partners & opponents
  var who = function (k, x, extra) { return x ? '<div class="pswho"><span>' + k + '</span><b>' + esc(x.name) + '</b><em>' + x.w + '\u2013' + (x.n - x.w) + (extra || '') + '</em></div>' : ''; };
  var people = who('Most games with', s.partnerMost, ' together') + (s.partnerBest && s.partnerBest !== s.partnerMost ? who('Best record with', s.partnerBest, ' together') : '') +
    who('Most wins against', s.oppBeat) + who('Toughest opponent', s.oppTough);
  if (people) h += '<div class="pscard"><div class="psh">Partners and opponents</div>' + people + '</div>';
  // history
  h += '<div class="pscard"><div class="psh">Tournament history</div>' + s.entries.slice().reverse().map(function (e) {
    var partner = e.mixer ? 'Individual round robin' : (e.team.players || []).filter(function (x) { return x !== e.me; }).join(' & ');
    var fin = e.place ? '<span class="psfin f' + e.place + '">' + psPlaceLabel(e.place) + '</span>' : e.open ? '<span class="psfin">In progress</span>' : '';
    return '<div class="pshist"><div class="pshd">' + esc(e.t.date ? fmtDate(e.t.date) : '') + '</div><div class="pshm"><b>' + esc(e.t.name) + '</b>' +
      '<span>' + esc(e.div) + (partner ? ' \u00b7 ' + esc(partner) : '') + (!e.mixer && e.team.name && e.team.name !== (e.team.players || []).join(' / ') ? ' \u00b7 ' + esc(e.team.name) : '') + '</span></div>' +
      '<div class="pshr2"><b>' + e.w + '\u2013' + e.l + '</b>' + fin + '</div></div>';
  }).join('') + '</div>';
  h += '<div class="fnote top">From finished games in ' + esc(DC.name || 'this club') + '\u2019s tournaments. A match counts once, whatever its number of games.</div>';
  if (!share) h += '<button class="fbtn ghost wide noprint" data-pcact="home">See ' + esc(DC.name || 'the club') + '\u2019s tournaments</button>';
  return h + '<div class="pad"></div>';
}
function psLink(pid) { return location.origin + "/" + encodeURIComponent(DC.org || "") + "?player=" + encodeURIComponent(pid); }
function psOpen(pid, from) { S.pcard = pid; S.pcardFrom = from || "players"; S.screen = "pcard"; window.scrollTo(0, 0); render(); }

document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-pcact]"); if (!b) return;
  var a = b.getAttribute("data-pcact");
  if (a === "open") return psOpen(b.getAttribute("data-id") || PL.edit, "players");
  if (a === "back") { S.screen = "players"; window.scrollTo(0, 0); return render(); }
  if (a === "home") { S.pcard = null; S.screen = "home"; history.replaceState(null, "", location.pathname); window.scrollTo(0, 0); return render(); }
  if (a === "share") {
    var p = psPlayer(S.pcard); if (!p) return;
    var url = psLink(p.id);
    if (navigator.share) { navigator.share({ title: p.name + " \u2014 score card", url: url }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("Score card link copied"); }, function () { toast(url, 4000); });
    else toast(url, 4000);
  }
});
