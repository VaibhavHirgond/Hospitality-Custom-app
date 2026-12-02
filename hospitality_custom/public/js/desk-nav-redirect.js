(function () {
  if (window.__hospitalityDeskRedirectInstalled) return;
  window.__hospitalityDeskRedirectInstalled = true;
  if (window.frappe && window.frappe.boot && window.frappe.boot.hospitality_custom_disabled) return;

  var TILE_SELECTOR = 'a.desktop-icon[data-id="Kamra"]';
  var INTERNAL_BASE = "/kamra";
  var DISPLAY_BASE = "/qdynamics-hospitality";
  var NEW_LABEL = "Hospitality";
  var BATCH_LIMIT = 200;

  function aliasEnabled() {
    return !!(window.frappe && window.frappe.boot && window.frappe.boot.hospitality_url_alias_enabled);
  }

  function targetHref() {
    if (aliasEnabled()) return DISPLAY_BASE;
    return INTERNAL_BASE;
  }

  function assetVersion() {
    var scripts = document.getElementsByTagName("script");
    for (var i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute("src") || "";
      if (src.indexOf("desk-nav-redirect.js") >= 0 && src.indexOf("?v=") >= 0) {
        var parts = src.split("?v=");
        return parts[1].split("&")[0];
      }
    }
    return "";
  }

  var version = assetVersion();
  var NEW_ICON = "/assets/hospitality_custom/images/quantumberg-tile-108x108.png";
  if (version) {
    NEW_ICON += "?v=" + version;
  }

  function applyTile(tile) {
    if (!tile) return;
    var href = targetHref();
    if (tile.getAttribute("href") !== href) {
      tile.setAttribute("href", href);
    }
    if (tile.getAttribute("target")) {
      tile.removeAttribute("target");
    }

    var img = tile.querySelector("img.app-icon");
    if (img) {
      if (img.getAttribute("src") !== NEW_ICON) img.setAttribute("src", NEW_ICON);
      if (img.getAttribute("alt") !== NEW_LABEL) img.setAttribute("alt", NEW_LABEL);
    }

    var title = tile.querySelector(".icon-title");
    if (title) {
      if (title.textContent !== NEW_LABEL) title.textContent = NEW_LABEL;
      if (title.getAttribute("data-original-title") !== NEW_LABEL) title.setAttribute("data-original-title", NEW_LABEL);
    }

    tile.__qFixed = true;
  }

  function fixAll(root) {
    if (!root || !root.querySelectorAll) return;
    var tiles = root.querySelectorAll(TILE_SELECTOR);
    for (var i = 0; i < tiles.length; i++) {
      applyTile(tiles[i]);
    }
  }

  function fixAdded(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.matches && node.matches(TILE_SELECTOR)) {
      applyTile(node);
    }
    if (node.querySelectorAll) {
      fixAll(node);
    }
  }

  function handleClick(event) {
    var target = event.target && event.target.closest ? event.target.closest(TILE_SELECTOR) : null;
    if (!target) return;

    applyTile(target);
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    window.location.href = targetHref();
  }

  var pending = [];
  var scheduled = false;

  function flush() {
    scheduled = false;
    var count = 0;
    while (pending.length > 0 && count < BATCH_LIMIT) {
      fixAdded(pending.shift());
      count += 1;
    }
    if (pending.length > 0) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  }

  function queueMutations(records) {
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        pending.push(added[j]);
      }
    }
    if (!scheduled && pending.length > 0) {
      scheduled = true;
      setTimeout(flush, 0);
    }
  }

  function start() {
    fixAll(document);
    if (document.body) {
      document.body.addEventListener("click", handleClick, true);
    }
    if (typeof MutationObserver !== "undefined" && document.documentElement) {
      var observer = new MutationObserver(queueMutations);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
