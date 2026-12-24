// DinkCup organizations: which organization this page is for, and the landing page.
//
//   /                      -> the DinkCup landing page (list + search) once any
//                             organization exists; until then, the original site.
//   /<link-name>           -> that organization's tournaments.
//
// Everything the browser keeps (saved copy, passcode for this visit) is kept per
// organization, so a passcode typed for one organization is never sent to another.
var DC = (function () {
  var path = location.pathname.replace(/\/+$/, "").toLowerCase();
  var m = /^\/([a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)$/.exec(path);
  var org = m ? m[1] : null;
  var admin = org === "admin";     // dinkcup.com/admin: the administrator screens
  if (admin) org = null;
  var name = "";
  try { if (org) name = localStorage.getItem("dc." + org + ".name") || ""; } catch (e) {}
  var rootMode = "";
  try { rootMode = localStorage.getItem("dc.root") || ""; } catch (e) {}
  // Tidy the address (capitals, trailing slash) without reloading.
  if (admin && location.pathname !== "/admin") { try { history.replaceState(null, "", "/admin"); } catch (e) {} }
  // dinkcup.com on its own goes straight to the club this phone opened last.
  // "/?clubs" (the "All clubs" links) always shows the list.
  var leaving = false;
  if (!org && !admin && path === "" && !location.search) {
    var last = "";
    try { last = localStorage.getItem("dc.lastClub") || ""; } catch (e) {}
    if (/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(last) && last !== "admin") { leaving = true; location.replace("/" + last); }
  }
  if (org && location.pathname !== "/" + org) { try { history.replaceState(null, "", "/" + org + location.search + location.hash); } catch (e) {} }
  return {
    org: org,                 // link name, or null on "/"
    name: name,               // organization's display name (cached until the server answers)
    city: "", state: "",
    // "org": an organization's page. "landing": the list. "legacy": the original single site.
    // On "/" the choice waits for the server; a cached answer is used meanwhile.
    mode: admin ? "admin" : org ? "org" : (rootMode === "landing" ? "landing" : rootMode === "legacy" ? "legacy" : "deciding"),
    notFound: false,
    leaving: leaving,         // on our way to the last club; draw nothing
    orgs: null, orgsErr: false, q: ""
  };
})();

// Browser storage names. The original site keeps its old names, so nothing it saved is lost.
function dcKey(k) { return DC.org ? "dc." + DC.org + "." + k : "hom." + k; }
function dcApi(extra) {
  var q = [];
  if (DC.org) q.push("org=" + encodeURIComponent(DC.org));
  if (extra) q.push(extra);
  return "/api/data" + (q.length ? "?" + q.join("&") : "");
}
function dcSetOrg(o) {
  if (!o || !DC.org) return;
  DC.name = o.name || DC.name; DC.city = o.city || ""; DC.state = o.state || "";
  DC.inter = !!o.inter; DC.members = o.inter ? (o.members || []) : [];
  if (DC.inter && typeof icLoad === "function") icLoad();
  try { localStorage.setItem("dc." + DC.org + ".name", DC.name); localStorage.setItem("dc.lastClub", DC.org); } catch (e) {}
  dcTitle();
}
// Browser tab title. Every DinkCup page ends with "DinkCup Tournament"; the
// original Hills site keeps its old title until it moves into an organization.
var DC_BRAND = "DinkCup Tournament";
function dcTitle() {
  var parts = [];
  if (DC.mode === "legacy") { document.title = "Pickleball Tournaments \u2014 Hills of Minneola"; return; }
  if (DC.notFound) parts.push("Not found");
  else if (DC.mode === "org") {
    var t = typeof tour === "function" && typeof S !== "undefined" && S.screen !== "home" && S.screen !== "help" ? tour() : null;
    if (t && t.name) parts.push(t.name);
    else if (typeof S !== "undefined" && S.screen === "help") parts.push("How to use");
    parts.push(DC.name || "Tournaments");
  }
  else if (DC.mode === "admin") parts.push("Administrator");
  else if (DC.mode === "landing") parts.push("Find your club");
  parts.push(DC_BRAND);
  var title = parts.join(" \u00b7 ");
  if (document.title !== title) document.title = title;
}
// The original site has moved into an organization: go there, keeping ?waiver= etc.
function dcFollowMove(slug) {
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(String(slug))) return;
  try { localStorage.setItem("dc.root", "landing"); } catch (e) {}
  location.replace("/" + slug + location.search);
}
// Subtitle used on the home screen.
function dcHomeSub() {
  if (DC.mode === "org") return "Pickleball tournaments · Pick an event";
  return "Hills of Minneola · Pick an event";
}
function escDC(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
}

// ---- landing page -----------------------------------------------------------
function dcOrgCards() {
  var q = DC.q.trim().toLowerCase();
  var list = (DC.orgs || []).filter(function (o) {
    return !q || (o.name + " " + o.city + " " + o.state + " " + o.slug).toLowerCase().indexOf(q) >= 0;
  });
  if (!list.length) return '<div class="empty">' + (q ? "No club matches “" + escDC(DC.q.trim()) + "”." : "No clubs yet.") + '</div>';
  return list.map(function (o) {
    var where = [o.city, o.state].filter(Boolean).join(", ");
    return '<a class="orgcard" href="/' + escDC(o.slug) + '">' +
      '<span class="orgname">' + escDC(o.name) + '</span>' +
      (where ? '<span class="orgwhere">' + escDC(where) + '</span>' : '') +
      '<span class="orggo" aria-hidden="true">›</span></a>';
  }).join("");
}
function viewLanding() {
  var h = '<div class="hd"><div class="hdmain"><h1>DinkCup</h1><div class="sub">Pickleball tournaments · Find your club</div></div></div>';
  h += '<div class="hlpbox intro">Schedules, pools, brackets and live scores for pickleball clubs and communities. Pick your club to see its tournaments.</div>';
  if (DC.orgs === null && !DC.orgsErr) {
    h += '<div class="empty">Loading clubs…</div>';
  } else if (DC.orgsErr && !DC.orgs) {
    h += '<div class="empty">Couldn’t load the list. Check your connection.</div><button class="cta ghost" data-dc="retry">Try again</button>';
  } else {
    h += '<div class="fsec orgsearch"><label for="dcq">Find your club</label>' +
      '<input type="search" id="dcq" data-dcq="1" autocomplete="off" placeholder="Name or city" value="' + escDC(DC.q) + '"></div>';
    h += '<div class="lbl">Clubs</div><div id="dcorgs">' + dcOrgCards() + '</div>';
    h += '<div class="empty small">Don’t see yours? Some clubs aren’t listed — ask your organizer for its link.</div>';
  }
  return h;
}
function viewOrgNotFound() {
  try { if (localStorage.getItem("dc.lastClub") === DC.org) localStorage.removeItem("dc.lastClub"); } catch (e) {}
  return '<div class="hd"><div class="hdmain"><h1>Not found</h1><div class="sub">DinkCup</div></div></div>' +
    '<div class="empty">There’s no club at <b>/' + escDC(DC.org) + '</b>. Check the link, or choose from the list.</div>' +
    '<a class="cta" href="/?clubs">See all clubs</a>';
}
function viewOrgDisabled() {
  return '<div class="hd"><div class="hdmain"><h1>' + (DC.name ? escDC(DC.name) : "Club") + '</h1><div class="sub">DinkCup</div></div></div>' +
    '<div class="empty">This club is not available right now.</div>' +
    '<a class="cta" href="/?clubs">See all clubs</a>' +
    '<button type="button" class="linkbtn cmtsignin" data-dc="adminopen">DinkCup administrator</button>';
}
function renderDC() {
  if (DC.mode === "admin") return renderAdmin();
  var h = DC.notFound ? viewOrgNotFound() : DC.mode === "deciding" ? '<div class="hd"><div class="hdmain"><h1>DinkCup</h1><div class="sub">Loading…</div></div></div>' : viewLanding();
  if (typeof applyTheme === "function" && typeof currentTheme === "function") { try { applyTheme(currentTheme()); } catch (e) {} }
  dcTitle();
  var app = document.getElementById("app");
  var hadFocus = document.activeElement && document.activeElement.id === "dcq";
  app.innerHTML = h;
  if (hadFocus) { var i = document.getElementById("dcq"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}
function dcLoadOrgs() {
  return fetch("/api/data?orgs=1", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (d) { DC.orgs = (d && d.orgs) || []; DC.orgsErr = false; return DC.orgs; })
    .catch(function () { DC.orgsErr = true; return null; });
}
document.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-dcq]"); if (!el) return;
  DC.q = el.value;
  var box = document.getElementById("dcorgs"); if (box) box.innerHTML = dcOrgCards();
});
document.addEventListener("click", function (e) {
  var s = e.target.closest && e.target.closest('[data-dc="signin"],[data-dc="signout"],[data-dc="adminopen"]'); if (!s) return;
  if (s.getAttribute("data-dc") === "signin") return needPin(function () { render(); });
  if (s.getAttribute("data-dc") === "signout") {
    S.unlocked = false; S.scorer = false; S.pinUsed = ""; S.scorerFor = "";
    try { ["unlocked", "pin", "role", "scoreTour"].forEach(function (k) { sessionStorage.removeItem(dcKey(k)); }); } catch (x) {}
    S.screen = "home"; S.tourId = null; return load(true).then(function () { render(); toast("Signed out"); });
  }
  // A disabled club: only the DinkCup administrator passcode opens it.
  needPin(function () { DC.disabled = false; load(true).then(function () { render(); }); });
});
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest('[data-dc="retry"]'); if (!b) return;
  DC.orgsErr = false; DC.orgs = null; renderDC();
  dcLoadOrgs().then(renderDC);
});
