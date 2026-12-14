/* Ridgey Didge Pies & More — BP South Coffs */
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  /* ---------- Opening hours (Australia/Sydney) ---------- */

  // Minutes from midnight, indexed by day (0 = Sunday). null = closed.
  var HOURS = {
    0: null,
    1: [6 * 60 + 30, 13 * 60], // Monday 6:30am – 1pm
    2: [6 * 60 + 30, 14 * 60], // Tuesday 6:30am – 2pm
    3: [6 * 60 + 30, 15 * 60], // Wednesday 6:30am – 3pm
    4: [6 * 60 + 30, 15 * 60], // Thursday
    5: [6 * 60 + 30, 15 * 60], // Friday
    6: null
  };
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function formatTime(minutes) {
    var hour = Math.floor(minutes / 60);
    var minute = minutes % 60;
    var suffix = hour >= 12 ? "pm" : "am";
    var display = hour % 12 === 0 ? 12 : hour % 12;
    return display + (minute ? ":" + (minute < 10 ? "0" + minute : minute) : "") + suffix;
  }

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
      if (HOURS[d]) {
        var when = i === 1 ? "tomorrow" : DAY_NAMES[d];
        return when + " at " + formatTime(HOURS[d][0]);
      }
    }
    return "Monday at 6:30am";
  }

  function updateStatus() {
    var status = document.getElementById("status");
    var text = document.getElementById("status-text");
    if (!status || !text) return;

    var now = sydneyNow();
    var today = HOURS[now.day];
    var isOpen = today && now.minutes >= today[0] && now.minutes < today[1];

    if (isOpen) {
      status.dataset.status = "open";
      text.textContent = "Open now · closes " + formatTime(today[1]);
    } else {
      status.dataset.status = "closed";
      if (today && now.minutes < today[0]) {
        text.textContent = "Closed · opens today at " + formatTime(today[0]);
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
