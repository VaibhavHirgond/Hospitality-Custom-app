"use strict";

var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var script = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/url-alias.js", "utf8");

function wait(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

function setup(html, url) {
  var dom = new JSDOM(html, { url: url, runScripts: "dangerously", pretendToBeVisual: true });
  dom.window.__qdynamicsAlias = { internal: "/kamra", display: "/qdynamics-hospitality", guest: true };
  return dom.window;
}

async function testGuestHistoryWrapper() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div id=\"app\">Booking</div></div></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0");
  window.eval(script);
  await wait(150);
  assert.strictEqual(window.location.pathname, "/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0");
  assert.ok(window.location.pathname.indexOf("/kamra") < 0);

  window.history.pushState({ k: 1 }, "", "/kamra/book/2026-12-06/2026-12-08/2/0?p=1#frag");
  await wait(50);
  assert.strictEqual(window.location.pathname + window.location.search + window.location.hash, "/qdynamics-hospitality/book/2026-12-06/2026-12-08/2/0?p=1#frag", "pushState guest normalized to display at rest");
  assert.deepStrictEqual(window.history.state, { k: 1 });

  window.history.pushState(null, "", "/kamra/stay/slug");
  await wait(50);
  assert.strictEqual(window.location.pathname, "/qdynamics-hospitality/stay/slug");

  window.history.replaceState(null, "", "/kamra/checkin/tok?x=1");
  await wait(50);
  assert.strictEqual(window.location.pathname + window.location.search, "/qdynamics-hospitality/checkin/tok?x=1");

  window.history.pushState(null, "", "/kamra/hk");
  await wait(50);
  assert.strictEqual(window.location.pathname, "/qdynamics-hospitality/hk");

  window.history.pushState(null, "", "/kamra/update-password?key=abc");
  await wait(50);
  assert.strictEqual(window.location.pathname + window.location.search, "/qdynamics-hospitality/update-password?key=abc");
}

async function testGuestPopstate() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div>Booking</div></div></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book");
  window.eval(script);
  await wait(150);
  window.history.pushState(null, "", "/kamra/book/2026-12-05/2026-12-07/2/0");
  await wait(50);
  window.history.back();
  await wait(100);
  assert.strictEqual(window.location.pathname, "/qdynamics-hospitality/book", "popstate restores display guest");
}

async function testGuestAnchorRewrite() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div>x</div></div><a id=\"g1\" href=\"/kamra/book/2026-12-05/2026-12-07/2/0?x=1#h\">Book</a><a id=\"g2\" href=\"/kamra/stay/slug\">Stay</a><a id=\"g3\" href=\"/kamra/hk\">Hk</a><a id=\"g4\" href=\"/kamra/checkin/tok\">CI</a><a id=\"g5\" href=\"/kamra/update-password\">UP</a><a id=\"s1\" href=\"/kamra/reservations\">Staff</a><a id=\"x1\" href=\"/kamrax/book\">X</a><a id=\"x2\" href=\"http://other.example/kamra/book\">Y</a><a id=\"x3\" href=\"/kamra/bookx\">Z</a></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book");
  window.eval(script);
  await wait(150);
  assert.strictEqual(window.document.getElementById("g1").getAttribute("href"), "/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0?x=1#h");
  assert.strictEqual(window.document.getElementById("g2").getAttribute("href"), "/qdynamics-hospitality/stay/slug");
  assert.strictEqual(window.document.getElementById("g3").getAttribute("href"), "/qdynamics-hospitality/hk");
  assert.strictEqual(window.document.getElementById("g4").getAttribute("href"), "/qdynamics-hospitality/checkin/tok");
  assert.strictEqual(window.document.getElementById("g5").getAttribute("href"), "/qdynamics-hospitality/update-password");
  assert.strictEqual(window.document.getElementById("s1").getAttribute("href"), "/qdynamics-hospitality/reservations");
  assert.strictEqual(window.document.getElementById("x1").getAttribute("href"), "/kamrax/book");
  assert.strictEqual(window.document.getElementById("x2").getAttribute("href"), "http://other.example/kamra/book");
  assert.strictEqual(window.document.getElementById("x3").getAttribute("href"), "/qdynamics-hospitality/bookx");
}

async function testGuestSafetyNet() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><!--empty--></div><a id=\"a\" href=\"/kamra/book\">x</a></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0");
  window.eval(script);
  await wait(3400);
  assert.strictEqual(window.location.pathname, "/kamra/book/2026-12-05/2026-12-07/2/0", "mount failure restores internal guest URL");
  assert.strictEqual(window.__qdynamicsAliasFailed, true);
  assert.strictEqual(window.__qdynamicsAliasTranslating, false);
  assert.strictEqual(window.document.getElementById("a").getAttribute("href"), "/kamra/book", "anchors left alone on failure");
}

async function testWindowOpenNormalization() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div>x</div></div></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book");
  var opened = [];
  var nativeOpen = window.open;
  window.open = function (url, target, features) { opened.push({ url: url, target: target, features: features }); return null; };
  window.eval(script);
  await wait(150);
  var origOpen = window.open;
  window.open("/kamra/book/2026-12-05/2026-12-07/2/0?x=1", "_blank", "noopener");
  assert.strictEqual(opened.length, 1);
  assert.strictEqual(opened[0].url, "/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0?x=1", "window.open /kamra guest -> display");
  assert.strictEqual(opened[0].target, "_blank");
  window.open("http://other.example/kamra/book", "_blank");
  assert.strictEqual(opened[1].url, "http://other.example/kamra/book", "cross-origin untouched");
  window.open("/kamra/reservations", "_blank");
  assert.strictEqual(opened[2].url, "/kamra/reservations", "non-guest /kamra window.open untouched");
}

async function testGuestLangShim() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div>x</div></div></body></html>", "http://erpnext.localhost/qdynamics-hospitality/book");
  window.eval(script);
  await wait(100);
  window.localStorage.setItem("kamra-lang", "en");
  window.localStorage.setItem("kamra-guest-lang", "es");
  assert.strictEqual(window.localStorage.getItem("kamra-lang"), "es", "guest page kamra-lang reads kamra-guest-lang on display guest");
  window.localStorage.setItem("kamra-lang", "fr");
  assert.strictEqual(window.localStorage.getItem("kamra-guest-lang"), "fr", "guest page kamra-lang writes kamra-guest-lang");
  window.history.pushState(null, "", "/kamra/reservations");
  await wait(50);
  window.localStorage.setItem("kamra-lang", "de");
  assert.strictEqual(window.localStorage.getItem("kamra-lang"), "de", "staff page kamra-lang unaffected");
}

async function main() {
  await testGuestHistoryWrapper();
  await testGuestPopstate();
  await testGuestAnchorRewrite();
  await testGuestSafetyNet();
  await testWindowOpenNormalization();
  await testGuestLangShim();
  console.log("PASS guest history wrapper / popstate / anchor / safety / window.open / lang shim");
}

main().then(function () {}, function (error) { console.error(error.stack); process.exitCode = 1; });
