/* Vroommate business rules -- window.VR.rules
   One PURE function per business rule. No DOM, no storage, no network.
   Each returns { ok: boolean, ruleId: string, message: string }.
   Messages match design.md section 8 and begin "Blocked by BR-0X: ..." on failure.
   Callers pass plain data, so every rule can be demoed in isolation. */
(function () {
  "use strict";
  window.VR = window.VR || {};

  function ok(ruleId) {
    return { ok: true, ruleId: ruleId, message: "" };
  }
  function no(ruleId, message) {
    return { ok: false, ruleId: ruleId, message: message };
  }

  function norm(s) {
    return String(s == null ? "" : s).trim().toLowerCase();
  }

  // BR-03 -- a user may only see/match users whose school matches their own.
  // a, b: objects each carrying a schoolId.
  function sameSchool(a, b) {
    if (a && b && a.schoolId === b.schoolId) return ok("BR-03");
    return no("BR-03", "Blocked by BR-03: that listing is at another school.");
  }

  // BR-01 -- exactly one active role at a time. user.role must equal the role
  // the attempted action requires (requiredRole: "RIDER" | "DRIVER").
  function oneActiveRole(user, requiredRole) {
    if (user && user.role === requiredRole) return ok("BR-01");
    var acting = user ? String(user.role).toLowerCase() : "nobody";
    return no("BR-01",
      "Blocked by BR-01: you are acting as a " + acting + ". Switch roles to do that.");
  }

  // BR-02 -- role switch blocked while any open listing or open (not-yet-closed) match exists.
  // openListings, openMatches: arrays already filtered to OPEN / open-derived by the caller.
  // blockingLabel: optional human name of the first blocking item.
  function roleSwitchAllowed(openListings, openMatches, blockingLabel) {
    var hasListing = openListings && openListings.length > 0;
    var hasMatch = openMatches && openMatches.length > 0;
    if (!hasListing && !hasMatch) return ok("BR-02");
    var item = blockingLabel ||
      (hasListing ? "an open listing" : "an open match");
    return no("BR-02",
      "Blocked by BR-02: you still have " + item + ". Close it before switching roles.");
  }

  // BR-04 -- a listing is visible only while its poster is Verified, the listing is OPEN,
  // and (TRIP only) at least one seat remains.
  function listingVisible(listing, poster) {
    if (!listing || !poster) {
      return no("BR-04", "Blocked by BR-04: that listing is no longer open.");
    }
    var posterOk = poster.verificationStatus === "Verified";
    var openOk = listing.status === "OPEN";
    var seatOk = listing.type !== "TRIP" || listing.seatsRemaining > 0;
    if (posterOk && openOk && seatOk) return ok("BR-04");
    return no("BR-04", "Blocked by BR-04: that listing is no longer open.");
  }

  // BR-05 -- confirming a seat needs the TRIP OPEN with seatsRemaining > 0.
  function seatAvailable(tripListing) {
    if (tripListing && tripListing.status === "OPEN" && tripListing.seatsRemaining > 0) {
      return ok("BR-05");
    }
    return no("BR-05", "Blocked by BR-05: this trip has no seats left.");
  }

  // BR-06 -- a rider may hold only one CONFIRMED seat per travel date.
  // confirmedMatches: the rider's matches already filtered to CONFIRMED (open, not past).
  // travelDate: the date being requested/confirmed. excludeMatchId: the match under test.
  function oneConfirmedSeatPerDate(confirmedMatches, travelDate, excludeMatchId) {
    var list = confirmedMatches || [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.matchId === excludeMatchId) continue;
      if (m.travelDate === travelDate) {
        return no("BR-06",
          "Blocked by BR-06: you already hold a confirmed seat on " + travelDate + ".");
      }
    }
    return ok("BR-06");
  }

  // BR-07 -- amounts are a cash arrangement, never processed. Used to reject an offer
  // after confirmation (the amount was frozen).
  function amountsAreCashOnly(matchStatus) {
    if (matchStatus === "CONFIRMED") {
      return no("BR-07",
        "Blocked by BR-07: the contribution was frozen when the seat was confirmed.");
    }
    return ok("BR-07");
  }

  // BR-08 -- a user may not request/offer on their own listing.
  function notOwnListing(user, listing) {
    if (user && listing && user.userId === listing.posterId) {
      return no("BR-08", "Blocked by BR-08: you cannot request a seat on your own listing.");
    }
    return ok("BR-08");
  }

  // BR-09 -- only an approved-school email domain may create a profile / appear on a board.
  // schools: the vr_schools array. Returns the domain list in the message on failure.
  function approvedSchool(emailDomain, schools) {
    var list = schools || [];
    var want = norm(emailDomain);
    for (var i = 0; i < list.length; i++) {
      if (norm(list[i].emailDomain) === want) return ok("BR-09");
    }
    var domains = list.map(function (s) { return s.emailDomain; }).join(", ");
    return no("BR-09",
      "Blocked by BR-09: " + (emailDomain || "(none)") +
      " is not an approved school. Approved: " + domains + ".");
  }

  window.VR.rules = {
    sameSchool: sameSchool,
    oneActiveRole: oneActiveRole,
    roleSwitchAllowed: roleSwitchAllowed,
    listingVisible: listingVisible,
    seatAvailable: seatAvailable,
    oneConfirmedSeatPerDate: oneConfirmedSeatPerDate,
    amountsAreCashOnly: amountsAreCashOnly,
    notOwnListing: notOwnListing,
    approvedSchool: approvedSchool
  };
})();
