(function () {
  if (window.__hospitalityBrandInstalled) return;
  window.__hospitalityBrandInstalled = true;

  var INTERNAL_BASE = "/kamra";
  var DISPLAY_BASE = "/qdynamics-hospitality";
  var BATCH_LIMIT = 200;

  var pairs = [
    ["Kamra - open-source, AI-native hotel PMS. Direct booking, front desk, housekeeping and billing in one place.", "Quantumberg - open-source, AI-native hotel PMS. Direct booking, front desk, housekeeping and billing in one place."],
    ["Kamra PMS", "Quantumberg PMS"],
    ["KAMRA PMS", "QUANTUMBERG PMS"],
    ["Kamra Agent", "Quantumberg Agent"],
    ["Kamra Verify", "Quantumberg Verify"],
    ["Kamra Connect", "Quantumberg Connect"],
    ["Kamra Enterprise", "Quantumberg Enterprise"],
    ["Kamra report", "Quantumberg report"],
    ["Kamra total", "Quantumberg total"],
    ["Kamra v", "Quantumberg v"],
    [/Kamra (\d)/g, "Quantumberg $1"],
    ["Grand Kamra Palace", "Grand Quantumberg Palace"],
    ["grand-kamra-palace", "grand-quantumberg-palace"],
    ["The Kamra version this site is running", "The Quantumberg version this site is running"],
    ["Get your own Kamra", "Get your own Quantumberg"],
    ["Can't reach Kamra right now.", "Can't reach Quantumberg right now."],
    ["their own Kamra login", "their own Quantumberg login"],
    ["Kamra warns you before the hold date", "Quantumberg warns you before the hold date"],
    ["Ask how to do anything in Kamra", "Ask how to do anything in Quantumberg"],
    ["Sign in to Kamra,", "Sign in to Quantumberg,"],
    ["Everything Kamra does", "Everything Quantumberg does"],
    ["open Kamra in Chrome or Safari", "open Quantumberg in Chrome or Safari"],
    ["Starting from the cash in open tills. Kamra does not know", "Starting from the cash in open tills. Quantumberg does not know"],
    ["Tie every file to Kamra", "Tie every file to Quantumberg"],
    ["already in Kamra", "already in Quantumberg"],
    ["now in Kamra", "now in Quantumberg"],
    ["ties to Kamra", "ties to Quantumberg"],
    ["In Kamra", "In Quantumberg"],
    ["Direct IP (Kamra on the hotel network)", "Direct IP (Quantumberg on the hotel network)"],
    ["Kamra server", "Quantumberg server"],
    ["Kamra sends the ticket", "Quantumberg sends the ticket"],
    ["Kamra does not post", "Quantumberg does not post"],
    ["Enter the email or username for your Kamra account", "Enter the email or username for your Quantumberg account"],
    ["Management view from what Kamra records", "Management view from what Quantumberg records"],
    ["what Kamra records", "what Quantumberg records"],
    ["outside Kamra", "outside Quantumberg"],
    ["Only what Kamra can see", "Only what Quantumberg can see"],
    ["Powered by Kamra", "Powered by Quantumberg"],
    ["read by Kamra's verification partner", "read by Quantumberg's verification partner"],
    ["have Kamra email it", "have Quantumberg email it"],
    ["The core of Kamra", "The core of Quantumberg"],
    ["from Kamra, with kitchen tickets", "from Quantumberg, with kitchen tickets"],
    ["Connect Claude to Kamra's MCP", "Connect Claude to Quantumberg's MCP"],
    ["Kamra will create", "Quantumberg will create"],
    ["from Kamra's CSV templates", "from Quantumberg's CSV templates"],
    ["Check the status of this Kamra site", "Check the status of this Quantumberg site"],
    ["Kamra credits", "Quantumberg credits"],
    ["signed in to and out of Kamra", "signed in to and out of Quantumberg"],
    ["Kamra marks every tool", "Quantumberg marks every tool"],
    ["same thing in Kamra", "same thing in Quantumberg"],
    ["parts of Kamra", "parts of Quantumberg"],
    ["Kamra POSTs", "Quantumberg POSTs"],
    ["1-Kamra", "1-Quantumberg"],
    ["before they leave Kamra", "before they leave Quantumberg"],
    ["Prices, taxes and availability stay in Kamra", "Prices, taxes and availability stay in Quantumberg"],
    ["on your own Kamra", "on your own Quantumberg"],
    ["Kamra login", "Quantumberg login"],
    ["On your own Kamra", "On your own Quantumberg"],
    ["Kamra {latest} is available - you are on {installed}.", "Quantumberg {latest} is available - you are on {installed}."],
    ["Kamra", "Quantumberg"]
  ];

  var attrs = ["title", "aria-label", "placeholder", "alt"];
  var skipTags = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, OPTION: 1, TD: 1, TH: 1, INPUT: 1 };
  var pending = [];
  var pendingTitle = false;
  var scheduled = false;

  function applyPairToText(text, search, replace) {
    if (typeof search === "string") {
      if (text.indexOf(search) >= 0) {
        text = text.split(search).join(replace);
      }
    } else if (text.match(search)) {
      text = text.replace(search, replace);
    }
    return text;
  }

  function skipElement(element) {
    while (element && element.nodeType === 1) {
      if (skipTags[element.tagName] || element.getAttribute("contenteditable") === "true") return true;
      element = element.parentElement;
    }
    return false;
  }

  function directTextNodes(element, out) {
    var cn = element.childNodes;
    var i = 0;
    while (i < cn.length) {
      if (cn[i].nodeType === 3) out.push(cn[i]);
      i = i + 1;
    }
  }

  function replaceAcross(nodes, starts, s, e, sOff, eOff, replace) {
    var startNode = nodes[s];
    var endNode = nodes[e];
    var prefix = startNode.nodeValue.slice(0, sOff);
    var suffix = (s === e ? startNode : endNode).nodeValue.slice(eOff);
    startNode.nodeValue = prefix + replace + suffix;
    startNode.__qMapped = true;
    if (s !== e) {
      var i = s + 1;
      while (i <= e) {
        nodes[i].nodeValue = "";
        nodes[i].__qMapped = true;
        i = i + 1;
      }
    }
  }

  function mapDirectText(element) {
    var nodes = [];
    directTextNodes(element, nodes);
    if (nodes.length === 0) return false;
    var starts = [];
    var combined = "";
    var k = 0;
    var j = 0;
    while (j < nodes.length) {
      starts.push(k);
      combined = combined + nodes[j].nodeValue;
      k = k + nodes[j].nodeValue.length;
      j = j + 1;
    }
    var changed = false;
    var p = 0;
    while (p < pairs.length) {
      var search = pairs[p][0];
      var replace = pairs[p][1];
      var m = (typeof search === "string") ? null : combined.match(search);
      var pos = (typeof search === "string") ? combined.indexOf(search) : (m ? m.index : -1);
      var matchStr = (typeof search === "string") ? search : (m ? m[0] : "");
      while (pos >= 0) {
        var end = pos + matchStr.length;
        var s = 0;
        while (s < nodes.length && starts[s] + nodes[s].nodeValue.length <= pos) {
          s = s + 1;
        }
        var e = s;
        while (e < nodes.length && starts[e] + nodes[e].nodeValue.length < end) {
          e = e + 1;
        }
        var sOff = pos - starts[s];
        var eOff = end - starts[e];
        replaceAcross(nodes, starts, s, e, sOff, eOff, replace);
        changed = true;
        combined = "";
        k = 0;
        j = 0;
        while (j < nodes.length) {
          starts[j] = k;
          combined = combined + nodes[j].nodeValue;
          k = k + nodes[j].nodeValue.length;
          j = j + 1;
        }
        pos = (typeof search === "string") ? combined.indexOf(search) : ((m = combined.match(search)) ? m.index : -1);
        matchStr = (typeof search === "string") ? search : (m ? m[0] : "");
      }
      p = p + 1;
    }
    return changed;
  }

  function processElement(element) {
    if (!element || element.nodeType !== 1 || skipElement(element)) return;
    var cn = element.childNodes;
    var i = 0;
    while (i < cn.length) {
      if (cn[i].nodeType === 1) processElement(cn[i]);
      i = i + 1;
    }
    mapDirectText(element);
    mapAttributes(element);
  }

  function processNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      var parent = node.parentElement;
      if (parent) processElement(parent);
      return;
    }
    processElement(node);
  }

  function mapAttributes(element) {
    if (!element || element.nodeType !== 1 || skipElement(element)) return;
    var changed = false;
    var a = 0;
    while (a < attrs.length) {
      var attr = attrs[a];
      var value = element.getAttribute(attr);
      if (value) {
        var next = value;
        var p = 0;
        while (p < pairs.length) {
          next = applyPairToText(next, pairs[p][0], pairs[p][1]);
          p = p + 1;
        }
        if (next !== value) {
          element.setAttribute(attr, next);
          changed = true;
        }
      }
      a = a + 1;
    }
    if (!changed) {
      element.__qAttrsChecked = true;
    } else {
      element.__qAttrsChecked = false;
    }
  }

  function mapTitle() {
    var next = document.title;
    var q = 0;
    while (q < pairs.length) {
      next = applyPairToText(next, pairs[q][0], pairs[q][1]);
      q = q + 1;
    }
    if (next !== document.title) {
      document.title = next;
    }
  }

  function flush() {
    scheduled = false;
    var count = 0;
    while (pending.length > 0 && count < BATCH_LIMIT) {
      processNode(pending.shift());
      count = count + 1;
    }
    if (pending.length > 0) {
      scheduled = true;
      setTimeout(flush, 0);
    } else if (pendingTitle) {
      pendingTitle = false;
      mapTitle();
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(flush, 0);
  }

  function queueBodyMutations(records) {
    for (var i = 0; i < records.length; i++) {
      var record = records[i];
      var added = record.addedNodes;
      for (var j = 0; j < added.length; j++) {
        var node = added[j];
        if (node.nodeType === 1 || node.nodeType === 3) {
          pending.push(node);
        }
      }
      if (record.type === "characterData" && record.target && record.target.nodeType === 3) {
        var parent = record.target.parentElement;
        if (parent) pending.push(parent);
      }
    }
    if (pending.length > 0) schedule();
  }

  function queueHeadMutations(records) {
    for (var i = 0; i < records.length; i++) {
      if (records[i].target && records[i].target.parentNode && records[i].target.parentNode.nodeName === "TITLE") {
        pendingTitle = true;
      }
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        if (added[j].nodeName === "TITLE" || (added[j].nodeType === 3 && added[j].parentNode && added[j].parentNode.nodeName === "TITLE")) {
          pendingTitle = true;
        }
      }
    }
    if (pendingTitle) schedule();
  }

  function aliasEnabled() {
    if (window.frappe && window.frappe.boot && window.frappe.boot.hospitality_custom_disabled) return false;
    return !!(window.frappe && window.frappe.boot && window.frappe.boot.hospitality_url_alias_enabled);
  }

  function loginTarget() {
    if (aliasEnabled()) return "/login?redirect-to=" + DISPLAY_BASE;
    return "/login?redirect-to=" + INTERNAL_BASE;
  }

  function checkLoginRedirect() {
    var path = window.location.pathname;
    if ((path === INTERNAL_BASE + "/login" || path === DISPLAY_BASE + "/login") && typeof window.location.replace === "function") {
      window.location.replace(loginTarget());
    }
  }

  if (history && typeof history.pushState === "function" && typeof history.replaceState === "function" && !window.__hospitalityHistoryPatched) {
    window.__hospitalityHistoryPatched = true;
    var oldPushState = history.pushState;
    history.pushState = function () {
      var result = oldPushState.apply(history, arguments);
      checkLoginRedirect();
      return result;
    };
    var oldReplaceState = history.replaceState;
    history.replaceState = function () {
      var result = oldReplaceState.apply(history, arguments);
      checkLoginRedirect();
      return result;
    };
  }

  if (typeof window.addEventListener === "function") {
    window.addEventListener("popstate", checkLoginRedirect);
  }

  function initPage() {
    processElement(document.documentElement);
    mapTitle();
    checkLoginRedirect();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      initPage();
    });
  } else {
    initPage();
  }

  if (typeof window.addEventListener === "function") {
    window.addEventListener("load", function () {
      initPage();
    });
  }

  if (typeof MutationObserver !== "undefined" && document.documentElement) {
    var bodyObserver = new MutationObserver(queueBodyMutations);
    bodyObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  setTimeout(function () {
    if (document.title !== "Quantumberg PMS") {
      document.title = "Quantumberg PMS";
    }
  }, 500);
})();
