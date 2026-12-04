/* Vroommate summary view -- window.VR.views.summary
   F6 Summary report (FR-12) for the active persona and their school. COMPLETED is counted via
   the FR-16 derivation, never a stored field. Depends on VR.storage, VR.model, VR.shell. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  window.VR.views = window.VR.views || {};
  var S = window.VR.storage, M = window.VR.model, SH = window.VR.shell;

  function esc(s) { return SH.esc(s); }
  function schoolName(id) { var s = M.find(S.KEYS.schools, id, "schoolId"); return s ? s.name : id; }

  function compute(user) {
    var listings = M.all(S.KEYS.listings);
    var matches = M.all(S.KEYS.matches);

    // the active user's own listings
    var mine = listings.filter(function (l) { return l.posterId === user.userId; });
    var myOpen = mine.filter(function (l) { return l.status === "OPEN"; });
    var myTrips = mine.filter(function (l) { return l.type === "TRIP"; });

    var seatsOffered = myTrips.reduce(function (n, l) { return n + (l.seatsTotal || 0); }, 0);
    var seatsFilled = myTrips.reduce(function (n, l) {
      return n + ((l.seatsTotal || 0) - (l.seatsRemaining || 0));
    }, 0);

    // matches the user is party to
    var myMatches = matches.filter(function (m) {
      return m.riderId === user.userId || m.driverId === user.userId;
    });
    var pending = 0, confirmed = 0, completed = 0, cancelled = 0;
    var totalAgreed = 0, suggestedCount = 0, negotiatedCount = 0;
    myMatches.forEach(function (m) {
      var st = M.deriveMatchState(m).status;   // FR-16: COMPLETED derived, not stored
      if (st === "PENDING") pending++;
      else if (st === "CONFIRMED") confirmed++;
      else if (st === "COMPLETED") completed++;
      else if (st === "CANCELLED") cancelled++;
      // agreed contributions recorded on confirmed OR completed matches
      if (st === "CONFIRMED" || st === "COMPLETED") {
        if (m.agreedAmount != null) totalAgreed += m.agreedAmount;
        if (m.amountSource === "SUGGESTED") suggestedCount++;
        else if (m.amountSource === "NEGOTIATED") negotiatedCount++;
      }
    });

    // most-requested destination towns across the user's SCHOOL (REQUEST listings)
    var counts = {};
    listings.forEach(function (l) {
      if (l.schoolId !== user.schoolId) return;
      if (l.type !== "REQUEST") return;
      var t = l.destinationTown;
      counts[t] = (counts[t] || 0) + 1;
    });
    var top = Object.keys(counts).map(function (t) { return { town: t, n: counts[t] }; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 3);

    return {
      myOpen: myOpen.length,
      seatsOffered: seatsOffered,
      seatsFilled: seatsFilled,
      pending: pending, confirmed: confirmed, completed: completed, cancelled: cancelled,
      totalAgreed: totalAgreed,
      suggestedCount: suggestedCount, negotiatedCount: negotiatedCount,
      top: top
    };
  }

  function render() {
    var host = document.getElementById("vr-summary");
    if (!host) return;
    var user = M.getActiveUser();
    if (!user) {
      host.innerHTML = '<div class="vr-error">No persona selected. ' +
        '<a href="profile.html">Choose a persona</a> to see the summary.</div>';
      return;
    }
    var r = compute(user);

    var topTowns = r.top.length
      ? r.top.map(function (t) { return esc(t.town) + " (" + t.n + ")"; }).join(", ")
      : "none yet";

    var rows = [
      ["Your open listings", r.myOpen],
      ["Seats you have offered (as driver)", r.seatsOffered],
      ["Seats filled", r.seatsFilled],
      ["Pending matches", r.pending],
      ["Confirmed matches (upcoming)", r.confirmed],
      ["Completed matches (past trips)", r.completed],
      ["Cancelled matches", r.cancelled],
      ["Total agreed contributions recorded", "$" + r.totalAgreed],
      ["Amounts: suggested vs negotiated", r.suggestedCount + " suggested / " + r.negotiatedCount + " negotiated"],
      ["Most-requested destinations at your school", topTowns]
    ];

    var table = '<table style="width:100%;border-collapse:collapse">' +
      rows.map(function (row) {
        return '<tr style="border-bottom:1px solid var(--line,#d4dce4)">' +
          '<td style="padding:6px 8px">' + esc(row[0]) + "</td>" +
          '<td style="padding:6px 8px;text-align:right;font-weight:600">' + esc(row[1]) + "</td></tr>";
      }).join("") + "</table>";

    var readout = plainRead(user, r);

    host.innerHTML =
      '<div class="vr-card"><h2 style="margin-top:0">Dashboard for ' + esc(user.displayName) +
      " at " + esc(schoolName(user.schoolId)) + "</h2>" + table + "</div>" +
      '<div class="vr-card">' + readout + "</div>";
  }

  function plainRead(user, r) {
    var role = user.role.toLowerCase();
    var bits = [];
    bits.push("You are acting as a " + esc(role) + " at " + esc(schoolName(user.schoolId)) + ".");
    if (r.confirmed + r.completed > 0) {
      bits.push("You have " + r.confirmed + " upcoming and " + r.completed +
        " completed trip" + (r.completed === 1 ? "" : "s") +
        ", with $" + r.totalAgreed + " in gas contributions recorded (cash, never processed by the system).");
    } else if (r.pending > 0) {
      bits.push("You have " + r.pending + " pending match" + (r.pending === 1 ? "" : "es") +
        " still being negotiated.");
    } else {
      bits.push("You have no active matches yet -- head to the board to request or offer a seat.");
    }
    return "<p>" + bits.join(" ") + "</p>";
  }

  window.VR.views.summary = { render: render, compute: compute };
})();
