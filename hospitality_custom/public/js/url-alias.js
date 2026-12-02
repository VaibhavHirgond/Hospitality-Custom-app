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
      if (isGuestInternalPath(internalBase + rest)) return internalBase + rest;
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

  function install(root) {
    if (!root || !root.document || !root.history) return;
    if (root.__qdynamicsAliasInstalled) return;
    root.__qdynamicsAliasInstalled = true;

    var doc = root.document;
    var historyObj = root.history;
    var locationObj = root.location;
    var originalPush = historyObj.pushState;
    var originalReplace = historyObj.replaceState;
    var restoring = false;
    var ready = false;

    function currentUrl() {
      return locationObj.pathname + (locationObj.search || "") + (locationObj.hash || "");
    }

    function replaceVisible(mapper) {
      if (restoring) return;
      var next = buildUrl({ path: locationObj.pathname, search: locationObj.search || "", hash: locationObj.hash || "" }, mapper);
      if (next !== currentUrl()) {
        restoring = true;
        originalReplace.call(historyObj, historyObj.state, "", next);
        restoring = false;
      }
    }

    function showInternal() {
      replaceVisible(toInternalPath);
    }

    function showDisplay() {
      if (!ready) return;
      replaceVisible(toDisplayPath);
    }

    function scheduleShowDisplay() {
      if (typeof root.Promise !== "undefined" && typeof root.Promise.resolve === "function") {
        root.Promise.resolve().then(showDisplay);
      } else {
        root.setTimeout(showDisplay, 0);
      }
    }

    historyObj.pushState = function (state, title, url) {
      var nextUrl = url;
      if (typeof url === "string") nextUrl = rewriteLocation(url, toInternalPath, locationObj.origin);
      var result = originalPush.call(historyObj, state, title, nextUrl);
      if (!restoring) scheduleShowDisplay();
      return result;
    };

    historyObj.replaceState = function (state, title, url) {
      var nextUrl = url;
      if (typeof url === "string") nextUrl = rewriteLocation(url, toInternalPath, locationObj.origin);
      var result = originalReplace.call(historyObj, state, title, nextUrl);
      if (!restoring) scheduleShowDisplay();
      return result;
    };

    root.addEventListener("popstate", function () {
      showInternal();
      root.setTimeout(showDisplay, 0);
    }, true);

    function rewriteAnchor(anchor) {
      if (!anchor || !anchor.getAttribute) return;
      var href = anchor.getAttribute("href");
      if (!href) return;
      var parsed = parseUrl(href, locationObj.origin);
      if (!parsed) return;
      if (!(parsed.path === internalBase || parsed.path.indexOf(internalBase + "/") === 0)) return;
      if (isGuestInternalPath(parsed.path)) return;
      var next = buildUrl(parsed, toDisplayPath);
      if (next !== href) anchor.setAttribute("href", next);
    }

    function processNode(node) {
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
      if (!doc.documentElement || typeof root.MutationObserver === "undefined") return;
      var obs = new root.MutationObserver(queue);
      obs.observe(doc.documentElement, { childList: true, subtree: true });
    }

    function markReady() {
      ready = true;
      showDisplay();
      processNode(doc.documentElement || doc.body);
    }

    function awaitMount(rootNode, callback) {
      if (rootNode.childNodes && rootNode.childNodes.length > 0) {
        if (typeof root.requestAnimationFrame === "function") {
          root.requestAnimationFrame(callback);
        } else {
          root.setTimeout(callback, 0);
        }
        return;
      }
      var obs = new root.MutationObserver(function () {
        if (rootNode.childNodes && rootNode.childNodes.length > 0) {
          obs.disconnect();
          if (typeof root.requestAnimationFrame === "function") {
            root.requestAnimationFrame(callback);
          } else {
            root.setTimeout(callback, 0);
          }
        }
      });
      obs.observe(rootNode, { childList: true });
      root.setTimeout(function () {
        obs.disconnect();
        if (typeof root.requestAnimationFrame === "function") {
          root.requestAnimationFrame(callback);
        } else {
          root.setTimeout(callback, 0);
        }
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
        awaitMount(doc.getElementById("root") || doc.body, callback);
      }, 3000);
    }

    function boot() {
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
