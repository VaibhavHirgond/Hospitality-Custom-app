(function () {
  var KEY = "kamra-theme";
  var LAST_KEY = "__qdesk_last";

  function resolveTheme(theme) {
    if (theme === "Dark") {
      return "dark";
    }
    if (theme === "Automatic") {
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
      return "light";
    }
    return "light";
  }

  function applyTheme(resolved) {
    var dark = resolved === "dark";
    var html = document.documentElement;
    if (dark) {
      html.classList.add("dark");
    } else {
      html.classList.remove("dark");
    }
    var storage = null;
    if (typeof localStorage !== "undefined" && localStorage) {
      storage = localStorage;
    }
    if (storage) {
      storage.setItem(KEY, resolved);
    }
  }

  function readStorage(key) {
    var storage = null;
    if (typeof localStorage !== "undefined" && localStorage) {
      storage = localStorage;
    }
    if (!storage) {
      return null;
    }
    return storage.getItem(key);
  }

  function writeStorage(key, value) {
    var storage = null;
    if (typeof localStorage !== "undefined" && localStorage) {
      storage = localStorage;
    }
    if (storage) {
      storage.setItem(key, value);
    }
  }

  function fetchDeskTheme(callback) {
    var token = "";
    var t = window.csrf_token;
    if (t && t !== "None") {
      token = t;
    }
    var headers = {"Content-Type": "application/json"};
    if (token) {
      headers["X-Frappe-CSRF-Token"] = token;
    }
    fetch("/api/method/hospitality_custom.api.get_desk_theme", {
      method: "POST",
      headers: headers,
      credentials: "include"
    }).then(function (response) {
      if (response.ok) {
        return response.json();
      }
      return { message: { desk_theme: "" } };
    }).then(function (data) {
      var theme = "";
      if (data && data.message && data.message.desk_theme) {
        theme = data.message.desk_theme;
      }
      callback(theme);
    })
  }

  function run() {
    var g = window.__deskTheme;
    if (!g || g === "None") {
      return;
    }
    var resolved = resolveTheme(g);
    applyTheme(resolved);
    remember(resolved);
  }

  function remember(theme) {
    writeStorage(LAST_KEY, theme);
  }

  function onFocus() {
    fetchDeskTheme(function (theme) {
      var last = readStorage(LAST_KEY);
      var resolved = resolveTheme(theme);
      if (theme && resolved !== last) {
        applyTheme(resolved);
        remember(resolved);
      }
    });
  }

  run();

  if (typeof document !== "undefined" && document) {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "hidden") {
        onFocus();
      }
    });
  }
})();
