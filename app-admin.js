// DinkCup administrator screens at /admin: sign in with the DinkCup administrator
// passcode (DINKCUP_ADMIN_PASSCODE), then create and look after organizations.
// The server checks the passcode on every action; this page only keeps it for
// the current visit (sessionStorage), never in a file or a link.
var ADM = {
  pin: "", signedIn: false, busy: false, err: "", msg: "",
  orgs: null, original: null,
  view: "list",          // list | new | edit | pass | copy
  sel: null,             // link name of the organization being edited
  copyResult: null
};
try { ADM.pin = sessionStorage.getItem("dc.admin.pin") || ""; ADM.signedIn = !!ADM.pin; } catch (e) {}

var ADM_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
var ADM_RESERVED = ["admin", "api", "app", "assets", "static", "public", "help", "about", "login", "logout", "signup", "new",
  "index", "favicon", "icon", "manifest", "robots", "sitemap", "www", "dinkcup", "org", "orgs", "settings", "support"];

function admSlugFrom(name) {
  return String(name || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}
function admCopied() { return (ADM.orgs || []).some(function (o) { return !!o.copiedFromOriginal; }); }
function admOrg(slug) { return (ADM.orgs || []).filter(function (o) { return o.slug === slug; })[0] || null; }
function admVal(id) { var el = document.getElementById(id); return el ? el.value : ""; }
function admChecked(id) { var el = document.getElementById(id); return !!(el && el.checked); }

function admPost(body) {
  body.pin = ADM.pin;
  ADM.busy = true; ADM.err = ""; renderAdmin();
  return fetch("/api/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
    .then(function (x) {
      ADM.busy = false;
      if (x.status === 401) { admSignOut("Wrong passcode."); return null; }
      if (x.status === 429) { ADM.err = "Too many wrong passcodes. Wait 15 minutes and try again."; renderAdmin(); return null; }
      if (x.status === 403) { admSignOut((x.j && x.j.error) || "Not allowed."); return null; }
      if (x.status !== 200) { ADM.err = (x.j && x.j.error) || ("Something went wrong (" + x.status + ")."); renderAdmin(); return x.status === 409 ? x.j : null; }
      return x.j;
    })
    .catch(function () { ADM.busy = false; ADM.err = "No connection. Try again."; renderAdmin(); return null; });
}
function admSignOut(err) {
  ADM.pin = ""; ADM.signedIn = false; ADM.orgs = null; ADM.view = "list"; ADM.err = err || ""; ADM.msg = "";
  try { sessionStorage.removeItem("dc.admin.pin"); } catch (e) {}
  renderAdmin();
}
function admLoad() {
  return admPost({ action: "orgList" }).then(function (j) {
    if (j && j.orgs) { ADM.orgs = j.orgs; ADM.original = j.original || null; }
    renderAdmin(); return j;
  });
}

// ---- views ---------------------------------------------------------------------
function admHead(title, sub, back) {
  return '<div class="hd">' + (back ? '<button class="back" data-adm="list" aria-label="Back">‹</button>' : '') +
    '<div class="hdmain"><h1>' + title + '</h1><div class="sub">' + sub + '</div></div>' +
    (ADM.signedIn ? '<div class="tools"><button class="syncchip" data-adm="signout"><span>Sign out</span></button></div>' : '') + '</div>';
}
function admNotes() {
  return (ADM.err ? '<div class="ferr" role="alert">' + escDC(ADM.err) + '</div>' : '') +
    (ADM.msg ? '<div class="admok" role="status">' + escDC(ADM.msg) + '</div>' : '');
}
function admPassFields(label) {
  return '<div class="fsec two"><div><label for="admp1">' + label + '</label>' +
    '<input type="password" id="admp1" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="4 to 12 digits"></div>' +
    '<div><label for="admp2">Type it again</label>' +
    '<input type="password" id="admp2" inputmode="numeric" autocomplete="new-password" maxlength="12"></div></div>';
}
function viewAdmSignIn() {
  return admHead("DinkCup", "Administrator", false) + admNotes() +
    '<div class="hlpbox intro">Enter the DinkCup administrator passcode. It is the one set in Vercel as <b>DINKCUP_ADMIN_PASSCODE</b> — not a club’s passcode.</div>' +
    '<form class="admform" data-admform="signin" autocomplete="off">' +
    '<div class="fsec"><label for="admpin">Administrator passcode</label>' +
    '<input type="password" id="admpin" inputmode="numeric" autocomplete="current-password" maxlength="12"></div>' +
    '<button class="fbtn wide" type="submit"' + (ADM.busy ? ' disabled' : '') + '>' + (ADM.busy ? 'Checking…' : 'Sign in') + '</button></form>' +
    '<a class="dcfoot" href="/?clubs">‹ Back to DinkCup</a>';
}
function viewAdmList() {
  var h = admHead("Clubs", "DinkCup administrator", false) + admNotes();
  h += '<button class="cta" data-adm="new">+ New club</button>';
  if (ADM.orgs === null) return h + '<div class="empty">' + (ADM.busy ? 'Loading…' : 'Couldn’t load the list.') + '</div>' +
    (ADM.busy ? '' : '<button class="cta ghost" data-adm="reload">Try again</button>');
  if (!ADM.orgs.length) h += '<div class="empty">No clubs yet. Until one exists, the main address still shows the original Hills of Minneola site.</div>';
  ADM.orgs.forEach(function (o) {
    var where = [o.city, o.state].filter(Boolean).join(", ");
    var data = o.tournaments == null ? "No data yet" : o.tournaments + (o.tournaments === 1 ? " tournament" : " tournaments");
    h += '<div class="admorg">' +
      '<div class="admtop"><div><div class="tname">' + escDC(o.name) + '</div>' +
      '<div class="tmeta">' + escDC(location.host + "/" + o.slug) + (where ? ' · ' + escDC(where) : '') + '</div></div></div>' +
      '<div class="chips"><span class="chip' + (o.listed ? ' ev' : '') + '">' + (o.listed ? 'Listed' : 'Hidden') + '</span>' +
      (o.disabled ? '<span class="chip off">Disabled</span>' : '') +
      (o.inter ? '<span class="chip ev">Inter-club \u00b7 ' + (o.members || []).map(function (s) { var m = admOrg(s); return escDC(m ? m.name : s); }).join(', ') + '</span>' : '') +
      '<span class="chip">' + escDC(data) + '</span>' + (o.copiedFromOriginal ? '<span class="chip">Original data copied</span>' : '') + (o.hasPasscode ? '' : '<span class="chip">No passcode</span>') + '</div>' +
      '<div class="admacts">' +
      '<a class="tbtn go" href="/' + escDC(o.slug) + '">Open</a>' +
      '<button class="tbtn" data-adm="edit" data-slug="' + escDC(o.slug) + '">Edit</button>' +
      '<button class="tbtn" data-adm="pass" data-slug="' + escDC(o.slug) + '">Passcode</button>' +
      (o.tournaments == null && !admCopied() ? '<button class="tbtn" data-adm="copy" data-slug="' + escDC(o.slug) + '">Copy Hills data</button>' : '') +
      '</div></div>';
  });
  if (ADM.original && ADM.original.tournaments != null) {
    h += '<div class="empty small">The original Hills of Minneola data (the site before clubs) holds ' + ADM.original.tournaments +
      ' tournament' + (ADM.original.tournaments === 1 ? '' : 's') + '. It is kept as it is; copying it into a club only reads it.</div>';
  }
  h += '<a class="dcfoot" href="/?clubs">See the public list ›</a>';
  return h;
}
function viewAdmNew() {
  return admHead("New club", "DinkCup administrator", true) + admNotes() +
    '<form class="admform" data-admform="new" autocomplete="off">' +
    '<div class="fsec"><label for="admname">Name</label><input type="text" id="admname" maxlength="80" placeholder="e.g. Clermont Pickleball Club"></div>' +
    '<div class="fsec"><label for="admslug">Link name</label><input type="text" id="admslug" maxlength="40" autocapitalize="none" spellcheck="false" placeholder="clermont-pickleball-club">' +
    '<div class="fnote" id="admslugnote">Lowercase letters, numbers and dashes. The link can’t be changed later.</div></div>' +
    '<div class="fsec two" style="grid-template-columns:2fr 1fr"><div><label for="admcity">City</label><input type="text" id="admcity" maxlength="60"></div>' +
    '<div><label for="admstate">State</label><input type="text" id="admstate" maxlength="40"></div></div>' +
    '<div class="fsec check"><label><input type="checkbox" id="admlisted" checked> Show on the public list</label></div>' +
    admInterFields(null) + admPassFields("Organizer passcode") +
    '<div class="fnote">Give this passcode to the club’s organizers. It opens only this club. Write it down — it is stored scrambled and can’t be shown again, only replaced.</div>' +
    '<div class="facts"><button class="fbtn ghost" type="button" data-adm="list">Cancel</button>' +
    '<button class="fbtn" type="submit"' + (ADM.busy ? ' disabled' : '') + '>' + (ADM.busy ? 'Creating…' : 'Create club') + '</button></div></form>';
}
// Inter-club: a club whose tournaments are played between member clubs.
function admInterFields(o) {
  var d = ADM.draft || (ADM.draft = { inter: !!(o && o.inter), members: ((o && o.members) || []).slice() });
  var others = (ADM.orgs || []).filter(function (x) { return !x.inter && (!o || x.slug !== o.slug); });
  var memberOf = o ? (ADM.orgs || []).filter(function (x) { return x.inter && (x.members || []).indexOf(o.slug) >= 0; }) : [];
  if (memberOf.length) return '<div class="fnote">Member of ' + memberOf.map(function (x) { return escDC(x.name); }).join(', ') + ' (inter-club).</div>';
  var h = '<div class="fsec check"><label><input type="checkbox" data-admdraft="inter"' + (d.inter ? ' checked' : '') + '> Inter-club \u2014 tournaments between clubs</label></div>';
  if (!d.inter) return h;
  h += '<div class="fsec"><label>Member clubs</label>' + (others.length ? '<div class="admmembers">' + others.map(function (x) {
    return '<label class="admmem"><input type="checkbox" data-admdraft="member" value="' + escDC(x.slug) + '"' + (d.members.indexOf(x.slug) >= 0 ? ' checked' : '') + '> ' + escDC(x.name) + '</label>';
  }).join('') + '</div>' : '<div class="admfixed">No other clubs yet.</div>') +
    '<div class="fnote">Every team in this club\u2019s tournaments plays for one of these clubs. Name suggestions come from their player lists (names only \u2014 contact details stay in each club). Pick at least two.</div></div>';
  return h;
}
document.addEventListener("change", function (e) {
  if (DC.mode !== "admin" || !ADM.draft) return;
  var el = e.target.closest && e.target.closest("[data-admdraft]"); if (!el) return;
  if (el.getAttribute("data-admdraft") === "inter") { ADM.draft.inter = el.checked; return renderAdmin(); }
  var v = el.value, m = ADM.draft.members.filter(function (x) { return x !== v; });
  if (el.checked) m.push(v);
  ADM.draft.members = m;
});
function admInterBody() {
  var d = ADM.draft || {};
  return { inter: !!d.inter, members: d.inter ? (d.members || []).slice() : [] };
}
function admInterErr() {
  var d = ADM.draft || {};
  return d.inter && (d.members || []).length < 2 ? "Pick at least two member clubs." : "";
}
function viewAdmEdit() {
  var o = admOrg(ADM.sel); if (!o) { ADM.view = "list"; return viewAdmList(); }
  return admHead(escDC(o.name), "Edit club", true) + admNotes() +
    '<form class="admform" data-admform="edit" autocomplete="off">' +
    '<div class="fsec"><label for="admname">Name</label><input type="text" id="admname" maxlength="80" value="' + escDC(o.name) + '"></div>' +
    '<div class="fsec"><label>Link</label><div class="admfixed">' + escDC(location.host + "/" + o.slug) + '</div>' +
    '<div class="fnote">The link name can’t be changed: the club’s data is filed under it.</div></div>' +
    '<div class="fsec two" style="grid-template-columns:2fr 1fr"><div><label for="admcity">City</label><input type="text" id="admcity" maxlength="60" value="' + escDC(o.city) + '"></div>' +
    '<div><label for="admstate">State</label><input type="text" id="admstate" maxlength="40" value="' + escDC(o.state) + '"></div></div>' +
    '<div class="fsec check"><label><input type="checkbox" id="admlisted"' + (o.listed ? ' checked' : '') + '> Show on the public list</label></div>' +
    admInterFields(o) +
    '<div class="facts"><button class="fbtn ghost" type="button" data-adm="list">Cancel</button>' +
    '<button class="fbtn" type="submit"' + (ADM.busy ? ' disabled' : '') + '>' + (ADM.busy ? 'Saving…' : 'Save') + '</button></div></form>' +
    '<div class="lbl rule">Club status</div><div class="admform">' +
    (o.disabled
      ? '<div class="fnote bad">Disabled. The club is hidden from the list and its pages, organizers included, open only with the DinkCup administrator passcode.</div>' +
        '<button class="fbtn wide" type="button" data-adm="enable" data-slug="' + escDC(o.slug) + '">Enable club</button>'
      : '<div class="fnote">Disabling hides the club from the list and closes its pages to everyone, its organizers included, until you enable it again. Nothing is deleted.</div>' +
        '<button class="fbtn ghost wide" type="button" data-adm="disable" data-slug="' + escDC(o.slug) + '">Disable club</button>') + '</div>' +
    '<div class="lbl rule">Delete club</div><div class="admform">' +
    (o.copiedFromOriginal
      ? '<div class="fnote">This club holds the original Hills of Minneola data and the old address forwards to it, so it can\u2019t be deleted here.</div>'
      : '<div class="fnote bad">Deletes the club and everything in it \u2014 tournaments, teams, scores, waivers, players, backups \u2014 permanently. This can\u2019t be undone. To confirm, type the link name <b>' + escDC(o.slug) + '</b>.</div>' +
        '<div class="fsec"><label for="admdel">Link name</label><input type="text" id="admdel" autocapitalize="none" spellcheck="false" autocomplete="off" placeholder="' + escDC(o.slug) + '"></div>' +
        '<button class="fbtn ghost wide danger" type="button" data-adm="delete" data-slug="' + escDC(o.slug) + '">Delete club permanently</button>') + '</div>';
}
function viewAdmPass() {
  var o = admOrg(ADM.sel); if (!o) { ADM.view = "list"; return viewAdmList(); }
  return admHead(escDC(o.name), "New organizer passcode", true) + admNotes() +
    '<div class="hlpbox intro">The old passcode stops working at once, and anyone signed in with it is asked again. Results passcodes on tournaments don’t change.</div>' +
    '<form class="admform" data-admform="pass" autocomplete="off">' + admPassFields("New organizer passcode") +
    '<div class="facts"><button class="fbtn ghost" type="button" data-adm="list">Cancel</button>' +
    '<button class="fbtn" type="submit"' + (ADM.busy ? ' disabled' : '') + '>' + (ADM.busy ? 'Saving…' : 'Set passcode') + '</button></div></form>';
}
function admCountRows(a, b) {
  var labels = [["tournaments", "Tournaments"], ["events", "Divisions"], ["teams", "Teams / players"], ["results", "Scores"], ["waivers", "Waivers"],
    ["notes", "Comments"], ["eventTypes", "Event types"], ["directors", "Directors"], ["themes", "Themes"]];
  return '<div class="admcmp"><div class="admcr h"><span></span><b>Original</b><b>Copy</b></div>' + labels.map(function (l) {
    var x = a ? a[l[0]] : "", y = b ? b[l[0]] : "", same = x === y;
    return '<div class="admcr' + (same ? '' : ' diff') + '"><span>' + l[1] + '</span><b>' + x + '</b><b>' + y + (same ? '' : ' ≠') + '</b></div>';
  }).join("") + '</div>';
}
function viewAdmCopy() {
  var o = admOrg(ADM.sel); if (!o && !ADM.copyResult) { ADM.view = "list"; return viewAdmList(); }
  var name = o ? o.name : ADM.sel;
  var h = admHead(escDC(name), "Copy the original Hills data", true) + admNotes();
  var r = ADM.copyResult;
  if (r && r.ok) {
    h += '<div class="admok big">' + (r.same ? '✓ Copied. Every count matches the original.' : 'Copied, but some counts differ — check before going live.') + '</div>' + admCountRows(r.original, r.copy) +
      '<div class="empty small">The original data is unchanged. Next: open the club and check a tournament or two.</div>' +
      '<div class="facts"><button class="fbtn ghost" type="button" data-adm="list">Back to list</button><a class="fbtn" href="/' + escDC(ADM.sel) + '">Open ' + escDC(name) + '</a></div>';
    return h;
  }
  if (r && r.original) h += admCountRows(r.original, r.copy);
  h += '<div class="hlpbox intro">This copies everything from the original Hills of Minneola site — tournaments, teams, scores, waivers, comments, event types, directors and themes — into <b>' + escDC(name) + '</b>.</div>' +
    '<ul class="hlplist admlist"><li>The original is only read. It stays exactly as it is.</li><li>Only works while this club has no data of its own.</li>' +
    '<li>Afterwards both sets of counts are shown side by side.</li>' +
    '<li>From then on the original site takes no more changes, and anyone opening it (or a page left open on it) is sent to <b>' + escDC(location.host + "/" + ADM.sel) + '</b>.</li><li>Organizers then sign in with <b>this club’s</b> passcode; tournament results passcodes come across unchanged.</li></ul>' +
    '<div class="facts"><button class="fbtn ghost" type="button" data-adm="list">Cancel</button>' +
    '<button class="fbtn" type="button" data-adm="docopy"' + (ADM.busy ? ' disabled' : '') + '>' + (ADM.busy ? 'Copying…' : 'Copy now') + '</button></div>';
  return h;
}
function renderAdmin() {
  var h;
  if (!ADM.signedIn) h = viewAdmSignIn();
  else if (ADM.view === "new") h = viewAdmNew();
  else if (ADM.view === "edit") h = viewAdmEdit();
  else if (ADM.view === "pass") h = viewAdmPass();
  else if (ADM.view === "copy") h = viewAdmCopy();
  else h = viewAdmList();
  // Keep what was typed when the screen redraws (e.g. "Creating…").
  var keep = {};
  ["admname", "admslug", "admcity", "admstate", "admpin", "admp1", "admp2"].forEach(function (id) { var el = document.getElementById(id); if (el) keep[id] = el.value; });
  var keepChk = document.getElementById("admlisted"), keepChkVal = keepChk ? keepChk.checked : null;
  var focus = document.activeElement && document.activeElement.id;
  dcTitle();
  document.getElementById("app").innerHTML = h;
  Object.keys(keep).forEach(function (id) { var el = document.getElementById(id); if (el && el.value === "" && keep[id]) el.value = keep[id]; });
  if (keepChkVal !== null) { var c = document.getElementById("admlisted"); if (c && (ADM.view === "new")) c.checked = keepChkVal; }
  if (focus) { var f = document.getElementById(focus); if (f) f.focus(); }
  else if (!ADM.signedIn) { var p = document.getElementById("admpin"); if (p) p.focus(); }
  if (ADM.signedIn && ADM.orgs === null && !ADM.busy && !ADM.loadTried) { ADM.loadTried = true; admLoad(); }
}

// ---- actions -------------------------------------------------------------------
function admGo(view, slug) {
  ADM.view = view; ADM.sel = slug || null; ADM.err = ""; ADM.msg = ""; ADM.copyResult = null; ADM.draft = null;
  window.scrollTo(0, 0); renderAdmin();
}
function admCheckPass() {
  var a = admVal("admp1").trim(), b = admVal("admp2").trim();
  if (!/^\d{4,12}$/.test(a)) return "The passcode must be 4 to 12 digits.";
  if (a !== b) return "The two passcodes don’t match.";
  return "";
}
document.addEventListener("click", function (e) {
  if (DC.mode !== "admin") return;
  var b = e.target.closest && e.target.closest("[data-adm]"); if (!b || b.disabled) return;
  var a = b.getAttribute("data-adm"), slug = b.getAttribute("data-slug");
  if (a === "signout") return admSignOut("");
  if (a === "reload") { ADM.loadTried = false; ADM.err = ""; return admLoad(); }
  if (a === "list") { var back = ADM.view !== "list"; admGo("list"); if (back) admLoad(); return; }
  if (a === "new" || a === "edit" || a === "pass" || a === "copy") return admGo(a, slug);
  if (a === "disable" || a === "enable") {
    var dis = a === "disable";
    return admPost({ action: "orgUpdate", slug: slug, disabled: dis }).then(function (j) {
      if (!j || !j.ok) return;
      ADM.err = ""; ADM.msg = (j.org.name || slug) + (dis ? " is disabled." : " is enabled again."); admLoad();
    });
  }
  if (a === "delete") {
    var typed = admVal("admdel").trim().toLowerCase();
    if (typed !== slug) { ADM.err = "Type the link name exactly to confirm: " + slug; ADM.msg = ""; return renderAdmin(); }
    var nm = (admOrg(slug) || {}).name || slug;
    return admPost({ action: "orgDelete", slug: slug, confirm: typed }).then(function (j) {
      if (!j || !j.ok) return;
      admGo("list"); ADM.msg = "Deleted " + nm + " and all its data."; admLoad();
    });
  }
  if (a === "docopy") {
    var target = ADM.sel;
    admPost({ action: "orgCopyLegacy", slug: target }).then(function (j) {
      if (j) { ADM.copyResult = j; if (j.ok) ADM.err = ""; renderAdmin(); }
      if (j && j.ok) admPost({ action: "orgList" }).then(function (l) { if (l && l.orgs) { ADM.orgs = l.orgs; ADM.original = l.original; } renderAdmin(); });
    });
  }
});
document.addEventListener("input", function (e) {
  if (DC.mode !== "admin") return;
  var id = e.target && e.target.id;
  if (id === "admname" && ADM.view === "new") {
    var s = document.getElementById("admslug");
    if (s && (!s.value || s.getAttribute("data-auto") === "1")) { s.value = admSlugFrom(e.target.value); s.setAttribute("data-auto", "1"); }
    admSlugNote();
  } else if (id === "admslug") { e.target.setAttribute("data-auto", e.target.value ? "0" : "1"); admSlugNote(); }
  else if (id === "admp1" || id === "admp2" || id === "admpin") { var v = e.target.value.replace(/\D/g, ""); if (v !== e.target.value) e.target.value = v; }
});
function admSlugNote() {
  var n = document.getElementById("admslugnote"); if (!n) return;
  var v = admVal("admslug").trim();
  var bad = v && (!ADM_SLUG.test(v) ? "Only lowercase letters, numbers and dashes (not at the start or end)."
    : ADM_RESERVED.indexOf(v) >= 0 ? "That link name is reserved." : admOrg(v) ? "Another club already uses that link name." : "");
  n.className = "fnote" + (bad ? " bad" : "");
  n.textContent = bad || (v ? "Link: " + location.host + "/" + v + " — can’t be changed later." : "Lowercase letters, numbers and dashes. The link can’t be changed later.");
}
document.addEventListener("submit", function (e) {
  if (DC.mode !== "admin") return;
  var f = e.target.closest && e.target.closest("[data-admform]"); if (!f) return;
  e.preventDefault();
  if (ADM.busy) return;
  var kind = f.getAttribute("data-admform");
  ADM.msg = "";
  if (kind === "signin") {
    var p = admVal("admpin").trim();
    if (!/^\d{4,12}$/.test(p)) { ADM.err = "Enter 4 to 12 digits."; return renderAdmin(); }
    ADM.pin = p;
    return admPost({ action: "orgCheck" }).then(function (j) {
      if (!j || !j.ok) return;
      ADM.signedIn = true; ADM.err = ""; ADM.loadTried = false;
      try { sessionStorage.setItem("dc.admin.pin", ADM.pin); } catch (x) {}
      renderAdmin();
    });
  }
  if (kind === "new") {
    var name = admVal("admname").trim(), slug = admVal("admslug").trim().toLowerCase();
    var err = !name ? "Give the club a name." : !ADM_SLUG.test(slug) ? "Check the link name: lowercase letters, numbers and dashes."
      : ADM_RESERVED.indexOf(slug) >= 0 ? "That link name is reserved." : admInterErr() || admCheckPass();
    if (err) { ADM.err = err; return renderAdmin(); }
    var ib = admInterBody();
    return admPost({ action: "orgCreate", slug: slug, name: name, city: admVal("admcity").trim(), state: admVal("admstate").trim(),
      listed: admChecked("admlisted"), passcode: admVal("admp1").trim(), inter: ib.inter, members: ib.members }).then(function (j) {
      if (!j || !j.ok) return;
      admGo("list"); ADM.msg = "Created " + name + " — " + location.host + "/" + slug; admLoad();
    });
  }
  if (kind === "edit") {
    var nm = admVal("admname").trim();
    if (!nm) { ADM.err = "Give the club a name."; return renderAdmin(); }
    var ie = admInterErr(); if (ie) { ADM.err = ie; return renderAdmin(); }
    var upd = { action: "orgUpdate", slug: ADM.sel, name: nm, city: admVal("admcity").trim(), state: admVal("admstate").trim(), listed: admChecked("admlisted") };
    var eo = admOrg(ADM.sel);
    if (ADM.draft && !(eo && (ADM.orgs || []).some(function (x) { return x.inter && (x.members || []).indexOf(eo.slug) >= 0; }))) { var ib2 = admInterBody(); upd.inter = ib2.inter; upd.members = ib2.members; }
    return admPost(upd)
      .then(function (j) { if (!j || !j.ok) return; admGo("list"); ADM.msg = "Saved " + nm + "."; admLoad(); });
  }
  if (kind === "pass") {
    var pe = admCheckPass(); if (pe) { ADM.err = pe; return renderAdmin(); }
    var o = admOrg(ADM.sel);
    return admPost({ action: "orgSetPasscode", slug: ADM.sel, passcode: admVal("admp1").trim() })
      .then(function (j) { if (!j || !j.ok) return; admGo("list"); ADM.msg = "New passcode set for " + (o ? o.name : ADM.sel) + "."; admLoad(); });
  }
});
