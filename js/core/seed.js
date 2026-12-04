/* Vroommate seed -- window.VR.seed
   Builds synthetic demo data per design.md section 4.
   ALL dates are computed relative to today at seed time (never hard-coded).
   Depends on VR.storage, VR.model. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  var S = window.VR.storage;

  var SEED_VERSION = 1;

  // date offset in days from today -> YYYY-MM-DD (local)
  function dayOffset(n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function nowISO() { return new Date().toISOString(); }

  function build() {
    // --- D1: three schools ---
    var schools = [
      { schoolId: "sch_north", name: "Northlake University", emailDomain: "northlake.edu" },
      { schoolId: "sch_pine", name: "Pinecrest College", emailDomain: "pinecrest.edu" },
      { schoolId: "sch_river", name: "Riverton State", emailDomain: "riverton.edu" }
    ];

    // --- D2: twelve users. Default active persona's school = Northlake,
    // which carries >=4 riders, >=3 drivers. Invented names, real US cities. ---
    var users = [
      // Northlake (default school): 4 riders, 3 drivers
      u("usr_n1", "Maya Ellison", "maya.ellison", "sch_north", "Columbus", "RIDER"),
      u("usr_n2", "Theo Park", "theo.park", "sch_north", "Springfield", "RIDER"),
      u("usr_n3", "Priya Nandakumar", "priya.n", "sch_north", "Dayton", "RIDER"),
      u("usr_n4", "Jordan Blake", "jordan.blake", "sch_north", "Toledo", "RIDER"),
      u("usr_n5", "Dana Reyes", "dana.reyes", "sch_north", "Cleveland", "DRIVER"),
      u("usr_n6", "Omar Haddad", "omar.haddad", "sch_north", "Cincinnati", "DRIVER"),
      u("usr_n7", "Grace Liu", "grace.liu", "sch_north", "Columbus", "DRIVER"),
      // Pinecrest: mix
      u("usr_p1", "Sam Carter", "sam.carter", "sch_pine", "Pittsburgh", "DRIVER"),
      u("usr_p2", "Nina Alvarez", "nina.alvarez", "sch_pine", "Erie", "RIDER"),
      u("usr_p3", "Will Tanaka", "will.tanaka", "sch_pine", "Scranton", "RIDER"),
      // Riverton: mix
      u("usr_r1", "Ava Johnson", "ava.johnson", "sch_river", "Madison", "DRIVER"),
      u("usr_r2", "Leo Fischer", "leo.fischer", "sch_river", "Rockford", "RIDER")
    ];

    // --- D3: ten listings. Each visible only within its own school. ---
    var listings = [
      // Northlake TRIPs (drivers)
      trip("lst_n_t1", "usr_n5", "sch_north", "Northlake Main Gate", "Cleveland",
        ["Akron"], dayOffset(5), 3, 40),
      // multi-seat trip with typed waypoints -> Columbus via Springfield, Dayton
      trip("lst_n_t2", "usr_n6", "sch_north", "Northlake Main Gate", "Columbus",
        ["Springfield", "Dayton"], dayOffset(12), 4, 35),
      // the single-seat trip (watch it go MATCHED in one confirm)
      trip("lst_n_t3", "usr_n7", "sch_north", "Northlake East Lot", "Cincinnati",
        ["Dayton"], dayOffset(19), 1, 30),
      // Northlake REQUESTs (riders)
      request("lst_n_r1", "usr_n1", "sch_north", "Columbus", dayOffset(12), 40),
      reqMatched("lst_n_r2", "usr_n2", "sch_north", "Springfield", dayOffset(12), 25),
      request("lst_n_r3", "usr_n4", "sch_north", "Toledo", dayOffset(26), 30),
      // Pinecrest (must NOT be visible to a Northlake persona -- proves BR-03)
      trip("lst_p_t1", "usr_p1", "sch_pine", "Pinecrest Quad", "Pittsburgh",
        ["Butler"], dayOffset(5), 2, 45),
      request("lst_p_r1", "usr_p2", "sch_pine", "Erie", dayOffset(5), 35),
      // Riverton
      trip("lst_r_t1", "usr_r1", "sch_river", "Riverton Union", "Madison",
        ["Janesville"], dayOffset(19), 3, 50),
      request("lst_r_r1", "usr_r2", "sch_river", "Rockford", dayOffset(19), 40)
    ];

    // The past-dated TRIP behind the COMPLETED demo match: seeded MATCHED, 0 seats,
    // so no listing with a past departure date ever shows on the board.
    var pastTrip = trip("lst_n_tpast", "usr_n5", "sch_north", "Northlake Main Gate",
      "Cleveland", ["Akron"], dayOffset(-7), 1, 40);
    pastTrip.status = "MATCHED";
    pastTrip.seatsRemaining = 0;
    listings.push(pastTrip);

    // --- D4: four matches in different states (Northlake, waypoint-only among them) ---
    var matches = [
      // 1) PENDING -- rider usr_n1 requested a seat on usr_n6's Columbus trip (waypoint match)
      match("mt_pending", "lst_n_t2", "lst_n_r1", "usr_n1", "usr_n6", "RIDER",
        "PENDING", null, null, null, dayOffset(12)),
      // 2) CONFIRMED future -- rider usr_n2 on usr_n6's trip (Springfield waypoint), negotiated
      match("mt_confirmed", "lst_n_t2", "lst_n_r2", "usr_n2", "usr_n6", "RIDER",
        "CONFIRMED", 20, 20, "NEGOTIATED", dayOffset(12)),
      // 3) CANCELLED
      match("mt_cancelled", "lst_n_t1", null, "usr_n3", "usr_n5", "RIDER",
        "CANCELLED", null, null, null, dayOffset(5)),
      // 4) CONFIRMED past -> derives COMPLETED (FR-16)
      match("mt_completed", "lst_n_tpast", null, "usr_n3", "usr_n5", "RIDER",
        "CONFIRMED", 40, 40, "SUGGESTED", dayOffset(-7))
    ];
    // usr_n6's trip lst_n_t2 had one confirmed seat -> seatsRemaining 4 -> 3
    for (var i = 0; i < listings.length; i++) {
      if (listings[i].listingId === "lst_n_t2") listings[i].seatsRemaining = 3;
    }

    // --- D5: a short chat thread on the PENDING match ---
    var messages = [
      msg("mt_pending", "usr_n1", "Hi! Are you still heading to Columbus on break?", "TEXT", null, 5),
      msg("mt_pending", "usr_n6", "Yes, leaving in the morning. I pass through Springfield and Dayton.", "TEXT", null, 4),
      msg("mt_pending", "usr_n1", "Perfect, Columbus is my stop. Can I offer $30 for gas?", "OFFER", 30, 3),
      msg("mt_pending", "usr_n6", "Let's do $35, it's a bit of a detour.", "TEXT", null, 2)
    ];

    // --- D6: meta ---
    var meta = {
      seedVersion: SEED_VERSION,
      activeUserId: null,
      lastReset: nowISO()
    };

    S.setCollection(S.KEYS.schools, schools);
    S.setCollection(S.KEYS.users, users);
    S.setCollection(S.KEYS.listings, listings);
    S.setCollection(S.KEYS.matches, matches);
    S.setCollection(S.KEYS.messages, messages);
    S.setMeta(meta);
    validate(); // runs after every seed and every reset (both go through build)
  }

  // Seed self-check: warns on any rule violation, never mutates, never throws (A3).
  function validate() {
    try {
      var listings = S.getCollection(S.KEYS.listings);
      var matches = S.getCollection(S.KEYS.matches);
      var users = S.getCollection(S.KEYS.users);
      var today = window.VR.model.todayISO();
      var W = function (m) { if (typeof console !== "undefined") console.warn("Seed.validate: " + m); };
      var listingById = {}; listings.forEach(function (l) { listingById[l.listingId] = l; });
      var userIds = {}; users.forEach(function (u) { userIds[u.userId] = 1; });
      var matchIds = {}; matches.forEach(function (m) { matchIds[m.matchId] = 1; });

      listings.forEach(function (l) {
        if (l.type !== "TRIP") return;
        if (!(l.seatsRemaining >= 0 && l.seatsRemaining <= l.seatsTotal))        // (1)
          W(l.listingId + ": seatsRemaining out of range");
        if (l.seatsRemaining === 0 && l.status !== "MATCHED")                    // (2) BR-05
          W(l.listingId + ": 0 seats but status is " + l.status + ", expected MATCHED");
        if (l.seatsRemaining > 0 && l.status !== "OPEN")                         // (3)
          W(l.listingId + ": seats remain but status is " + l.status + ", expected OPEN");
        if (l.status === "OPEN" && l.departureDate < today)                      // (6) FR-03
          W(l.listingId + ": OPEN with a past departure date");
        var confirmed = matches.filter(function (m) {
          return m.tripListingId === l.listingId && m.status === "CONFIRMED";
        }).length;
        if ((l.seatsTotal - l.seatsRemaining) !== confirmed)                     // (7)
          W(l.listingId + ": seats filled (" + (l.seatsTotal - l.seatsRemaining) +
            ") != CONFIRMED matches (" + confirmed + ")");
      });

      matches.forEach(function (m) {
        if (m.status === "CONFIRMED" && m.requestListingId) {                    // (4) FR-09
          var req = listingById[m.requestListingId];
          if (req && req.status !== "MATCHED")
            W(m.matchId + ": CONFIRMED but REQUEST " + m.requestListingId + " is " + req.status);
        }
        if (m.status === "PENDING") {                                            // (5)
          [m.tripListingId, m.requestListingId].forEach(function (id) {
            if (id && listingById[id] && listingById[id].status !== "OPEN")
              W(m.matchId + ": PENDING but listing " + id + " is not OPEN");
          });
        }
        var tp = listingById[m.tripListingId];                                   // (8)
        if (tp && m.travelDate !== tp.departureDate)
          W(m.matchId + ": travelDate != trip departureDate");
        [m.tripListingId, m.requestListingId].forEach(function (id) {            // (9)
          if (id && !listingById[id]) W(m.matchId + ": references missing listing " + id);
        });
        if (!userIds[m.riderId]) W(m.matchId + ": missing rider " + m.riderId);
        if (!userIds[m.driverId]) W(m.matchId + ": missing driver " + m.driverId);
      });
    } catch (e) { /* validate never throws */ }
  }

  // Seed only if seedVersion is absent.
  function seedIfNeeded() {
    var meta = S.getMeta();
    if (meta && meta.seedVersion) return false;
    build();
    return true;
  }

  // Full rebuild for Reset (FR-13 / process 7.0): clear everything then build.
  function reset() {
    S.clearAll();
    build();
  }

  // --- record factories ---
  function u(userId, displayName, local, schoolId, hometown, role) {
    var domain = schoolId === "sch_north" ? "northlake.edu" :
      schoolId === "sch_pine" ? "pinecrest.edu" : "riverton.edu";
    return {
      userId: userId,
      displayName: displayName,
      email: local + "@" + domain,
      schoolId: schoolId,
      hometown: hometown,
      role: role,
      verificationStatus: "Verified",
      idFileName: "student-id.jpg",
      idOnFile: true,
      createdAt: nowISO()
    };
  }

  function trip(listingId, posterId, schoolId, origin, dest, waypoints, date, seats, suggested) {
    return {
      listingId: listingId,
      posterId: posterId,
      schoolId: schoolId,
      type: "TRIP",
      originCampus: origin,
      destinationTown: dest,
      waypoints: waypoints,
      departureDate: date,
      seatsTotal: seats,
      seatsRemaining: seats,
      maxContribution: null,
      suggestedContribution: suggested,
      status: "OPEN",
      createdAt: nowISO()
    };
  }

  function request(listingId, posterId, schoolId, dest, date, maxContribution) {
    return {
      listingId: listingId,
      posterId: posterId,
      schoolId: schoolId,
      type: "REQUEST",
      originCampus: null,
      destinationTown: dest,
      waypoints: [],
      departureDate: date,
      seatsTotal: null,
      seatsRemaining: null,
      maxContribution: maxContribution,
      suggestedContribution: null,
      status: "OPEN",
      createdAt: nowISO()
    };
  }

  // A REQUEST already satisfied by a CONFIRMED match: FR-09 takes it off the board (MATCHED).
  function reqMatched(listingId, posterId, schoolId, dest, date, maxContribution) {
    var r = request(listingId, posterId, schoolId, dest, date, maxContribution);
    r.status = "MATCHED";
    return r;
  }

  function match(matchId, tripListingId, requestListingId, riderId, driverId,
                 initiatedBy, status, proposed, agreed, amountSource, travelDate) {
    return {
      matchId: matchId,
      tripListingId: tripListingId,
      requestListingId: requestListingId,
      riderId: riderId,
      driverId: driverId,
      initiatedBy: initiatedBy,
      status: status,
      proposedAmount: proposed,
      agreedAmount: agreed,
      amountSource: amountSource,
      travelDate: travelDate,
      createdAt: nowISO()
    };
  }

  function msg(matchId, senderId, body, kind, amount, minutesAgo) {
    var t = new Date(Date.now() - minutesAgo * 60000).toISOString();
    return {
      messageId: window.VR.model.genId("msg"),
      matchId: matchId,
      senderId: senderId,
      body: body,
      kind: kind,
      amount: amount,
      sentAt: t
    };
  }

  window.VR.seed = {
    SEED_VERSION: SEED_VERSION,
    seedIfNeeded: seedIfNeeded,
    reset: reset,
    build: build,
    validate: validate
  };
})();
