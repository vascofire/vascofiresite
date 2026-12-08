/*
  Índice «Nesta página» dos artigos.

  Lê os h2/h3 já renderizados no corpo do artigo (o Markdown dá-lhes id) e
  constrói a lista dentro de [data-toc]. Com menos de três títulos o índice fica
  escondido: não vale a pena numa nota curta.
*/
(function () {
  'use strict';

  var nav = document.querySelector('[data-toc]');
  var prose = document.querySelector('[data-prose]');
  if (!nav || !prose) return;

  var headings = Array.prototype.slice.call(prose.querySelectorAll('h2[id], h3[id]'));
  if (headings.length < 3) return;

  var list = document.createElement('ol');
  list.className = 'toc__list';
  var links = new Map();

  headings.forEach(function (heading) {
    var link = document.createElement('a');
    link.href = '#' + heading.id;
    link.textContent = heading.textContent.trim();

    var item = document.createElement('li');
    item.className = heading.tagName === 'H3' ? 'toc__item toc__item--sub' : 'toc__item';
    item.appendChild(link);
    list.appendChild(item);

    links.set(heading, link);
  });

  nav.querySelector('[data-toc-list]').appendChild(list);
  nav.hidden = false;

  if (!('IntersectionObserver' in window)) return;

  var current = null;
  var observer = new IntersectionObserver(
    function (records) {
      records.forEach(function (record) {
        var link = record.isIntersecting ? links.get(record.target) : null;
        if (!link || link === current) return;
        if (current) {
          current.classList.remove('is-active');
          current.removeAttribute('aria-current');
        }
        current = link;
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'true');
      });
    },
    { rootMargin: '-80px 0px -70% 0px' }
  );

  headings.forEach(function (heading) {
    observer.observe(heading);
  });
})();
