/* Vroommate shell -- window.VR.shell
   Renders the shared prototype banner, nav bar, persona header, and the
   per-screen footer requirement-ID note. Depends on VR.model. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  var M = window.VR.model;

  var NAV = [
    { href: "index.html", label: "Home" },
    { href: "profile.html", label: "Profile" },
    { href: "post.html", label: "Post" },
    { href: "board.html", label: "Board" },
    { href: "matches.html", label: "Matches" },
    { href: "summary.html", label: "Summary" },
    { href: "how-it-works.html", label: "How it works" }
  ];

  var BANNER = "PROTOTYPE -- no real payments, synthetic data only";

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function currentFile() {
    var parts = location.pathname.split("/");
    var f = parts[parts.length - 1];
    return f || "index.html";
  }

  function bannerHTML() {
    return '<div class="vr-banner" role="note">' + BANNER + "</div>";
  }

  function navHTML() {
    var here = currentFile();
    var links = NAV.map(function (n) {
      var cur = n.href === here ? ' aria-current="page"' : "";
      return '<a href="' + n.href + '"' + cur + ">" + esc(n.label) + "</a>";
    }).join("");
    return '<nav class="vr-nav" aria-label="Primary">' + links + "</nav>";
  }

  function personaHTML() {
    var user = M.getActiveUser();
    if (!user) {
      return '<div class="vr-persona"><span class="vr-none">No persona selected ' +
        '-- choose one on the Profile screen (this replaces a login).</span></div>';
    }
    var schools = M.all(window.VR.storage.KEYS.schools);
    var schoolName = user.schoolId;
    for (var i = 0; i < schools.length; i++) {
      if (schools[i].schoolId === user.schoolId) schoolName = schools[i].name;
    }
    return '<div class="vr-persona">' +
      '<span>Acting as</span>' +
      '<span class="vr-chip">' + esc(user.displayName) + "</span>" +
      '<span class="vr-muted">' + esc(schoolName) + "</span>" +
      '<span class="vr-role">' + esc(user.role.toLowerCase()) + "</span>" +
      "</div>";
  }

  // Mount banner + nav + persona header into the top of the page.
  function mountHeader(targetId) {
    var el = document.getElementById(targetId || "vr-header");
    if (!el) return;
    el.innerHTML = bannerHTML() + navHTML() + personaHTML();
  }

  // Footer requirement-ID note (NFR-06).
  function mountFooter(targetId, ids) {
    var el = document.getElementById(targetId || "vr-footer");
    if (!el) return;
    el.className = "vr-footer";
    el.innerHTML = "Implements: " + esc((ids || []).join(", ")) +
      ' &middot; <a href="how-it-works.html">How this system works</a>';
  }

  window.VR.shell = {
    BANNER: BANNER,
    mountHeader: mountHeader,
    mountFooter: mountFooter,
    esc: esc
  };
})();
