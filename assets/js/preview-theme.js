/* =========================================================
   preview-theme.js — parte comum das páginas de pré-visualização.
   Lê o catálogo de paletas e o das fontes que o Liquid entrega em
   #preview-palettes e #preview-fonts, resolve a paleta, o modo e as
   restantes escolhas do tema, e aplica-as ao <html>.

   É carregado no <head> sem `defer`, por isso aplica já a paleta e
   o modo do endereço antes da primeira pintura. Depois o
   admin/preview.js envia as escolhas do editor por postMessage e
   cada uma aplica-se de imediato, sem recarregar a janela.

   Tudo o que aqui se muda é só uma simulação: nada fica guardado.
   ========================================================= */
(function () {
  'use strict'

  var TOKENS = {
    bg: '--bg',
    surface: '--surface',
    surface_2: '--surface-2',
    text: '--text',
    muted: '--muted',
    border: '--border',
    code_bg: '--code-bg',
    accent: '--accent',
    accent_strong: '--accent-strong',
    accent_on: '--accent-on',
    accent_2: '--accent-2',
    accent_2_strong: '--accent-2-strong',
    accent_2_on: '--accent-2-on'
  }

  /* Variáveis que a pré-visualização troca. O valor do site guarda-se antes
     da primeira troca e repõe-se no início de cada aplicação: assim voltar
     ao "Padrão" no editor devolve o aspeto que o site tem. */
  var MANAGED = [
    '--radius',
    '--radius-lg',
    '--wrap',
    '--hero-h',
    '--font-body',
    '--font-head',
    '--nav-h',
    '--nav-bg',
    '--nav-surface',
    '--nav-text',
    '--nav-muted',
    '--nav-hover-bg',
    '--nav-accent',
    '--nav-radius',
    '--nav-shadow',
    '--footer-bg',
    '--footer-text'
  ]

  var NAV_LAYOUTS = ['bar', 'floating', 'minimal', 'pill']
  var CARD_STYLES = ['soft', 'flat', 'bordered']
  var FOOTER_STYLES = ['simple', 'centered', 'minimal', 'statement']
  var FOOTER_HIGHLIGHT = {
    brand: '.footer__title',
    tagline: '.footer__tagline',
    copyright: '.footer__text'
  }

  var RADIUS = {
    sharp: ['2px', '4px'],
    soft: ['12px', '20px'],
    round: ['18px', '28px']
  }

  var WIDTHS = {
    narrow: '760px',
    normal: '1080px',
    wide: '1280px'
  }

  /* Paleta "Personalizar" no modo escuro: escala neutra de preto e cinza,
     com os destaques do modo claro (ver theme-tokens.html). */
  var DARK = {
    bg: '#0b0d10',
    surface: '#12151a',
    surface_2: '#1a1e25',
    text: '#e8ecf2',
    muted: '#98a1ad',
    border: '#242931',
    code_bg: '#0f1216'
  }

  var catalog = null
  var fonts = null
  var site = null
  var base = null

  function byId(id) {
    return document.getElementById(id)
  }

  function readJson(id) {
    var el = byId(id)
    if (!el) return null
    try {
      return { data: JSON.parse(el.textContent), el: el }
    } catch (error) {
      return null
    }
  }

  function load() {
    if (catalog) return catalog
    var found = readJson('preview-palettes')
    if (!found) return null
    catalog = {
      palettes: found.data,
      palette: found.el.getAttribute('data-palette') || '',
      mode: found.el.getAttribute('data-mode') || 'auto'
    }
    return catalog
  }

  function loadFonts() {
    if (fonts) return fonts
    var found = readJson('preview-fonts')
    if (!found) return null
    fonts = {
      fonts: found.data,
      body: found.el.getAttribute('data-body') || 'inter',
      headings: found.el.getAttribute('data-headings') || 'fraunces'
    }
    return fonts
  }

  function param(name, search) {
    try {
      return new URLSearchParams(search === undefined ? window.location.search : search).get(name)
    } catch (error) {
      return null
    }
  }

  /* A chave do template vem no endereço (?t=aurora) e é só isso que a
     janela isolada precisa de saber em <head>, antes de existir a lista de
     opções do seletor. */
  function templateKey(fallback) {
    var key = (param('t') || '').toLowerCase()
    return /^[a-z0-9-]+$/.test(key) ? key : fallback
  }

  function resolveMode(mode) {
    if (mode === 'auto') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return mode === 'dark' ? 'dark' : 'light'
  }

  function resolve(palettes, key, mode) {
    if (!palettes) return null
    if (!palettes[key]) key = Object.keys(palettes)[0]
    var resolvedMode = resolveMode(mode)
    var pal = palettes[key]
    var colors = pal && pal[resolvedMode]
    if (!colors) return null
    return { key: key, mode: resolvedMode, colors: colors }
  }

  function apply(colors, mode) {
    if (!colors) return
    var html = document.documentElement
    Object.keys(TOKENS).forEach(function (token) {
      if (colors[token]) html.style.setProperty(TOKENS[token], colors[token])
    })
    html.style.colorScheme = mode
  }

  /* Mistura duas cores: `weight`% da primeira e o resto da segunda. É o que
     dá as superfícies, o texto suave e as bordas da paleta personalizada. */
  function mix(color, background, weight) {
    return 'color-mix(in srgb, ' + color + ' ' + weight + '%, ' + background + ')'
  }

  /* ---------------------------------------------------------- paletas */

  function applyPalette(params) {
    var data = load()
    if (data) {
      var choice = resolve(
        data.palettes,
        params.get('palette') || data.palette,
        params.get('mode') || data.mode
      )
      if (choice) apply(choice.colors, choice.mode)
    }

    /* A cor de destaque escolhida no editor substitui a da paleta. */
    var accent = params.get('acc')
    if (accent) {
      document.documentElement.style.setProperty('--accent', accent)
      document.documentElement.style.setProperty('--accent-strong', accent)
    }

    if (params.get('palette') === 'personalizar') applyCustom(params, data)
  }

  /* Paleta "Personalizar": no modo claro, o fundo, o texto e o destaque vêm
     do editor e as superfícies, o texto suave e as bordas derivam-se deles.
     No modo escuro fica a escala neutra de preto e cinza com os mesmos
     destaques. Sem cor escolhida fica a paleta de reserva. */
  function applyCustom(params, data) {
    var pal = data && data.palettes ? data.palettes.personalizar : null
    var mode = resolveMode(params.get('mode') || (data && data.mode) || 'auto')
    var fallback = pal && (pal[mode] || pal.light)
    var accent = params.get('cacc') || (fallback && fallback.accent)
    var on = params.get('con') || (fallback && fallback.accent_on)
    if (!accent) return

    if (mode === 'dark') {
      apply(
        {
          bg: DARK.bg,
          surface: DARK.surface,
          surface_2: DARK.surface_2,
          text: DARK.text,
          muted: DARK.muted,
          border: DARK.border,
          code_bg: DARK.code_bg,
          accent: accent,
          accent_strong: accent,
          accent_on: on,
          accent_2: (fallback && fallback.accent_2) || accent,
          accent_2_strong: (fallback && (fallback.accent_2_strong || fallback.accent_2)) || accent,
          accent_2_on: (fallback && fallback.accent_2_on) || on
        },
        mode
      )
      return
    }

    var background = params.get('cbg') || (fallback && fallback.bg) || '#ffffff'
    var text = params.get('ctext') || (fallback && fallback.text) || '#14161c'
    var surface = params.get('csurface') || mix(background, text, 94)

    apply(
      {
        bg: background,
        surface: surface,
        surface_2: mix(surface, text, 88),
        text: text,
        muted: mix(text, background, 62),
        border: mix(text, background, 15),
        code_bg: surface,
        accent: accent,
        accent_strong: accent,
        accent_on: on,
        accent_2: (fallback && fallback.accent_2) || accent,
        accent_2_strong: (fallback && (fallback.accent_2_strong || fallback.accent_2)) || accent,
        accent_2_on: (fallback && fallback.accent_2_on) || on
      },
      mode
    )
  }

  /* ---------------------------------------------------------- formas */

  function applyShape(params) {
    var html = document.documentElement
    var radius = RADIUS[params.get('r')]
    if (radius) {
      html.style.setProperty('--radius', radius[0])
      html.style.setProperty('--radius-lg', radius[1])
    }
    var width = WIDTHS[params.get('w')]
    if (width) html.style.setProperty('--wrap', width)
  }

  function applyCardStyle(key) {
    if (CARD_STYLES.indexOf(key) === -1) return
    var cards = document.querySelectorAll('[class*="card-style-"]')
    Array.prototype.forEach.call(cards, function (card) {
      CARD_STYLES.forEach(function (name) { card.classList.remove('card-style-' + name) })
      card.classList.add('card-style-' + key)
    })
  }

  /* ---------------------------------------------------------- letras */

  function fontByKey(list, key) {
    return list && list[key] ? list[key] : null
  }

  function ensureFont(font) {
    if (!font || !font.family) return
    var id = 'preview-font-' + font.family.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
    if (byId(id)) return
    var link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=' + font.family + '&display=swap'
    document.head.appendChild(link)
  }

  function applyFonts(params) {
    var data = loadFonts()
    if (!data) return
    var body = fontByKey(data.fonts, params.get('fb') || data.body)
    var head = fontByKey(data.fonts, params.get('fh') || data.headings)
    if (body) {
      ensureFont(body)
      document.documentElement.style.setProperty('--font-body', body.stack)
    }
    if (head) {
      ensureFont(head)
      document.documentElement.style.setProperty('--font-head', head.stack)
    }
  }

  /* --------------------------------------------------------- guardar */

  function snapshot() {
    if (base) return base
    base = {}
    var styles = window.getComputedStyle(document.documentElement)
    MANAGED.forEach(function (name) {
      base[name] = (styles.getPropertyValue(name) || '').trim()
    })

    site = { nav: '', footer: '', footerHighlight: null, hero: null }
    var nav = document.querySelector('.nav')
    if (nav) site.nav = nav.className

    var footer = document.querySelector('.footer')
    if (footer) {
      site.footer = footer.className
      site.footerHighlight = footer.querySelector('.is-highlight')
    }

    var section = document.querySelector('.hero')
    if (section) {
      var inner = section.querySelector('.hero__inner')
      site.hero = {
        element: section,
        classes: section.className,
        display: section.style.display,
        inner: inner,
        color: inner ? inner.style.color : '',
        image: section.querySelector('.hero__img'),
        scrim: section.querySelector('.hero__scrim')
      }
      if (site.hero.image) site.hero.imageDisplay = site.hero.image.style.display
      if (site.hero.scrim) site.hero.scrimDisplay = site.hero.scrim.style.display
    }
    return base
  }

  function reset() {
    var html = document.documentElement
    var saved = snapshot()
    MANAGED.forEach(function (name) {
      if (saved[name]) html.style.setProperty(name, saved[name])
      else html.style.removeProperty(name)
    })
  }

  /* ------------------------------------------------------------ rodapé */

  function applyFooter(params) {
    snapshot()
    var footer = document.querySelector('.footer')
    if (!footer) return

    if (site && site.footer) footer.className = site.footer
    FOOTER_STYLES.forEach(function (name) { footer.classList.remove('footer--' + name) })
    var style = params.get('ftr')
    footer.classList.add('footer--' + (FOOTER_STYLES.indexOf(style) !== -1 ? style : 'simple'))

    var html = document.documentElement
    var background = params.get('ftbg')
    var text = params.get('ftcolor')
    if (background) html.style.setProperty('--footer-bg', background)
    if (text) html.style.setProperty('--footer-text', text)

    /* Só um texto do rodapé leva o destaque; sem escolha fica o do site. */
    var highlighted = footer.querySelectorAll('.is-highlight')
    Array.prototype.forEach.call(highlighted, function (el) { el.classList.remove('is-highlight') })
    var target = FOOTER_HIGHLIGHT[params.get('fthl')]
    var chosen = target ? footer.querySelector(target) : null
    if (chosen) chosen.classList.add('is-highlight')
    else if (site && site.footerHighlight) site.footerHighlight.classList.add('is-highlight')
  }

  /* ------------------------------------------------------------ barra */

  function applyNav(params) {
    snapshot()

    var nav = document.querySelector('.nav')
    if (nav) {
      if (site && site.nav) nav.className = site.nav
      NAV_LAYOUTS.forEach(function (name) { nav.classList.remove('nav--' + name) })
      var layout = params.get('nav')
      if (NAV_LAYOUTS.indexOf(layout) !== -1) nav.classList.add('nav--' + layout)
    }

    var html = document.documentElement
    var height = params.get('navh')
    if (height && /^\d+(\.\d+)?px$/.test(height)) html.style.setProperty('--nav-h', height)

    var mode = params.get('navmode')
    var from = params.get('navc1')
    var to = params.get('navc2')
    var navText = params.get('navtext')
    var radius = params.get('navr')
    var shadow = params.get('navs')
    var shadowColor = params.get('navsc')

    /* A cor vale para todos os tipos de barra: --nav-bg é o fundo da base e
       --nav-surface o dos templates que fixam um fundo liso. */
    if (mode === 'solid' && from) {
      html.style.setProperty('--nav-bg', from)
      html.style.setProperty('--nav-surface', from)
    } else if (mode === 'gradient' && (from || to)) {
      var gradient = 'linear-gradient(90deg, ' + (from || to) + ', ' + (to || from) + ')'
      html.style.setProperty('--nav-bg', gradient)
      html.style.setProperty('--nav-surface', gradient)
    } else if (mode === 'palette') {
      html.style.setProperty('--nav-bg', 'color-mix(in srgb, var(--bg) 88%, transparent)')
      html.style.setProperty('--nav-surface', 'var(--bg)')
    }

    if (navText) {
      html.style.setProperty('--nav-text', navText)
      html.style.setProperty('--nav-muted', 'color-mix(in srgb, ' + navText + ' 76%, transparent)')
      html.style.setProperty('--nav-hover-bg', 'color-mix(in srgb, ' + navText + ' 14%, transparent)')
      html.style.setProperty('--nav-accent', navText)
    }

    if (radius) html.style.setProperty('--nav-radius', radius)

    /* A sombra é só da barra flutuante e pode ter a cor escolhida. */
    if (shadow) {
      var tint = shadowColor || '#000000'
      var shadows = {
        none: 'none',
        'default': '0 10px 30px color-mix(in srgb, ' + tint + ' 18%, transparent)',
        soft: '0 6px 18px color-mix(in srgb, ' + tint + ' 12%, transparent)',
        medium: '0 10px 30px color-mix(in srgb, ' + tint + ' 20%, transparent)',
        strong: '0 18px 46px color-mix(in srgb, ' + tint + ' 32%, transparent)'
      }
      if (shadows[shadow]) html.style.setProperty('--nav-shadow', shadows[shadow])
    }
  }

  /* -------------------------------------------------------- cabeçalho */

  function applyHero(key) {
    snapshot()
    if (!site || !site.hero) return
    var hero = site.hero
    var section = hero.element
    section.style.display = hero.display
    section.className = hero.classes
    if (hero.inner) hero.inner.style.color = hero.color
    if (hero.image) hero.image.style.display = hero.imageDisplay || ''
    if (hero.scrim) hero.scrim.style.display = hero.scrimDisplay || ''

    if (key === 'none') {
      section.style.display = 'none'
      return
    }
    if (key !== 'image' && key !== 'plain') return

    section.classList.remove(key === 'image' ? 'hero--plain' : 'hero--image')
    section.classList.add(key === 'image' ? 'hero--image' : 'hero--plain')
    var hide = key === 'plain'
    if (hero.image) hero.image.style.display = hide ? 'none' : ''
    if (hero.scrim) hero.scrim.style.display = hide ? 'none' : ''
    if (hero.inner && key === 'plain') hero.inner.style.color = ''
    if (hero.inner && key === 'image' && !hero.inner.style.color) hero.inner.style.color = '#ffffff'
  }

  /* ------------------------------------------------------- conjunto */

  function applyOverrides(search) {
    var params = new URLSearchParams(search === undefined ? window.location.search : search)
    reset()
    applyPalette(params)
    applyFonts(params)
    applyShape(params)
    applyCardStyle(params.get('card'))
    applyFooter(params)
    applyNav(params)
    applyHero(params.get('hero'))
  }

  window.PreviewTheme = {
    load: load,
    resolve: resolve,
    resolveMode: resolveMode,
    apply: apply,
    templateKey: templateKey,
    applyOverrides: applyOverrides,
    applyNavOverrides: function () { applyOverrides(window.location.search) }
  }

  /* Primeira pintura: a paleta e o modo do endereço, ou os do site. */
  var data = load()
  if (data) {
    var choice = resolve(data.palettes, param('palette') || data.palette, param('mode') || data.mode)
    if (choice) apply(choice.colors, choice.mode)
  }

  /* O editor envia as escolhas dos dropdowns por postMessage; aplicam-se
     aqui sem recarregar a janela. */
  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return
    var message = event.data
    if (!message || message.type !== 'preview-theme' || typeof message.search !== 'string') return
    applyOverrides(message.search)
  })

  /* Os links das amostras não navegam: as outras páginas do site não têm a
     paleta nem o modo que aqui se está a experimentar. Basta marcar o
     contentor com data-preview-static; o que deve mesmo abrir (os controlos)
     leva data-preview-live. */
  function blockSampleNavigation(event) {
    var link = event.target && event.target.closest ? event.target.closest('a[href]') : null
    if (!link || link.hasAttribute('data-preview-live')) return
    if (!link.closest('[data-preview-static]')) return
    event.preventDefault()
  }

  document.addEventListener('click', blockSampleNavigation)
  document.addEventListener('auxclick', blockSampleNavigation)

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { applyOverrides() })
  } else {
    applyOverrides()
  }
})()
