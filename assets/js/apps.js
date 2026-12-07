/**
 * Galeria de apps, jogos e documentos.
 *
 * - As abas alternam entre os painéis de apps e de documentos, com suporte de
 *   teclado (setas, Home e End) e ligação direta por hash (#documentos).
 * - Os chips filtram os cartões de apps pela categoria e guardam a escolha no
 *   hash do endereço (#jogos, #aplicativos, …), para que um cartão ou o CMS
 *   possam ligar diretamente a uma categoria.
 */
(function () {
  const gallery = document.querySelector('.apps-gallery');
  if (!gallery) return;

  const chips = gallery.querySelectorAll('[data-apps-filter]');
  const cards = gallery.querySelectorAll('[data-categoria-slug]');
  const tabs = Array.from(gallery.querySelectorAll('[data-gallery-tab]'));
  const tabNames = tabs.map((tab) => tab.dataset.galleryTab);
  const panels = {
    apps: gallery.querySelector('#panel-apps'),
    docs: gallery.querySelector('#panel-docs'),
  };

  function apply(slug) {
    chips.forEach((chip) => {
      const active = chip.dataset.appsFilter === slug;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
    cards.forEach((card) => {
      const show = slug === 'all' || card.dataset.categoriaSlug === slug;
      card.hidden = !show;
    });
  }

  function fromHash() {
    const slug = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (!slug) return 'all';
    const known = Array.prototype.some.call(chips, (chip) => chip.dataset.appsFilter === slug);
    return known ? slug : 'all';
  }

  function showPanel(name, focusTab) {
    tabs.forEach((tab) => {
      const active = tab.dataset.galleryTab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });
    Object.keys(panels).forEach((key) => {
      if (panels[key]) panels[key].hidden = key !== name;
    });
  }

  function tabFromHash() {
    const id = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (id === 'documentos') return 'docs';
    if (id) {
      const target = document.getElementById(id);
      if (target && panels.docs && panels.docs.contains(target)) return 'docs';
    }
    return 'apps';
  }

  function setHash(hash) {
    const base = window.location.pathname + window.location.search;
    history.replaceState(null, '', hash ? base + hash : base);
  }

  function selectTab(name, focusTab) {
    showPanel(name, focusTab);
    if (name === 'docs') {
      setHash('#documentos');
    } else {
      apply('all');
      setHash('');
    }
  }

  chips.forEach((chip) => {
    chip.addEventListener('click', (event) => {
      event.preventDefault();
      const slug = chip.dataset.appsFilter;
      apply(slug);
      setHash(slug === 'all' ? '' : '#' + slug);
    });
  });

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.galleryTab, false));

    tab.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const current = tabNames.indexOf(tab.dataset.galleryTab);
      let next = current;
      if (event.key === 'ArrowLeft') next = (current - 1 + tabNames.length) % tabNames.length;
      if (event.key === 'ArrowRight') next = (current + 1) % tabNames.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabNames.length - 1;
      selectTab(tabNames[next], true);
    });
  });

  window.addEventListener('hashchange', () => {
    const name = tabFromHash();
    showPanel(name, false);
    if (name === 'apps') apply(fromHash());
  });

  showPanel(tabFromHash(), false);
  apply(fromHash());
})();
