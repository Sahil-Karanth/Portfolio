/* ==========================================================================
   Page transition between Home (day) and Astrophotography (night).

   Leaving home for the astro page, night falls: a dark circle grows from the
   point you clicked and stars twinkle in. The astro page then opens under that
   sky as it fades away. Going back home, a soft daylight bloom does the same
   in reverse.

   Load this synchronously in <head> so the arriving page is covered before
   its first paint.
   ========================================================================== */

(function () {
  var KEY = 'page-transition';
  var root = document.documentElement;
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Arriving: cover the page before first paint ------------------------

  // Stored as "<kind>:<seed>" so the arriving page draws the same stars
  var arriving = null, seed = 1;
  try {
    var saved = (sessionStorage.getItem(KEY) || '').split(':');
    sessionStorage.removeItem(KEY);
    arriving = saved[0];
    seed = parseInt(saved[1], 10) || 1;
  } catch (e) { /* storage blocked: no transition */ }

  if (arriving !== 'night' && arriving !== 'day') arriving = null;
  if (arriving && !reduceMotion) root.setAttribute('data-pt-arrive', arriving);

  // --- Helpers -------------------------------------------------------------

  // Small seeded PRNG (mulberry32) so both pages generate the same sky
  function rng(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function isNightPage() {
    return document.body.classList.contains('night');
  }

  function isAstroUrl(url) {
    return /\/astrophotography(\.html)?$/.test(url.pathname);
  }

  function makeOverlay(kind) {
    var el = document.createElement('div');
    el.className = 'pt-overlay pt-' + kind;
    el.setAttribute('aria-hidden', 'true');
    if (kind === 'night') addStars(el);
    document.body.appendChild(el);
    return el;
  }

  function addStars(el) {
    var random = rng(seed);
    var sky = document.createElement('div');
    sky.className = 'pt-sky';
    var count = Math.round(Math.min(220, (window.innerWidth * window.innerHeight) / 7000));
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var s = document.createElement('i');
      var big = random() < 0.12;
      var size = big ? 1.8 + random() * 1.4 : 0.8 + random() * 1.1;
      s.style.left = (random() * 100).toFixed(2) + '%';
      s.style.top = (random() * 100).toFixed(2) + '%';
      s.style.width = s.style.height = size.toFixed(2) + 'px';
      s.style.setProperty('--o', (big ? 0.9 : 0.35 + random() * 0.5).toFixed(2));
      s.style.setProperty('--d', (random() * 300).toFixed(0) + 'ms');
      if (big) s.className = 'pt-bright';
      frag.appendChild(s);
    }
    sky.appendChild(frag);
    el.appendChild(sky);
  }

  // --- Leaving: grow the overlay from the click point, then navigate -------

  function leave(href, kind, x, y) {
    seed = (Math.random() * 1e9) | 0 || 1;
    try { sessionStorage.setItem(KEY, kind + ':' + seed); } catch (e) { /* ignore */ }

    var overlay = makeOverlay(kind);
    overlay.style.setProperty('--x', x + 'px');
    overlay.style.setProperty('--y', y + 'px');
    // Force a style flush so the star animations start with the reveal
    void overlay.offsetWidth;
    overlay.classList.add('pt-play');

    var r = Math.hypot(Math.max(x, window.innerWidth - x),
                       Math.max(y, window.innerHeight - y)) + 2;
    var go = function () { window.location.href = href; };
    var anim = overlay.animate(
      [
        { clipPath: 'circle(0px at ' + x + 'px ' + y + 'px)' },
        { clipPath: 'circle(' + r + 'px at ' + x + 'px ' + y + 'px)' }
      ],
      { duration: kind === 'night' ? 550 : 450, easing: 'cubic-bezier(0.65, 0, 0.25, 1)', fill: 'forwards' }
    );
    anim.onfinish = function () { setTimeout(go, kind === 'night' ? 80 : 0); };
    setTimeout(go, 1000); // fallback if the animation never finishes
  }

  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;

    var url = new URL(a.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname) return;

    var night = isNightPage();
    var toAstro = isAstroUrl(url);
    var kind = !night && toAstro ? 'night' : night && !toAstro ? 'day' : null;
    if (!kind || reduceMotion || !document.body.animate) return;

    e.preventDefault();

    var x = e.clientX, y = e.clientY;
    if (!e.detail) { // keyboard activation: start from the link's centre
      var box = a.getBoundingClientRect();
      x = box.left + box.width / 2;
      y = box.top + box.height / 2;
    }
    leave(url.href, kind, x, y);
  }

  // --- Arriving: lift the cover --------------------------------------------

  function arrive(kind) {
    var overlay = makeOverlay(kind);
    overlay.classList.add('pt-arriving');
    root.removeAttribute('data-pt-arrive');

    var main = document.querySelector('main');
    if (main && main.animate) {
      main.animate(
        [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        { duration: 600, delay: 100, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)', fill: 'backwards' }
      );
    }

    var anim = overlay.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration: kind === 'night' ? 600 : 400, delay: 50, easing: 'ease-out', fill: 'forwards' }
    );
    anim.onfinish = function () { overlay.remove(); };
  }

  // --- Wire up ---------------------------------------------------------------

  document.addEventListener('DOMContentLoaded', function () {
    if (root.hasAttribute('data-pt-arrive')) arrive(arriving);
    document.addEventListener('click', onClick);
  });

  // Coming back via the back/forward cache: clear any leftover overlay
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    root.removeAttribute('data-pt-arrive');
    document.querySelectorAll('.pt-overlay').forEach(function (el) { el.remove(); });
    try { sessionStorage.removeItem(KEY); } catch (err) { /* ignore */ }
  });
})();
