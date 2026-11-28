(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------- modo claro / escuro ---------- */
  try {
    var saved = localStorage.getItem('site-mode');
    if (saved === 'light' || saved === 'dark') root.dataset.mode = saved;
  } catch (e) { /* ignora */ }

  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function isDark() {
    return root.dataset.mode === 'dark' || (root.dataset.mode === 'auto' && darkQuery.matches);
  }

  document.querySelectorAll('[data-mode-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark';
      root.dataset.mode = next;
      try { localStorage.setItem('site-mode', next); } catch (e) { /* ignora */ }
      if (window.CUSDIS && typeof window.CUSDIS.setTheme === 'function') {
        window.CUSDIS.setTheme(next);
      }
    });
  });

  /* ---------- menu móvel ---------- */
  var navToggle = document.querySelector('[data-nav-toggle]');
  var menu = document.getElementById('site-menu');

  if (navToggle && menu) {
    navToggle.addEventListener('click', function () {
      var open = menu.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
    });
    menu.addEventListener('click', function (event) {
      if (event.target.closest('a')) {
        menu.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
      }
    });
  }

  /* ---------- progresso de leitura ---------- */
  var progress = document.querySelector('[data-progress]');
  if (progress) {
    var update = function () {
      var el = document.documentElement;
      var max = el.scrollHeight - el.clientHeight;
      progress.style.width = (max > 0 ? (el.scrollTop / max) * 100 : 0) + '%';
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ---------- copiar ligação ---------- */
  document.querySelectorAll('[data-copy-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = btn.getAttribute('data-copy-link');
      var done = function () {
        btn.classList.add('is-copied');
        btn.setAttribute('aria-label', 'Ligação copiada');
        window.setTimeout(function () { btn.classList.remove('is-copied'); }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { /* ignora */ });
      } else {
        var tmp = document.createElement('textarea');
        tmp.value = url;
        document.body.appendChild(tmp);
        tmp.select();
        try { document.execCommand('copy'); done(); } catch (e) { /* ignora */ }
        document.body.removeChild(tmp);
      }
    });
  });

  /* ---------- imagens do artigo ---------- */
  var prose = document.querySelector('[data-prose]');
  if (prose) {
    prose.querySelectorAll('img').forEach(function (img) {
      img.loading = 'lazy';
      img.decoding = 'async';
      var figure = img.closest('figure');
      if (figure && img.alt && !figure.querySelector('figcaption')) {
        var caption = document.createElement('figcaption');
        caption.textContent = img.alt;
        figure.appendChild(caption);
      }
    });

    if (document.body.getAttribute('data-zoom') !== 'false') {
      setupLightbox(prose);
    }
  }

  function setupLightbox(scope) {
    var overlay = null;

    function close() {
      if (!overlay) return;
      var el = overlay;
      el.classList.remove('is-open');
      document.body.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      window.setTimeout(function () { el.remove(); }, 250);
      overlay = null;
    }

    function onKey(event) {
      if (event.key === 'Escape') close();
    }

    function open(src, alt) {
      overlay = document.createElement('div');
      overlay.className = 'lightbox';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', alt || 'Imagem ampliada');

      var img = document.createElement('img');
      img.src = src;
      img.alt = alt || '';
      overlay.appendChild(img);

      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(function () { overlay.classList.add('is-open'); });
      overlay.addEventListener('click', close);
      document.addEventListener('keydown', onKey);
    }

    scope.querySelectorAll('img').forEach(function (img) {
      img.addEventListener('click', function () {
        open(img.currentSrc || img.src, img.alt);
      });
    });
  }
})();
