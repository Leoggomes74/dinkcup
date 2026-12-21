// Player waiver: standard text, signing screen, director records.
var WAIVER_DEFAULT = [
  "PARTICIPANT WAIVER AND RELEASE OF LIABILITY \u2014 {tournament}",
  "Please read carefully. By signing you give up certain legal rights, including the right to sue.",
  "1. ASSUMPTION OF RISK. I understand that pickleball is a physical activity involving quick movement, sudden stops and changes of direction, and balls and paddles moving at speed. Risks include, but are not limited to, sprains, strains, fractures, falls, eye injuries, heat-related illness, cardiac events and, in rare cases, serious injury or death. I knowingly and voluntarily accept all of these risks, known and unknown, even if they arise from the negligence of the Released Parties.",
  "2. RELEASE OF LIABILITY. In exchange for being allowed to take part, I release, waive and discharge {organizer}, the tournament director(s), {venue}, and their owners, officers, staff, volunteers, sponsors and other participants (the \u201cReleased Parties\u201d) from any and all claims, demands and liability for injury, illness, death, or loss of or damage to property arising from my participation in {tournament}, to the fullest extent allowed by law.",
  "3. INDEMNIFICATION. I agree to indemnify and hold harmless the Released Parties from any claim, cost or expense, including attorney fees, arising from my participation or my conduct.",
  "4. FITNESS AND MEDICAL TREATMENT. I confirm that I am physically fit to take part and have no medical condition that would make playing unsafe. I am responsible for my own health insurance and medical costs. If I am injured or ill and cannot respond, I authorize the organizers to arrange first aid and emergency medical treatment, at my expense.",
  "5. RULES AND CONDUCT. I will follow the current USA Pickleball rulebook and tournament rules, use approved equipment, wear proper court shoes, and follow the instructions of the tournament director and officials. I understand I may be removed from the event without refund for unsafe or unsportsmanlike behaviour.",
  "6. PHOTOS AND VIDEO. I allow the organizers to photograph and record me during the event and to use those images, my name and my results in event results, social media and promotion, without payment.",
  "7. HEALTH. I will not take part if I have symptoms of a contagious illness, and I will follow any health guidelines given by the organizers or venue.",
  "8. MINORS. If the participant is under 18, the parent or legal guardian signing below agrees to all of the above on the participant\u2019s behalf and on their own behalf, and accepts responsibility for the participant.",
  "9. GENERAL. This waiver applies to all tournament days, including warm-up and practice. If any part is found unenforceable, the rest stays in force. I have read this waiver, I understand it, and I sign it voluntarily. My typed name below is my electronic signature."
].join("\n\n");

function waiverOn(t) { return !!t && t.waiverOn !== false; }
// The club's standard waiver (set by its organizers), or the app's standard text.
function clubWaiverText() { return (S.db && S.db.waiverTemplate) || WAIVER_DEFAULT; }
function waiverText(t) {
  var fa = typeof fullAddress === "function" ? fullAddress(t) : "";
  var org = (t.director ? t.director + " and the Tournament Organization" : "the Tournament Organization");
  // A tournament's own text, else the club's waiver, else the standard text.
  return String((t && t.waiverText) || clubWaiverText())
    .split("{tournament}").join(t.name || "this tournament")
    .split("{organizer}").join(org)
    .split("{venue}").join(t.address ? "the venue at " + fa : "the venue");
}
function wvHash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
function wvKey(n) { return String(n || "").trim().toLowerCase(); }
// Every player in the tournament once, with the divisions they are in.
function wvPlayers(t) {
  var out = [], at = {};
  evsOf(t).forEach(function (e) {
    var dn = typeName(e.eventTypeId);
    var add = function (q, wait) {
      (q.players || []).forEach(function (p) {
        var k = wvKey(p); if (!k) return;
        if (!at[k]) { at[k] = { name: p, divs: [], teams: [] }; out.push(at[k]); }
        if (at[k].divs.indexOf(dn) < 0) at[k].divs.push(dn + (wait ? " (waitlist)" : ""));
        if (q.name && at[k].teams.indexOf(q.name) < 0 && q.name !== p) at[k].teams.push(q.name);
      });
    };
    (e.teams || []).forEach(function (q) { add(q, false); });
    (e.waitlist || []).forEach(function (q) { add(q, true); });
  });
  return out.sort(function (a, b) { return a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1; });
}
function wvSigned(t) { var m = {}; ((t && t.waivers) || []).forEach(function (w) { m[wvKey(w.player)] = w; }); return m; }
function wvCount(t) {
  var all = wvPlayers(t), sg = wvSigned(t), n = 0;
  all.forEach(function (p) { if (sg[wvKey(p.name)]) n++; });
  return { n: n, total: all.length };
}
// Player names joined with a waiver mark each (HTML).
function wvNames(t, list) {
  if (!waiverOn(t)) return esc(players(list));
  var sg = wvSigned(t);
  return (list || []).filter(Boolean).map(function (p) {
    return esc(p) + (sg[wvKey(p)] ? ' <span class="wvok" title="Waiver signed">\u2713</span>' : ' <span class="wvno" title="Waiver not signed">waiver</span>');
  }).join(' &amp; ');
}
function wvWhen(ms) {
  var d = new Date(ms); if (isNaN(d)) return "";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) + " " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
function wvLink(t) { return location.origin + location.pathname + "?waiver=" + encodeURIComponent(t.id); }
function wvBlank(player) { return { player: player || "", sig: "", email: "", phone: "", ecName: "", ecPhone: "", minor: false, guardian: "", agree: false, code: "", codeSent: "", clash: null, forceCode: false }; }
// Same rule as the server: same first and last word, every word of the name in order.
function wvNorm(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
function wvSigOk(sig, name) {
  var s = wvNorm(sig).split(" ").filter(Boolean), n = wvNorm(name).split(" ").filter(Boolean);
  if (!s.length || !n.length || s[0] !== n[0] || s[s.length - 1] !== n[n.length - 1]) return false;
  var i = 0; s.forEach(function (w) { if (i < n.length && w === n[i]) i++; });
  return i === n.length;
}
// An organizer signed in at the desk signs without an email code.
function wvDesk() { return S.unlocked && !S.scorer && !(S.wv && S.wv.forceCode); }
function wvCap(m) { m = String(m || ""); return m.charAt(0).toUpperCase() + m.slice(1); }
// Waiver calls answer with the server's reason (a wrong code, a shared email) instead of a toast only.
function wvApi(payload) {
  payload.pin = S.pinUsed || "";
  return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j || {} }; }); })
    .catch(function () { return { status: 0, j: { error: "No connection \u2014 try again" } }; });
}

// Banner for the Teams tab.
function wvBar(t) {
  if (!waiverOn(t)) return "";
  var c = wvCount(t);
  return '<div class="wvbar"><div><b>Player waiver</b><span>' + (c.total ? c.n + ' of ' + c.total + ' players signed' : 'Every player signs before playing') + '</span></div>' +
    '<div class="wvbtns"><button class="fbtn" data-act="wvopen">Sign waiver</button><button class="fbtn ghost" data-act="wvrecords">Records</button></div></div>';
}

// ---- signing screen ----------------------------------------------------------
function viewWaiver() {
  var t = tour(); if (!t) return viewHome();
  var h = '<div class="hd"><button class="back" data-act="wvback">\u2039</button><div class="hdmain"><h1>Player waiver</h1><div class="sub">' + esc(t.name) + '</div></div><div class="tools">' + syncChip() + '</div></div>';
  if (!waiverOn(t)) return h + '<div class="empty">This tournament does not require a waiver.</div>';
  var all = wvPlayers(t), sg = wvSigned(t), c = wvCount(t), f = S.wv || (S.wv = wvBlank());
  h += '<div class="fnote top">Every player signs their own waiver before their first game \u2014 partners sign separately. ' + c.n + ' of ' + c.total + ' players have signed.</div>';
  h += '<div class="wvtext">' + waiverText(t).split(/\n\s*\n/).map(function (p, i) { return '<p' + (i === 0 ? ' class="wvh"' : '') + '>' + esc(p) + '</p>'; }).join('') + '</div>';
  if (S.wvDone) {
    var nx = S.wvNext && !sg[wvKey(S.wvNext)] ? S.wvNext : "";
    h += '<div class="regbox"><div class="regh">\u2713 Signed \u2014 thank you</div><div class="regsub">' + esc(S.wvDone.player) + ' \u00b7 ' + esc(wvWhen(S.wvDone.at)) + '</div>' +
      (nx ? '<div class="fnote">Your partner <b>' + esc(nx) + '</b> still needs to sign. Hand them the phone or send them this page \u2014 they\u2019ll get a code at their own email.</div><button class="fbtn wide" data-act="wvnext">Sign for ' + esc(nx) + '</button>' : '') +
      '<div class="facts"><button class="fbtn ghost" data-act="wvanother">Sign for another player</button><button class="fbtn ghost" data-act="wvshare">Share link</button></div></div>';
    return h + '<div class="pad"></div>';
  }
  var open = all.filter(function (p) { return !sg[wvKey(p.name)]; });
  if (!all.length) return h + '<div class="empty">No players are registered yet. Register first, then sign here.</div><div class="pad"></div>';
  if (!open.length) return h + '<div class="empty">Every registered player has signed. \u2713</div><div class="pad"></div>';
  var opts = '<option value="">\u2014 Select your name \u2014</option>' + open.map(function (p) {
    return '<option value="' + esc(p.name) + '"' + (wvKey(p.name) === wvKey(f.player) ? ' selected' : '') + '>' + esc(p.name) + ' \u00b7 ' + esc(p.divs.join(', ')) + '</option>';
  }).join('');
  h += '<div class="regbox"><div class="regh">Sign the waiver</div><div class="regsub">No passcode needed \u00b7 takes about a minute</div>' +
    '<div class="fsec"><label>Player</label><select data-wv="player">' + opts + '</select><div class="fnote">Only registered players are listed. Not there? Register on the Teams tab first.</div></div>' +
    '<div class="fsec"><label>Age</label><div class="wvseg"><button type="button" class="' + (f.minor ? '' : 'on') + '" data-act="wvminor" data-val="0">18 or older</button><button type="button" class="' + (f.minor ? 'on' : '') + '" data-act="wvminor" data-val="1">Under 18</button></div></div>' +
    (f.minor ? '<div class="fsec"><label>Parent / legal guardian name</label><input type="text" data-wv="guardian" value="' + esc(f.guardian) + '" maxlength="60" placeholder="First and last name"></div>' : '') +
    '<div class="fsec two" style="grid-template-columns:1fr 1fr"><div><label>Email</label><input type="email" data-wv="email" value="' + esc(f.email) + '" maxlength="80" placeholder="name@example.com"></div>' +
    '<div><label>Phone</label><input type="tel" data-wv="phone" value="' + esc(f.phone) + '" maxlength="30" placeholder="(555) 555-0123"></div></div>' +
    '<div class="fsec two" style="grid-template-columns:1fr 1fr"><div><label>Emergency contact</label><input type="text" data-wv="ecName" value="' + esc(f.ecName) + '" maxlength="60" placeholder="Name"></div>' +
    '<div><label>Emergency phone</label><input type="tel" data-wv="ecPhone" value="' + esc(f.ecPhone) + '" maxlength="30" placeholder="(555) 555-0123"></div></div>' +
    wvSigBox(f) + '<div data-wvcodebox>' + wvCodeBox(f) + '</div>' + wvAgreeBox(f) + '<div data-wvclashbox>' + wvClashBox(f) + '</div>' +
    '<button class="fbtn wide"' + (S.wvBusy ? ' disabled' : '') + ' data-act="wvsign"' + (f.clash ? ' data-val="shared"' : '') + '>' + (S.wvBusy ? 'Signing\u2026' : f.clash ? 'Yes, it\u2019s shared \u2014 sign waiver' : 'Sign waiver') + '</button>' +
    '<div class="fnote">The date, time, device and confirmed email are recorded with your signature. Only the tournament director can see your contact details.</div></div>';
  return h + '<div class="pad"></div>';
}

// Signature: the player's own name (the parent's for a minor), checked as it is typed.
function wvSigBox(f) {
  var who = f.minor ? String(f.guardian || "").trim() : f.player;
  var bad = String(f.sig || "").trim().length >= 3 && who && !wvSigOk(f.sig, who);
  var ph = f.minor ? 'Parent / guardian full name' : (f.player ? 'Type: ' + f.player : 'Type your full name');
  return '<div class="fsec"><label>' + (f.minor ? 'Parent / guardian signature' : 'Signature') + '</label><input type="text" class="wvsig" data-wv="sig" value="' + esc(f.sig) + '" maxlength="60" placeholder="' + esc(ph) + '">' +
    '<div class="fnote' + (bad ? ' bad' : '') + '" data-wvsighint>' + wvSigHint(f, bad) + '</div></div>';
}
function wvSigHint(f, bad) {
  if (f.minor) return bad ? 'The signature must match the parent or guardian name above.' : 'The parent or guardian signs with the name typed above.';
  if (!f.player) return 'Select your name first, then sign with that same name.';
  return bad ? 'The signature must be your name as registered: <b>' + esc(f.player) + '</b>. Registered wrong? Ask the director.' : 'Sign with your name as registered: <b>' + esc(f.player) + '</b>.';
}
// Email code: proves the email belongs to whoever is signing. Not needed at the desk.
function wvCodeBox(f) {
  if (wvDesk()) return '<div class="fsec"><div class="fnote wvdesk">\u2713 Signing at the desk as organizer \u2014 no email code needed. Check the player is here in person.</div></div>';
  var em = String(f.email || "").trim().toLowerCase(), sent = f.codeSent && f.codeSent === em;
  var h = '<div class="fsec"><label>Confirm your email</label>';
  if (!sent) return h + '<button type="button" class="fbtn ghost wide"' + (S.wvCodeBusy ? ' disabled' : '') + ' data-act="wvcode">' + (S.wvCodeBusy ? 'Sending\u2026' : 'Email me a 6-digit code') + '</button>' +
    '<div class="fnote">We email a code to the address above. No email on this phone? Ask the director to sign you in at the desk.</div></div>';
  return h + '<input type="text" class="wvcodein" data-wv="code" value="' + esc(f.code) + '" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6-digit code">' +
    '<div class="fnote">Code sent to <b>' + esc(em) + '</b>. It expires in 15 minutes. Not there? Check spam, or <button type="button" class="linkbtn" data-act="wvcode">send a new code</button>.</div></div>';
}
function wvAgreeBox(f) {
  var me = f.minor ? 'I am ' + (String(f.guardian || "").trim() || 'the parent') + ', parent or legal guardian of ' + (f.player || 'the participant') : 'I am ' + (f.player || 'the player named above') + ', signing for myself';
  return '<div class="fsec"><button type="button" class="wvagree' + (f.agree ? ' on' : '') + '" data-act="wvagree"><span>' + (f.agree ? '\u2713' : '') + '</span>' + esc(me) + '. I have read and agree to this waiver. Typing my name is my electronic signature.</button></div>';
}
// The email or phone is already on file for another player.
function wvClashBox(f) {
  if (!f.clash) return '';
  var what = f.clash.join(' and ');
  return '<div class="wvclash"><b>This ' + esc(what) + ' is already on file for another player.</b> If you share it (for example with family), sign anyway and the director will check it. If not, correct your ' + esc(what) + ' above.</div>';
}

// ---- director records ----------------------------------------------------------
function viewWaivers() {
  var t = tour(); if (!t) return viewHome();
  var all = wvPlayers(t), sg = wvSigned(t), c = wvCount(t);
  var h = '<div class="hd noprint"><button class="back" data-act="wvback">\u2039</button><div class="hdmain"><h1>Waiver records</h1><div class="sub">' + c.n + ' of ' + c.total + ' signed</div></div></div>';
  if (!waiverOn(t)) h += '<div class="fnote top noprint">Waivers are switched off for this tournament. Turn them on in Edit setup \u2192 Step 1.</div>';
  h += '<div class="facts noprint" style="display:grid;grid-template-columns:1fr 1fr 1fr"><button class="fbtn ghost" data-act="wvshare">Copy link</button><button class="fbtn ghost" data-act="wvcsv">Download CSV</button><button class="fbtn" data-act="doprint">Print</button></div>';
  h += '<div class="psheet"><div class="phead"><div><div class="pt">' + esc(t.name) + ' \u00b7 Waivers</div><div class="ps">' + esc(when(t)) + (t.director ? ' \u00b7 TD: ' + esc(t.director) : '') + '</div></div><div class="ps r">' + c.n + ' / ' + c.total + ' signed</div></div>';
  if (!all.length) return h + '<div class="empty">No players yet.</div></div>';
  var missing = all.filter(function (p) { return !sg[wvKey(p.name)]; }), done = all.filter(function (p) { return sg[wvKey(p.name)]; });
  var row = function (p, i) {
    var w = sg[wvKey(p.name)], det = "";
    if (w && !w.paper && w.sig) det = 'Signed by ' + esc(w.sig) + (w.minor ? ' (parent/guardian' + (w.guardian ? ': ' + esc(w.guardian) : '') + ')' : '') +
      (w.email ? ' \u00b7 ' + esc(w.email) : '') + (w.phone ? ' \u00b7 ' + esc(w.phone) : '') +
      (w.ecName || w.ecPhone ? '<br>Emergency: ' + esc(w.ecName || '') + ' ' + esc(w.ecPhone || '') : '');
    if (w && w.verified) det += (det ? '<br>' : '') + (w.verified === "email" ? 'Email confirmed with a code' : 'Signed at the desk (organizer)');
    if (w && w.flag) det += '<br><span class="wvflagtxt">Same ' + esc(w.flag.join(' and ')) + ' as ' + esc((w.flagWith || []).join(', ') || 'another player') + ' \u2014 signer said it is shared.</span>';
    var st = !w ? '<b class="wvno">Missing</b>' : w.paper ? '<b class="wvok">Paper</b>' : '<b class="wvok">\u2713 Signed</b>' + (w.flag ? '<b class="wvflag">Check contacts</b>' : '');
    var act = !w ? '<button class="tedit noprint" data-act="wvpaper" data-val="' + esc(p.name) + '">Paper</button>' : '<button class="tedit del noprint" data-act="wvclear" data-val="' + esc(p.name) + '">Reset</button>';
    if (w && w.flag) act = '<div class="wvacts noprint"><button class="tedit" data-act="wvflagok" data-val="' + esc(p.name) + '">Looks fine</button>' + act + '</div>';
    return '<div class="wvrow"><div class="rn">' + (i + 1) + '</div><div class="wvmain"><div class="rt">' + esc(p.name) + '</div><div class="rp">' + esc(p.divs.join(', ')) + (p.teams.length ? ' \u00b7 ' + esc(p.teams.join(', ')) : '') + '</div>' +
      (det ? '<div class="rp">' + det + '</div>' : '') + '</div><div class="wvst">' + st + (w && w.at ? '<span>' + esc(wvWhen(w.at)) + '</span>' : '') + '</div>' + act + '</div>';
  };
  var nFlag = done.filter(function (p) { var w = sg[wvKey(p.name)]; return w && w.flag; }).length;
  if (nFlag) h += '<div class="wvclash noprint"><b>' + nFlag + ' waiver' + (nFlag === 1 ? '' : 's') + ' to check:</b> the email or phone is also on file for another player. Make sure it is really shared (family), then tap <b>Looks fine</b> \u2014 or <b>Reset</b> so the player signs again.</div>';
  h += '<div class="rsec"><div class="rh"><b>Not signed</b><span>' + missing.length + '</span></div>' + (missing.length ? missing.map(row).join('') : '<div class="rnone">Everyone has signed.</div>') + '</div>';
  h += '<div class="rsec"><div class="rh"><b>Signed</b><span>' + done.length + '</span></div>' + (done.length ? done.map(row).join('') : '<div class="rnone">No signatures yet.</div>') + '</div>';
  h += '<div class="pfoot noprint">Paper: mark a player who signed a paper waiver at the desk. Reset removes a signature so the player can sign again. Looks fine clears a contact check. Passcode required.</div>';
  return h + '</div><div class="pad noprint"></div>';
}

function wvCsv(t) {
  var sg = wvSigned(t), q = function (s) { return '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"'; };
  var lines = [["Player", "Divisions", "Team", "Status", "Signed at", "Signature", "Minor", "Guardian", "Email", "Phone", "Emergency contact", "Emergency phone", "Confirmed by", "Contact check", "IP", "Device", "Waiver version"].map(q).join(",")];
  wvPlayers(t).forEach(function (p) {
    var w = sg[wvKey(p.name)] || {};
    lines.push([p.name, p.divs.join("; "), p.teams.join("; "), !w.at ? "Missing" : w.paper ? "Paper" : "Signed", w.at ? new Date(w.at).toISOString() : "", w.sig, w.minor ? "Yes" : "", w.guardian, w.email, w.phone, w.ecName, w.ecPhone, w.verified === "email" ? "Email code" : w.verified === "desk" ? "Organizer at desk" : "", w.flag ? "Same " + w.flag.join(" and ") + " as " + (w.flagWith || []).join("; ") : w.flagOk ? "Checked" : "", w.ip, w.ua, w.ver].map(q).join(","));
  });
  var blob = new Blob([lines.join("\r\n")], { type: "text/csv" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = (t.name || "tournament").replace(/[^a-z0-9]+/gi, "-") + "-waivers.csv";
  document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

function wvOpen(player, next) {
  S.wvFrom = { screen: S.screen, tab: S.tab }; S.wv = wvBlank(player); S.wvNext = next || ""; S.wvDone = null;
  S.screen = "waiver"; S.menu = null; window.scrollTo(0, 0); render();
}

document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-act]"); if (!b) return;
  var act = b.getAttribute("data-act"), val = b.getAttribute("data-val");
  if (!/^wv/.test(act) && act !== "togglewaiver" && act !== "waiverreset") return;
  if (act === "wvmode") {
    S.form.waiverMode = val;
    if (val === "own" && !String(S.form.waiverText || "").trim()) S.form.waiverText = clubWaiverText();
    return render();
  }
  if (act === "wvclub") return needPin(function () { S.cwDraft = clubWaiverText(); S.screen = "clubwaiver"; S.tourId = null; window.scrollTo(0, 0); render(); });
  if (act === "wvclubreset") { S.cwDraft = WAIVER_DEFAULT; return render(); }
  if (act === "wvclubsave") {
    var txt = String(S.cwDraft || "").trim();
    return needPin(function () {
      post({ action: "clubWaiver", text: txt === WAIVER_DEFAULT.trim() ? "" : txt }, "Club waiver saved").then(function (d) { if (d) { S.screen = "home"; window.scrollTo(0, 0); render(); } });
    });
  }
  var t = tour();
  if (act === "togglewaiver") { S.form.waiverOn = !S.form.waiverOn; return render(); }
  if (act === "waiverreset") { S.form.waiverText = clubWaiverText(); return render(); }
  if (act === "wvopen") return wvOpen("");
  if (act === "wvrecords") {
    if (val) S.tourId = val;
    var from = { screen: S.screen === "home" ? "home" : "event", tab: S.tab };
    return needPin(function () { S.wvFrom = from; S.screen = "waivers"; S.menu = null; window.scrollTo(0, 0); load(true).then(render); render(); });
  }
  if (act === "wvback") { var f = S.wvFrom || { screen: "event", tab: "teams" }; S.screen = f.screen || "event"; if (f.tab) S.tab = f.tab; S.wvDone = null; window.scrollTo(0, 0); return render(); }
  if (act === "wvminor") { S.wv.minor = val === "1"; return render(); }
  if (act === "wvagree") { S.wv.agree = !S.wv.agree; return render(); }
  if (act === "wvanother") { S.wv = wvBlank(); S.wvDone = null; S.wvNext = ""; window.scrollTo(0, 0); return render(); }
  if (act === "wvnext") { var n = S.wvNext; S.wv = wvBlank(n); S.wv.minor = false; S.wvDone = null; S.wvNext = ""; window.scrollTo(0, 0); return render(); }
  if (act === "wvshare") {
    if (!t) return;
    var url = wvLink(t);
    if (navigator.share) { navigator.share({ title: t.name + " \u2014 player waiver", url: url }).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast("Waiver link copied"); }, function () { toast(url, 4000); });
    else toast(url, 4000);
    return;
  }
  if (act === "wvcsv") { if (t) wvCsv(t); return; }
  if (act === "wvflagok") {
    if (!t) return;
    return needPin(function () { post({ action: "waiverFlagOk", tournamentId: t.id, player: val }, "Marked as checked"); });
  }
  if (act === "wvcode") {
    if (!t || S.wvCodeBusy) return;
    var cw = S.wv, cem = String(cw.email || "").trim();
    var cerr = !String(cw.player || "").trim() ? "Select your name" : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cem) ? "Type a valid email first" : "";
    if (cerr) { toast(cerr, 2400); return; }
    S.wvCodeBusy = true; render();
    return wvApi({ action: "waiverCode", tournamentId: t.id, player: String(cw.player).trim(), email: cem }).then(function (r) {
      S.wvCodeBusy = false;
      if (r.status === 200) { cw.codeSent = cem.toLowerCase(); cw.code = ""; toast("Code sent \u2014 check your email", 2600); }
      else toast(wvCap(r.j.error || "Couldn't send the code"), 3200);
      render();
    });
  }
  if (act === "wvpaper" || act === "wvclear") {
    if (!t) return;
    return needPin(function () { post({ action: act === "wvpaper" ? "waiverPaper" : "waiverClear", tournamentId: t.id, player: val }, act === "wvpaper" ? "Marked as paper waiver" : "Waiver reset"); });
  }
  if (act === "wvsign") {
    if (!t) return;
    var w = S.wv, trim = function (s) { return String(s || "").trim(); };
    var em = trim(w.email);
    var err = !trim(w.player) ? "Select your name" : (w.minor && !trim(w.guardian)) ? "Parent / guardian name needed" :
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em) ? "A valid email is needed" : !trim(w.phone) ? "Phone number needed" :
      (!trim(w.ecName) || !trim(w.ecPhone)) ? "Emergency contact and phone needed" : trim(w.sig).length < 3 ? "Type your full name to sign" :
      !wvSigOk(w.sig, w.minor ? w.guardian : w.player) ? (w.minor ? "The signature must match the parent or guardian name" : "Sign with your name as registered: " + trim(w.player)) :
      (!wvDesk() && w.codeSent !== em.toLowerCase()) ? "Tap \u201cEmail me a code\u201d first" :
      (!wvDesk() && !/^\d{6}$/.test(trim(w.code))) ? "Enter the 6-digit code from your email" :
      !w.agree ? "Tick the box to agree" : "";
    if (err) { toast(err, 2600); return; }
    S.wvBusy = true; render();
    wvApi({ action: "signWaiver", tournamentId: t.id, player: trim(w.player), sig: trim(w.sig), email: em, phone: trim(w.phone), ecName: trim(w.ecName), ecPhone: trim(w.ecPhone),
      minor: !!w.minor, guardian: w.minor ? trim(w.guardian) : "", agree: true, ver: wvHash(waiverText(t)), code: wvDesk() ? "" : trim(w.code), shared: val === "shared" && !!w.clash })
      .then(function (r) {
        S.wvBusy = false;
        if (r.status === 200) {
          if (r.j.db) { S.db = upgradeDb(r.j.db); cacheDb(); S.sync = "live"; }
          S.wvDone = { player: trim(w.player), at: Date.now() }; window.scrollTo(0, 0);
        } else if (r.j.clash) { w.clash = r.j.clash; }
        else {
          if (r.j.field === "code" && S.unlocked) w.forceCode = true;   // the organizer sign-in had expired
          toast(wvCap(r.j.error || "Not signed \u2014 try again"), 3400);
        }
        render();
      });
  }
});
document.addEventListener("input", function (e) {
  var el = e.target.closest("[data-wv]"); if (!el || !S.wv) return;
  var k = el.getAttribute("data-wv");
  S.wv[k] = el.value;
  // Patch the boxes in place: a full redraw would drop the cursor while typing.
  if ((k === "email" || k === "phone") && S.wv.clash) {
    S.wv.clash = null;
    var cb = document.querySelector("[data-wvclashbox]"); if (cb) cb.innerHTML = "";
    var sb = document.querySelector('[data-act="wvsign"]'); if (sb) { sb.removeAttribute("data-val"); sb.textContent = "Sign waiver"; }
  }
  if (k === "email") { var kb = document.querySelector("[data-wvcodebox]"); if (kb) kb.innerHTML = wvCodeBox(S.wv); }
  if (k === "sig" || k === "guardian") {
    var hint = document.querySelector("[data-wvsighint]"); if (!hint) return;
    var f = S.wv, who = f.minor ? String(f.guardian || "").trim() : f.player;
    var bad = String(f.sig || "").trim().length >= 3 && who && !wvSigOk(f.sig, who);
    hint.className = "fnote" + (bad ? " bad" : ""); hint.innerHTML = wvSigHint(f, bad);
  }
});
document.addEventListener("change", function (e) {
  var el = e.target.closest("select[data-wv]"); if (!el || !S.wv) return;
  S.wv[el.getAttribute("data-wv")] = el.value;
  if (el.getAttribute("data-wv") === "player") { S.wv.codeSent = ""; S.wv.code = ""; S.wv.clash = null; render(); }
});


// ---- club waiver template (organizers) ----------------------------------------------
// The waiver every tournament of the club uses unless the tournament has its own text.
function viewClubWaiver() {
  var own = (S.db.tournaments || []).filter(function (t) { return t.waiverText && !t.archived; });
  var h = masthead("Club waiver", esc(DC.name || "Club") + " \u00b7 organizers only", true);
  h += '<div class="fnote top">This is the waiver players sign for every tournament of the club, unless a tournament has its own text (Edit setup \u2192 Registration). ' +
    '{tournament}, {organizer} and {venue} fill in automatically. Have it reviewed for your state before use.</div>';
  h += '<div class="admform"><div class="fsec"><label for="cwtext">Waiver text</label><textarea id="cwtext" data-cw="1" rows="16" maxlength="12000" style="min-height:320px;font-size:13px;line-height:1.45">' + esc(S.cwDraft || "") + '</textarea>' +
    '<div class="fnote">Players always sign the text shown at that moment, and a tournament\u2019s text is locked in when its first player signs: changing the club waiver later never changes what someone already signed. ' +
    '<button type="button" class="linkbtn" data-act="wvclubreset">Reset to the standard text</button></div></div>' +
    (own.length ? '<div class="fnote">Tournaments with their own text (not affected): ' + own.map(function (t) { return esc(t.name); }).join(", ") + '.</div>' : '') +
    '<div class="facts"><button class="fbtn ghost" type="button" data-act="home">Cancel</button><button class="fbtn" type="button" data-act="wvclubsave">Save club waiver</button></div></div>';
  return h + '<div class="pad"></div>';
}
document.addEventListener("input", function (e) {
  var t = e.target; if (t && t.hasAttribute && t.hasAttribute("data-cw")) S.cwDraft = t.value;
});
