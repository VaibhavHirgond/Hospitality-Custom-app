"use strict";
var assert = require("assert");

globalThis.__qdynamicsAlias = { internal: "/kamra", display: "/qdynamics-hospitality", guest: true };
var ua = require("../../public/js/url-alias.js");

var INTERNAL = "/kamra";
var DISPLAY = "/qdynamics-hospitality";
var GUEST_PATHS = [
  "/book",
  "/book/",
  "/book/2026-12-05/2026-12-07/2/0",
  "/book/2026-12-05/2026-12-07/2/0/extra",
  "/book/kamra-demo-palace",
  "/stay/slug",
  "/stay/slug/2026-12-05/2026-12-07/2/0",
  "/checkin",
  "/checkin/tok",
  "/hk",
  "/hk/sub",
  "/update-password"
];

function roundTrip(url) {
  var internal = ua.toInternalPath(url);
  var display = ua.toDisplayPath(internal);
  return { internal: internal, display: display };
}

for (var i = 0; i < GUEST_PATHS.length; i++) {
  var g = GUEST_PATHS[i];
  var kamraUrl = INTERNAL + g + "?x=1&y=2#frag";
  var dispUrl = DISPLAY + g + "?x=1&y=2#frag";

  var kamraRt = roundTrip(kamraUrl);
  assert.strictEqual(kamraRt.internal, kamraUrl, "kamra guest toInternal unchanged: " + kamraUrl);
  assert.strictEqual(kamraRt.display, dispUrl, "kamra guest -> display + query/hash kept: " + kamraUrl);

  var dispRt = roundTrip(dispUrl);
  assert.strictEqual(dispRt.internal, kamraUrl, "display guest -> internal: " + dispUrl);
  assert.strictEqual(dispRt.display, dispUrl, "display guest round-trip: " + dispUrl);

  assert.strictEqual(ua.toDisplayPath(ua.toInternalPath(dispUrl)), dispUrl, "display round-trip: " + dispUrl);
  assert.strictEqual(ua.toInternalPath(ua.toDisplayPath(kamraUrl)), kamraUrl, "internal round-trip: " + kamraUrl);
}

assert.strictEqual(ua.toDisplayPath(INTERNAL + "/book/2026-12-05/2026-12-07/2/0"), DISPLAY + "/book/2026-12-05/2026-12-07/2/0");
assert.strictEqual(ua.toInternalPath(DISPLAY + "/book/2026-12-05/2026-12-07/2/0"), INTERNAL + "/book/2026-12-05/2026-12-07/2/0");

assert.strictEqual(ua.toDisplayPath("/kamrax/book"), "/kamrax/book");
assert.strictEqual(ua.toInternalPath("/qdynamics-hospitalityx/book"), "/qdynamics-hospitalityx/book");
assert.strictEqual(ua.toDisplayPath(INTERNAL + "/bookx"), DISPLAY + "/bookx");
assert.strictEqual(ua.toDisplayPath(INTERNAL + "/kamrax"), DISPLAY + "/kamrax");
assert.strictEqual(ua.isGuestInternalPath("/kamrax/book"), false);
assert.strictEqual(ua.isGuestInternalPath(INTERNAL + "x/book"), false);
assert.strictEqual(ua.isGuestInternalPath(INTERNAL + "/bookx"), false);
assert.strictEqual(ua.isGuestInternalPath(INTERNAL + "/booking-settings"), false);
assert.strictEqual(ua.isGuestInternalPath(INTERNAL + "/book"), true);
assert.strictEqual(ua.isGuestInternalPath(INTERNAL + "/hkx"), false);

assert.strictEqual(ua.toInternalPath(DISPLAY + "/book?checkin=1&x=2#h"), INTERNAL + "/book?checkin=1&x=2#h");
assert.strictEqual(ua.rewriteLocation(DISPLAY + "/book/2026-12-05/2026-12-07/2/0?p=1#h", ua.toInternalPath, "http://x"), INTERNAL + "/book/2026-12-05/2026-12-07/2/0?p=1#h");
assert.strictEqual(ua.rewriteLocation(INTERNAL + "/book/2026-12-05/2026-12-07/2/0?p=1#h", ua.toDisplayPath, "http://x"), DISPLAY + "/book/2026-12-05/2026-12-07/2/0?p=1#h");

function makeDomRoot(initialUrl) {
  var anchors = [];
  var root = {
    location: { pathname: "", search: "", hash: "", origin: "http://localhost" },
    history: { state: null, pushState: function () {}, replaceState: function () {}, },
    document: { readyState: "loading", addEventListener: function () {}, getElementById: function () { return null; }, documentElement: { childNodes: [], }, },
    addEventListener: function () {},
    MutationObserver: undefined,
    Promise: Promise,
    setTimeout: function (fn) { return 0; },
  };
  setLoc(root, initialUrl);
  return root;
}
function setLoc(root, url) {
  var end = url.length;
  var qs = url.indexOf("?");
  var hs = url.indexOf("#");
  if (qs >= 0 && qs < end) end = qs;
  if (hs >= 0 && hs < end) end = hs;
  root.location.pathname = url.slice(0, end);
  root.location.search = "";
  root.location.hash = "";
  if (qs >= 0) { root.location.search = hs > qs ? url.slice(qs, hs) : url.slice(qs); }
  if (hs >= 0) { root.location.hash = url.slice(hs); }
}

console.log("guest alias node tests passed");
