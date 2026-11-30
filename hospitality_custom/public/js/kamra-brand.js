(function () {
  if (window.__hospitalityBrandInstalled) return;
  window.__hospitalityBrandInstalled = true;

  var LOGIN_PATH = "/kamra/login";
  var LOGIN_TARGET = "/login?redirect-to=/kamra";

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
    ["Kamra login", "Quantumberg login"]
  ];

  var attrs = ["title", "aria-label", "placeholder", "alt"];
  var skipTags = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, OPTION: 1 };
  var pending = [];
  var pendingTitle = false;
  var scheduled = false;

  function applyPairs(text) {
    for (var i = 0; i < pairs.length; i++) {
      if (typeof pairs[i][0] === "string") {
        if (text.indexOf(pairs[i][0]) >= 0) {
          text = text.split(pairs[i][0]).join(pairs[i][1]);
        }
      } else if (text.match(pairs[i][0])) {
        text = text.replace(pairs[i][0], pairs[i][1]);
      }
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

  function mapTextNode(node) {
    if (!node || node.nodeType !== 3 || node.__qMapped || skipElement(node.parentElement)) return;
    var next = applyPairs(node.nodeValue);
    if (next !== node.nodeValue) {
      node.nodeValue = next;
      node.__qMapped = true;
    }
  }

  function mapAttributes(element) {
    if (!element || element.nodeType !== 1 || element.__qAttrsMapped || skipElement(element)) return;
    for (var i = 0; i < attrs.length; i++) {
      var value = element.getAttribute(attrs[i]);
      if (!value) continue;
      var next = applyPairs(value);
      if (next !== value) {
        element.setAttribute(attrs[i], next);
      }
    }
    element.__qAttrsMapped = true;
  }

  function mapTitle() {
    var next = applyPairs(document.title);
    if (next !== document.title) {
      document.title = next;
    }
  }

  function processNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      mapTextNode(node);
      return;
    }
    if (node.nodeType !== 1 || skipElement(node)) return;
    mapAttributes(node);
    if (typeof NodeFilter === "undefined" || !node.querySelectorAll) return;
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null, false);
    var text = walker.nextNode();
    while (text) {
      mapTextNode(text);
      text = walker.nextNode();
    }
    var elements = node.querySelectorAll("[title], [aria-label], [placeholder], [alt]");
    for (var i = 0; i < elements.length; i++) {
      mapAttributes(elements[i]);
    }
  }

  function flush() {
    scheduled = false;
    for (var i = 0; i < pending.length; i++) {
      processNode(pending[i]);
    }
    pending = [];
    if (pendingTitle) {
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
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        if (added[j].nodeType === 1 || added[j].nodeType === 3) {
          pending.push(added[j]);
        }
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

  function checkLoginRedirect() {
    if (window.location.pathname === LOGIN_PATH && typeof window.location.replace === "function") {
      window.location.replace(LOGIN_TARGET);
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      if (document.body) processNode(document.body);
      mapTitle();
      checkLoginRedirect();
    });
  } else {
    if (document.body) processNode(document.body);
    mapTitle();
    checkLoginRedirect();
  }

  if (typeof MutationObserver !== "undefined") {
    if (document.body) {
      var bodyObserver = new MutationObserver(queueBodyMutations);
      bodyObserver.observe(document.body, { childList: true, subtree: true });
    }
    if (document.head) {
      var headObserver = new MutationObserver(queueHeadMutations);
      headObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
    }
  }
})();
