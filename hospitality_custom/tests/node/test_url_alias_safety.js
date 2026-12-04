"use strict";

var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var script = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/url-alias.js", "utf8");

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function setup(html, url) {
  var dom = new JSDOM(html, { url: url, runScripts: "dangerously", pretendToBeVisual: true });
  dom.window.__qdynamicsAlias = { internal: "/kamra", display: "/qdynamics-hospitality" };
  return dom.window;
}

async function testMountFailure() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><!--$--></div><a id=\"existing\" href=\"/kamra/today\">Today</a></body></html>", "http://erpnext.localhost/qdynamics-hospitality/reservations");
  window.eval(script);
  await wait(3400);
  assert.strictEqual(window.location.pathname, "/kamra/reservations");
  assert.strictEqual(window.__qdynamicsAliasFailed, true);
  assert.strictEqual(window.__qdynamicsAliasTranslating, false);
  assert.strictEqual(window.document.getElementById("existing").getAttribute("href"), "/kamra/today");
  var later = window.document.createElement("a");
  later.id = "later";
  later.setAttribute("href", "/kamra/settings");
  window.document.body.appendChild(later);
  await wait(100);
  assert.strictEqual(later.getAttribute("href"), "/kamra/settings");
  window.history.pushState(null, "", "/kamra/reservations");
  await wait(50);
  assert.strictEqual(window.location.pathname, "/kamra/reservations");
}

async function testSuccessKeepsDisplay() {
  var window = setup("<!doctype html><html><body><div id=\"root\"><div id=\"app\">Ready</div></div></body></html>", "http://erpnext.localhost/qdynamics-hospitality/reservations");
  window.eval(script);
  await wait(150);
  assert.strictEqual(window.location.pathname, "/qdynamics-hospitality/reservations");
  assert.strictEqual(window.__qdynamicsAliasReady, true);
  assert.strictEqual(window.__qdynamicsAliasFailed, undefined);
  assert.ok(window.document.getElementById("app"));
}

async function main() {
  await testMountFailure();
  await testSuccessKeepsDisplay();
  console.log("PASS mount failure restores internal URL and stops translation");
  console.log("PASS successful mount keeps display URL");
}

main().then(function () {}, function (error) {
  console.error(error.stack);
  process.exitCode = 1;
});
