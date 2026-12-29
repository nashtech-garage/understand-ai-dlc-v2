/* Picks the page language before the first paint so the other language never flashes.
   English is the default. ?lang=vi or ?lang=en wins and is remembered; otherwise the remembered
   choice is used. Storage is optional: if the browser blocks it, English stays. site.js does the switching. */
(function () {
  "use strict";
  var key = "aidlc-site-lang";
  var lang = "en";
  try {
    var asked = /[?&]lang=(en|vi)(?:&|#|$)/.exec(window.location.search);
    if (asked) {
      lang = asked[1];
      try { window.localStorage.setItem(key, lang); } catch (e) { /* storage unavailable */ }
    } else {
      var saved = window.localStorage.getItem(key);
      if (saved === "vi" || saved === "en") { lang = saved; }
    }
  } catch (e) { lang = "en"; }
  document.documentElement.setAttribute("lang", lang);
})();
