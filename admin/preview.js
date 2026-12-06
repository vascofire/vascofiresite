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
    ['ctextd', 'custom_text_dark'],
    ['ss', 'show_share'],
    ['srel', 'show_related'],
    ['sprog', 'show_progress'],
    ['zoom', 'image_zoom']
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
    function previewLabel(kind, value) {
      var catalog = window.ThemeStudioData
      if (!catalog) return value
      var list = kind === 'template' ? catalog.templates : catalog.palettes
      for (var i = 0; i < list.length; i++) {
        if (list[i].value === value) return list[i].label
      }
      return value
    }

    var ICONS = {
      desktop: 'M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm-2 15h22',
      tablet: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm5 17h.01',
      mobile: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm4 17h.01',
      home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1v-9z',
      article: 'M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm3 8h6m-6 4h6m-6 4h4'
    }

    function svgIcon(name) {
      return h(
        'svg',
        {
          className: 'tstudio-preview__icon',
          viewBox: '0 0 24 24',
          width: '15',
          height: '15',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '1.8',
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          'aria-hidden': 'true',
          focusable: 'false'
        },
        h('path', { d: ICONS[name] || '' })
      )
    }

    function frame(title, iframeSrc, linkSearch, refCallback, loadCallback, device, onDevice, view, onView, origin, template, palette) {
      var widths = { desktop: '100%', tablet: '768px', mobile: '390px' }
      function toolButton(label, key, icon, active, onClick) {
        return h(
          'button',
          {
            type: 'button',
            className: 'tstudio-preview__tool' + (active ? ' is-active' : ''),
            title: label,
            'aria-label': label,
            'aria-pressed': active ? 'true' : 'false',
            onClick: onClick
          },
          svgIcon(icon)
        )
      }
      return h(
        'div',
        { className: 'tstudio-preview' },
        h(
          'div',
          { className: 'tstudio-preview__bar' },
          h(
            'div',
            { className: 'tstudio-preview__chips' },
            h('span', { className: 'tstudio-preview__chip' }, 'Template: ' + previewLabel('template', template)),
            h('span', { className: 'tstudio-preview__chip' }, 'Paleta: ' + previewLabel('palette', palette))
          ),
          h(
            'div',
            { className: 'tstudio-preview__tools' },
            h(
              'div',
              { className: 'tstudio-preview__group', role: 'group', 'aria-label': 'Página' },
              toolButton('Home', 'home', 'home', view === 'home', function () { onView('home') }),
              toolButton('Artigo', 'article', 'article', view === 'article', function () { onView('article') })
            ),
            h(
              'div',
              { className: 'tstudio-preview__group', role: 'group', 'aria-label': 'Dispositivo' },
              toolButton('Desktop', 'desktop', 'desktop', device === 'desktop', function () { onDevice('desktop') }),
              toolButton('Tablet', 'tablet', 'tablet', device === 'tablet', function () { onDevice('tablet') }),
              toolButton('Telemóvel', 'mobile', 'mobile', device === 'mobile', function () { onDevice('mobile') })
            ),
            h(
              'a',
              {
                className: 'tstudio-preview__open',
                href: origin + PREVIEW + '?' + linkSearch,
                target: '_blank',
                rel: 'noopener'
              },
              'Abrir em nova janela'
            )
          )
        ),
        h(
          'div',
          { className: 'tstudio-preview__stage' },
          h('iframe', {
            ref: refCallback,
            onLoad: loadCallback,
            title: title,
            src: PREVIEW + '?' + iframeSrc,
            style: {
              width: widths[device] || '100%',
              maxWidth: '100%',
              height: '100%',
              minHeight: '560px',
              border: '0',
              display: 'block',
              background: '#fff'
            }
          })
        )
      )
    }

    /* Definições → Tema e aspeto: a janela abre já com as escolhas e, a cada
       mudança, recebe-as sem recarregar. */
    var ThemePreview = createClass({
      getInitialState: function () {
        var base = buildParams(this.props.entry).toString()
        return {
          src: base,
          iframeSrc: base + '&view=home',
          template: read(this.props.entry, 'template'),
          device: 'desktop',
          view: 'home'
        }
      },

      setDevice: function (device) {
        this.setState({ device: device })
      },

      setView: function (view) {
        var self = this
        this.setState({ view: view }, function () {
          self.push(true)
        })
      },

      componentDidMount: function () {
        this.push(true)
      },

      componentDidUpdate: function () {
        var newTemplate = read(this.props.entry, 'template')
        if (newTemplate !== this.state.template) {
          /* Mudança de template: recarrega a janela com o novo layout. */
          var base = buildParams(this.props.entry).toString()
          var view = this.state.view || 'home'
          this.sent = ''
          this.setState({ src: base, iframeSrc: base + '&view=' + view, template: newTemplate })
          return
        }
        /* Outras escolhas (incluindo a vista): aplicam-se sem recarregar. */
        this.push(false)
      },

      push: function (force) {
        var search = buildParams(this.props.entry).toString() + '&view=' + (this.state.view || 'home')
        if (!force && search === this.sent) return
        var frame = this.frame
        if (!frame || !frame.contentWindow) return
        try {
          frame.contentWindow.postMessage({ type: 'preview-theme', search: search }, origin)
          this.sent = search
        } catch (error) {
          /* sem janela acessível: fica o endereço com que a página abriu */
        }
      },

      onFrameLoad: function () {
        /* O iframe pode carregar depois do primeiro push; reenviar garante
           que a vista escolhida (Home/Artigo) fica aplicada. */
        this.push(true)
      },

      render: function () {
        var self = this
        var template = read(this.props.entry, 'template')
        var palette = read(this.props.entry, 'palette')
        var view = this.state.view || 'home'
        var linkSearch = this.state.src + '&view=' + view
        return frame(
          'Pré-visualização do tema',
          this.state.iframeSrc || (this.state.src + '&view=' + view),
          linkSearch,
          function (el) {
            self.frame = el
          },
          function () {
            self.onFrameLoad()
          },
          this.state.device,
          function (device) { self.setDevice(device) },
          this.state.view || 'home',
          function (view) { self.setView(view) },
          origin,
          template,
          palette
        )
      }
    })

    try {
      // Coleção "Tema e aspeto" (name: theme). "Geral" fica na coleção settings com a pré-visualização normal do Decap.
      CMS.registerPreviewTemplate('theme', ThemePreview)
      CMS.registerPreviewStyle('/styles/theme.css')
      CMS.registerPreviewStyle('/admin/theme-studio.css')
    } catch (error) {
      console.error('preview.js: register failed', error)
    }
  }

  /* -------------------------------------------------- campos condicionais */

  function cleanLabel(label) {
    var clone = label.cloneNode(true)
    var actions = clone.querySelector('.tstudio-field-actions')
    if (actions) actions.remove()
    /* O Decap junta "(optional)" e asteriscos ao texto do label; o Estúdio
       acrescenta os botões i/↺. Comparamos só o texto humano do campo. */
    return (clone.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\s*\*+$/, '')
      .replace(/\s*\(optional\)\s*$/i, '')
  }

  function fieldByLabel(text) {
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      if (cleanLabel(labels[i]) !== text) continue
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

    var navMode = fieldValue('Cor da barra de navegação').toLowerCase()
    var solid = navMode.indexOf('cor única') !== -1 || navMode.indexOf('degradê') !== -1
    var gradient = navMode.indexOf('degradê') !== -1
    toggle('Cor da barra', solid)
    toggle('Segunda cor do degradê', gradient)
    toggle('Cor do texto na barra', true)
    toggle('Arredondamento da barra', true)

    var shadow = fieldValue('Sombra da barra').toLowerCase()
    toggle('Cor da sombra', shadow.indexOf('sem sombra') === -1)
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
