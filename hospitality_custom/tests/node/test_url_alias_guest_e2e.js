"use strict";
var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var KAMRA = "/home/vaibhav/frappe-v16/frappe-bench/apps/kamra/frontend/node_modules";

function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function setup(url) {
  var dom = new JSDOM("<!doctype html><html><head></head><body><div id=\"root\"></div></body></html>", { url: url, runScripts: "dangerously" });
  var window = dom.window;
  global.window = window;
  global.document = window.document;
  window.__qdynamicsAlias = { internal: "/kamra", display: "/qdynamics-hospitality", guest: true };
  var script = window.document.createElement("script");
  script.textContent = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/url-alias.js", "utf8");
  window.document.head.appendChild(script);
  return { window: window, document: window.document };
}

(async function () {
  var env = setup("http://erpnext.localhost/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0");
  var window = env.window;
  var document = env.document;
  var React = require(KAMRA + "/react");
  var ReactDOMClient = require(KAMRA + "/react-dom/client");
  var RRD = require(KAMRA + "/react-router-dom");
  var Booking = function () {
    var loc = RRD.useLocation();
    var params = RRD.useParams();
    var nav = RRD.useNavigate();
    return React.createElement("div", { id: "view-book", "data-path": loc.pathname, "data-checkin": params.checkin || "", "data-checkout": params.checkout || "", "data-adults": params.adults || "", "data-children": params.children || "" }, "book");
  };
  var BookHome = function () { return React.createElement("div", { id: "view-book-home" }, "book"); };
  var root = ReactDOMClient.createRoot(document.getElementById("root"));
  root.render(React.createElement(RRD.BrowserRouter, { basename: "/kamra" },
    React.createElement(RRD.Routes, null,
      React.createElement(RRD.Route, { path: "book", element: React.createElement(BookHome) }),
      React.createElement(RRD.Route, { path: "book/:checkin/:checkout?/:adults?/:children?", element: React.createElement(Booking) })
    )
  ));
  await wait(200);

  var view = document.getElementById("view-book");
  assert.ok(view, "guest booking route rendered at display prefix");
  assert.strictEqual(view.getAttribute("data-checkin"), "2026-12-05", "checkin param from internal router");
  assert.strictEqual(view.getAttribute("data-checkout"), "2026-12-07");
  assert.strictEqual(view.getAttribute("data-adults"), "2");
  assert.strictEqual(view.getAttribute("data-children"), "0");
  assert.ok(view.getAttribute("data-path").indexOf("/book/2026-12-05/2026-12-07/2/0") >= 0, "router pathname internal (basename stripped): " + view.getAttribute("data-path"));
  assert.ok(view.getAttribute("data-path").indexOf("/qdynamics-hospitality") !== 0, "router pathname not display prefix");
  assert.strictEqual(window.location.pathname + window.location.search + window.location.hash, "/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0", "display at rest");
  assert.ok(window.location.href.indexOf("/qdynamics-hospitality/book/2026-12-05/2026-12-07/2/0") >= 0);

  console.log("PASS e2e guest booking route with real react-router-dom");
})().then(function () {}, function (error) { console.error(error.stack); process.exitCode = 1; });
