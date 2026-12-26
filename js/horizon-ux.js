/* HORIZON DESIGNS – UX-Ebene
   Einbinden vor </body>:  <script src="horizon-ux.js" defer></script>
   Rein additiv: verändert keine bestehenden Handler, IDs oder API-Aufrufe. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var de = function () { return document.documentElement.lang !== "en"; };

  /* 1. Skip-Link & Landmark */
  var main = $("main");
  if (main && !main.id) main.id = "main";
  var skip = document.createElement("a");
  skip.className = "skip-link";
  skip.href = "#main";
  skip.textContent = "Zum Inhalt";
  skip.addEventListener("click", function (e) {
    e.preventDefault();
    main.setAttribute("tabindex", "-1");
    main.focus({ preventScroll: true });
    main.scrollIntoView();
  });
  document.body.insertBefore(skip, document.body.firstChild);

  /* 2. Header: Schatten + Scroll-Fortschritt */
  var header = $(".site-header");
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = window.scrollY || 0;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      header.classList.toggle("is-scrolled", y > 24);
      header.style.setProperty("--p", max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  /* 3. Scroll-Reveal */
  var io = "IntersectionObserver" in window
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" })
    : null;
  $$(".section-head, .process-layout, .gal-bike, .newsletter-box, .crash-panel, .collection-toolbar").forEach(function (el) {
    el.classList.add("rv");
    if (io) io.observe(el); else el.classList.add("in");
  });

  /* 4. Marken-Ticker unter der Trust-Leiste */
  var trust = $("#view-home .trust-bar");
  if (trust) {
    var brands = $$("#marke option").map(function (o) { return o.value; })
      .filter(function (x) { return x && x !== "Other"; });
    var set = function (hidden) {
      return '<div class="bt-set"' + (hidden ? ' aria-hidden="true"' : "") + ">" +
        brands.map(function (b) { return "<span>" + b + "</span>"; }).join("") + "</div>";
    };
    var ticker = document.createElement("div");
    ticker.className = "brand-ticker";
    ticker.innerHTML =
      '<span class="brand-ticker-label"><span class="l-de">Passt auf alle Marken</span><span class="l-en">Fits all brands</span></span>' +
      '<div class="brand-ticker-track"><div class="brand-ticker-row">' + set(false) + set(true) + "</div></div>";
    trust.insertAdjacentElement("afterend", ticker);
  }

  /* 5. Mobile Kaufleiste auf der Produktseite */
  var view = $("#view-product");
  var wizard = $(".config-wizard");
  var priceEl = $("#price");
  var nameEl = $("#kname");
  if (view && wizard && priceEl) {
    var bar = document.createElement("div");
    bar.className = "buybar";
    bar.hidden = true;
    bar.innerHTML =
      '<div class="buybar-price"><small></small><strong></strong></div>' +
      '<button type="button" class="btn accent"></button>';
    document.body.appendChild(bar);
    var barBtn = $(".btn", bar);
    var wizardVisible = false;

    function syncBar() {
      $("strong", bar).textContent = priceEl.textContent;
      $("small", bar).textContent = nameEl ? nameEl.textContent : "";
      barBtn.textContent = de() ? "Jetzt konfigurieren" : "Configure now";
      var show = view.classList.contains("active") && !wizardVisible && window.matchMedia("(max-width: 960px)").matches;
      bar.hidden = !show;
      document.body.classList.toggle("has-buybar", show);
    }
    barBtn.addEventListener("click", function () {
      wizard.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    if (io) {
      new IntersectionObserver(function (es) {
        wizardVisible = es[0].isIntersecting;
        syncBar();
      }, { threshold: 0.15 }).observe(wizard);
    }
    new MutationObserver(syncBar).observe(priceEl, { childList: true, characterData: true, subtree: true });
    if (nameEl) new MutationObserver(syncBar).observe(nameEl, { childList: true, characterData: true, subtree: true });
    new MutationObserver(syncBar).observe(view, { attributes: true, attributeFilter: ["class"] });
    new MutationObserver(syncBar).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    window.addEventListener("resize", syncBar);
    syncBar();
  }

  /* 6. Preisänderung dezent im Layout anzeigen, ohne über Bilder oder Inhalte zu liegen */
  function euroAmount(text) {
    var match = String(text).match(/([\d.,]+)/);
    if (!match) return null;
    var normalized = match[1].replace(/\./g, "").replace(",", ".");
    var amount = Number(normalized);
    return isFinite(amount) ? amount : null;
  }

  function formatDelta(amount) {
    var sign = amount >= 0 ? "+" : "−";
    var abs = Math.abs(amount).toFixed(2).replace(".", ",");
    return sign + "€" + abs;
  }

  ["#price", "#btn-price", "#summary-total", "#drawer-total"].forEach(function (sel) {
    var el = $(sel);
    if (!el) return;
    var last = el.textContent;
    var noteTimer = null;
    new MutationObserver(function () {
      if (el.textContent === last) return;
      var before = euroAmount(last);
      last = el.textContent;
      var after = euroAmount(last);
      if (sel === "#price") {
        var liveValue = $("#pdp-live-price-value");
        var liveChange = $("#pdp-live-price-change");
        if (liveValue) liveValue.textContent = last;
        if (liveChange && before !== null && after !== null) {
          var liveDelta = after - before;
          if (Math.abs(liveDelta) > 0.001) {
            liveChange.textContent = formatDelta(liveDelta);
            liveChange.classList.toggle("is-down", liveDelta < 0);
            liveChange.hidden = false;
            clearTimeout(liveChange._hideTimer);
            liveChange._hideTimer = setTimeout(function () {
              liveChange.hidden = true;
            }, 1800);
          }
        }
      }
      el.classList.remove("bump");
      void el.offsetWidth;
      el.classList.add("bump");
      setTimeout(function () {
        el.classList.remove("bump");
      }, 600);

      var oldNote = el.nextElementSibling;
      if (oldNote && oldNote.classList.contains("price-change-note")) oldNote.remove();
      if (before !== null && after !== null) {
        var delta = after - before;
        if (Math.abs(delta) > 0.001) {
          var note = document.createElement("span");
          note.className = "price-change-note" + (delta < 0 ? " is-down" : "");
          note.textContent = formatDelta(delta);
          el.insertAdjacentElement("afterend", note);
          clearTimeout(noteTimer);
          noteTimer = setTimeout(function () {
            note.remove();
          }, 1800);
        }
      }
    }).observe(el, { childList: true, characterData: true, subtree: true });
  });
})();

(function () {
  "use strict";
  var comparisons = document.querySelectorAll(".bike-comparison");
  Array.prototype.forEach.call(comparisons, function (comparison) {
    var stage = comparison.querySelector(".bike-comparison-stage");
    var range = comparison.querySelector(".bike-comparison-range");
    if (!stage || !range) return;

    function update() {
      stage.style.setProperty("--comparison-position", range.value + "%");
    }

    range.addEventListener("input", update);
    range.addEventListener("change", update);
    update();
  });
})();