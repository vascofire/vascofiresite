/**
 * Galeria de apps e jogos: filtra os cartões pela categoria escolhida nos
 * chips e guarda a escolha no hash do endereço (#jogos, #aplicativos, …), para
 * que um cartão ou o CMS possam ligar diretamente a uma categoria.
 */
(function () {
  const gallery = document.querySelector('.apps-gallery');
  if (!gallery) return;

  const chips = gallery.querySelectorAll('[data-apps-filter]');
  const cards = gallery.querySelectorAll('[data-categoria-slug]');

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

  chips.forEach((chip) => {
    chip.addEventListener('click', (event) => {
      event.preventDefault();
      const slug = chip.dataset.appsFilter;
      apply(slug);
      history.replaceState(null, '', slug === 'all' ? window.location.pathname : '#' + slug);
    });
  });

  apply(fromHash());
})();
