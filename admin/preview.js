/* =========================================================
   preview.js (do gestor) — pré-visualização das opções visuais.

   O painel de pré-visualização do Decap mostra, por omissão, a lista
   de campos. Aqui trocamos isso por uma janela com o site real
   (/pre-visualizacao/template/), aberta com as escolhas do editor no
   endereço: template, paleta, modo, tipo e cor da barra, cor do texto,
   arredondamento e sombra. A página de pré-visualização aplica-as sem
   guardar nada (ver assets/js/preview-theme.js).

   Se o Decap mudar e os componentes globais (h, createClass) não
   existirem, o ficheiro não faz nada: o editor continua a funcionar.
   ========================================================= */
(function () {
  'use strict'

  if (!window.CMS) return

  var CMS = window.CMS
  var PREVIEW = '/pre-visualizacao/template/'

  var RADIUS = {
    default: '',
    sharp: '0px',
    small: '10px',
    medium: '18px',
    large: '26px',
    pill: '999px'
  }

  var h = window.h
  var createClass = window.createClass

  if (typeof h === 'function' && typeof createClass === 'function') {
    function read(entry, key) {
      var value = entry && entry.getIn ? entry.getIn(['data', key]) : ''
      return value === undefined || value === null ? '' : String(value)
    }

    function frame(title, params) {
      return h('iframe', {
        title: title,
        src: PREVIEW + '?' + params.toString(),
        style: {
          width: '100%',
          height: '100%',
          minHeight: '520px',
          border: '0',
          display: 'block',
          background: '#fff'
        }
      })
    }

    /* Definições → Tema e aspeto: template, paleta, modo e barra. */
    var ThemePreview = createClass({
      render: function () {
        var entry = this.props.entry
        var params = new URLSearchParams()
        var template = read(entry, 'template')
        var palette = read(entry, 'palette')
        var mode = read(entry, 'mode')
        var layout = read(entry, 'navbar_layout')
        var colorMode = read(entry, 'navbar_color_mode')
        var from = read(entry, 'navbar_color')
        var to = read(entry, 'navbar_color_to')
        var navText = read(entry, 'navbar_text')
        var radius = RADIUS[read(entry, 'navbar_radius')]
        var shadow = read(entry, 'navbar_shadow')
        var shadowColor = read(entry, 'navbar_shadow_color')

        if (template) params.set('t', template)
        if (palette) params.set('palette', palette)
        if (mode) params.set('mode', mode)
        if (layout) params.set('nav', layout)
        if (colorMode) params.set('navmode', colorMode)
        if (from) params.set('navc1', from)
        if (to) params.set('navc2', to)
        if (navText) params.set('navtext', navText)
        if (radius) params.set('navr', radius)

        /* O nível e a cor da sombra vão em parâmetros próprios; a página de
           pré-visualização só os aplica à barra flutuante. */
        if (shadow === 'none') {
          params.set('navs', 'none')
        } else if (shadow === 'soft' || shadow === 'medium' || shadow === 'strong') {
          params.set('navs', shadow)
          if (shadowColor) params.set('navsc', shadowColor)
        } else if (shadowColor) {
          params.set('navs', 'default')
          params.set('navsc', shadowColor)
        }

        return frame('Pré-visualização do tema', params)
      }
    })

    try {
      CMS.registerPreviewTemplate('theme', ThemePreview)
    } catch (error) {
      /* sem pré-visualização personalizada; o editor não é afetado */
    }
  }

  /* O Decap não tem campos condicionais. A sombra só se aplica à barra
     flutuante, por isso escondemos esses campos enquanto outro tipo estiver
     escolhido. Se a marcação do Decap mudar, nada acontece. */
  var SHADOW_FIELDS = ['Sombra da barra', 'Cor da sombra']

  function fieldByLabel(text) {
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      var label = (labels[i].textContent || '').replace(/\s+/g, ' ').trim()
      if (label.indexOf(text) !== 0) continue
      var node = labels[i].parentElement
      for (var depth = 0; depth < 4 && node && node !== document.body; depth++) {
        var controls = node.querySelectorAll('input, select, textarea')
        var labelCount = node.querySelectorAll('label').length
        if (controls.length && labelCount <= 1) return node
        node = node.parentElement
      }
    }
    return null
  }

  function syncShadowFields() {
    var layoutField = fieldByLabel('Tipo de barra de navegação')
    var select = layoutField ? layoutField.querySelector('select') : null
    if (!select) return
    var show = select.value === 'floating'
    SHADOW_FIELDS.forEach(function (text) {
      var field = fieldByLabel(text)
      if (field) field.style.display = show ? '' : 'none'
    })
  }

  function watchConditionalFields() {
    syncShadowFields()
    var timer = 0
    function schedule() {
      window.clearTimeout(timer)
      timer = window.setTimeout(syncShadowFields, 150)
    }
    document.addEventListener('change', schedule)
    if (window.MutationObserver) {
      new window.MutationObserver(schedule).observe(document.body, { childList: true, subtree: true })
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', watchConditionalFields)
  } else {
    watchConditionalFields()
  }
})()
