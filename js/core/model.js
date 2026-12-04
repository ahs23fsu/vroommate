/* Vroommate model -- window.VR.model
   CRUD helpers over the six stores, id generation, and the FR-16
   open/closed derivation. No DOM here. Depends on VR.storage. */
(function () {
  "use strict";
  window.VR = window.VR || {};
  var S = window.VR.storage;

  function genId(prefix) {
    return prefix + "_" + Date.now().toString(36) + "_" +
      Math.random().toString(36).slice(2, 8);
  }

  // --- today, as a YYYY-MM-DD string in local time ---
  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  // --- generic collection accessors ---
  function all(key) { return S.getCollection(key); }

  function find(key, id, idField) {
    var arr = S.getCollection(key);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i][idField] === id) return arr[i];
    }
    return null;
  }

  function insert(key, record) {
    var arr = S.getCollection(key);
    arr.push(record);
    S.setCollection(key, arr);
    return record;
  }

  function update(key, id, idField, patch) {
    var arr = S.getCollection(key);
    for (var i = 0; i < arr.length; i++) {
      if (arr[i][idField] === id) {
        for (var k in patch) {
          if (Object.prototype.hasOwnProperty.call(patch, k)) arr[i][k] = patch[k];
        }
        S.setCollection(key, arr);
        return arr[i];
      }
    }
    return null;
  }

  // --- FR-16: derive whether a match is open or closed at read time ---
  // COMPLETED = CONFIRMED with a travelDate earlier than today. Never stored.
  function deriveMatchState(match) {
    if (!match) return { bucket: "CLOSED", completed: false, status: null };
    var status = match.status;
    if (status === "CANCELLED") {
      return { bucket: "CLOSED", completed: false, status: "CANCELLED" };
    }
    if (status === "CONFIRMED") {
      if (match.travelDate && match.travelDate < todayISO()) {
        return { bucket: "CLOSED", completed: true, status: "COMPLETED" };
      }
      return { bucket: "OPEN", completed: false, status: "CONFIRMED" };
    }
    if (status === "PENDING") {
      return { bucket: "OPEN", completed: false, status: "PENDING" };
    }
    return { bucket: "CLOSED", completed: false, status: status };
  }

  // Human-facing status label for a match (uses the derivation).
  function matchDisplayStatus(match) {
    return deriveMatchState(match).status;
  }

  // --- active persona (D6 vr_meta.activeUserId) ---
  function getActiveUser() {
    var meta = S.getMeta();
    if (!meta.activeUserId) return null;
    return find(S.KEYS.users, meta.activeUserId, "userId");
  }

  function setActiveUser(userId) {
    var meta = S.getMeta();
    meta.activeUserId = userId;
    S.setMeta(meta);
  }

  window.VR.model = {
    genId: genId,
    todayISO: todayISO,
    all: all,
    find: find,
    insert: insert,
    update: update,
    deriveMatchState: deriveMatchState,
    matchDisplayStatus: matchDisplayStatus,
    getActiveUser: getActiveUser,
    setActiveUser: setActiveUser
  };
})();
