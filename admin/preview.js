/* =========================================================
   preview.js (do gestor) — pré-visualização das opções visuais.

   O painel de pré-visualização do Decap mostra, por omissão, a lista
   de campos. Aqui trocamos isso por uma janela com o site real
   (/pre-visualizacao/template/), aberta com as escolhas do editor no
   endereço: tipo e cor da barra, cor do texto, arredondamento e
   sombra. A página de pré-visualização aplica-as sem guardar nada
   (ver assets/js/preview-theme.js).

   Se o Decap mudar e os componentes globais (h, createClass) não
   existirem, o ficheiro não faz nada: o editor continua a funcionar.
   ========================================================= */
(function () {
  'use strict'

  if (!window.CMS || typeof window.h !== 'function' || typeof window.createClass !== 'function') return

  var CMS = window.CMS
  var h = window.h
  var createClass = window.createClass
  var PREVIEW = '/pre-visualizacao/template/'

  var RADIUS = {
    default: '',
    sharp: '0px',
    small: '10px',
    medium: '18px',
    large: '26px',
    pill: '999px'
  }

  var SHADOW = {
    default: '',
    none: 'none',
    soft: '0 6px 18px rgba(0, 0, 0, .12)',
    medium: '0 10px 30px rgba(0, 0, 0, .2)',
    strong: '0 18px 46px rgba(0, 0, 0, .32)'
  }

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

  /* Definições → Geral: tudo o que muda a barra de menus. */
  var GeneralPreview = createClass({
    render: function () {
      var entry = this.props.entry
      var params = new URLSearchParams()
      var layout = read(entry, 'navbar_layout')
      var mode = read(entry, 'navbar_color_mode')
      var from = read(entry, 'navbar_color')
      var to = read(entry, 'navbar_color_to')
      var navText = read(entry, 'navbar_text')
      var radius = RADIUS[read(entry, 'navbar_radius')]
      var shadow = SHADOW[read(entry, 'navbar_shadow')]

      if (layout) params.set('nav', layout)
      if (mode) params.set('navmode', mode)
      if (from) params.set('navc1', from)
      if (to) params.set('navc2', to)
      if (navText) params.set('navtext', navText)
      if (radius) params.set('navr', radius)
      if (shadow) params.set('navs', shadow)

      return frame('Pré-visualização do site', params)
    }
  })

  /* Definições → Tema e aspeto: template, paleta e modo. */
  var ThemePreview = createClass({
    render: function () {
      var entry = this.props.entry
      var params = new URLSearchParams()
      var template = read(entry, 'template')
      var palette = read(entry, 'palette')
      var mode = read(entry, 'mode')

      if (template) params.set('t', template)
      if (palette) params.set('palette', palette)
      if (mode) params.set('mode', mode)

      return frame('Pré-visualização do tema', params)
    }
  })

  try {
    CMS.registerPreviewTemplate('general', GeneralPreview)
    CMS.registerPreviewTemplate('theme', ThemePreview)
  } catch (error) {
    /* sem pré-visualização personalizada; o editor não é afetado */
  }
})()
