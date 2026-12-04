"use strict";
var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var KAMRA = "/home/vaibhav/frappe-v16/frappe-bench/apps/kamra/frontend/node_modules";

function wait(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function setup(url) {
  var dom = new JSDOM("<!doctype html><html><head></head><body><div id=\"root\"></div></body></html>", { url: url, runScripts: "dangerously" });
  var window = dom.window;
  global.window = window;
  global.document = window.document;
  window.__qdynamicsAlias = { internal: "/kamra", display: "/qdynamics-hospitality" };
  var script = window.document.createElement("script");
  script.textContent = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/url-alias.js", "utf8");
  window.document.head.appendChild(script);
  return { window: window, document: window.document };
}

var passed = 0;
var failed = 0;
function check(name, fn) {
  return Promise.resolve().then(fn).then(function () {
    passed = passed + 1;
    console.log("PASS " + name);
  }, function (e) {
    failed = failed + 1;
    console.log("FAIL " + name + ": " + e.message);
  });
}

(async function () {
  var env = setup("http://erpnext.localhost/qdynamics-hospitality/reservations");
  var window = env.window;
  var document = env.document;
  assert.strictEqual(window.__qdynamicsAliasInstalled, true, "url-alias should be installed");
  var React = require(KAMRA + "/react");
  var ReactDOMClient = require(KAMRA + "/react-dom/client");
  var RRD = require(KAMRA + "/react-router-dom");
  var createRoot = ReactDOMClient.createRoot;
  var BrowserRouter = RRD.BrowserRouter;
  var Routes = RRD.Routes;
  var Route = RRD.Route;
  var useLocation = RRD.useLocation;
  var useNavigate = RRD.useNavigate;
  var routerState = { pathname: null };
  var navigateFn = null;
  function Reservations() {
    routerState.pathname = useLocation().pathname;
    navigateFn = useNavigate();
    return React.createElement("div", { id: "view-reservations" }, "reservations");
  }
  function Today() {
    routerState.pathname = useLocation().pathname;
    navigateFn = useNavigate();
    return React.createElement("div", { id: "view-today" }, "today");
  }
  var root = createRoot(document.getElementById("root"));
  root.render(React.createElement(BrowserRouter, { basename: "/kamra" },
    React.createElement(Routes, null,
      React.createElement(Route, { path: "reservations", element: React.createElement(Reservations) }),
      React.createElement(Route, { path: "today", element: React.createElement(Today) })
    )
  ));
  await wait(150);
  await check("load at display URL shows display form with internal router state", async function () {
    assert.ok(window.location.href.indexOf("/qdynamics-hospitality/reservations") >= 0, "href=" + window.location.href);
    assert.ok(routerState.pathname.indexOf("/qdynamics-hospitality") !== 0, "router=" + routerState.pathname);
    assert.ok(document.getElementById("view-reservations"), "reservations view not rendered");
  });
  await check("push navigates internal and shows display form at rest", async function () {
    navigateFn("/today");
    await wait(150);
    assert.ok(window.location.href.indexOf("/qdynamics-hospitality/today") >= 0, "href=" + window.location.href);
    assert.ok(routerState.pathname.indexOf("/qdynamics-hospitality") !== 0, "router=" + routerState.pathname);
    assert.ok(document.getElementById("view-today"), "today view not rendered");
  });
  await check("popstate restores display form after router handles internal", async function () {
    window.history.replaceState(null, "", "/kamra/reservations");
    var popped = false;
    window.addEventListener("popstate", function () { popped = true; });
    window.dispatchEvent(new window.Event("popstate"));
    await wait(150);
    assert.strictEqual(popped, true);
    assert.ok(window.location.href.indexOf("/qdynamics-hospitality/reservations") >= 0, "href=" + window.location.href);
    assert.ok(routerState.pathname.indexOf("/qdynamics-hospitality") !== 0, "router=" + routerState.pathname);
  });
  await check("reload simulation returns to display form on a deep page", async function () {
    var env2 = setup("http://erpnext.localhost/qdynamics-hospitality/bookings/x");
    var window2 = env2.window;
    var React2 = require(KAMRA + "/react");
    var ReactDOMClient2 = require(KAMRA + "/react-dom/client");
    var RRD2 = require(KAMRA + "/react-router-dom");
    var routerState2 = { pathname: null };
    function Bookings() { routerState2.pathname = useLocation().pathname; return React2.createElement("div", null, "bookings"); }
    var root2 = ReactDOMClient2.createRoot(env2.document.getElementById("root"));
    root2.render(React2.createElement(RRD2.BrowserRouter, { basename: "/kamra" },
      React2.createElement(RRD2.Routes, null,
        React2.createElement(RRD2.Route, { path: "bookings/:x", element: React2.createElement(Bookings) })
      )
    ));
    await wait(150);
    assert.ok(window2.location.href.indexOf("/qdynamics-hospitality/bookings/x") >= 0, "href=" + window2.location.href);
    assert.ok(routerState2.pathname.indexOf("/qdynamics-hospitality") !== 0, "router=" + routerState2.pathname);
  });
  console.log("passed " + passed + ", failed " + failed);
  if (failed > 0) process.exitCode = 1;
})();
