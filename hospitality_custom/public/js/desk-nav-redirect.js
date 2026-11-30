(function () {
  if (window.__hospitalityDeskRedirectInstalled) return;
  window.__hospitalityDeskRedirectInstalled = true;

  var TILE_SELECTOR = 'a.desktop-icon[data-id="Kamra"]';
  var NEW_HREF = "/kamra";
  var NEW_LABEL = "Hospitality";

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
    if (!tile || tile.__qFixed) return;

    tile.removeAttribute("target");
    tile.setAttribute("href", NEW_HREF);

    var img = tile.querySelector("img.app-icon");
    if (img) {
      img.setAttribute("src", NEW_ICON);
      img.setAttribute("alt", NEW_LABEL);
    }

    var title = tile.querySelector(".icon-title");
    if (title) {
      title.textContent = NEW_LABEL;
      title.setAttribute("data-original-title", NEW_LABEL);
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
    window.location.href = NEW_HREF;
  }

  var pending = [];
  var scheduled = false;

  function flush() {
    scheduled = false;
    for (var i = 0; i < pending.length; i++) {
      fixAdded(pending[i]);
    }
    pending = [];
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
