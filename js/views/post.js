/* Vroommate post view -- window.VR.views.post
   F2 Post a listing: driver trip (FR-03) or rider request (FR-04), by active role (BR-01).
   Depends on VR.storage, VR.model, VR.shell. No network. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  window.VR.views = window.VR.views || {};
  var S = window.VR.storage, M = window.VR.model, SH = window.VR.shell;

  function render() {
    var host = document.getElementById("vr-post");
    if (!host) return;
    var user = M.getActiveUser();
    if (!user) {
      host.innerHTML = '<div class="vr-error">No persona selected. ' +
        '<a href="profile.html">Choose a persona</a> before posting.</div>';
      return;
    }
    if (user.role === "DRIVER") renderTripForm(host, user);
    else renderRequestForm(host, user);
  }

  function msgError(text) {
    var e = document.getElementById("vr-post-msg");
    e.className = "vr-error"; e.textContent = text;
  }
  function msgOk(text) {
    var e = document.getElementById("vr-post-msg");
    e.className = "vr-ok"; e.textContent = text;
  }

  function todayISO() { return M.todayISO(); }

  // ---------- driver trip (FR-03) ----------
  function renderTripForm(host, user) {
    host.innerHTML =
      '<p>You are posting as a <strong>driver</strong>. Riders at your school will see this trip.</p>' +
      '<div id="vr-post-msg" role="alert" aria-live="assertive"></div>' +
      '<form id="vr-form" novalidate>' +
      field("vr-origin", "Origin campus", 'type="text" placeholder="e.g. Northlake Main Gate"') +
      field("vr-dest", "Destination town", 'type="text" placeholder="e.g. Columbus"') +
      field("vr-waypoints", "Waypoint towns you pass through (0-5, comma separated)",
            'type="text" placeholder="e.g. Springfield, Dayton"') +
      field("vr-date", "Departure date", 'type="date" min="' + todayISO() + '"') +
      field("vr-seats", "Open seats (1-6)", 'type="number" min="1" max="6" value="1"') +
      field("vr-suggest", "Suggested gas contribution ($)", 'type="number" min="0" step="1" value="30"') +
      '<p></p><button type="submit">Post trip</button></form>';

    document.getElementById("vr-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var origin = val("vr-origin");
      var dest = val("vr-dest");
      var wpRaw = val("vr-waypoints");
      var date = val("vr-date");
      var seats = parseInt(val("vr-seats"), 10);
      var suggest = parseFloat(val("vr-suggest"));

      if (user.verificationStatus !== "Verified") return msgError("Only a Verified user may post.");
      if (!dest) return msgError("Destination town is required.");
      if (!date || date < todayISO()) return msgError("Departure date must be today or later.");
      if (!(seats >= 1 && seats <= 6)) return msgError("Seats must be between 1 and 6.");
      if (isNaN(suggest) || suggest < 0) return msgError("Suggested contribution must be 0 or more.");

      var waypoints = wpRaw ? wpRaw.split(",").map(function (s) { return s.trim(); })
        .filter(function (s) { return s.length; }) : [];
      if (waypoints.length > 5) return msgError("At most 5 waypoint towns.");

      var listing = {
        listingId: M.genId("lst"),
        posterId: user.userId,
        schoolId: user.schoolId,
        type: "TRIP",
        originCampus: origin,
        destinationTown: dest,
        waypoints: waypoints,
        departureDate: date,
        seatsTotal: seats,
        seatsRemaining: seats,
        maxContribution: null,
        suggestedContribution: suggest,
        status: "OPEN",
        createdAt: new Date().toISOString()
      };
      M.insert(S.KEYS.listings, listing);
      document.getElementById("vr-form").reset();
      msgOk("Trip posted to " + dest + " with " + seats + " seat" + (seats === 1 ? "" : "s") +
        ". It is now OPEN on the board.");
    });
  }

  // ---------- rider request (FR-04) ----------
  function renderRequestForm(host, user) {
    host.innerHTML =
      '<p>You are posting as a <strong>rider</strong>. Drivers at your school will see this request.</p>' +
      '<div id="vr-post-msg" role="alert" aria-live="assertive"></div>' +
      '<form id="vr-form" novalidate>' +
      field("vr-dest", "Destination town (your hometown)",
            'type="text" placeholder="e.g. Columbus" value="' + SH.esc(user.hometown || "") + '"') +
      field("vr-date", "Travel date", 'type="date" min="' + todayISO() + '"') +
      field("vr-max", "Maximum contribution you can pay ($)", 'type="number" min="0" step="1" value="30"') +
      '<p></p><button type="submit">Post request</button></form>';

    document.getElementById("vr-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var dest = val("vr-dest");
      var date = val("vr-date");
      var max = parseFloat(val("vr-max"));

      if (user.verificationStatus !== "Verified") return msgError("Only a Verified user may post.");
      if (!dest) return msgError("Destination town is required.");
      if (!date || date < todayISO()) return msgError("Travel date must be today or later.");
      if (isNaN(max) || max < 0) return msgError("Maximum contribution must be 0 or more.");

      var listing = {
        listingId: M.genId("lst"),
        posterId: user.userId,
        schoolId: user.schoolId,
        type: "REQUEST",
        originCampus: null,
        destinationTown: dest,
        waypoints: [],
        departureDate: date,
        seatsTotal: null,
        seatsRemaining: null,
        maxContribution: max,
        suggestedContribution: null,
        status: "OPEN",
        createdAt: new Date().toISOString()
      };
      M.insert(S.KEYS.listings, listing);
      document.getElementById("vr-form").reset();
      msgOk("Ride request to " + dest + " posted. It is now OPEN on the board.");
    });
  }

  // helpers
  function field(id, label, attrs) {
    return '<label for="' + id + '">' + SH.esc(label) + "</label>" +
      "<input id=\"" + id + "\" " + attrs + " />";
  }
  function val(id) {
    var e = document.getElementById(id);
    return e ? e.value.trim() : "";
  }

  window.VR.views.post = { render: render };
})();
