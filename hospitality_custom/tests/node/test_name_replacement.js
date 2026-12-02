"use strict";
var assert = require("assert");
var fs = require("fs");
var JSDOM = require("jsdom").JSDOM;

var script = fs.readFileSync("/home/vaibhav/frappe-v16/frappe-bench/apps/hospitality_custom/hospitality_custom/public/js/kamra-brand.js", "utf8");

function makeWindow() {
  var dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "http://erpnext.localhost/qdynamics-hospitality/", runScripts: "dangerously" });
  var window = dom.window;
  global.window = window;
  global.document = window.document;
  return window;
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
  await check("footer split text 'Kamra v' + version, version preserved", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var p = window.document.createElement("p");
    var t1 = window.document.createTextNode("Kamra v");
    var t2 = window.document.createTextNode("2.8.3 · nightly · 8f32098");
    p.appendChild(t1);
    p.appendChild(t2);
    window.document.body.appendChild(p);
    await wait(200);
    assert.strictEqual(t1.nodeValue, "Quantumberg v", "t1=" + JSON.stringify(t1.nodeValue));
    assert.strictEqual(t2.nodeValue, "2.8.3 · nightly · 8f32098", "t2=" + JSON.stringify(t2.nodeValue));
    assert.strictEqual(p.textContent, "Quantumberg v2.8.3 · nightly · 8f32098");
  });

  await check("sidebar 'Kamra Agent' single text node", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var span = window.document.createElement("span");
    span.textContent = "Kamra Agent";
    window.document.body.appendChild(span);
    await wait(200);
    assert.strictEqual(span.textContent, "Quantumberg Agent");
  });

  await check("'Kamra Agent' split across two elements", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var div = window.document.createElement("div");
    var s1 = window.document.createElement("span");
    s1.textContent = "Kamra";
    var s2 = window.document.createElement("span");
    s2.textContent = " Agent";
    div.appendChild(s1);
    div.appendChild(s2);
    window.document.body.appendChild(div);
    await wait(200);
    assert.strictEqual(div.textContent, "Quantumberg Agent");
  });

  await check("document.title replaced", async function () {
    var window = makeWindow();
    window.document.title = "Kamra PMS";
    window.eval(script);
    await wait(80);
    assert.strictEqual(window.document.title, "Quantumberg PMS");
  });

  await check("document.title overridden after Kamra sets it", async function () {
    var window = makeWindow();
    window.document.title = "Quantumberg PMS";
    window.eval(script);
    await wait(80);
    // Simulate Kamra's runtime title override
    window.document.title = "Kamra PMS";
    await wait(600);  // setTimeout in kamra-brand.js fires at 500ms
    assert.strictEqual(window.document.title, "Quantumberg PMS", "title=" + window.document.title);
  });

  await check("alt attribute replaced", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var img = window.document.createElement("img");
    img.setAttribute("alt", "Kamra");
    img.setAttribute("src", "/assets/kamra/frontend/kamra-mark.svg");
    window.document.body.appendChild(img);
    await wait(200);
    assert.strictEqual(img.getAttribute("alt"), "Quantumberg");
    assert.strictEqual(img.getAttribute("src"), "/assets/kamra/frontend/kamra-mark.svg");
  });

  await check("table cell user data unchanged", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var td = window.document.createElement("td");
    td.textContent = "Kamra Smith";
    window.document.body.appendChild(td);
    await wait(200);
    assert.strictEqual(td.textContent, "Kamra Smith");
  });

  await check("textarea user data unchanged", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var ta = window.document.createElement("textarea");
    ta.textContent = "Stay at Kamra tonight";
    window.document.body.appendChild(ta);
    await wait(200);
    assert.strictEqual(ta.textContent, "Stay at Kamra tonight");
  });

  await check("input value attribute not mapped", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var inp = window.document.createElement("input");
    inp.setAttribute("value", "Kamra");
    window.document.body.appendChild(inp);
    await wait(200);
    assert.strictEqual(inp.getAttribute("value"), "Kamra");
  });

  await check("internal href untouched", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);
    var a = window.document.createElement("a");
    a.setAttribute("href", "/kamra/reservations");
    a.textContent = "book";
    window.document.body.appendChild(a);
    await wait(200);
    assert.strictEqual(a.getAttribute("href"), "/kamra/reservations");
    assert.strictEqual(a.textContent, "book");
  });

  await check("head-time: script in head before body, Kamra renders later", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);

    var root = window.document.getElementById("root");
    if (!root) {
      root = window.document.createElement("div");
      root.id = "root";
      window.document.body.appendChild(root);
    }

    var sidebarItem = window.document.createElement("div");
    sidebarItem.className = "mb-2 flex items-center gap-2 rounded-lg px-2 py-1.5";
    var iconSpan = window.document.createElement("span");
    iconSpan.className = "flex size-6 items-center justify-center rounded-md";
    var labelSpan = window.document.createElement("span");
    labelSpan.className = "text-sm font-semibold text-zinc-800";
    labelSpan.textContent = "Kamra Agent";
    sidebarItem.appendChild(iconSpan);
    sidebarItem.appendChild(labelSpan);
    root.appendChild(sidebarItem);

    var footer = window.document.createElement("p");
    footer.className = "px-2.5 pt-2 text-[11px] text-zinc-400";
    footer.title = "The Kamra version this site is running";
    var text1 = window.document.createTextNode("Kamra v");
    var text2 = window.document.createTextNode("2.8.3 · nightly · 8f32098");
    footer.appendChild(text1);
    footer.appendChild(text2);
    root.appendChild(footer);

    var table = window.document.createElement("table");
    var row = window.document.createElement("tr");
    var cell = window.document.createElement("td");
    cell.textContent = "Kamra Smith";
    row.appendChild(cell);
    table.appendChild(row);
    root.appendChild(table);

    var inp = window.document.createElement("input");
    inp.value = "Kamra";
    root.appendChild(inp);

    window.document.title = "Kamra PMS";

    await wait(300);

    var els = root.getElementsByTagName("*");
    var labelText = null;
    for (var i = 0; i < els.length; i++) {
      var cls = els[i].getAttribute("class") || "";
      if (cls.indexOf("text-sm font-semibold text-zinc-800") >= 0 && els[i].textContent.indexOf("Agent") >= 0) {
        labelText = els[i].textContent;
        break;
      }
    }
    assert.strictEqual(labelText, "Quantumberg Agent", "label: " + labelText);

    var footerText = "";
    for (var i = 0; i < els.length; i++) {
      var cls = els[i].getAttribute("class") || "";
      if (cls.indexOf("px-2.5") >= 0 && els[i].tagName === "P") {
        footerText = els[i].textContent;
        break;
      }
    }
    assert.strictEqual(footerText, "Quantumberg v2.8.3 · nightly · 8f32098", "footer: " + footerText);

    var cells = root.getElementsByTagName("td");
    assert.strictEqual(cells.length > 0 ? cells[0].textContent : "", "Kamra Smith", "cell unchanged");

    var inputs = root.getElementsByTagName("input");
    assert.strictEqual(inputs.length > 0 ? inputs[0].value : "", "Kamra", "input unchanged");

    assert.strictEqual(window.document.title, "Quantumberg PMS", "title: " + window.document.title);
  });

  await check("re-render: text modified after replacement is replaced again", async function () {
    var window = makeWindow();
    window.eval(script);
    await wait(80);

    var root = window.document.getElementById("root");
    if (!root) {
      root = window.document.createElement("div");
      root.id = "root";
      window.document.body.appendChild(root);
    }
    var span = window.document.createElement("span");
    span.textContent = "Kamra Agent";
    root.appendChild(span);
    await wait(200);
    assert.strictEqual(span.textContent, "Quantumberg Agent", "first: " + span.textContent);

    span.textContent = "Kamra Agent v2";
    await wait(200);
    assert.strictEqual(span.textContent, "Quantumberg Agent v2", "re-render: " + span.textContent);
  });

  await check("re-render: no infinite loop on text stability", async function () {
    var window = makeWindow();
    var mutations = 0;
    var obs = new window.MutationObserver(function () { mutations = mutations + 1; });
    window.eval(script);
    await wait(80);

    var root = window.document.getElementById("root");
    if (!root) {
      root = window.document.createElement("div");
      root.id = "root";
      window.document.body.appendChild(root);
    }
    var span = window.document.createElement("span");
    span.textContent = "Kamra Agent";
    root.appendChild(span);
    await wait(200);

    obs.observe(span, { characterData: true, childList: true });
    span.textContent = "Quantumberg Agent";
    await wait(200);
    assert.strictEqual(span.textContent, "Quantumberg Agent", "stable");
    assert.ok(mutations < 20, "too many mutations: " + mutations);
  });

  console.log("passed " + passed + ", failed " + failed);
  if (failed > 0) process.exitCode = 1;
})();
