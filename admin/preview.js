/* =========================================================
   preview.js (do gestor) — pré-visualização das opções visuais.

   O painel de pré-visualização do Decap mostra, por omissão, a lista
   de campos. Aqui trocamos isso por uma janela com o site real
   (/pre-visualizacao/template/), aberta com as escolhas do editor no
   endereço: template, paleta, modo, cantos, largura, tipos de letra,
   cabeçalho, cartões e toda a barra de navegação.

   As escolhas seguintes não voltam a carregar a janela: são enviadas
   por postMessage (ver assets/js/preview-theme.js), por isso o
   resultado aparece de imediato. A página de pré-visualização
   aplica-as sem guardar nada.

   O Decap não tem campos condicionais: aqui escondemos os que não se
   aplicam à escolha atual (sombras fora da barra flutuante, segunda
   cor do degradê fora do degradê, cores personalizadas fora da paleta
   "Personalizar").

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

  var CUSTOM_FIELDS = [
    'Fundo principal (modo claro)',
    'Fundo secundário / superfícies (modo claro)',
    'Fundo terciário / realces (modo claro)',
    'Cor do texto (modo claro)',
    'Cor do texto secundário',
    'Cor das bordas e divisórias',
    'Cor de destaque principal',
    'Texto sobre o destaque',
    'Cor de destaque secundária',
    'Fundo principal (modo escuro)',
    'Fundo secundário (modo escuro)',
    'Cor do texto (modo escuro)'
  ]

  /* Os valores do tema que a janela sabe aplicar. O primeiro nome é o do
     endereço; o segundo, o campo em _data/theme.yml. */
  var PARAMS = [
    ['t', 'template'],
    ['palette', 'palette'],
    ['mode', 'mode'],
    ['r', 'radius'],
    ['w', 'width'],
    ['fb', 'font_body'],
    ['fh', 'font_headings'],
    ['hero', 'hero_style'],
    ['card', 'card_style'],
    ['ftr', 'footer_style'],
    ['ftbg', 'footer_bg'],
    ['ftcolor', 'footer_color'],
    ['fthl', 'footer_highlight'],
    ['nav', 'navbar_layout'],
    ['navmode', 'navbar_color_mode'],
    ['navc1', 'navbar_color'],
    ['navc2', 'navbar_color_to'],
    ['navtext', 'navbar_text'],
    ['navh', 'navbarheight'],
    ['navfix', 'fixednavbar'],
    ['srt', 'show_reading_time'],
    ['stags', 'show_tags'],
    ['sauth', 'show_author'],
    ['acc', 'accent'],
    ['cbg', 'custom_bg'],
    ['csurface', 'custom_surface'],
    ['csurface2', 'custom_surface_2'],
    ['ctext', 'custom_text'],
    ['cmuted', 'custom_muted'],
    ['cborder', 'custom_border'],
    ['cacc', 'custom_accent'],
    ['con', 'custom_accent_on'],
    ['cacc2', 'custom_accent_2'],
    ['cbgd', 'custom_bg_dark'],
    ['csurfaced', 'custom_surface_dark'],
    ['ctextd', 'custom_text_dark']
  ]

  function read(entry, key) {
    var value = entry && entry.getIn ? entry.getIn(['data', key]) : ''
    return value === undefined || value === null ? '' : String(value)
  }

  function buildParams(entry) {
    var params = new URLSearchParams()

    PARAMS.forEach(function (pair) {
      var value = read(entry, pair[1])
      if (value) params.set(pair[0], value)
    })

    var navRadius = RADIUS[read(entry, 'navbar_radius')]
    if (navRadius) params.set('navr', navRadius)

    /* O nível e a cor da sombra vão em parâmetros próprios; a página só os
       aplica à barra flutuante. */
    var shadow = read(entry, 'navbar_shadow')
    var shadowColor = read(entry, 'navbar_shadow_color')
    if (shadow === 'none') {
      params.set('navs', 'none')
    } else if (shadow === 'soft' || shadow === 'medium' || shadow === 'strong') {
      params.set('navs', shadow)
      if (shadowColor) params.set('navsc', shadowColor)
    } else if (shadowColor) {
      params.set('navs', 'default')
      params.set('navsc', shadowColor)
    }

    return params
  }

  var h = window.h
  var createClass = window.createClass
  var origin = window.location.origin

  if (typeof h === 'function' && typeof createClass === 'function') {
    function frame(title, search, refCallback) {
      return h('iframe', {
        ref: refCallback,
        title: title,
        src: PREVIEW + '?' + search,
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

    /* Definições → Tema e aspeto: a janela abre já com as escolhas e, a cada
       mudança, recebe-as sem recarregar. */
    var ThemePreview = createClass({
      getInitialState: function () {
        return {
          src: buildParams(this.props.entry).toString(),
          template: read(this.props.entry, 'template')
        }
      },

      componentDidMount: function () {
        this.push(true)
      },

      componentDidUpdate: function () {
        var newTemplate = read(this.props.entry, 'template')
        if (newTemplate !== this.state.template) {
          /* Mudança de template: recarrega a janela com o novo layout. */
          this.setState({ src: buildParams(this.props.entry).toString(), template: newTemplate })
          return
        }
        /* Outras escolhas: aplicam-se por postMessage, sem recarregar. */
        this.push(false)
      },

      push: function (force) {
        var search = buildParams(this.props.entry).toString()
        if (!force && search === this.sent) return
        this.sent = search
        var frame = this.frame
        if (!frame || !frame.contentWindow) return
        try {
          frame.contentWindow.postMessage({ type: 'preview-theme', search: search }, origin)
        } catch (error) {
          /* sem janela acessível: fica o endereço com que a página abriu */
        }
      },

      render: function () {
        var self = this
        return frame('Pré-visualização do tema', this.state.src, function (el) {
          self.frame = el
        })
      }
    })

    try {
      // Coleção "Tema e aspeto" (name: theme). "Geral" fica na coleção settings com a pré-visualização normal do Decap.
      CMS.registerPreviewTemplate('theme', ThemePreview)
      CMS.registerPreviewStyle('/styles/theme.css')
    } catch (error) {
      console.error('preview.js: register failed', error)
    }
  }

  /* -------------------------------------------------- campos condicionais */

  function fieldByLabel(text) {
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      /* O Decap junta um asterisco aos campos obrigatórios; comparamos o texto
         exato para "Cor da barra" não apanhar "Cor da barra de navegação". */
      var label = (labels[i].textContent || '').replace(/\s+/g, ' ').trim().replace(/\s*\*+$/, '')
      if (label !== text) continue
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

  function fieldValue(text) {
    var field = fieldByLabel(text)
    if (!field) return ''
    var select = field.querySelector('select')
    if (select) return select.value
    var single = field.querySelector('[class*="singleValue"], [class*="SingleValue"]')
    if (single) return (single.textContent || '').replace(/\s+/g, ' ').trim()
    return ''
  }

  function toggle(text, show) {
    var field = fieldByLabel(text)
    if (field) field.style.display = show ? '' : 'none'
  }

  function syncConditionalFields() {
    var palette = fieldValue('Paleta de cores').toLowerCase()
    var custom = palette.indexOf('personalizar') !== -1

    CUSTOM_FIELDS.forEach(function (text) { toggle(text, custom) })
    toggle('Cor de destaque personalizada', !custom)

    toggle('Cor da barra', true)
    toggle('Segunda cor do degradê', true)
    toggle('Sombra da barra', true)
    toggle('Cor da sombra', true)
    toggle('Arredondamento da barra', true)
  }

  function watchConditionalFields() {
    syncConditionalFields()
    var timer = 0
    function schedule() {
      window.clearTimeout(timer)
      timer = window.setTimeout(syncConditionalFields, 150)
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
