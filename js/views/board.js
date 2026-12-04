/* Vroommate board view -- window.VR.views.board
   F3 Search & label (FR-05, FR-06) and F4 request/offer a seat (FR-07, FR-14).
   Depends on VR.storage, VR.model, VR.rules, VR.shell. No network. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  window.VR.views = window.VR.views || {};
  var S = window.VR.storage, M = window.VR.model, R = window.VR.rules, SH = window.VR.shell;

  function esc(s) { return SH.esc(s); }
  function norm(s) { return String(s == null ? "" : s).trim().toLowerCase(); }

  function userById(id) { return M.find(S.KEYS.users, id, "userId"); }

  // the active user's own OPEN TRIP listings (used for driver matching + offers)
  function ownOpenTrips(user) {
    return M.all(S.KEYS.listings).filter(function (l) {
      return l.posterId === user.userId && l.type === "TRIP" && l.status === "OPEN" && l.seatsRemaining > 0;
    });
  }

  // FR-14: pick the driver's own OPEN TRIP that actually serves this request --
  // same travel date, and destination or a typed waypoint matching the request's destination.
  function matchingOwnTrip(user, request) {
    var dest = norm(request.destinationTown);
    var trips = ownOpenTrips(user).filter(function (t) {
      return t.departureDate === request.departureDate;
    });
    for (var i = 0; i < trips.length; i++) {
      if (norm(trips[i].destinationTown) === dest) return trips[i];
    }
    for (var j = 0; j < trips.length; j++) {
      var w = (trips[j].waypoints || []).map(norm);
      if (w.indexOf(dest) !== -1) return trips[j];
    }
    return null;
  }

  // ---- FR-05 eligibility: same school, OPEN, poster Verified, opposite role; TRIP needs a seat ----
  function eligible(user) {
    var oppositeType = user.role === "RIDER" ? "TRIP" : "REQUEST"; // rider sees trips, driver sees requests
    return M.all(S.KEYS.listings).filter(function (l) {
      if (l.status !== "OPEN") return false;
      if (l.schoolId !== user.schoolId) return false;              // BR-03
      if (l.type !== oppositeType) return false;                   // opposite role
      var poster = userById(l.posterId);
      if (!poster || poster.verificationStatus !== "Verified") return false; // BR-04
      if (l.type === "TRIP" && !(l.seatsRemaining > 0)) return false;        // BR-04 seat
      return true;
    });
  }

  // ---- FR-06 label (returns {text, isMatch} ; isMatch false => "Other destination") ----
  function label(user, listing) {
    if (user.role === "RIDER") {
      var home = norm(user.hometown);
      if (norm(listing.destinationTown) === home) return { text: "Direct to " + listing.destinationTown, isMatch: true };
      var wp = (listing.waypoints || []).map(norm);
      if (wp.indexOf(home) !== -1) return { text: "Passing through " + user.hometown, isMatch: true };
      return { text: "Other destination", isMatch: false };
    }
    // driver viewing a REQUEST: match against the driver's own open trips
    var allTrips = ownOpenTrips(user);
    if (allTrips.length === 0) return { text: "No trip posted yet", isMatch: true, noTrip: true };
    var trips = allTrips.filter(function (t) { return t.departureDate === listing.departureDate; });
    var dest = norm(listing.destinationTown);
    for (var i = 0; i < trips.length; i++) {
      if (norm(trips[i].destinationTown) === dest) return { text: "Direct to " + listing.destinationTown + " on your trip", isMatch: true };
    }
    for (var j = 0; j < trips.length; j++) {
      var w = (trips[j].waypoints || []).map(norm);
      if (w.indexOf(dest) !== -1) return { text: "On your route through " + listing.destinationTown, isMatch: true };
    }
    return { text: "Other destination", isMatch: false };
  }

  // ---- user filters (conjunction, applied on top of eligibility) ----
  function applyFilters(user, listings, f) {
    return listings.filter(function (l) {
      if (f.dest) {
        var hay = norm(l.destinationTown);
        var hit = hay.indexOf(f.dest) !== -1;
        if (!hit && l.type === "TRIP") {
          hit = (l.waypoints || []).some(function (w) { return norm(w).indexOf(f.dest) !== -1; });
        }
        if (!hit) return false;
      }
      if (f.date && l.departureDate !== f.date) return false;
      if (f.amount != null && !isNaN(f.amount)) {
        if (user.role === "RIDER") {           // ceiling on TRIP suggestedContribution
          if (!(l.suggestedContribution <= f.amount)) return false;
        } else {                               // floor on REQUEST maxContribution
          if (!(l.maxContribution >= f.amount)) return false;
        }
      }
      return true;
    });
  }

  var state = { dest: "", date: "", amount: null, showAll: false };

  function render() {
    var host = document.getElementById("vr-board");
    if (!host) return;
    var user = M.getActiveUser();
    if (!user) {
      host.innerHTML = '<div class="vr-error">No persona selected. ' +
        '<a href="profile.html">Choose a persona</a> to browse the board.</div>';
      return;
    }
    renderControls(user);
    renderList(user);
  }

  function renderControls(user) {
    var el = document.getElementById("vr-controls");
    var contribLabel = user.role === "RIDER" ? "Maximum I can contribute ($)"
      : "Minimum contribution I will accept ($)";
    el.innerHTML =
      '<label for="vr-f-dest">Destination contains</label>' +
      '<input id="vr-f-dest" type="text" value="' + esc(state.dest) + '" placeholder="town name" />' +
      '<label for="vr-f-date">Travel date</label>' +
      '<input id="vr-f-date" type="date" value="' + esc(state.date) + '" />' +
      '<label for="vr-f-amount">' + esc(contribLabel) + "</label>" +
      '<input id="vr-f-amount" type="number" min="0" step="1" value="' +
        (state.amount == null ? "" : esc(state.amount)) + '" />' +
      '<label style="display:flex;align-items:center;gap:8px;margin-top:12px">' +
      '<input id="vr-f-all" type="checkbox" style="width:auto"' + (state.showAll ? " checked" : "") +
      ' /> Show all eligible listings (include non-matches)</label>' +
      '<p></p><button type="button" id="vr-apply">Apply filters</button> ' +
      '<button type="button" class="vr-secondary" id="vr-clear">Clear filters</button>';

    document.getElementById("vr-apply").addEventListener("click", function () {
      state.dest = norm(document.getElementById("vr-f-dest").value);
      state.date = document.getElementById("vr-f-date").value;
      var a = document.getElementById("vr-f-amount").value;
      state.amount = a === "" ? null : parseFloat(a);
      state.showAll = document.getElementById("vr-f-all").checked;
      renderList(user);
    });
    document.getElementById("vr-clear").addEventListener("click", function () {
      state = { dest: "", date: "", amount: null, showAll: false };
      renderControls(user); renderList(user);
    });
  }

  function renderList(user) {
    var el = document.getElementById("vr-results");
    var all = eligible(user);
    var filtered = applyFilters(user, all, state);

    // FR-06: hide non-match "Other destination" unless showAll or a destination filter is set
    var showOther = state.showAll || !!state.dest;
    var shown = filtered.filter(function (l) {
      var lab = label(user, l);
      return lab.isMatch || showOther;
    });

    var header = '<p class="vr-muted">' + shown.length + " of " + all.length + " listings" +
      (shown.length !== filtered.length ? " (" + (filtered.length - shown.length) + " non-matches hidden)" : "") +
      "</p>";

    if (all.length === 0) {
      el.innerHTML = '<div class="vr-card">No OPEN listings for ' + esc(schoolName(user.schoolId)) +
        " to show a " + esc(user.role.toLowerCase()) + " right now.</div>";
      return;
    }
    if (shown.length === 0) {
      el.innerHTML = header + '<div class="vr-card">No listing matches the filters you set' +
        filterSummary() + '. <button type="button" class="vr-secondary" id="vr-clear2">Clear filters</button></div>';
      var c2 = document.getElementById("vr-clear2");
      if (c2) c2.addEventListener("click", function () {
        state = { dest: "", date: "", amount: null, showAll: false };
        renderControls(user); renderList(user);
      });
      return;
    }

    el.innerHTML = header + shown.map(function (l) { return card(user, l); }).join("");
    el.querySelectorAll("button[data-act]").forEach(function (b) {
      b.addEventListener("click", function () { act(user, b.getAttribute("data-act"), b.getAttribute("data-id")); });
    });
  }

  function filterSummary() {
    var parts = [];
    if (state.dest) parts.push('destination "' + state.dest + '"');
    if (state.date) parts.push("date " + state.date);
    if (state.amount != null) parts.push("amount " + state.amount);
    return parts.length ? " (" + parts.join(", ") + ")" : "";
  }

  function schoolName(id) {
    var s = M.find(S.KEYS.schools, id, "schoolId");
    return s ? s.name : id;
  }

  function card(user, l) {
    var lab = label(user, l);
    var poster = userById(l.posterId);
    var lines = [];
    if (l.type === "TRIP") {
      lines.push("<strong>" + esc(l.originCampus) + " &rarr; " + esc(l.destinationTown) + "</strong>");
      if (l.waypoints && l.waypoints.length) lines.push("via " + esc(l.waypoints.join(", ")));
      lines.push("Departs " + esc(l.departureDate) + " &middot; " + l.seatsRemaining + " of " +
        l.seatsTotal + " seats &middot; suggests $" + esc(l.suggestedContribution));
    } else {
      lines.push("<strong>Needs a ride to " + esc(l.destinationTown) + "</strong>");
      lines.push("Travel " + esc(l.departureDate) + " &middot; up to $" + esc(l.maxContribution));
    }
    lines.push('<span class="vr-chip">' + esc(lab.text) + "</span> " +
      '<span class="vr-muted">posted by ' + esc(poster ? poster.displayName : "?") + "</span>");

    var action;
    if (user.role === "RIDER") {
      action = '<button type="button" data-act="request" data-id="' + esc(l.listingId) + '">Request a seat</button>';
    } else if (lab.noTrip) {
      action = '<button type="button" disabled title="Post a trip first">Offer a seat</button>' +
        ' <span class="vr-muted">Post a trip with an open seat before offering one.</span>';
    } else {
      action = '<button type="button" data-act="offer" data-id="' + esc(l.listingId) + '">Offer a seat</button>';
    }
    return '<div class="vr-card">' + lines.join("<br/>") +
      '<div id="vr-act-' + esc(l.listingId) + '" aria-live="polite"></div>' +
      '<p></p>' + action + "</div>";
  }

  function showActMsg(listingId, cls, text) {
    var e = document.getElementById("vr-act-" + listingId);
    if (e) { e.className = cls; e.textContent = text; }
  }

  // ---- F4: request (FR-07, rider) or offer (FR-14, driver) ----
  function act(user, kind, listingId) {
    var listing = M.find(S.KEYS.listings, listingId, "listingId");
    if (!listing) return showActMsg(listingId, "vr-error", "That listing is gone.");

    if (kind === "request") return requestSeat(user, listing);
    return offerSeat(user, listing);
  }

  // confirmed matches a rider holds that are still open (for BR-06)
  function openConfirmedFor(riderId) {
    return M.all(S.KEYS.matches).filter(function (m) {
      if (m.riderId !== riderId) return false;
      var d = M.deriveMatchState(m);
      return d.status === "CONFIRMED"; // open confirmed (past -> COMPLETED, excluded)
    });
  }

  function duplicatePending(riderId, driverId, tripListingId) {
    return M.all(S.KEYS.matches).some(function (m) {
      return m.status === "PENDING" && m.riderId === riderId && m.driverId === driverId &&
        m.tripListingId === tripListingId;
    });
  }

  function requestSeat(user, trip) {
    var poster = userById(trip.posterId);
    // ordered checks, stop at first failure (FR-07): BR-09, BR-03, BR-08, BR-04, BR-06, dup
    var r;
    r = R.approvedSchool(schoolDomain(user.schoolId), M.all(S.KEYS.schools));
    if (!r.ok) return showActMsg(trip.listingId, "vr-error", r.message);
    r = R.sameSchool(user, trip);
    if (!r.ok) return showActMsg(trip.listingId, "vr-error", r.message);
    r = R.notOwnListing(user, trip);
    if (!r.ok) return showActMsg(trip.listingId, "vr-error", r.message);
    r = R.listingVisible(trip, poster);
    if (!r.ok) return showActMsg(trip.listingId, "vr-error", r.message);
    r = R.oneConfirmedSeatPerDate(openConfirmedFor(user.userId), trip.departureDate);
    if (!r.ok) return showActMsg(trip.listingId, "vr-error", r.message);
    if (duplicatePending(user.userId, trip.posterId, trip.listingId)) {
      return showActMsg(trip.listingId, "vr-error", "You already have a pending request on this trip.");
    }

    // FR-07: link only a REQUEST this trip actually serves -- same date, and the trip's
    // destination or a typed waypoint equals the request's destination. Otherwise null,
    // so confirming never closes an unrelated request listing.
    var tripWaypoints = (trip.waypoints || []).map(norm);
    var ownRequest = M.all(S.KEYS.listings).filter(function (l) {
      if (l.posterId !== user.userId || l.type !== "REQUEST" || l.status !== "OPEN") return false;
      if (l.departureDate !== trip.departureDate) return false;
      var d = norm(l.destinationTown);
      return d === norm(trip.destinationTown) || tripWaypoints.indexOf(d) !== -1;
    })[0];

    M.insert(S.KEYS.matches, {
      matchId: M.genId("mt"),
      tripListingId: trip.listingId,
      requestListingId: ownRequest ? ownRequest.listingId : null,
      riderId: user.userId,
      driverId: trip.posterId,
      initiatedBy: "RIDER",
      status: "PENDING",
      proposedAmount: null,
      agreedAmount: null,
      amountSource: null,
      travelDate: trip.departureDate,
      createdAt: new Date().toISOString()
    });
    renderList(user);
    showActMsg(trip.listingId, "vr-ok", "Seat requested. Open the Matches screen to negotiate.");
  }

  function offerSeat(user, request) {
    var rider = userById(request.posterId);
    var r;
    r = R.approvedSchool(schoolDomain(user.schoolId), M.all(S.KEYS.schools));
    if (!r.ok) return showActMsg(request.listingId, "vr-error", r.message);
    r = R.sameSchool(user, request);
    if (!r.ok) return showActMsg(request.listingId, "vr-error", r.message);
    r = R.notOwnListing(user, request);
    if (!r.ok) return showActMsg(request.listingId, "vr-error", r.message);
    // driver must hold an OPEN TRIP with a seat (FR-14 fourth check)
    if (ownOpenTrips(user).length === 0) {
      return showActMsg(request.listingId, "vr-error",
        "Post a trip with an open seat before offering one.");
    }
    var trip = matchingOwnTrip(user, request);
    if (!trip) {
      return showActMsg(request.listingId, "vr-error",
        "None of your open trips travels to " + request.destinationTown +
        " on " + request.departureDate + ". Post or adjust a trip that serves this request.");
    }
    // BR-06 against the RIDER on the request's travel date
    r = R.oneConfirmedSeatPerDate(openConfirmedFor(request.posterId), request.departureDate);
    if (!r.ok) return showActMsg(request.listingId, "vr-error", r.message);
    if (duplicatePending(request.posterId, user.userId, trip.listingId)) {
      return showActMsg(request.listingId, "vr-error", "There is already a pending match with this rider on your trip.");
    }

    M.insert(S.KEYS.matches, {
      matchId: M.genId("mt"),
      tripListingId: trip.listingId,
      requestListingId: request.listingId,
      riderId: request.posterId,
      driverId: user.userId,
      initiatedBy: "DRIVER",
      status: "PENDING",
      proposedAmount: null,
      agreedAmount: null,
      amountSource: null,
      travelDate: trip.departureDate,
      createdAt: new Date().toISOString()
    });
    renderList(user);
    showActMsg(request.listingId, "vr-ok", "Seat offered to " + (rider ? rider.displayName : "rider") +
      ". Open the Matches screen to negotiate.");
  }

  function schoolDomain(schoolId) {
    var s = M.find(S.KEYS.schools, schoolId, "schoolId");
    return s ? s.emailDomain : "";
  }

  window.VR.views.board = { render: render };
})();
