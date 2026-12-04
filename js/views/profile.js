/* Vroommate profile view -- window.VR.views.profile
   F1 Register & verify (FR-01, FR-02), F7 persona select + role switch (FR-15, FR-11).
   Depends on VR.storage, VR.model, VR.rules, VR.shell. No network. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  window.VR.views = window.VR.views || {};
  var S = window.VR.storage, M = window.VR.model, R = window.VR.rules, SH = window.VR.shell;

  function esc(s) { return SH.esc(s); }

  function schoolName(schoolId) {
    var schools = M.all(S.KEYS.schools);
    for (var i = 0; i < schools.length; i++) {
      if (schools[i].schoolId === schoolId) return schools[i].name;
    }
    return schoolId;
  }

  // ----- open-commitment helpers for the role switch (FR-11 via FR-16) -----
  function openListingsFor(userId) {
    return M.all(S.KEYS.listings).filter(function (l) {
      return l.posterId === userId && l.status === "OPEN";
    });
  }
  function openMatchesFor(userId) {
    return M.all(S.KEYS.matches).filter(function (m) {
      if (m.riderId !== userId && m.driverId !== userId) return false;
      return M.deriveMatchState(m).bucket === "OPEN";
    });
  }
  function blockingLabel(userId) {
    var l = openListingsFor(userId)[0];
    if (l) return "an open listing to " + l.destinationTown;
    var m = openMatchesFor(userId)[0];
    if (m) return "an open match (" + M.matchDisplayStatus(m) + ")";
    return null;
  }

  // ---------------- render ----------------
  function render() {
    renderPersona();
    renderSwitch();
    renderCreate();
  }

  // FR-15 persona selector
  function renderPersona() {
    var el = document.getElementById("vr-persona-list");
    if (!el) return;
    var users = M.all(S.KEYS.users);
    var active = M.getActiveUser();
    var rows = users.map(function (u) {
      var isActive = active && active.userId === u.userId;
      return '<tr>' +
        '<td>' + esc(u.displayName) + "</td>" +
        '<td>' + esc(schoolName(u.schoolId)) + "</td>" +
        '<td style="text-transform:capitalize">' + esc(u.role.toLowerCase()) + "</td>" +
        '<td>' + (isActive
          ? '<strong class="vr-muted">active</strong>'
          : '<button type="button" class="vr-secondary" data-pick="' + esc(u.userId) + '">Act as this user</button>') +
        "</td></tr>";
    }).join("");
    el.innerHTML =
      '<p class="vr-muted">This selector replaces a login screen in this prototype. It performs no ' +
      'credential check -- it only chooses which seeded user you are acting as.</p>' +
      '<table style="width:100%;border-collapse:collapse">' +
      '<thead><tr><th style="text-align:left">Name</th><th style="text-align:left">School</th>' +
      '<th style="text-align:left">Role</th><th></th></tr></thead><tbody>' + rows + "</tbody></table>";

    el.querySelectorAll("button[data-pick]").forEach(function (b) {
      b.addEventListener("click", function () {
        M.setActiveUser(b.getAttribute("data-pick"));   // write activeUserId to vr_meta (D6)
        SH.mountHeader();
        render();
      });
    });
  }

  // F7 role switch (FR-11)
  function renderSwitch() {
    var el = document.getElementById("vr-switch");
    if (!el) return;
    var user = M.getActiveUser();
    if (!user) { el.innerHTML = '<p class="vr-muted">Pick a persona above to switch roles.</p>'; return; }
    var target = user.role === "RIDER" ? "DRIVER" : "RIDER";
    el.innerHTML =
      '<p>You are a <strong style="text-transform:capitalize">' + esc(user.role.toLowerCase()) +
      '</strong>. You may switch to <strong style="text-transform:capitalize">' + target.toLowerCase() +
      '</strong> only with no open listing or open match (BR-02).</p>' +
      '<div id="vr-switch-msg" aria-live="polite"></div>' +
      '<button type="button" id="vr-switch-btn">Switch to ' + target.toLowerCase() + "</button>";

    document.getElementById("vr-switch-btn").addEventListener("click", function () {
      var msg = document.getElementById("vr-switch-msg");
      var res = R.roleSwitchAllowed(openListingsFor(user.userId), openMatchesFor(user.userId),
        blockingLabel(user.userId));
      if (!res.ok) {
        msg.className = "vr-error"; msg.textContent = res.message; return;
      }
      M.update(S.KEYS.users, user.userId, "userId", { role: target });
      SH.mountHeader();
      render();
      var m2 = document.getElementById("vr-switch-msg");
      if (m2) { m2.className = "vr-ok"; m2.textContent = "Role switched to " + target.toLowerCase() + "."; }
    });
  }

  // F1 register & verify (FR-01, FR-02)
  function renderCreate() {
    var form = document.getElementById("vr-create");
    if (!form) return;
    form.addEventListener("submit", onCreate);
    // live ID preview without storing the image (NFR-04)
    var file = document.getElementById("vr-id");
    var prev = document.getElementById("vr-id-preview");
    file.addEventListener("change", function () {
      prev.innerHTML = "";
      var f = file.files && file.files[0];
      if (!f) return;
      if (f.type && f.type.indexOf("image/") === 0) {
        var url = URL.createObjectURL(f);
        prev.innerHTML = '<img src="' + url + '" alt="ID preview" style="max-height:120px;border-radius:8px" />' +
          '<div class="vr-muted">Preview only -- the image is never stored.</div>';
      }
    });
  }

  function err(msg) {
    var e = document.getElementById("vr-create-msg");
    e.className = "vr-error"; e.textContent = msg;
  }

  function onCreate(ev) {
    ev.preventDefault();
    var email = document.getElementById("vr-email").value.trim();
    var name = document.getElementById("vr-name").value.trim();
    var hometown = document.getElementById("vr-hometown").value.trim();
    var role = document.getElementById("vr-role").value;
    var fileInput = document.getElementById("vr-id");
    var file = fileInput.files && fileInput.files[0];

    // validate: email syntax
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return err("Enter a valid email address, e.g. you@northlake.edu.");
    }
    // FR-02 / BR-09: domain must be an approved school
    var domain = email.split("@")[1].toLowerCase();
    var schools = M.all(S.KEYS.schools);
    var schoolRes = R.approvedSchool(domain, schools);
    if (!schoolRes.ok) return err(schoolRes.message);
    // hometown required
    if (!hometown) return err("Enter your hometown.");
    // ID file: image under 5 MB
    if (!file) return err("Choose your university ID photo.");
    if (file.type.indexOf("image/") !== 0) return err("The ID file must be an image.");
    if (file.size > 5 * 1024 * 1024) return err("The ID image must be under 5 MB.");

    // derive schoolId from domain
    var schoolId = null;
    for (var i = 0; i < schools.length; i++) {
      if (schools[i].emailDomain.toLowerCase() === domain) schoolId = schools[i].schoolId;
    }

    // store -- filename + boolean only, NEVER the image (NFR-04)
    var user = {
      userId: M.genId("usr"),
      displayName: name || email.split("@")[0],
      email: email,
      schoolId: schoolId,
      hometown: hometown,
      role: role,
      verificationStatus: "Verified",
      idFileName: file.name,
      idOnFile: true,
      createdAt: new Date().toISOString()
    };
    M.insert(S.KEYS.users, user);
    M.setActiveUser(user.userId);   // set new user active, then route to board (FR-01)
    window.location.href = "board.html";
  }

  window.VR.views.profile = { render: render };
})();
