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
    var resolved = Object.assign({}, colors)
    if (!resolved.accent_2) resolved.accent_2 = resolved.accent
    if (!resolved.accent_2_strong) resolved.accent_2_strong = resolved.accent_strong || resolved.accent
    if (!resolved.accent_2_on) resolved.accent_2_on = resolved.accent_on
    Object.keys(TOKENS).forEach(function (token) {
      if (resolved[token]) html.style.setProperty(TOKENS[token], resolved[token])
    })
    html.style.colorScheme = mode
    html.setAttribute('data-mode', mode)
  }

  /* Mistura duas cores: `weight`% da primeira e o resto da segunda. É o que
     dá as superfícies, o texto suave e as bordas da paleta personalizada. */
  function mix(color, background, weight) {
    return 'color-mix(in srgb, ' + color + ' ' + weight + '%, ' + background + ')'
  }

  /* ---------------------------------------------------------- paletas */

  function applyPalette(params) {
    var data = load()
    var activePalette = params.get('palette') || (data && data.palette)
    var choice = null
    if (data) {
      choice = resolve(
        data.palettes,
        activePalette,
        params.get('mode') || data.mode
      )
      if (choice) apply(choice.colors, choice.mode)
    }

    /* A cor de destaque escolhida no editor substitui a da paleta. */
    var accent = params.get('acc')
    if (accent) {
      var html = document.documentElement
      var textTone = (choice && choice.colors && choice.colors.text) || '#14161c'
      var strong = mix(accent, textTone, 84)
      html.style.setProperty('--accent', accent)
      html.style.setProperty('--accent-strong', strong)
      if (!choice || !choice.colors || !choice.colors.accent_2) {
        html.style.setProperty('--accent-2', accent)
        html.style.setProperty('--accent-2-strong', strong)
      }
    }

    if (activePalette === 'personalizar') applyCustom(params, data)
  }

  /* Paleta "Personalizar": aplica todas as cores definidas (fundo principal,
     fundo secundário, terciário, texto, suave, bordas, destaques e modo escuro
     opcional) e deriva as restantes por contraste. */
  function applyCustom(params, data) {
    var pal = data && data.palettes ? data.palettes.personalizar : null
    var mode = resolveMode(params.get('mode') || (data && data.mode) || 'auto')
    var fallback = pal && (pal[mode] || pal.light)
    var accent = params.get('cacc') || (fallback && fallback.accent) || '#334155'
    var on = params.get('con') || (fallback && fallback.accent_on) || '#ffffff'
    var accent2 = params.get('cacc2') || accent

    if (mode === 'dark') {
      var bgDark = params.get('cbgd') || DARK.bg
      var textDark = params.get('ctextd') || DARK.text
      var surfaceDark = params.get('csurfaced') || mix(bgDark, textDark, 92)
      var accentDarkStrong = mix(accent, textDark, 84)
      var accent2DarkStrong = mix(accent2, textDark, 84)
      apply(
        {
          bg: bgDark,
          surface: surfaceDark,
          surface_2: mix(surfaceDark, textDark, 88),
          text: textDark,
          muted: mix(textDark, bgDark, 64),
          border: mix(textDark, bgDark, 16),
          code_bg: surfaceDark,
          accent: accent,
          accent_strong: accentDarkStrong,
          accent_on: on,
          accent_2: accent2,
          accent_2_strong: accent2DarkStrong,
          accent_2_on: on
        },
        mode
      )
      return
    }

    var background = params.get('cbg') || (fallback && fallback.bg) || '#ffffff'
    var text = params.get('ctext') || (fallback && fallback.text) || '#14161c'
    var surface = params.get('csurface') || mix(background, text, 93)
    var surface2 = params.get('csurface2') || mix(surface, text, 88)
    var muted = params.get('cmuted') || mix(text, background, 62)
    var border = params.get('cborder') || mix(text, background, 16)
    var accentStrong = mix(accent, text, 84)
    var accent2Strong = mix(accent2, text, 84)

    apply(
      {
        bg: background,
        surface: surface,
        surface_2: surface2,
        text: text,
        muted: muted,
        border: border,
        code_bg: surface,
        accent: accent,
        accent_strong: accentStrong,
        accent_on: on,
        accent_2: accent2,
        accent_2_strong: accent2Strong,
        accent_2_on: on
      },
      mode
    )
  }

  /* ---------------------------------------------------------- formas */

  function applyShape(params) {
    var html = document.documentElement
    var radiusKey = params.get('r')
    var radius = RADIUS[radiusKey]
    if (radius) {
      html.style.setProperty('--radius', radius[0])
      html.style.setProperty('--radius-lg', radius[1])
    } else if (radiusKey) {
      html.style.setProperty('--radius', radiusKey)
      html.style.setProperty('--radius-lg', radiusKey)
    }
    var widthKey = params.get('w')
    var width = WIDTHS[widthKey]
    if (width) {
      html.style.setProperty('--wrap', width)
    } else if (widthKey) {
      html.style.setProperty('--wrap', widthKey)
    }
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

    site = {
      nav: '',
      navColorMode: 'palette',
      footer: '',
      footerHighlight: null,
      hero: null,
      fixedNav: false,
      readingTime: true,
      tags: true,
      author: true
    }
    var nav = document.querySelector('.nav')
    if (nav) {
      site.nav = nav.className
      site.navColorMode = nav.getAttribute('data-nav-color') || 'palette'
      site.fixedNav = nav.classList.contains('nav--fixed')
    }
    var firstRt = document.querySelector('[data-reading-time]')
    if (firstRt) site.readingTime = !firstRt.hasAttribute('hidden')
    var firstTag = document.querySelector('[data-tag-item]')
    if (firstTag) site.tags = !firstTag.hasAttribute('hidden')
    var firstAuthor = document.querySelector('[data-author-info]')
    if (firstAuthor) site.author = !firstAuthor.hasAttribute('hidden')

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
        hasMedia: section.classList.contains('hero--has-media'),
        inner: inner,
        color: inner ? inner.style.color : '',
        defaultColor: (inner && inner.style.color) || '#ffffff'
      }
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
    var mode = params.get('navmode')
    if (nav) {
      if (site && site.nav) nav.className = site.nav
      NAV_LAYOUTS.forEach(function (name) { nav.classList.remove('nav--' + name) })
      var layout = params.get('nav')
      if (NAV_LAYOUTS.indexOf(layout) !== -1) nav.classList.add('nav--' + layout)
      nav.setAttribute('data-nav-color', mode || (site && site.navColorMode) || 'palette')
    }

    var html = document.documentElement
    var height = params.get('navh')
    if (height && /^\d+(\.\d+)?px$/.test(height)) html.style.setProperty('--nav-h', height)

    var from = params.get('navc1')
    var to = params.get('navc2')
    var navText = params.get('navtext')
    var radius = params.get('navr')
    var shadow = params.get('navs')
    var shadowColor = params.get('navsc')

    /* As cores, o arredondamento e a sombra valem para todos os tipos de barra. */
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

  var HERO_MODES = ['hero--tpl', 'hero--image', 'hero--split', 'hero--centered', 'hero--minimal', 'hero--plain', 'hero--none']

  function applyHero(key) {
    snapshot()
    if (!site || !site.hero) return
    var hero = site.hero
    var section = hero.element

    if (!key || key === 'template' || key === 'auto') {
      section.style.display = hero.display
      section.className = hero.classes
      if (hero.inner) hero.inner.style.color = hero.color
      return
    }

    if (key === 'none') {
      section.style.display = 'none'
      return
    }

    section.style.display = ''
    HERO_MODES.forEach(function (cls) { section.classList.remove(cls) })

    var hasMedia = hero.hasMedia
    if (key === 'split') {
      section.classList.add('hero--split')
      if (hero.inner) hero.inner.style.color = ''
    } else if (key === 'minimal') {
      section.classList.add('hero--minimal')
      if (hero.inner) hero.inner.style.color = ''
    } else if (key === 'plain') {
      section.classList.add('hero--plain')
      if (hero.inner) hero.inner.style.color = ''
    } else if (key === 'centered') {
      section.classList.add('hero--centered')
      if (hasMedia) {
        section.classList.add('hero--image')
        if (hero.inner) hero.inner.style.color = hero.defaultColor
      } else {
        if (hero.inner) hero.inner.style.color = ''
      }
    } else {
      if (hasMedia) {
        section.classList.add('hero--image')
        if (hero.inner) hero.inner.style.color = hero.defaultColor
      } else {
        section.classList.add('hero--plain')
        if (hero.inner) hero.inner.style.color = ''
      }
    }

    var heroSvg = section.querySelector('.hero__media .media-svg svg')
    if (heroSvg && heroSvg.getAttribute('data-auto-par') === '1') {
      if (section.classList.contains('hero--image')) {
        heroSvg.setAttribute('preserveAspectRatio', 'xMidYMid slice')
      } else {
        heroSvg.removeAttribute('preserveAspectRatio')
      }
    }
  }

  function applyToggles(params) {
    snapshot()
    var nav = document.querySelector('.nav')
    var navFix = params.get('navfix')
    if (nav && navFix !== null) {
      nav.classList.toggle('nav--fixed', navFix === 'true')
    }

    function setGroup(selector, paramName, fallback) {
      var val = params.get(paramName)
      var show = val === null ? fallback : val === 'true'
      var els = document.querySelectorAll(selector)
      Array.prototype.forEach.call(els, function (el) {
        if (show) el.removeAttribute('hidden')
        else el.setAttribute('hidden', '')
      })
    }

    setGroup('[data-reading-time]', 'srt', site ? site.readingTime : true)
    setGroup('[data-tag-item]', 'stags', site ? site.tags : true)
    setGroup('[data-author-info]', 'sauth', site ? site.author : true)
    setGroup('[data-preview-share]', 'ss', true)
    setGroup('[data-preview-related]', 'srel', true)
    setGroup('[data-preview-progress]', 'sprog', true)

    var zoom = params.get('zoom')
    if (zoom !== null) document.body.setAttribute('data-zoom', zoom === 'true' ? 'true' : 'false')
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
    applyToggles(params)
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
