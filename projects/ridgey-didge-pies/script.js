/* Ridgey Didge Pies & More — Toormina */
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  /* ---------- Opening hours (Australia/Sydney) ---------- */

  var OPEN_MIN = 7 * 60 + 30; // 7:30am
  var CLOSE_MIN = 15 * 60 + 30; // 3:30pm
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function sydneyNow() {
    var parts = new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Sydney",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).formatToParts(new Date());

    var map = {};
    parts.forEach(function (p) {
      map[p.type] = p.value;
    });

    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(map.weekday);
    var hour = parseInt(map.hour, 10) % 24;
    var minute = parseInt(map.minute, 10);

    return { day: day, minutes: hour * 60 + minute };
  }

  function nextOpening(day) {
    for (var i = 1; i <= 7; i++) {
      var d = (day + i) % 7;
      if (d >= 1 && d <= 5) {
        return i === 1 ? "tomorrow at 7:30am" : DAY_NAMES[d] + " at 7:30am";
      }
    }
    return "Monday at 7:30am";
  }

  function updateStatus() {
    var status = document.getElementById("status");
    var text = document.getElementById("status-text");
    if (!status || !text) return;

    var now = sydneyNow();
    var isWeekday = now.day >= 1 && now.day <= 5;
    var isOpen = isWeekday && now.minutes >= OPEN_MIN && now.minutes < CLOSE_MIN;

    if (isOpen) {
      status.dataset.status = "open";
      text.textContent = "Open now · closes 3:30pm";
    } else {
      status.dataset.status = "closed";
      if (isWeekday && now.minutes < OPEN_MIN) {
        text.textContent = "Closed · opens today at 7:30am";
      } else if (isWeekday && now.minutes >= CLOSE_MIN) {
        text.textContent = "Closed · opens " + nextOpening(now.day);
      } else {
        text.textContent = "Closed today · opens " + nextOpening(now.day);
      }
    }

    var rows = document.querySelectorAll("#hours-table tr[data-day]");
    rows.forEach(function (row) {
      row.classList.toggle("is-today", Number(row.dataset.day) === now.day);
    });
  }

  updateStatus();
  setInterval(updateStatus, 60000);

  /* ---------- Mobile navigation ---------- */

  var toggle = document.getElementById("nav-toggle");
  var nav = document.getElementById("site-nav");

  function closeNav() {
    if (!toggle || !nav) return;
    toggle.setAttribute("aria-expanded", "false");
    nav.classList.remove("is-open");
  }

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", open ? "false" : "true");
      nav.classList.toggle("is-open", !open);
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeNav();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeNav();
    });
  }

  /* ---------- Menu filter ---------- */

  var filters = document.querySelectorAll(".filter");
  var cards = document.querySelectorAll(".menu-card");

  filters.forEach(function (button) {
    button.addEventListener("click", function () {
      var filter = button.dataset.filter;

      filters.forEach(function (other) {
        var active = other === button;
        other.classList.toggle("is-active", active);
        other.setAttribute("aria-pressed", active ? "true" : "false");
      });

      cards.forEach(function (card) {
        card.classList.toggle("is-hidden", filter !== "all" && card.dataset.cat !== filter);
      });
    });
  });

  /* ---------- Reveal on scroll ---------- */

  var revealItems = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
    );

    revealItems.forEach(function (item) {
      observer.observe(item);
    });
  } else {
    revealItems.forEach(function (item) {
      item.classList.add("is-visible");
    });
  }

  /* ---------- Gallery lightbox ---------- */

  var lightbox = document.getElementById("lightbox");
  var lightboxImg = document.getElementById("lightbox-img");
  var lightboxClose = document.getElementById("lightbox-close");

  if (lightbox && lightboxImg && typeof lightbox.showModal === "function") {
    document.querySelectorAll(".gallery-item").forEach(function (item) {
      item.addEventListener("click", function () {
        var img = item.querySelector("img");
        lightboxImg.src = item.dataset.full;
        lightboxImg.alt = img ? img.alt : "";
        lightbox.showModal();
      });
    });

    lightboxClose.addEventListener("click", function () {
      lightbox.close();
    });

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) lightbox.close();
    });
  }

  /* ---------- Baking warmth on scroll + golden hour ---------- */

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!reduceMotion) {
    var ticking = false;

    function updateWarmth() {
      var scrollable = document.documentElement.scrollHeight - window.innerHeight;
      var progress = scrollable > 0 ? window.scrollY / scrollable : 0;
      document.documentElement.style.setProperty("--warmth", (Math.min(progress, 1) * 0.16).toFixed(3));
      ticking = false;
    }

    window.addEventListener("scroll", function () {
      if (!ticking) {
        window.requestAnimationFrame(updateWarmth);
        ticking = true;
      }
    }, { passive: true });

    updateWarmth();

    var now = sydneyNow();
    var isGolden = (now.minutes >= 6 * 60 && now.minutes < 8 * 60) || (now.minutes >= 17 * 60 && now.minutes < 19 * 60 + 30);
    if (isGolden) {
      document.documentElement.style.setProperty("--golden", "0.12");
    }
  }
})();
