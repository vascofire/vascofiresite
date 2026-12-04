/* =========================================================
   preview-theme.js — parte comum das páginas de pré-visualização.
   Lê o catálogo que o Liquid entrega em #preview-palettes (com a
   paleta e o modo por omissão), resolve a paleta e o modo pedidos
   e aplica os tokens ao <html>.

   É carregado no <head> sem `defer`, por isso aplica já a paleta
   e o modo do endereço antes da primeira pintura.
   ========================================================= */
(function () {
  'use strict'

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

  var catalog = null

  function load() {
    if (catalog) return catalog
    var el = document.getElementById('preview-palettes')
    if (!el) return null
    try {
      catalog = {
        palettes: JSON.parse(el.textContent),
        palette: el.getAttribute('data-palette') || '',
        mode: el.getAttribute('data-mode') || 'auto'
      }
    } catch (error) {
      return null
    }
    return catalog
  }

  function param(name) {
    try {
      return new URLSearchParams(window.location.search).get(name)
    } catch (error) {
      return null
    }
  }

  /* A chave do template vem no endereço (?t=aurora) e é só isso que
     a janela isolada precisa de saber em <head>, antes de existir a
     lista de opções do seletor. */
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
    Object.keys(tokens).forEach(function (token) {
      if (colors[token]) html.style.setProperty(tokens[token], colors[token])
    })
    html.style.colorScheme = mode
  }

  /* A barra de menus também se pode experimentar sem guardar nada: o gestor
     de conteúdos abre esta página com ?nav=floating&navmode=gradient&... e
     nós aplicamos essas escolhas só aqui (ver admin/preview.js). */
  var NAV_LAYOUTS = ['bar', 'floating', 'minimal', 'pill']

  function applyNavOverrides() {
    var layout = param('nav')
    var nav = document.querySelector('.nav')
    if (nav && NAV_LAYOUTS.indexOf(layout) !== -1) {
      NAV_LAYOUTS.forEach(function (name) { nav.classList.remove('nav--' + name) })
      nav.classList.add('nav--' + layout)
    }

    var html = document.documentElement
    var mode = param('navmode')
    var from = param('navc1')
    var to = param('navc2')
    var navText = param('navtext')
    var radius = param('navr')
    var shadow = param('navs')
    var shadowColor = param('navsc')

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

  window.PreviewTheme = {
    load: load,
    resolve: resolve,
    resolveMode: resolveMode,
    apply: apply,
    templateKey: templateKey,
    applyNavOverrides: applyNavOverrides
  }

  /* Primeira pintura: a paleta e o modo do endereço, ou os do site. */
  var data = load()
  if (data) {
    var choice = resolve(data.palettes, param('palette') || data.palette, param('mode') || data.mode)
    if (choice) apply(choice.colors, choice.mode)
  }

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
    document.addEventListener('DOMContentLoaded', applyNavOverrides)
  } else {
    applyNavOverrides()
  }
})()
