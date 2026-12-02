"use strict";
var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var script = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/desk-theme-sync.js", "utf8");

function makeWindow(html) {
  var dom = new JSDOM(html, { url: "http://erpnext.localhost/kamra/", runScripts: "dangerously" });
  var window = dom.window;
  global.window = window;
  global.document = window.document;
  return window;
}

function htmlClass(window) {
  return window.document.documentElement.className || "";
}

function hasDark(window) {
  return htmlClass(window).indexOf("dark") >= 0;
}

var passed = 0;
var failed = 0;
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
  await check("Dark theme applies dark class", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Dark";
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), true);
    assert.strictEqual(window.localStorage.getItem("kamra-theme"), "dark");
  });

  await check("Light theme removes dark class", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Light";
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), false);
    assert.strictEqual(window.localStorage.getItem("kamra-theme"), "light");
  });

  await check("Automatic follows prefers-color-scheme", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Automatic";
    window.matchMedia = function () {
      return { matches: true };
    };
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), true);
    assert.strictEqual(window.localStorage.getItem("kamra-theme"), "dark");
  });

  await check("Automatic light when not dark scheme", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Automatic";
    window.matchMedia = function () {
      return { matches: false };
    };
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), false);
    assert.strictEqual(window.localStorage.getItem("kamra-theme"), "light");
  });

  await check("No desk theme on guest page does nothing", async function () {
    var window = makeWindow("<body></body>");
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), false);
  });

  await check("onFocus re-applies when desk theme changes", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Light";
    var fetched = [];
    window.fetch = function (url, init) {
      fetched.push(url);
      return new Promise(function (resolve) {
        resolve({
          ok: true,
          json: function () {
            return new Promise(function (res) { res({ message: { desk_theme: "Dark" } }); });
          }
        });
      });
    };
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), false);
    window.document.dispatchEvent(new window.Event("visibilitychange"));


    window.document.dispatchEvent(new window.Event("visibilitychange"));
    await wait(150);
    assert.strictEqual(hasDark(window), true);
    assert.ok(fetched.length >= 1, "fetch should have been called on focus, got " + fetched.length);
  });

  await check("onFocus no re-apply when desk theme unchanged", async function () {
    var window = makeWindow("<body></body>");
    window.__deskTheme = "Light";
    var calls = 0;
    window.fetch = function () {
      calls = calls + 1;
      return new Promise(function (resolve) {
        resolve({ ok: true, json: function () { return new Promise(function (res) { res({ message: { desk_theme: "Light" } }); }); } });
      });
    };
    window.eval(script);
    await wait(80);
    assert.strictEqual(hasDark(window), false);

    window.document.dispatchEvent(new window.Event("visibilitychange"));
    await wait(150);
    assert.strictEqual(hasDark(window), false);
    assert.strictEqual(calls, 1);
  });

  console.log("passed " + passed + ", failed " + failed);
  if (failed > 0) process.exitCode = 1;
})();
