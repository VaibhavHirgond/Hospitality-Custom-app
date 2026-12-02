(function () {
  var prefix = "/assets/kamra/frontend/";
  var qFavicon = "/assets/hospitality_custom/images/favicon-32.png";
  var qTouch = "/assets/hospitality_custom/images/apple-touch-icon-180.png";

  function isKamraIcon(link) {
    var rel;
    var href;
    if (!link || link.nodeType !== 1) return false;
    rel = link.getAttribute("rel") || "";
    href = link.getAttribute("href") || "";
    return rel.indexOf("icon") >= 0 && href.indexOf(prefix) === 0;
  }

  function removeKamraIcons() {
    var links;
    var i;
    links = document.getElementsByTagName("link");
    i = links.length - 1;
    while (i >= 0) {
      if (isKamraIcon(links[i])) {
        links[i].parentNode.removeChild(links[i]);
      }
      i = i - 1;
    }
  }

  function hasIcon(href) {
    var links;
    var i;
    links = document.getElementsByTagName("link");
    i = 0;
    while (i < links.length) {
      if (links[i].getAttribute("href") === href) {
        return true;
      }
      i = i + 1;
    }
    return false;
  }

  function addQIcon(rel, href, sizes, type) {
    var link;
    link = document.createElement("link");
    link.rel = rel;
    link.href = href;
    if (sizes) link.sizes = sizes;
    if (type) link.type = type;
    document.head.appendChild(link);
  }

  function ensureQIcons() {
    if (!hasIcon(qFavicon)) {
      addQIcon("icon", qFavicon, "32x32", "image/png");
    }
    if (!hasIcon(qTouch)) {
      addQIcon("apple-touch-icon", qTouch, "180x180", "");
    }
  }

  function cleanup() {
    removeKamraIcons();
    ensureQIcons();
  }

  cleanup();

  if (typeof MutationObserver !== "undefined" && document.head) {
    var observer;
    observer = new MutationObserver(function (records) {
      var i;
      var j;
      var record;
      var added;
      var node;
      var found;
      i = 0;
      found = false;
      while (i < records.length && found === false) {
        record = records[i];
        added = record.addedNodes;
        j = 0;
        while (j < added.length) {
          node = added[j];
          if (node.nodeType === 1 && isKamraIcon(node)) {
            found = true;
          }
          j = j + 1;
        }
        i = i + 1;
      }
      if (found === true) {
        cleanup();
      }
    });
    observer.observe(document.head, { childList: true });
  }
})();
