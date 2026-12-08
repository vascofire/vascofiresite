(function () {
  'use strict';

  var root = document.querySelector('[data-search]');
  if (!root) return;

  var input = root.querySelector('.search__input');
  var results = root.querySelector('[data-search-results]');
  var hint = root.querySelector('[data-search-hint]');
  if (!input || !results || !hint) return;

  var indexUrl = root.getAttribute('data-index') || '/search.json';
  var text = {
    empty: root.getAttribute('data-empty') || 'Sem resultados. Tente outra palavra.',
    result: root.getAttribute('data-result') || 'resultado',
    results: root.getAttribute('data-results') || 'resultados',
    error: root.getAttribute('data-error') || 'Não foi possível carregar o índice de pesquisa.'
  };

  var docs = [];
  var timer = null;

  function normalize(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function snippet(doc, term) {
    var source = String(doc.excerpt || '');
    if (!term) return source;
    var index = normalize(source).indexOf(term);
    var start = index > 60 ? index - 60 : 0;
    var slice = source.slice(start, start + 150);
    if (start + 150 < source.length) {
      var lastSpace = slice.lastIndexOf(' ');
      if (lastSpace > 40) slice = slice.slice(0, lastSpace);
      slice += '…';
    }
    return (start > 0 ? '…' : '') + slice;
  }

  function resultLink(doc, term) {
    var link = document.createElement('a');
    link.className = 'search-result';
    link.href = doc.url;

    if (doc.label) {
      var label = document.createElement('span');
      label.className = 'search-result__label';
      label.textContent = doc.label;
      link.appendChild(label);
    }

    var title = document.createElement('span');
    title.className = 'search-result__title';
    title.textContent = doc.title || doc.url;

    var excerpt = document.createElement('span');
    excerpt.className = 'search-result__excerpt';
    excerpt.textContent = snippet(doc, term);

    link.appendChild(title);
    link.appendChild(excerpt);
    return link;
  }

  function render(query) {
    var term = normalize(query.trim());
    results.innerHTML = '';
    hint.style.display = term ? 'none' : '';

    if (!term) return;

    var words = term.split(/\s+/).filter(Boolean);
    var matches = docs.map(function (doc) {
      var title = normalize(doc.title);
      var body = normalize(doc.excerpt);
      var tags = normalize((doc.tags || []).join(' '));
      var score = 0;
      var ok = true;

      words.forEach(function (word) {
        var hit = 0;
        if (title.indexOf(word) > -1) hit += 6;
        if (tags.indexOf(word) > -1) hit += 3;
        if (body.indexOf(word) > -1) hit += 1;
        if (hit === 0) ok = false;
        score += hit;
      });

      return ok ? { doc: doc, score: score } : null;
    }).filter(Boolean);

    matches.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return String(a.doc.title || '').localeCompare(String(b.doc.title || ''), 'pt');
    });

    if (matches.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = text.empty;
      results.appendChild(empty);
      return;
    }

    var summary = document.createElement('p');
    summary.className = 'meta';
    summary.textContent = matches.length + ' ' + (matches.length === 1 ? text.result : text.results) +
      ' — “' + query.trim() + '”';
    results.appendChild(summary);

    matches.slice(0, 30).forEach(function (match) {
      results.appendChild(resultLink(match.doc, words[0]));
    });
  }

  fetch(indexUrl, { credentials: 'same-origin' })
    .then(function (res) { return res.ok ? res.json() : []; })
    .then(function (data) {
      docs = Array.isArray(data)
        ? data.filter(function (doc) { return doc && doc.url && doc.title; })
        : [];
      if (input.value.trim()) render(input.value);
    })
    .catch(function () {
      hint.style.display = '';
      hint.textContent = text.error;
    });

  input.addEventListener('input', function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(function () { render(input.value); }, 120);
  });

  function isTypingField(element) {
    if (!element || !element.tagName) return false;
    var tag = element.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || element.isContentEditable === true;
  }

  /* Atalhos: “/” e Ctrl/⌘ + K focam a pesquisa; Escape limpa. */
  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.altKey || event.isComposing) return;

    var key = event.key;
    var focusShortcut = key === '/' || ((event.ctrlKey || event.metaKey) && String(key).toLowerCase() === 'k');

    if (focusShortcut && !isTypingField(document.activeElement)) {
      event.preventDefault();
      input.focus();
      input.select();
      return;
    }

    if (key === 'Escape' && document.activeElement === input && input.value !== '') {
      event.preventDefault();
      input.value = '';
      render('');
    }
  });
})();
