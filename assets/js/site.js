(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------- modo claro / escuro ---------- */
  /* O modo guardado é aplicado no <head>; aqui só se alterna. */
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

  /* ---------- voltar ao topo (perto do fim da página) ---------- */
  var backTop = document.querySelector('[data-back-to-top]');
  if (backTop) {
    var THRESHOLD = 0.85; // 85% da altura rolável
    var nearEnd = false;
    var ticking = false;
    function updateBackTop() {
      var el = document.documentElement;
      var max = el.scrollHeight - el.clientHeight;
      var pct = max > 0 ? el.scrollTop / max : 0;
      var show = pct >= THRESHOLD;
      if (show) backTop.hidden = false;
      if (show === nearEnd) return;
      nearEnd = show;
      backTop.classList.toggle('is-visible', show);
      if (!show) {
        window.setTimeout(function () { if (!nearEnd) backTop.hidden = true; }, 260);
      }
    }
    function onScrollBackTop() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () { updateBackTop(); ticking = false; });
    }
    window.addEventListener('scroll', onScrollBackTop, { passive: true });
    window.addEventListener('resize', onScrollBackTop);
    backTop.addEventListener('click', function () {
      var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
    updateBackTop();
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

  /* ---------- SVG responsivo e animações no navegador ---------- */
  function initSvgMedia() {
    document.querySelectorAll('.media-svg').forEach(function (box) {
      Array.prototype.slice.call(box.childNodes).forEach(function (node) {
        if (node.nodeType === 3 && /^\s*(<\?xml|<!DOCTYPE)/i.test(node.nodeValue || '')) {
          box.removeChild(node);
        }
      });
    });

    document.querySelectorAll('.media-svg svg, .prose svg').forEach(function (svg) {
      if (svg.classList.contains('icon')) return;
      if (!svg.getAttribute('viewBox')) {
        var w = parseFloat(svg.getAttribute('width'));
        var h = parseFloat(svg.getAttribute('height'));
        if (w > 0 && h > 0) {
          svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
        } else if (typeof svg.getBBox === 'function') {
          try {
            var b = svg.getBBox();
            if (b && b.width > 0 && b.height > 0) {
              svg.setAttribute('viewBox', [b.x, b.y, b.width, b.height].join(' '));
            }
          } catch (e) { /* ignora SVG oculto */ }
        }
      }
      if (svg.closest('.hero--image:not(.hero--split) .hero__media') && !svg.getAttribute('preserveAspectRatio')) {
        svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
        svg.setAttribute('data-auto-par', '1');
      }
      if (typeof svg.unpauseAnimations === 'function') {
        try { svg.unpauseAnimations(); } catch (e) { /* ignora */ }
      }
    });
  }

  initSvgMedia();

  /* ---------- imagens e SVGs do artigo ---------- */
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

    function mountOverlay(contentNode, label) {
      overlay = document.createElement('div');
      overlay.className = 'lightbox';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', label || 'Imagem ampliada');
      overlay.appendChild(contentNode);

      document.body.appendChild(overlay);
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(function () { overlay.classList.add('is-open'); });
      overlay.addEventListener('click', close);
      document.addEventListener('keydown', onKey);
    }

    scope.querySelectorAll('img').forEach(function (img) {
      img.addEventListener('click', function () {
        var clone = document.createElement('img');
        clone.src = img.currentSrc || img.src;
        clone.alt = img.alt || '';
        mountOverlay(clone, img.alt);
      });
    });

    scope.querySelectorAll('svg:not(.icon)').forEach(function (svg) {
      svg.style.cursor = 'zoom-in';
      svg.addEventListener('click', function () {
        var clone = svg.cloneNode(true);
        mountOverlay(clone, svg.getAttribute('aria-label') || 'Ilustração SVG ampliada');
      });
    });
  }

  /* ---------- mini apps embutidos: ajustar a iframe ao conteúdo ---------- */
  function initEmbedFrames() {
    var frames = document.querySelectorAll('.html-embed__frame[data-auto-height]');
    if (!frames.length) return;

    frames.forEach(function (frame) {
      var last = -1;
      var lastW = -1;
      var timer = null;

      function setWidth(w) {
        if (w === lastW) return;
        lastW = w;
        frame.style.width = w > 0 ? w + 'px' : '';
        schedule();
      }

      function fit() {
        var doc;
        try { doc = frame.contentDocument; } catch (e) { return; }
        if (!doc || !doc.documentElement) return;
        var body = doc.body;
        var docEl = doc.documentElement;
        var parent = frame.parentElement;
        var maxW = parent ? parent.clientWidth : frame.clientWidth;
        var viewW = frame.clientWidth;

        /* Largura real do conteúdo: expande se houver conteúdo cortado e
           encolhe se o conteúdo tiver largura própria (ex.: app com
           max-width). Se o conteúdo acompanhar a largura disponível, usa
           100% para continuar responsivo. */
        if (maxW > 0 && body) {
          var cs = frame.contentWindow.getComputedStyle(body);
          var padL = parseFloat(cs.paddingLeft) || 0;
          var padR = parseFloat(cs.paddingRight) || 0;
          var available = Math.max(0, viewW - padL - padR);
          var contentW = 0;
          var fluid = false;
          var children = body.children;
          for (var i = 0; i < children.length; i++) {
            var r = children[i].getBoundingClientRect();
            if (r.width < 1 && r.height < 1) continue;
            if (r.width >= available - 1) fluid = true;
            contentW = Math.max(contentW, r.width);
          }
          var overflowW = Math.max(docEl.scrollWidth, body.scrollWidth, 0);
          var naturalW = contentW > 0 ? Math.ceil(contentW + padL + padR) : 0;
          if (overflowW > viewW + 1) naturalW = Math.max(naturalW, overflowW);
          if (fluid || naturalW < 1 || naturalW >= maxW - 1) {
            setWidth(0);
          } else {
            /* +2px de folga para o conteúdo não voltar a parecer fluido. */
            setWidth(Math.min(maxW, Math.max(120, naturalW + 2)));
          }
        }

        var h = Math.max(docEl.scrollHeight, body ? body.scrollHeight : 0);
        if (!h || h < 1) return;
        h = Math.ceil(h);
        if (Math.abs(h - last) < 2) return;
        last = h;
        frame.style.height = h + 'px';
      }

      function schedule() {
        if (timer) return;
        timer = window.setTimeout(function () { timer = null; fit(); }, 60);
      }

      function setup() {
        fit();
        try {
          var doc = frame.contentDocument;
          if (!doc) return;
          if (window.ResizeObserver) {
            var ro = new window.ResizeObserver(schedule);
            ro.observe(doc.documentElement);
            if (doc.body) ro.observe(doc.body);
          }
          if (window.MutationObserver) {
            var mo = new window.MutationObserver(schedule);
            mo.observe(doc.documentElement, {
              childList: true,
              subtree: true,
              attributes: true,
              characterData: true
            });
          }
          var win = frame.contentWindow;
          if (win) win.addEventListener('resize', schedule);
        } catch (e) { /* sem acesso ao conteúdo: fica a altura do CSS */ }
      }

      frame.addEventListener('load', setup);
      setup();
      window.addEventListener('resize', schedule);
    });
  }

  initEmbedFrames();
})();
