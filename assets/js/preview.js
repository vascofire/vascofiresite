/* =========================================================
   preview.js — troca imediata de paleta e de modo na página
   /pre-visualizacao/. As paletas e os valores por omissão vêm de
   #preview-palettes, que o Liquid preenche a partir de
   _data/palettes.yml.

   Os tokens são aplicados ao <html>, e não só a #prev-root: é
   isso que faz o fundo da página e a cor herdada do texto
   acompanharem a escolha (antes o texto ficava com a cor do
   modo do sistema e o fundo mudava, ou o contrário).
   ========================================================= */
(function () {
  'use strict'

  var root = document.getElementById('prev-root')
  if (!root) return

  var catalog = window.PreviewTheme.load()
  if (!catalog) return

  var palettes = catalog.palettes
  var paletteButtons = Array.prototype.slice.call(root.querySelectorAll('[data-preview-palette]'))
  var modeButtons = Array.prototype.slice.call(root.querySelectorAll('[data-preview-mode]'))
  var openLinks = Array.prototype.slice.call(root.querySelectorAll('[data-preview-open]'))
  var currentLabel = root.querySelector('[data-preview-current]')

  var key = catalog.palette
  var mode = window.PreviewTheme.resolveMode(catalog.mode)

  function updateOpenLinks() {
    openLinks.forEach(function (link) {
      var base = link.getAttribute('data-preview-href')
      var template = link.getAttribute('data-preview-open')
      if (!base || !template) return
      link.href = base + '?t=' + encodeURIComponent(template) +
        '&palette=' + encodeURIComponent(key) +
        '&mode=' + encodeURIComponent(mode)
    })
  }

  function paint() {
    var choice = window.PreviewTheme.resolve(palettes, key, mode)
    if (!choice) return
    key = choice.key
    mode = choice.mode

    window.PreviewTheme.apply(choice.colors, mode)

    paletteButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-preview-palette') === key))
    })
    modeButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-preview-mode') === mode))
    })
    if (currentLabel) currentLabel.textContent = palettes[key].label + ' · ' + (mode === 'dark' ? 'escuro' : 'claro')

    updateOpenLinks()
  }

  paletteButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      key = button.getAttribute('data-preview-palette')
      paint()
    })
  })

  modeButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      mode = button.getAttribute('data-preview-mode')
      paint()
    })
  })

  paint()
})()
