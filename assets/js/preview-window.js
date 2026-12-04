/* =========================================================
   preview-window.js — janela de pré-visualização de um só
   template. Lê o template, a paleta e o modo do endereço
   (?t=aurora&palette=oceano&mode=light) para que cada janela
   possa ser aberta já com a escolha feita na lista.

   A paleta e o modo já ficam aplicados por preview-theme.js no
   <head>; aqui só se mantêm os controlos e o endereço em dia.
   ========================================================= */
(function () {
  'use strict'

  var wrap = document.getElementById('prev-window')
  if (!wrap) return

  var catalog = window.PreviewTheme.load()
  if (!catalog) return

  var palettes = catalog.palettes
  var templateSelect = wrap.querySelector('[data-preview-window-template]')
  var paletteSelect = wrap.querySelector('[data-preview-window-palette]')
  var modeButtons = Array.prototype.slice.call(wrap.querySelectorAll('[data-preview-window-mode]'))
  var samples = Array.prototype.slice.call(wrap.querySelectorAll('[data-preview-window-sample]'))

  var params = new URLSearchParams(window.location.search)
  var templateKeys = templateSelect
    ? Array.prototype.map.call(templateSelect.options, function (option) { return option.value })
    : []

  /* Sem ?t no endereço, a janela abre com o template do site (a classe
     tpl-* que o layout já pôs no <body>), e não com o primeiro da lista. */
  var siteTemplate = ''
  Array.prototype.slice.call(document.body.classList).forEach(function (cls) {
    if (cls.indexOf('tpl-') === 0) siteTemplate = cls.slice(4)
  })
  var key = window.PreviewTheme.templateKey(
    templateKeys.indexOf(siteTemplate) !== -1 ? siteTemplate : templateKeys[0]
  )
  if (templateKeys.indexOf(key) === -1) key = templateKeys[0]

  var palKey = params.get('palette') || catalog.palette
  var mode = window.PreviewTheme.resolveMode(params.get('mode') || catalog.mode)

  function syncUrl() {
    var url = new URL(window.location.href)
    url.searchParams.set('t', key)
    url.searchParams.set('palette', palKey)
    url.searchParams.set('mode', mode)
    window.history.replaceState(null, '', url)
  }

  function paint() {
    var choice = window.PreviewTheme.resolve(palettes, palKey, mode)
    if (!choice) return
    palKey = choice.key
    mode = choice.mode

    window.PreviewTheme.apply(choice.colors, mode)

    Array.prototype.slice.call(document.body.classList).forEach(function (cls) {
      if (cls.indexOf('tpl-') === 0) document.body.classList.remove(cls)
    })
    document.body.classList.add('tpl-' + key)

    samples.forEach(function (sample) {
      sample.hidden = sample.getAttribute('data-preview-window-sample') !== key
    })

    if (templateSelect) templateSelect.value = key
    if (paletteSelect) paletteSelect.value = palKey
    modeButtons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-preview-window-mode') === mode))
    })

    syncUrl()
  }

  if (templateSelect) {
    templateSelect.addEventListener('change', function () {
      key = templateSelect.value
      paint()
    })
  }

  if (paletteSelect) {
    paletteSelect.addEventListener('change', function () {
      palKey = paletteSelect.value
      paint()
    })
  }

  modeButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      mode = button.getAttribute('data-preview-window-mode')
      paint()
    })
  })

  paint()
})()
