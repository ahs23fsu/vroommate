/* Vroommate matches view -- window.VR.views.matches
   F5 negotiate/confirm/cancel: FR-08 chat+offers, FR-09 confirm+decrement, FR-10 cancel,
   FR-16 derived state. Depends on VR.storage, VR.model, VR.rules, VR.shell. No network. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  window.VR.views = window.VR.views || {};
  var S = window.VR.storage, M = window.VR.model, R = window.VR.rules, SH = window.VR.shell;

  function esc(s) { return SH.esc(s); }
  function userById(id) { return M.find(S.KEYS.users, id, "userId"); }
  function listingById(id) { return M.find(S.KEYS.listings, id, "listingId"); }
  function name(id) { var u = userById(id); return u ? u.displayName : "?"; }

  function myMatches(user) {
    return M.all(S.KEYS.matches).filter(function (m) {
      return m.riderId === user.userId || m.driverId === user.userId;
    });
  }
  function messagesFor(matchId) {
    return M.all(S.KEYS.messages)
      .filter(function (m) { return m.matchId === matchId; })
      .sort(function (a, b) { return a.sentAt < b.sentAt ? -1 : 1; });
  }

  function render() {
    var host = document.getElementById("vr-matches");
    if (!host) return;
    var user = M.getActiveUser();
    if (!user) {
      host.innerHTML = '<div class="vr-error">No persona selected. ' +
        '<a href="profile.html">Choose a persona</a> to see your matches.</div>';
      return;
    }
    var list = myMatches(user);
    var demoPanel = demoMatchPanel(user);
    if (list.length === 0) {
      host.innerHTML = demoPanel +
        '<div class="vr-card">You have no matches yet. Use the demo button above, or request or ' +
        'offer a seat on the <a href="board.html">board</a>.</div>';
      wireDemo(user, host);
      return;
    }
    host.innerHTML = demoPanel + list.map(function (m) { return matchCard(user, m); }).join("");
    wireDemo(user, host);
    wire(user, host);
  }

  // --- Demo match: one click makes a realistic PENDING match for the active persona ---
  // Finds an eligible same-school counterpart listing and creates the match through the same
  // record shape the real request/offer flow uses, then shows it in the thread below.
  function demoMatchPanel(user) {
    var cand = findDemoCandidate(user);
    var body;
    if (cand) {
      body = '<p class="vr-muted">See the full match and chat screen in one click. This creates a ' +
        'pending match for <strong>' + esc(user.displayName) + '</strong> with a same-school ' +
        (user.role === "RIDER" ? "driver" : "rider") + ', exactly as the board would.</p>' +
        '<div id="vr-demo-msg" aria-live="polite"></div>' +
        '<button type="button" id="vr-demo-btn">Create a demo match as ' + esc(user.displayName) + "</button>";
    } else {
      body = '<p class="vr-muted">No eligible same-school counterpart is open for ' +
        esc(user.displayName) + ' right now (they may already be matched with everyone available). ' +
        'Try another persona, or Reset demo data from Home.</p>';
    }
    return '<div class="vr-card" style="border-color:#2a6f8e">' +
      '<strong>Demo: experience a match</strong>' + body + "</div>";
  }

  // eligible counterpart: same school, OPEN, opposite role, not self, no existing PENDING with them
  function findDemoCandidate(user) {
    var wantType = user.role === "RIDER" ? "TRIP" : "REQUEST";
    var listings = M.all(S.KEYS.listings);
    for (var i = 0; i < listings.length; i++) {
      var l = listings[i];
      if (l.status !== "OPEN") continue;
      if (l.type !== wantType) continue;
      if (l.schoolId !== user.schoolId) continue;
      if (l.posterId === user.userId) continue;
      if (wantType === "TRIP" && !(l.seatsRemaining > 0)) continue;
      var poster = userById(l.posterId);
      if (!poster || poster.verificationStatus !== "Verified") continue;
      // skip if a PENDING match already links these two on this trip
      var dup = M.all(S.KEYS.matches).some(function (m) {
        return m.status === "PENDING" &&
          ((m.riderId === user.userId && m.driverId === l.posterId) ||
           (m.driverId === user.userId && m.riderId === l.posterId));
      });
      if (dup) continue;
      return l;
    }
    return null;
  }

  function wireDemo(user, host) {
    var b = document.getElementById("vr-demo-btn");
    if (b) b.addEventListener("click", function () { createDemoMatch(user); });
  }

  function createDemoMatch(user) {
    var cand = findDemoCandidate(user);
    var msg = document.getElementById("vr-demo-msg");
    if (!cand) { if (msg) { msg.className = "vr-error"; msg.textContent = "No eligible counterpart right now."; } return; }

    var riderId, driverId, tripListingId, requestListingId, travelDate, initiatedBy;
    if (user.role === "RIDER") {
      // candidate is a TRIP posted by a driver
      riderId = user.userId; driverId = cand.posterId;
      tripListingId = cand.listingId; travelDate = cand.departureDate;
      initiatedBy = "RIDER";
      var ownReq = M.all(S.KEYS.listings).filter(function (l) {
        return l.posterId === user.userId && l.type === "REQUEST" && l.status === "OPEN";
      })[0];
      requestListingId = ownReq ? ownReq.listingId : null;
    } else {
      // candidate is a REQUEST posted by a rider; driver needs an OPEN trip of their own
      var ownTrip = M.all(S.KEYS.listings).filter(function (l) {
        return l.posterId === user.userId && l.type === "TRIP" && l.status === "OPEN" && l.seatsRemaining > 0;
      })[0];
      if (!ownTrip) {
        if (msg) { msg.className = "vr-error";
          msg.textContent = "Post a trip with an open seat first (as a driver), then try the demo."; }
        return;
      }
      riderId = cand.posterId; driverId = user.userId;
      tripListingId = ownTrip.listingId; requestListingId = cand.listingId;
      travelDate = ownTrip.departureDate; initiatedBy = "DRIVER";
    }

    var matchId = M.genId("mt");
    M.insert(S.KEYS.matches, {
      matchId: matchId, tripListingId: tripListingId, requestListingId: requestListingId,
      riderId: riderId, driverId: driverId, initiatedBy: initiatedBy, status: "PENDING",
      proposedAmount: null, agreedAmount: null, amountSource: null,
      travelDate: travelDate, createdAt: new Date().toISOString()
    });
    // seed a friendly opening message so the thread is not empty
    var other = user.userId === riderId ? driverId : riderId;
    M.insert(S.KEYS.messages, {
      messageId: M.genId("msg"), matchId: matchId, senderId: other,
      body: "Hi! Happy to work out a pickup spot and gas money here.", kind: "TEXT",
      amount: null, sentAt: new Date().toISOString()
    });
    render();
  }

  function matchCard(user, m) {
    var d = M.deriveMatchState(m);
    var status = d.status; // PENDING | CONFIRMED | CANCELLED | COMPLETED
    var other = user.userId === m.riderId ? m.driverId : m.riderId;
    var trip = listingById(m.tripListingId);
    var amount = m.agreedAmount != null ? "$" + m.agreedAmount + " (" + (m.amountSource || "").toLowerCase() + ")"
      : (m.proposedAmount != null ? "latest offer $" + m.proposedAmount : "no amount yet");

    var head = '<strong>' + esc(status) + "</strong> &middot; with " + esc(name(other)) +
      " &middot; " + esc(trip ? trip.destinationTown : "?") + " on " + esc(m.travelDate) +
      " &middot; " + esc(amount);

    // chat thread
    var msgs = messagesFor(m.matchId).map(function (x) {
      var who = esc(name(x.senderId));
      var body = x.kind === "OFFER"
        ? "<em>offered $" + esc(x.amount) + "</em>" + (x.body ? " -- " + esc(x.body) : "")
        : esc(x.body);
      return '<div style="margin:2px 0"><span class="vr-muted">' + who + ":</span> " + body + "</div>";
    }).join("");

    var open = d.bucket === "OPEN";
    var isDriver = user.userId === m.driverId;

    var controls = "";
    if (status === "PENDING" || status === "CONFIRMED") {
      if (open) {
        // chat always allowed while open; offers only while PENDING
        controls +=
          '<label for="msg-' + m.matchId + '">Message</label>' +
          '<input id="msg-' + m.matchId + '" type="text" placeholder="say something" />' +
          '<label for="amt-' + m.matchId + '">Offer amount ($, optional)</label>' +
          '<input id="amt-' + m.matchId + '" type="number" min="0" step="1" />' +
          '<p></p><button type="button" data-send="' + m.matchId + '">Send</button> ';
        if (status === "PENDING" && isDriver) {
          controls += '<button type="button" data-confirm="' + m.matchId + '">Confirm seat</button> ';
        }
        controls += '<button type="button" class="vr-danger" data-cancel="' + m.matchId + '">Cancel match</button>';
      }
    } else {
      controls = '<span class="vr-muted">This match is ' + esc(status.toLowerCase()) +
        " and is read-only.</span>";
    }

    return '<div class="vr-card">' + head +
      '<div style="margin:10px 0;padding:8px;background:#f0f4f7;border-radius:8px">' +
        (msgs || '<span class="vr-muted">No messages yet.</span>') + "</div>" +
      '<div id="mmsg-' + m.matchId + '" aria-live="polite"></div>' +
      controls + "</div>";
  }

  function note(matchId, cls, text) {
    var e = document.getElementById("mmsg-" + matchId);
    if (e) { e.className = cls; e.textContent = text; }
  }

  function wire(user, host) {
    host.querySelectorAll("button[data-send]").forEach(function (b) {
      b.addEventListener("click", function () { send(user, b.getAttribute("data-send")); });
    });
    host.querySelectorAll("button[data-confirm]").forEach(function (b) {
      b.addEventListener("click", function () { confirm(user, b.getAttribute("data-confirm")); });
    });
    host.querySelectorAll("button[data-cancel]").forEach(function (b) {
      b.addEventListener("click", function () { cancel(user, b.getAttribute("data-cancel")); });
    });
  }

  // FR-08: append message/offer while open; offer sets proposedAmount only while PENDING
  function send(user, matchId) {
    var m = M.find(S.KEYS.matches, matchId, "matchId");
    if (!m) return;
    var d = M.deriveMatchState(m);
    if (d.bucket !== "OPEN") return note(matchId, "vr-error", "This match is closed.");

    var body = (document.getElementById("msg-" + matchId).value || "").trim();
    var amtRaw = (document.getElementById("amt-" + matchId).value || "").trim();
    var hasOffer = amtRaw !== "";

    if (hasOffer && d.status === "CONFIRMED") {
      // offers rejected after confirmation (BR-07)
      var r = R.amountsAreCashOnly("CONFIRMED");
      return note(matchId, "vr-error", r.message);
    }
    if (!body && !hasOffer) return note(matchId, "vr-error", "Type a message or an offer amount.");

    var now = new Date().toISOString();
    if (hasOffer) {
      var amount = parseFloat(amtRaw);
      M.insert(S.KEYS.messages, {
        messageId: M.genId("msg"), matchId: matchId, senderId: user.userId,
        body: body, kind: "OFFER", amount: amount, sentAt: now
      });
      // a numeric offer sets proposedAmount (PENDING only); a plain message never does
      M.update(S.KEYS.matches, matchId, "matchId", { proposedAmount: amount });
    } else {
      M.insert(S.KEYS.messages, {
        messageId: M.genId("msg"), matchId: matchId, senderId: user.userId,
        body: body, kind: "TEXT", amount: null, sentAt: now
      });
    }
    render();
  }

  // FR-09: driver-only confirm; re-check seat (BR-04/BR-05) then BR-06; decrement; close listings
  function confirm(user, matchId) {
    var m = M.find(S.KEYS.matches, matchId, "matchId");
    if (!m) return;
    if (user.userId !== m.driverId) return note(matchId, "vr-error", "Only the driver may confirm.");
    if (m.status !== "PENDING") return note(matchId, "vr-error", "Only a pending match can be confirmed.");

    var trip = listingById(m.tripListingId);
    // re-check seat availability at confirm time (TOCTOU guard)
    var seat = R.seatAvailable(trip);
    if (!seat.ok) return note(matchId, "vr-error", seat.message);
    // BR-06: rider holds no other CONFIRMED open seat on this date
    var riderConfirmed = M.all(S.KEYS.matches).filter(function (x) {
      return x.riderId === m.riderId && x.matchId !== matchId &&
        M.deriveMatchState(x).status === "CONFIRMED";
    });
    var br6 = R.oneConfirmedSeatPerDate(riderConfirmed, m.travelDate);
    if (!br6.ok) return note(matchId, "vr-error", br6.message);

    // freeze amount
    var agreed, source;
    if (m.proposedAmount != null) { agreed = m.proposedAmount; source = "NEGOTIATED"; }
    else { agreed = trip.suggestedContribution; source = "SUGGESTED"; }

    // decrement seat, never below 0
    var remaining = Math.max(0, trip.seatsRemaining - 1);
    var patch = { seatsRemaining: remaining };
    if (remaining === 0) patch.status = "MATCHED";
    M.update(S.KEYS.listings, trip.listingId, "listingId", patch);

    // close the REQUEST listing if the match references one
    if (m.requestListingId) {
      M.update(S.KEYS.listings, m.requestListingId, "listingId", { status: "MATCHED" });
    }

    M.update(S.KEYS.matches, matchId, "matchId", {
      status: "CONFIRMED", agreedAmount: agreed, amountSource: source
    });
    render();
  }

  // FR-10: cancel; block if derived COMPLETED; PENDING leaves seats; CONFIRMED restores + reopens
  function cancel(user, matchId) {
    var m = M.find(S.KEYS.matches, matchId, "matchId");
    if (!m) return;
    var d = M.deriveMatchState(m);
    if (d.completed) {
      return note(matchId, "vr-error",
        "A trip whose travel date has passed can no longer be cancelled.");
    }
    if (m.status === "CONFIRMED") {
      var trip = listingById(m.tripListingId);
      if (trip) {
        var restored = Math.min(trip.seatsTotal, trip.seatsRemaining + 1);
        var patch = { seatsRemaining: restored };
        if (trip.status === "MATCHED" && restored > 0) patch.status = "OPEN";
        M.update(S.KEYS.listings, trip.listingId, "listingId", patch);
      }
      if (m.requestListingId) {
        var req = listingById(m.requestListingId);
        if (req && req.status === "MATCHED") {
          M.update(S.KEYS.listings, req.listingId, "listingId", { status: "OPEN" });
        }
      }
    }
    // PENDING: just mark cancelled, seats unchanged. Chat preserved (we never delete messages).
    M.update(S.KEYS.matches, matchId, "matchId", { status: "CANCELLED" });
    render();
  }

  window.VR.views.matches = { render: render };
})();
