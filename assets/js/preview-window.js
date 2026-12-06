/* =========================================================
   preview-window.js — escolhe qual template mostrar na janela
   de pré-visualização. O template vem do endereço (?t=...) e
   das mensagens enviadas pelo editor (admin/preview.js).

   Paleta, modo e restantes opções são tratados por
   preview-theme.js.
   ========================================================= */
(function () {
  'use strict'

  var wrap = document.getElementById('prev-window')
  if (!wrap) return

  var samples = Array.prototype.slice.call(wrap.querySelectorAll('[data-preview-window-sample]'))
  if (!samples.length) return

  var keys = samples.map(function (sample) {
    return sample.getAttribute('data-preview-window-sample')
  })

  function pickTemplate(search) {
    var params = new URLSearchParams(search || window.location.search)
    var t = params.get('t')
    if (t && keys.indexOf(t) !== -1) return t

    var siteTemplate = ''
    Array.prototype.slice.call(document.body.classList).forEach(function (cls) {
      if (cls.indexOf('tpl-') === 0) siteTemplate = cls.slice(4)
    })
    return keys.indexOf(siteTemplate) !== -1 ? siteTemplate : keys[0]
  }

  function pickView(search) {
    var params = new URLSearchParams(search || window.location.search)
    var v = params.get('view')
    return v === 'article' ? 'article' : (v === 'home' ? 'home' : '')
  }

  function applyView(view) {
    document.body.classList.remove('preview-view-home', 'preview-view-article')
    if (view === 'home') document.body.classList.add('preview-view-home')
    else if (view === 'article') document.body.classList.add('preview-view-article')
  }

  function showTemplate(key) {
    Array.prototype.slice.call(document.body.classList).forEach(function (cls) {
      if (cls.indexOf('tpl-') === 0) document.body.classList.remove(cls)
    })
    document.body.classList.add('tpl-' + key)

    samples.forEach(function (sample) {
      sample.hidden = sample.getAttribute('data-preview-window-sample') !== key
    })

    try {
      var url = new URL(window.location.href)
      url.searchParams.set('t', key)
      window.history.replaceState(null, '', url)
    } catch (error) { /* ignora */ }
  }

  showTemplate(pickTemplate())
  applyView(pickView())

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return
    var message = event.data
    if (!message || message.type !== 'preview-theme' || typeof message.search !== 'string') return
    showTemplate(pickTemplate(message.search))
    applyView(pickView(message.search))
  })
})()
