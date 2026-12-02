"use strict";
var assert = require("assert");
var ua = require("../../public/js/url-alias.js");

function setLocation(root, url) {
  var end = url.length;
  var qs = url.indexOf("?");
  var hs = url.indexOf("#");
  if (qs >= 0 && qs < end) end = qs;
  if (hs >= 0 && hs < end) end = hs;
  root.location.pathname = url.slice(0, end);
  root.location.search = "";
  root.location.hash = "";
  if (qs >= 0) {
    if (hs >= 0 && hs > qs) {
      root.location.search = url.slice(qs, hs);
      root.location.hash = url.slice(hs);
    } else {
      root.location.search = url.slice(qs);
    }
  } else if (hs >= 0) {
    root.location.hash = url.slice(hs);
  }
}

function makeRoot(initialUrl) {
  var state = null;
  var pushed = [];
  var replaced = [];
  var timeouts = [];
  var rafs = [];
  var popstateHandlers = [];
  var rootNode = { childNodes: [{}] };
  var root = {
    __qdynamicsAliasInstalled: undefined,
    Promise: undefined,
    setTimeout: function (fn, ms) { timeouts.push({ fn: fn, ms: ms }); return timeouts.length; },
    clearTimeout: function (id) { },
    requestAnimationFrame: function (fn) { rafs.push(fn); return rafs.length; },
    document: {
      documentElement: {},
      body: {},
      getElementById: function () { return rootNode; },
      addEventListener: function (type, fn) { },
      readyState: "complete"
    },
    history: {
      pushState: function (s, t, u) {
        if (typeof u === "string") setLocation(root, u);
        pushed.push({ state: s, title: t, url: u });
        state = s;
      },
      replaceState: function (s, t, u) {
        if (typeof u === "string") setLocation(root, u);
        replaced.push({ state: s, title: t, url: u });
        state = s;
      },
      state: state,
      origin: "http://localhost"
    },
    location: {
      pathname: "/",
      search: "",
      hash: "",
      origin: "http://localhost"
    },
    addEventListener: function (type, fn, capture) {
      if (type === "popstate") popstateHandlers.push({ fn: fn, capture: capture });
    },
    MutationObserver: function (cb) {
      this.observe = function (a, b) { };
      this.disconnect = function ( ) { };
    }
  };
  setLocation(root, initialUrl);
  root.history.state = state;
  return { root: root, pushed: pushed, replaced: replaced, timeouts: timeouts, rafs: rafs, popstateHandlers: popstateHandlers };
}

function flush(info) {
  while (info.timeouts.length > 0) {
    info.timeouts.shift().fn();
  }
  while (info.rafs.length > 0) {
    info.rafs.shift()();
  }
}

var passed = 0;
function check(name, fn) {
  try {
    fn();
    passed = passed + 1;
    console.log("PASS " + name);
  } catch (e) {
    console.log("FAIL " + name + ": " + e.message);
    process.exitCode = 1;
  }
}

check("toInternalPath same prefix unchanged", function () {
  assert.strictEqual(ua.toInternalPath("/kamra"), "/kamra");
  assert.strictEqual(ua.toInternalPath("/kamra/reservations"), "/kamra/reservations");
});

check("toInternalPath display to internal", function () {
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality"), "/kamra");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/reservations"), "/kamra/reservations");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/reservations?x=1#h"), "/kamra/reservations?x=1#h");
});

check("toInternalPath preserves query and hash", function () {
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/a?b=2"), "/kamra/a?b=2");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/a#s"), "/kamra/a#s");
});

check("toInternalPath whole segment only", function () {
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitalityx"), "/qdynamics-hospitalityx");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitalityx/res"), "/qdynamics-hospitalityx/res");
  assert.strictEqual(ua.toInternalPath("/kamra-test"), "/kamra-test");
  assert.strictEqual(ua.toInternalPath("/kamrax/res"), "/kamrax/res");
  assert.strictEqual(ua.toInternalPath("/other"), "/other");
});

check("toInternalPath guest routes unchanged", function () {
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/book"), "/kamra/book");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/book/"), "/kamra/book/");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/stay/abc"), "/kamra/stay/abc");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/stay/abc/"), "/kamra/stay/abc/");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/checkin/tok"), "/kamra/checkin/tok");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/checkin"), "/kamra/checkin");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/hk"), "/kamra/hk");
  assert.strictEqual(ua.toInternalPath("/qdynamics-hospitality/update-password"), "/kamra/update-password");
});

check("toDisplayPath internal to display", function () {
  assert.strictEqual(ua.toDisplayPath("/kamra"), "/qdynamics-hospitality");
  assert.strictEqual(ua.toDisplayPath("/kamra/reservations"), "/qdynamics-hospitality/reservations");
  assert.strictEqual(ua.toDisplayPath("/kamra/reservations?x=1#h"), "/qdynamics-hospitality/reservations?x=1#h");
});

check("toDisplayPath guest routes unchanged", function () {
  assert.strictEqual(ua.toDisplayPath("/kamra/book"), "/kamra/book");
  assert.strictEqual(ua.toDisplayPath("/kamra/stay/abc"), "/kamra/stay/abc");
  assert.strictEqual(ua.toDisplayPath("/kamra/checkin/tok"), "/kamra/checkin/tok");
  assert.strictEqual(ua.toDisplayPath("/kamra/hk"), "/kamra/hk");
  assert.strictEqual(ua.toDisplayPath("/kamra/update-password"), "/kamra/update-password");
});

check("toDisplayPath whole segment only", function () {
  assert.strictEqual(ua.toDisplayPath("/kamra-test"), "/kamra-test");
  assert.strictEqual(ua.toDisplayPath("/kamrax/res"), "/kamrax/res");
  assert.strictEqual(ua.toDisplayPath("/other"), "/other");
});

check("parseUrl splits query and hash", function () {
  var p = ua.parseUrl("/a?b=1#h", "http://localhost");
  assert.strictEqual(p.path, "/a");
  assert.strictEqual(p.search, "?b=1");
  assert.strictEqual(p.hash, "#h");
});

check("parseUrl rejects cross-origin absolute", function () {
  assert.strictEqual(ua.parseUrl("http://other.com/kamra", "http://localhost"), null);
});

check("parseUrl accepts same-origin absolute", function () {
  var p = ua.parseUrl("http://localhost/kamra/a", "http://localhost");
  assert.strictEqual(p.path, "/kamra/a");
});

check("history wrapper normalizes pushState to internal", function () {
  var info = makeRoot("/qdynamics-hospitality/reservations");
  ua.install(info.root);
  flush(info);
  info.root.history.pushState({ page: 1 }, "t", "/qdynamics-hospitality/reservations");
  assert.strictEqual(info.pushed.length, 1);
  assert.strictEqual(info.pushed[0].url, "/kamra/reservations");
  assert.strictEqual(info.pushed[0].state.page, 1);
});

check("history wrapper normalizes replaceState to internal", function () {
  var info = makeRoot("/kamra/reservations");
  ua.install(info.root);
  flush(info);
  info.root.history.replaceState({ page: 2 }, "t", "/qdynamics-hospitality/reservations");
  assert.strictEqual(info.replaced.length, 2);
  assert.strictEqual(info.replaced[info.replaced.length - 1].url, "/kamra/reservations");
  assert.strictEqual(info.replaced[info.replaced.length - 1].state.page, 2);
});

check("history wrapper leaves non-string url untouched", function () {
  var info = makeRoot("/kamra/reservations");
  ua.install(info.root);
  flush(info);
  info.root.history.pushState({ page: 3 }, "t", null);
  assert.strictEqual(info.pushed.length, 1);
  assert.strictEqual(info.pushed[0].url, null);
});

check("history wrapper leaves other paths untouched", function () {
  var info = makeRoot("/kamra/reservations");
  ua.install(info.root);
  flush(info);
  info.root.history.pushState(null, "t", "/other");
  assert.strictEqual(info.pushed[0].url, "/other");
  info.root.history.pushState(null, "t", "/kamra-test");
  assert.strictEqual(info.pushed[1].url, "/kamra-test");
});

check("popstate rewrites to internal then restores display", function () {
  var info = makeRoot("/qdynamics-hospitality/reservations");
  ua.install(info.root);
  flush(info);
  assert.strictEqual(info.popstateHandlers.length, 1);
  assert.strictEqual(info.popstateHandlers[0].capture, true);
  info.popstateHandlers[0].fn();
  assert.strictEqual(info.replaced[info.replaced.length - 1].url, "/kamra/reservations");
  flush(info);
  assert.strictEqual(info.replaced[info.replaced.length - 1].url, "/qdynamics-hospitality/reservations");
});

check("install on non-kamra base still installs safely", function () {
  var info = makeRoot("/other");
  ua.install(info.root);
  flush(info);
  assert.strictEqual(info.root.__qdynamicsAliasInstalled, true);
});

console.log("passed " + passed);
