// Game alerts and messages to players.
// Players: the Me tab has "Alert me when I'm up". The phone asks permission,
// subscribes to push and the server keeps the subscription with their name.
// Organizers: the Now tab starts and stops alerts for the tournament, and
// "Message players" sends an email and/or a phone alert to everyone, one
// division or the waitlist.

var AL = { key: null, busy: false, info: null, infoFor: "", phones: null };

function alIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function alStandalone() {
  return navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
}
// "ok", "install" (iPhone: add to Home Screen first), "blocked" or "no".
function alSupport() {
  if (!CLOUD || !window.isSecureContext) return "no";
  if (alIOS() && !alStandalone()) return "install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "no";
  if (Notification.permission === "denied") return "blocked";
  return "ok";
}
function alLocalKey(t) { return dcKey("push." + t.id); }
function alLocal(t) { try { return JSON.parse(localStorage.getItem(alLocalKey(t)) || "null"); } catch (e) { return null; } }
function alSetLocal(t, v) { try { if (v) localStorage.setItem(alLocalKey(t), JSON.stringify(v)); else localStorage.removeItem(alLocalKey(t)); } catch (e) {} }
function alIsOn(t) { return !!(S.db && S.db.alerts && S.db.alerts[t.id] && S.db.alerts[t.id].on); }
function alB64(s) {
  var p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), out = new Uint8Array(b.length);
  for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

// ---- player: Me tab ---------------------------------------------------------
function alBox(t, p) {
  if (!CLOUD || t.locked || t.archived) return "";
  var sup = alSupport(), loc = alLocal(t), mine = loc && loc.name && meNorm(loc.name) === p.key;
  var note = alIsOn(t) ? "" : '<span class="alsoon">Alerts start when the organizer starts play.</span>';
  var h = '<div class="albox' + (mine ? ' on' : '') + '"><div class="alt">\ud83d\udd14 Game alerts</div>';
  if (sup === "install") {
    h += '<p>On iPhone, alerts work from the DinkCup app icon. Tap <b>Share</b> <span class="alshare">\u2191</span>, then <b>Add to Home Screen</b>. Open DinkCup from the new icon, come back to this tab and tap <b>Alert me</b>.</p>';
  } else if (sup === "no") {
    h += '<p>This browser can\u2019t show alerts. Keep this page open, or try Chrome or Safari on your phone.</p>';
  } else if (sup === "blocked" && !mine) {
    h += '<p>Notifications are blocked for DinkCup on this phone. Allow them in your phone\u2019s settings for this site, then come back.</p>';
  } else if (mine) {
    h += '<p>This phone gets a notification when you\u2019re on deck and when it\u2019s your turn on court.</p>' + note +
      '<div class="alacts"><button class="tbtn" data-al="off">Turn off</button><button class="tbtn" data-al="test">Send me a test</button></div>';
  } else {
    h += '<p>Get a notification on this phone when your game is next on a court, and when it\u2019s your turn.</p>' +
      (loc && loc.name ? '<p class="alsoon">This phone now gets alerts for ' + esc(loc.name) + '.</p>' : '') + note +
      '<button class="fbtn wide" data-al="on"' + (AL.busy ? ' disabled' : '') + '>' + (AL.busy ? 'Turning on\u2026' : (loc && loc.name ? 'Switch alerts to ' + esc(p.name) : 'Alert me when I\u2019m up')) + '</button>';
  }
  return h + '</div>';
}
function alKey() {
  if (AL.key) return Promise.resolve(AL.key);
  return fetch(dcApi("vapid=1"), { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) { AL.key = j.key; return j.key; });
}
function alTurnOn(t, name) {
  if (AL.busy) return;
  // Ask first, straight from the tap (Safari needs that).
  var ask = Notification.permission === "granted" ? Promise.resolve("granted") : Notification.requestPermission();
  AL.busy = true; render();
  var done = function (msg) { AL.busy = false; if (msg) toast(msg, 3200); else render(); };
  Promise.resolve(ask).then(function (perm) {
    if (perm !== "granted") return done("Notifications weren\u2019t allowed");
    return navigator.serviceWorker.register("/sw.js").then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub) return sub;
        return alKey().then(function (k) { return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alB64(k) }); });
      });
    }).then(function (sub) {
      return wvApi({ action: "pushSub", tournamentId: t.id, name: name, sub: sub.toJSON() }).then(function (r) {
        if (r.status !== 200) return done(r.j.error || "Couldn\u2019t turn alerts on");
        alSetLocal(t, { name: r.j.name || name, endpoint: sub.endpoint });
        done("Alerts on \u2014 we\u2019ll tell you when you\u2019re up");
      });
    });
  }).catch(function () { done("Couldn\u2019t turn alerts on on this phone"); });
}
function alTurnOff(t) {
  var loc = alLocal(t);
  alSetLocal(t, null); render();
  if (loc && loc.endpoint) wvApi({ action: "pushUnsub", tournamentId: t.id, endpoint: loc.endpoint });
  toast("Alerts off on this phone");
}
// A test alert sent through the server, the same way game alerts come.
function alTest(t) {
  var loc = alLocal(t); if (!loc || !loc.endpoint) return;
  wvApi({ action: "pushTest", tournamentId: t.id, endpoint: loc.endpoint }).then(function (r) {
    if (r.status === 200 && r.j.sent) return toast("Test sent — it should pop up in a moment", 3000);
    if (r.status === 404) { alSetLocal(t, null); render(); return toast("Alerts were off for this phone — tap Alert me again", 3600); }
    toast(r.j.error || "Couldn’t send a test", 3000);
  });
}

// ---- organizer: Now tab ---------------------------------------------------
function alOrgBox(t) {
  if (!CLOUD || !(S.unlocked && !S.scorer)) return "";
  var on = alIsOn(t), over = t.locked || t.archived;
  var h = '<div class="alorg"><div class="alt">\ud83d\udd14 Game alerts \u00b7 <b>' + (on && !over ? 'On' : 'Off') + '</b></div>';
  if (over) h += '<p>This tournament is over.</p>';
  else if (on) h += '<p>Players who tapped <b>Alert me</b> on their Me tab get a notification when they\u2019re on deck and when it\u2019s their turn. Alerts follow the scores you enter.</p>';
  else h += '<p>Start alerts when play begins. Players who tapped <b>Alert me</b> on their Me tab then get a notification when they\u2019re on deck and when it\u2019s their turn on court.</p>';
  h += '<div class="alacts">' + (over ? '' : '<button class="tbtn' + (on ? '' : ' go') + '" data-al="' + (on ? 'stop' : 'start') + '">' + (on ? 'Stop alerts' : 'Start game alerts') + '</button>') +
    '<button class="tbtn" data-al="msg">\u2709\ufe0f Message players</button></div></div>';
  return h;
}

// ---- organizer: Message players screen ---------------------------------------
function alMsgBlank() { return { to: "all", subject: "", text: "", email: true, push: true, result: null, sending: false }; }
function alGroupLabel(t, k) {
  if (k === "all") return "Everyone in this tournament";
  if (k === "wait") return "Waitlist";
  var e = (t.events || []).filter(function (x) { return x.id === k; })[0];
  return e ? typeName(e.eventTypeId) : "Everyone";
}
function alLoadInfo(t) {
  AL.info = null; AL.infoFor = t.id;
  wvApi({ action: "msgInfo", tournamentId: t.id }).then(function (r) {
    if (AL.infoFor !== t.id) return;
    AL.info = r.status === 200 ? r.j : { error: r.j.error || "Couldn\u2019t load the player list" };
    if (S.screen === "msg") render();
  });
}
function viewMsg() {
  var t = tour(); if (!t) { S.screen = "home"; return viewHome(); }
  var f = S.msg || (S.msg = alMsgBlank()), info = AL.infoFor === t.id ? AL.info : null;
  var h = '<div class="hd noprint"><button class="back" data-al="back">\u2039</button><div class="hdmain"><h1>Message players</h1><div class="sub">' + esc(t.name) + '</div></div></div>';
  if (f.result) {
    var r = f.result;
    h += '<div class="alres"><div class="alt">\u2713 Message sent</div><p>' +
      (f.email ? r.emails + ' email' + (r.emails === 1 ? '' : 's') : '') + (f.email && f.push ? ' and ' : '') +
      (f.push ? r.phones + ' phone alert' + (r.phones === 1 ? '' : 's') : '') + ' sent.' +
      (r.failed ? ' ' + r.failed + ' didn\u2019t go through.' : '') + '</p>' +
      (r.noEmail && r.noEmail.length ? '<p class="alsoon">No email on file for ' + r.noEmail.map(esc).join(', ') + '. Add one under Club players, or tell them in person.</p>' : '') +
      '<div class="alacts"><button class="tbtn" data-al="again">Write another</button><button class="tbtn go" data-al="back">Done</button></div></div>';
    return h + alLog(t, info) + '<div class="pad"></div>';
  }
  if (!info) return h + '<div class="empty">Loading players\u2026</div>';
  if (info.error) return h + '<div class="empty">' + esc(info.error) + '</div>';
  var keys = ["all"].concat((t.events || []).length > 1 ? t.events.map(function (e) { return e.id; }) : []).concat(info.groups.wait && info.groups.wait.people ? ["wait"] : []);
  if (keys.indexOf(f.to) < 0) f.to = "all";
  var g = info.groups[f.to] || { people: 0, emails: 0, phones: 0, noEmail: [] };
  h += '<div class="fsec"><label>To</label><select data-alm="to">' + keys.map(function (k) {
    var x = info.groups[k] || { people: 0 };
    return '<option value="' + esc(k) + '"' + (f.to === k ? ' selected' : '') + '>' + esc(alGroupLabel(t, k)) + ' (' + x.people + ')</option>';
  }).join('') + '</select></div>';
  h += '<div class="fsec"><label>Subject</label><input type="text" data-alm="subject" value="' + esc(f.subject) + '" maxlength="120" placeholder="e.g. Play starts at 9:00 sharp"></div>';
  h += '<div class="fsec"><label>Message</label><textarea data-alm="text" rows="6" maxlength="2000" placeholder="Write your message to the players">' + esc(f.text) + '</textarea></div>';
  h += '<div class="fsec alhow"><label>Send by</label>' +
    '<label class="alchk"><input type="checkbox" data-alm="email"' + (f.email && info.mail ? ' checked' : '') + (info.mail ? '' : ' disabled') + '> Email \u2014 ' + g.emails + ' of ' + g.people + ' have an email on file' + (info.mail ? '' : ' (email isn\u2019t set up)') + '</label>' +
    '<label class="alchk"><input type="checkbox" data-alm="push"' + (f.push ? ' checked' : '') + '> Phone alert \u2014 ' + g.phones + ' phone' + (g.phones === 1 ? '' : 's') + ' with alerts on</label></div>';
  if (f.email && info.mail && g.noEmail.length) h += '<div class="fnote">No email on file for ' + g.noEmail.slice(0, 12).map(esc).join(', ') + (g.noEmail.length > 12 ? ' and ' + (g.noEmail.length - 12) + ' more' : '') + '. Emails come from signed waivers and Club players.</div>';
  if (t.email) h += '<div class="fnote">Replies go to ' + esc(t.email) + ', the tournament\u2019s contact email.</div>';
  h += '<div class="fsec"><button class="fbtn wide" data-al="send"' + (f.sending ? ' disabled' : '') + '>' + (f.sending ? 'Sending\u2026' : 'Send message') + '</button></div>';
  return h + alLog(t, info) + '<div class="pad"></div>';
}
function alLog(t, info) {
  var log = info && info.log || [];
  if (!log.length) return '';
  return '<div class="lbl rule">Sent messages</div>' + log.map(function (m) {
    var d = new Date(m.at);
    return '<div class="almsg"><div class="alk">' + esc(d.toLocaleDateString([], { month: "short", day: "numeric" }) + ' ' + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) +
      ' \u00b7 ' + esc(alGroupLabel(t, m.to)) + ' \u00b7 ' + m.emails + ' email' + (m.emails === 1 ? '' : 's') + ', ' + m.phones + ' phone' + (m.phones === 1 ? '' : 's') + '</div>' +
      (m.subject ? '<b>' + esc(m.subject) + '</b>' : '') + '<div class="alx">' + esc(m.text) + '</div></div>';
  }).join('');
}
function alSend(t) {
  var f = S.msg; if (!f || f.sending) return;
  if (!String(f.text).trim()) return toast("Write a message first");
  var mail = f.email && AL.info && AL.info.mail;
  if (!mail && !f.push) return toast("Choose email or phone alert");
  f.sending = true; render();
  wvApi({ action: "message", tournamentId: t.id, to: f.to, subject: f.subject, text: f.text, email: !!mail, push: !!f.push }).then(function (r) {
    f.sending = false;
    if (r.status !== 200) return toast(r.j.error || "Not sent", 3200);
    f.result = r.j; f.email = !!mail;
    alLoadInfo(t); render();
  });
}

document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-al]"); if (!b || b.disabled) return;
  var a = b.getAttribute("data-al"), t = tour();
  if (a === "back") { S.screen = "event"; S.msg = null; window.scrollTo(0, 0); return render(); }
  if (!t) return;
  if (a === "on") { var p = mePlayers(t).filter(function (x) { return x.key === meNorm(S.me); })[0]; if (p) alTurnOn(t, p.name); return; }
  if (a === "off") return alTurnOff(t);
  if (a === "test") return alTest(t);
  if (a === "start" || a === "stop") {
    var on = a === "start";
    return needPin(function () { post({ action: "alertsOn", tournamentId: t.id, on: on }, on ? "Game alerts on" : "Game alerts off"); });
  }
  if (a === "msg") return needPin(function () { S.msg = alMsgBlank(); S.screen = "msg"; alLoadInfo(t); window.scrollTo(0, 0); render(); });
  if (a === "again") { S.msg = alMsgBlank(); window.scrollTo(0, 0); return render(); }
  if (a === "send") return alSend(t);
});
document.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-alm]"); if (!el || !S.msg) return;
  var k = el.getAttribute("data-alm");
  if (k === "subject" || k === "text") S.msg[k] = el.value;
});
document.addEventListener("change", function (e) {
  var el = e.target.closest && e.target.closest("[data-alm]"); if (!el || !S.msg) return;
  var k = el.getAttribute("data-alm");
  if (k === "to") { S.msg.to = el.value; render(); }
  if (k === "email" || k === "push") { S.msg[k] = el.checked; render(); }
});
