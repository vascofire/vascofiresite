(function () {
  'use strict';

  var root = document.querySelector('[data-search]');
  if (!root) return;

  var input = root.querySelector('.search__input');
  var results = root.querySelector('[data-search-results]');
  var hint = root.querySelector('[data-search-hint]');
  var indexUrl = root.getAttribute('data-index') || '/search.json';
  var docs = [];

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function snippet(doc, term) {
    var text = doc.excerpt || '';
    if (!term) return text;
    var idx = normalize(text).indexOf(term);
    if (idx < 0) return text;
    var start = Math.max(0, idx - 60);
    return (start > 0 ? '…' : '') + text.slice(start, start + 160) + '…';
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

    matches.sort(function (a, b) { return b.score - a.score; });

    if (matches.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Sem resultados. Tente outra palavra.';
      results.appendChild(empty);
      return;
    }

    var summary = document.createElement('p');
    summary.className = 'meta';
    summary.textContent = matches.length + ' resultado(s) para “' + query.trim() + '”';
    results.appendChild(summary);

    matches.slice(0, 30).forEach(function (match) {
      var doc = match.doc;
      var link = document.createElement('a');
      link.className = 'search-result';
      link.href = doc.url;

      var title = document.createElement('span');
      title.className = 'search-result__title';
      title.textContent = doc.title;

      var excerpt = document.createElement('span');
      excerpt.className = 'search-result__excerpt';
      excerpt.textContent = snippet(doc, words[0]);

      link.appendChild(title);
      link.appendChild(excerpt);
      results.appendChild(link);
    });
  }

  fetch(indexUrl, { credentials: 'same-origin' })
    .then(function (res) { return res.ok ? res.json() : []; })
    .then(function (data) {
      docs = Array.isArray(data) ? data : [];
      if (input.value) render(input.value);
    })
    .catch(function () {
      hint.textContent = 'Não foi possível carregar o índice de pesquisa.';
    });

  var timer = null;
  input.addEventListener('input', function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(function () { render(input.value); }, 120);
  });
})();
