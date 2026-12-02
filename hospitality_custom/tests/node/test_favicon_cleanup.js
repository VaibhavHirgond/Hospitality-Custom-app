"use strict";
var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var script = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/kamra-icon-cleanup.js", "utf8");

function makeWindow() {
  var dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "http://erpnext.localhost/kamra/", runScripts: "dangerously" });
  var window = dom.window;
  global.window = window;
  global.document = window.document;
  return window;
}

function iconLinks(window) {
  var links = window.document.getElementsByTagName("link");
  var out = [];
  for (var i = 0; i < links.length; i++) {
    out.push({ rel: links[i].getAttribute("rel") || "", href: links[i].getAttribute("href") || "" });
  }
  return out;
}

function kamraIconHrefs(window) {
  return iconLinks(window).filter(function (l) { return l.href.indexOf("/assets/kamra/frontend/") >= 0; });
}

function qIconHrefs(window) {
  return iconLinks(window).filter(function (l) { return l.href.indexOf("/assets/hospitality_custom/images/") >= 0; });
}

var passed = 0;
var failed = 0;
var pending = [];
function check(name, fn) {
  return (async function () {
    try {
      await fn();
      passed = passed + 1;
      console.log("PASS " + name);
    } catch (e) {
      failed = failed + 1;
      console.log("FAIL " + name + ": " + e.message);
    }
  })();
}

function wait(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

(async function () {
  await check("cleanup removes Kamra icon links and keeps Q icons", async function () {
    var window = makeWindow();
    var head = window.document.head;
    var a1 = window.document.createElement("link"); a1.rel = "icon"; a1.href = "/assets/kamra/frontend/kamra-mark.svg"; a1.type = "image/svg+xml";
    var a2 = window.document.createElement("link"); a2.rel = "icon"; a2.href = "/assets/kamra/frontend/favicon-32.png"; a2.type = "image/png";
    var a3 = window.document.createElement("link"); a3.rel = "apple-touch-icon"; a3.href = "/assets/kamra/frontend/apple-touch-180.png";
    head.appendChild(a1); head.appendChild(a2); head.appendChild(a3);
    var q1 = window.document.createElement("link"); q1.rel = "icon"; q1.href = "/assets/hospitality_custom/images/favicon-32.png"; q1.sizes = "32x32"; q1.type = "image/png";
    var q2 = window.document.createElement("link"); q2.rel = "apple-touch-icon"; q2.href = "/assets/hospitality_custom/images/apple-touch-icon-180.png"; q2.sizes = "180x180";
    head.appendChild(q1); head.appendChild(q2);

    window.eval(script);

    await wait(50);
    var k = kamraIconHrefs(window);
    assert.strictEqual(k.length, 0, "Kamra icons should be removed, got " + JSON.stringify(k));
    var q = qIconHrefs(window);
    assert.strictEqual(q.length, 2, "Q icons should remain, got " + q.length);
    var all = iconLinks(window);
    var last = all[all.length - 1];
    assert.strictEqual(last.href, qTouchExpected(), "last icon link should be Q touch icon");
  });

  // Test 2: observer removes Kamra icon added at runtime
  await check("observer removes Kamra icon link added after load", async function () {
    var window = makeWindow();
    var head = window.document.head;
    var q1 = window.document.createElement("link"); q1.rel = "icon"; q1.href = "/assets/hospitality_custom/images/favicon-32.png"; q1.sizes = "32x32"; q1.type = "image/png";
    head.appendChild(q1);
    window.eval(script);
    await wait(50);
    assert.strictEqual(kamraIconHrefs(window).length, 0);
    var k2 = window.document.createElement("link");
    k2.rel = "icon";
    k2.href = "/assets/kamra/frontend/favicon-32.png";
    head.appendChild(k2);
    await wait(150);
    assert.strictEqual(kamraIconHrefs(window).length, 0, "runtime-added Kamra icon should be removed by observer");
    assert.strictEqual(qIconHrefs(window).length, 2, "Q icons should still be present");
  });

  // Test 3: no Kamra icons at load -> nothing removed, Q icons kept
  await check("no Kamra icons at load keeps Q icons intact", async function () {
    var window = makeWindow();
    var head = window.document.head;
    var q1 = window.document.createElement("link"); q1.rel = "icon"; q1.href = "/assets/hospitality_custom/images/favicon-32.png"; q1.sizes = "32x32"; q1.type = "image/png";
    head.appendChild(q1);
    window.eval(script);
    await wait(50);
    assert.strictEqual(kamraIconHrefs(window).length, 0);
    assert.strictEqual(qIconHrefs(window).length, 2, "Q icons should still be present");
  });

  console.log("passed " + passed + ", failed " + failed);
  if (failed > 0) process.exitCode = 1;
})();

function qTouchExpected() {
  return "/assets/hospitality_custom/images/apple-touch-icon-180.png";
}
