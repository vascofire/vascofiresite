/* =========================================================
   preview.js — troca imediata de paleta e de modo na página
   /pre-visualizacao/. Lê o catálogo de _data/palettes.yml, que
   o Liquid entrega em #preview-palettes.
   ========================================================= */
(function () {
  'use strict'

  var dataEl = document.getElementById('preview-palettes')
  var root = document.getElementById('prev-root')
  if (!dataEl || !root) return

  var palettes
  try {
    palettes = JSON.parse(dataEl.textContent)
  } catch (error) {
    return
  }

  var paletteButtons = Array.prototype.slice.call(root.querySelectorAll('[data-preview-palette]'))
  var modeButtons = Array.prototype.slice.call(root.querySelectorAll('[data-preview-mode]'))
  var currentLabel = root.querySelector('[data-preview-current]')

  var tokens = {
    bg: '--bg',
    surface: '--surface',
    surface_2: '--surface-2',
    text: '--text',
    muted: '--muted',
    border: '--border',
    code_bg: '--code-bg',
    accent: '--accent',
    accent_strong: '--accent-strong',
    accent_on: '--accent-on'
  }

  var key = root.getAttribute('data-palette') || 'oceano'
  var mode = root.getAttribute('data-mode') === 'dark' ? 'dark' : 'light'
  if (root.getAttribute('data-mode') === 'auto' && window.matchMedia) {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) mode = 'dark'
  }

  function paint() {
    var pal = palettes[key]
    if (!pal) return
    var colors = pal[mode]
    if (!colors) return

    Object.keys(tokens).forEach(function (token) {
      if (colors[token]) root.style.setProperty(tokens[token], colors[token])
    })
    root.style.colorScheme = mode

    paletteButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-preview-palette') === key))
    })
    modeButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-preview-mode') === mode))
    })
    if (currentLabel) currentLabel.textContent = pal.label + ' · ' + (mode === 'dark' ? 'escuro' : 'claro')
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
