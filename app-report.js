// Players enter their own scores (when the tournament allows it).
// A player sends the score of their game from the Me tab; it waits on the Now
// tab under "Scores to approve" until the organizer or a scorer approves it.
// Scores entered with a passcode stay official right away, as before.

function psrOn(t) { return !!(t && t.playerScoring && !t.locked && !t.archived); }
function psrKey(g) { return g.ev.id + "|" + g.m.id; }
function psrReport(t, key) { return (t.reports || {})[key] || null; }
function psrLine(games, flip) {
  return games.map(function (x) { return flip ? x.b + "\u2013" + x.a : x.a + "\u2013" + x.b; }).join(", ");
}

// Under each of the player's unfinished games on the Me tab.
function psrRow(t, g) {
  if (!psrOn(t) || g.done || !g.m.teamA || !g.m.teamB || g.m.ready === false) return "";
  var key = psrKey(g), rep = psrReport(t, key), f = S.psr && S.psr.key === key ? S.psr : null;
  if (f) {
    var us = g.side.a ? g.m.teamA : g.m.teamB, them = g.side.a ? g.m.teamB : g.m.teamA;
    var h = '<div class="psrform"><div class="psrhd"><span>' + esc(us) + '</span><span>' + esc(them) + '</span></div>';
    f.games.forEach(function (x, i) {
      h += '<div class="psrg">' + (f.games.length > 1 ? '<i>Game ' + (i + 1) + '</i>' : '') +
        '<input type="number" inputmode="numeric" min="0" max="99" data-psv="' + i + '|us" value="' + esc(x.us) + '" aria-label="' + esc(us) + ' score">' +
        '<b>\u2013</b><input type="number" inputmode="numeric" min="0" max="99" data-psv="' + i + '|them" value="' + esc(x.them) + '" aria-label="' + esc(them) + ' score"></div>';
    });
    if (f.games.length > 1) h += '<div class="fnote">Leave a game blank if it wasn\u2019t played.</div>';
    return h + '<div class="alacts"><button class="tbtn go" data-ps="send"' + (f.busy ? ' disabled' : '') + '>' + (f.busy ? 'Sending\u2026' : 'Send score') + '</button><button class="tbtn" data-ps="cancel">Cancel</button></div></div>';
  }
  if (rep) {
    return '<div class="psrsent"><span>\u23f3 Score sent: <b>' + esc(psrLine(rep.games, !g.side.a)) + '</b> \u00b7 waiting for approval</span>' +
      '<button class="tbtn" data-ps="open" data-key="' + esc(key) + '">Change</button></div>';
  }
  return '<div class="psrgo"><button class="tbtn" data-ps="open" data-key="' + esc(key) + '">\u270f\ufe0f Enter score</button></div>';
}
function psrOpen(t, key) {
  var p = mePlayers(t).filter(function (x) { return x.key === meNorm(S.me); })[0]; if (!p) return;
  var g = meGames(t, p).filter(function (x) { return psrKey(x) === key; })[0]; if (!g) return;
  var rep = psrReport(t, key), open = (g.m.games || []).filter(function (x) { return x.status !== "done"; });
  var games = open.map(function (x) {
    var r = rep && rep.games.filter(function (y) { return y.id === x.id; })[0];
    var a = r ? r.a : x.status === "live" ? x.a : "", b = r ? r.b : x.status === "live" ? x.b : "";
    return { id: x.id, us: g.side.a ? a : b, them: g.side.a ? b : a };
  });
  S.psr = { key: key, eid: g.ev.id, mid: g.m.id, sideA: !!g.side.a, name: p.name, games: games, busy: false };
  render();
}
function psrSend(t) {
  var f = S.psr; if (!f || f.busy) return;
  var games = [], bad = "";
  f.games.forEach(function (x) {
    var u = String(x.us).trim(), v = String(x.them).trim();
    if (u === "" && v === "") return;
    var a = parseInt(f.sideA ? u : v, 10), b = parseInt(f.sideA ? v : u, 10);
    if (isNaN(a) || isNaN(b) || a < 0 || b < 0 || a > 99 || b > 99) bad = "Enter both scores";
    else if (a === b) bad = "A game can\u2019t end in a tie";
    games.push({ id: x.id, a: a, b: b });
  });
  if (!games.length) bad = bad || "Enter the score first";
  if (bad) return toast(bad);
  f.busy = true; render();
  wvApi({ action: "scoreReport", tournamentId: t.id, eventId: f.eid, id: f.mid, name: f.name, games: games }).then(function (r) {
    f.busy = false;
    if (r.status !== 200) { render(); return toast(r.j.error || "Score not sent", 3200); }
    if (r.j.db) { S.db = upgradeDb(r.j.db); cacheDb(); }
    S.psr = null;
    toast("Score sent \u2014 the desk will approve it", 2800);
  });
}

// For the desk (organizer or scorer) at the top of the Now tab.
function psrDesk(t) {
  if (!S.unlocked || t.archived) return "";
  var reps = Object.keys(t.reports || {}).map(function (k) { return { key: k, r: t.reports[k] }; });
  if (!reps.length) return "";
  var rows = TModel.master(t);
  reps.sort(function (x, y) { return (x.r.at || 0) - (y.r.at || 0); });
  var h = '<div class="psrdesk"><div class="alt">\u270f\ufe0f Scores to approve \u00b7 ' + reps.length + '</div>';
  reps.forEach(function (x) {
    var row = rows.filter(function (r) { return r.ev.id === x.r.eid && r.m.id === x.r.mid; })[0];
    if (!row) return;
    var m = row.m, mins = Math.max(0, Math.round((Date.now() - (x.r.at || 0)) / 60000));
    h += '<div class="psritem"><div class="psrinfo"><div class="psrk">Game #' + m.no + (row.courtName ? ' \u00b7 ' + esc(row.courtName) : '') + ' \u00b7 ' + esc(typeName(row.ev.eventTypeId)) + '</div>' +
      '<div class="psrt">' + esc(m.teamA) + ' <b>' + esc(psrLine(x.r.games, false)) + '</b> ' + esc(m.teamB) + '</div>' +
      '<div class="psrk">Sent by ' + esc(x.r.by || "a player") + ' \u00b7 ' + (mins < 1 ? 'just now' : mins + ' min ago') + '</div></div>' +
      '<div class="psrbtns"><button class="tbtn go" data-ps="ok" data-key="' + esc(x.key) + '"' + (t.locked ? ' disabled' : '') + '>Approve</button><button class="tbtn" data-ps="no" data-key="' + esc(x.key) + '">Reject</button></div></div>';
  });
  return h + '<div class="fnote">To change a score, tap the game below and enter the right one \u2014 that replaces the player\u2019s.</div></div>';
}

document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-ps]"); if (!b || b.disabled) return;
  var a = b.getAttribute("data-ps"), t = tour();
  if (a === "toggle") { if (S.form) { S.form.playerScoring = !S.form.playerScoring; render(); } return; }
  if (!t) return;
  if (a === "open") return psrOpen(t, b.getAttribute("data-key"));
  if (a === "cancel") { S.psr = null; return render(); }
  if (a === "send") return psrSend(t);
  if (a === "ok" || a === "no") {
    var key = b.getAttribute("data-key");
    return needPin(function () { post({ action: a === "ok" ? "scoreApprove" : "scoreReject", tournamentId: t.id, key: key }, a === "ok" ? "Score approved" : "Score rejected"); }, true);
  }
});
document.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-psv]"); if (!el || !S.psr) return;
  var k = el.getAttribute("data-psv").split("|"), x = S.psr.games[+k[0]];
  if (x) x[k[1]] = el.value;
});
