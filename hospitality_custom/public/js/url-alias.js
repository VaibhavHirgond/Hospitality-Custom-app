(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
    return;
  }
  root.__qdynamicsUrlAlias = factory();
  if (root.document) {
    root.__qdynamicsUrlAlias.install(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var alias = (typeof globalThis !== "undefined" && globalThis.__qdynamicsAlias) || {};
  var internalBase = alias.internal || "/kamra";
  var displayBase = alias.display || "/qdynamics-hospitality";
  var guestRe = /^\/(?:book(?:\/|$)|stay\/[^\/]+(?:\/|$)|checkin(?:\/[^\/]+)?(?:\/|$)|hk(?:\/|$)|update-password(?:\/|$))/;
  var BATCH_LIMIT = 200;

  function guestAliasOn() {
    var g = (typeof globalThis !== "undefined" && globalThis.__qdynamicsAlias) || alias || {};
    if (g.guest === true || g.guestAlias === true) return true;
    if (alias.guest === true || alias.guestAlias === true) return true;
    return false;
  }

  function normalizeRest(path) {
    var rest = path;
    if (rest.indexOf(internalBase) === 0) rest = rest.slice(internalBase.length);
    if (!rest) rest = "/";
    if (rest.charAt(0) !== "/") rest = "/" + rest;
    return rest;
  }

  function isGuestInternalPath(path) {
    return guestRe.test(normalizeRest(path));
  }

  function isGuestLangDisplayPath(path) {
    if (typeof path !== "string") return false;
    var rest = path;
    if (rest === displayBase || rest.indexOf(displayBase + "/") === 0) rest = rest.slice(displayBase.length);
    if (!rest) rest = "/";
    if (rest.charAt(0) !== "/") rest = "/" + rest;
    return /^\/(book|stay|checkin)(\/|$)/.test(rest);
  }

  function isGuestDisplayPath(path) {
    if (typeof path !== "string") return false;
    var rest = path;
    if (rest === displayBase || rest.indexOf(displayBase + "/") === 0) rest = rest.slice(displayBase.length);
    if (!rest) rest = "/";
    if (rest.charAt(0) !== "/") rest = "/" + rest;
    return guestRe.test(rest);
  }

  function toInternalPath(path) {
    if (!path) return path;
    if (path === displayBase || path.indexOf(displayBase + "/") === 0) {
      var rest = path.slice(displayBase.length);
      return internalBase + rest;
    }
    return path;
  }

  function toDisplayPath(path) {
    if (!path) return path;
    if (path === internalBase || path.indexOf(internalBase + "/") === 0) {
      var rest = path.slice(internalBase.length);
      if (!guestAliasOn() && isGuestInternalPath(internalBase + rest)) return internalBase + rest;
      return displayBase + rest;
    }
    return path;
  }

  function parseUrl(url, origin) {
    if (typeof url !== "string") return null;
    if (url.indexOf("http://") === 0 || url.indexOf("https://") === 0) {
      if (!origin) return null;
      var protocolEnd = url.indexOf("//") + 2;
      var slashIndex = url.indexOf("/", protocolEnd);
      var urlOrigin = slashIndex >= 0 ? url.slice(0, slashIndex) : url;
      if (urlOrigin !== origin) return null;
      var rest = slashIndex >= 0 ? url.slice(slashIndex) : "/";
      return parseUrl(rest, origin);
    }
    if (url.charAt(0) !== "/") return null;
    var hashIndex = url.indexOf("#");
    var queryIndex = url.indexOf("?");
    var end = url.length;
    if (queryIndex >= 0 && queryIndex < end) end = queryIndex;
    if (hashIndex >= 0 && hashIndex < end) end = hashIndex;
    var path = url.slice(0, end);
    var search = "";
    var hash = "";
    if (queryIndex >= 0) {
      if (hashIndex >= 0 && hashIndex > queryIndex) {
        search = url.slice(queryIndex, hashIndex);
        hash = url.slice(hashIndex);
      } else {
        search = url.slice(queryIndex);
      }
    } else if (hashIndex >= 0) {
      hash = url.slice(hashIndex);
    }
    return { path: path, search: search, hash: hash };
  }

  function buildUrl(parsed, mapper) {
    return mapper(parsed.path) + parsed.search + parsed.hash;
  }

  function rewriteLocation(url, mapper, origin) {
    var parsed = parseUrl(url, origin);
    if (!parsed) return url;
    return buildUrl(parsed, mapper);
  }

  function installGuestLangShim(root) {
    if (!guestAliasOn()) return;
    if (!root || !root.Storage || !root.Storage.prototype) return;
    var storageProto = root.Storage.prototype;
    if (storageProto.__qdynamicsLangShim) return;
    var originalGet = storageProto.getItem;
    var originalSet = storageProto.setItem;
    if (typeof originalGet !== "function" || typeof originalSet !== "function") return;
    function shimKey(k) {
      if (k !== "kamra-lang") return k;
      var path = "";
      if (root.location) path = root.location.pathname || "";
      if (isGuestLangDisplayPath(path)) return "kamra-guest-lang";
      return k;
    }
    storageProto.getItem = function (k) { return originalGet.call(this, shimKey(k)); };
    storageProto.setItem = function (k, v) { return originalSet.call(this, shimKey(k), v); };
    storageProto.__qdynamicsLangShim = true;
  }

  function install(root) {
    if (!root || !root.document || !root.history) return;
    if (typeof root.history.pushState !== "function" || typeof root.history.replaceState !== "function") return;
    if (root.__qdynamicsAliasInstalled) return;
    root.__qdynamicsAliasInstalled = true;

    var doc = root.document;
    var historyObj = root.history;
    var locationObj = root.location;
    var originalPush = historyObj.pushState;
    var originalReplace = historyObj.replaceState;
    var restoring = false;
    var ready = false;
    var translating = true;
    var failed = false;

    function currentUrl() {
      return locationObj.pathname + (locationObj.search || "") + (locationObj.hash || "");
    }

    function replaceVisible(mapper) {
      if (restoring || !translating || failed) return;
      if (typeof originalReplace !== "function") return;
      var next = buildUrl({ path: locationObj.pathname, search: locationObj.search || "", hash: locationObj.hash || "" }, mapper);
      if (next !== currentUrl()) {
        restoring = true;
        originalReplace.call(historyObj, historyObj.state, "", next);
        restoring = false;
      }
    }

    function showInternal() {
      if (!translating || failed) return;
      replaceVisible(toInternalPath);
    }

    function showDisplay() {
      if (!ready || !translating || failed) return;
      replaceVisible(toDisplayPath);
    }

    function scheduleShowDisplay() {
      if (!translating || failed) return;
      if (typeof root.Promise !== "undefined" && typeof root.Promise.resolve === "function") {
        root.Promise.resolve().then(showDisplay);
      } else {
        root.setTimeout(showDisplay, 0);
      }
    }

    historyObj.pushState = function (state, title, url) {
      var nextUrl = url;
      if (translating && !failed && typeof url === "string") nextUrl = rewriteLocation(url, toInternalPath, locationObj.origin);
      var result = originalPush.call(historyObj, state, title, nextUrl);
      if (!restoring) scheduleShowDisplay();
      return result;
    };

    historyObj.replaceState = function (state, title, url) {
      var nextUrl = url;
      if (translating && !failed && typeof url === "string") nextUrl = rewriteLocation(url, toInternalPath, locationObj.origin);
      var result = originalReplace.call(historyObj, state, title, nextUrl);
      if (!restoring) scheduleShowDisplay();
      return result;
    };

    root.addEventListener("popstate", function () {
      if (!translating || failed) return;
      showInternal();
      root.setTimeout(showDisplay, 0);
    }, true);

    var originalOpen = root.open;
    if (typeof originalOpen === "function") {
      root.open = function (url, target, features) {
        var nextUrl = url;
        if (guestAliasOn() && translating && !failed && typeof url === "string") {
          var parsedOpen = parseUrl(url, locationObj.origin);
          if (parsedOpen && (isGuestInternalPath(parsedOpen.path) || isGuestDisplayPath(parsedOpen.path))) {
            var internalOpen = toInternalPath(parsedOpen.path);
            nextUrl = buildUrl({ path: toDisplayPath(internalOpen), search: parsedOpen.search, hash: parsedOpen.hash }, function (p) { return p; });
          }
        }
        if (arguments.length === 0) return originalOpen.call(root);
        if (arguments.length === 1) return originalOpen.call(root, nextUrl);
        if (arguments.length === 2) return originalOpen.call(root, nextUrl, target);
        return originalOpen.call(root, nextUrl, target, features);
      };
    }

    installGuestLangShim(root);

    function rewriteAnchor(anchor) {
      if (!translating || failed) return;
      if (!anchor || !anchor.getAttribute) return;
      var href = anchor.getAttribute("href");
      if (!href) return;
      var parsed = parseUrl(href, locationObj.origin);
      if (!parsed) return;
      if (!(parsed.path === internalBase || parsed.path.indexOf(internalBase + "/") === 0)) return;
      if (isGuestInternalPath(parsed.path) && !guestAliasOn()) return;
      var next = buildUrl(parsed, toDisplayPath);
      if (next !== href) anchor.setAttribute("href", next);
    }

    function processNode(node) {
      if (!translating || failed) return;
      if (!node || node.nodeType !== 1) return;
      if (node.tagName === "A") rewriteAnchor(node);
      if (!node.querySelectorAll) return;
      var anchors = node.querySelectorAll('a[href^="' + internalBase + '"]');
      for (var i = 0; i < anchors.length; i++) rewriteAnchor(anchors[i]);
    }

    function flush() {
      scheduled = false;
      var count = 0;
      while (pending.length > 0 && count < BATCH_LIMIT) {
        processNode(pending.shift());
        count += 1;
      }
      if (pending.length > 0) {
        scheduled = true;
        root.setTimeout(flush, 0);
      }
    }

    function queue(records) {
      if (!translating || failed) return;
      for (var i = 0; i < records.length; i++) {
        var added = records[i].addedNodes || [];
        for (var j = 0; j < added.length; j++) {
          if (added[j] && added[j].nodeType === 1) pending.push(added[j]);
        }
      }
      if (!scheduled && pending.length > 0) {
        scheduled = true;
        root.setTimeout(flush, 0);
      }
    }

    function startObserver() {
      if (!translating || failed || !doc.documentElement || typeof root.MutationObserver === "undefined") return;
      var obs = new root.MutationObserver(queue);
      obs.observe(doc.documentElement, { childList: true, subtree: true });
    }

    function hasRenderedContent(node) {
      if (!node || !node.childNodes) return false;
      for (var i = 0; i < node.childNodes.length; i++) {
        var child = node.childNodes[i];
        if (!child) continue;
        if (child.nodeType === 8) continue;
        if (child.nodeType === 3 && (!child.nodeValue || !child.nodeValue.trim())) continue;
        return true;
      }
      return false;
    }

    function scheduleCallback(callback) {
      if (typeof root.requestAnimationFrame === "function") {
        root.requestAnimationFrame(callback);
      } else if (typeof root.setTimeout === "function") {
        root.setTimeout(callback, 0);
      } else {
        callback();
      }
    }

    function restoreInternal() {
      if (typeof originalReplace !== "function") return;
      var rest = (locationObj.pathname || "") + (locationObj.search || "") + (locationObj.hash || "");
      var next = toInternalPath(rest);
      restoring = true;
      originalReplace.call(historyObj, historyObj.state, "", next);
      restoring = false;
    }

    function failSafe() {
      if (failed) return;
      failed = true;
      ready = false;
      translating = false;
      root.__qdynamicsAliasFailed = true;
      root.__qdynamicsAliasTranslating = false;
      root.__qdynamicsAliasReady = false;
      restoreInternal();
    }

    function markReady() {
      if (!translating || failed || ready) return;
      var rootNode = doc.getElementById("root");
      if (!hasRenderedContent(rootNode)) {
        failSafe();
        return;
      }
      ready = true;
      root.__qdynamicsAliasReady = true;
      showDisplay();
      processNode(doc.documentElement || doc.body);
    }

    function awaitMount(rootNode, callback) {
      if (!rootNode) {
        scheduleCallback(callback);
        return;
      }
      if (hasRenderedContent(rootNode)) {
        scheduleCallback(callback);
        return;
      }
      if (typeof root.MutationObserver !== "function") {
        if (typeof root.setTimeout === "function") root.setTimeout(callback, 3000);
        else callback();
        return;
      }
      var obs = new root.MutationObserver(function () {
        if (hasRenderedContent(rootNode)) {
          obs.disconnect();
          scheduleCallback(callback);
        }
      });
      obs.observe(rootNode, { childList: true, subtree: true });
      root.setTimeout(function () {
        obs.disconnect();
        scheduleCallback(callback);
      }, 3000);
    }

    function awaitRoot(callback) {
      var rootNode = doc.getElementById("root");
      if (rootNode) {
        awaitMount(rootNode, callback);
        return;
      }
      if (typeof root.MutationObserver === "undefined") {
        root.setTimeout(callback, 3000);
        return;
      }
      var obs = new root.MutationObserver(function () {
        var node = doc.getElementById("root");
        if (node) {
          obs.disconnect();
          awaitMount(node, callback);
        }
      });
      obs.observe(doc.documentElement, { childList: true, subtree: true });
      root.setTimeout(function () {
        obs.disconnect();
        awaitMount(doc.getElementById("root"), callback);
      }, 3000);
    }

    function boot() {
      if (failed) return;
      showInternal();
      startObserver();
      awaitRoot(markReady);
    }

    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", boot);
    } else {
      boot();
    }
  }

  var pending = [];
  var scheduled = false;

  return {
    internalBase: internalBase,
    displayBase: displayBase,
    guestRe: guestRe,
    isGuestInternalPath: isGuestInternalPath,
    toInternalPath: toInternalPath,
    toDisplayPath: toDisplayPath,
    parseUrl: parseUrl,
    buildUrl: buildUrl,
    rewriteLocation: rewriteLocation,
    install: install
  };
});
