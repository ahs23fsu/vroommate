/* Vroommate storage helper -- window.VR.storage
   Thin typed wrapper over localStorage for the six vr_* collections.
   No network. No fetch. Everything is JSON in localStorage. */
(function () {
  "use strict";
  window.VR = window.VR || {};

  var KEYS = {
    schools: "vr_schools",
    users: "vr_users",
    listings: "vr_listings",
    matches: "vr_matches",
    messages: "vr_messages",
    meta: "vr_meta"
  };

  function readRaw(key) {
    try {
      var s = localStorage.getItem(key);
      return s == null ? null : JSON.parse(s);
    } catch (e) {
      return null;
    }
  }

  function writeRaw(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // Collections (schools, users, listings, matches, messages) default to [].
  function getCollection(key) {
    var v = readRaw(key);
    return Array.isArray(v) ? v : [];
  }

  function setCollection(key, arr) {
    writeRaw(key, Array.isArray(arr) ? arr : []);
  }

  // meta is a single object.
  function getMeta() {
    var v = readRaw(KEYS.meta);
    return v && typeof v === "object" ? v : {};
  }

  function setMeta(obj) {
    writeRaw(KEYS.meta, obj && typeof obj === "object" ? obj : {});
  }

  // Remove every vr_* key -- used by Reset (FR-13 / process 7.0).
  function clearAll() {
    Object.keys(KEYS).forEach(function (k) {
      localStorage.removeItem(KEYS[k]);
    });
  }

  window.VR.storage = {
    KEYS: KEYS,
    getCollection: getCollection,
    setCollection: setCollection,
    getMeta: getMeta,
    setMeta: setMeta,
    clearAll: clearAll
  };
})();
