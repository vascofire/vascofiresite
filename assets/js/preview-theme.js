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

  window.PreviewTheme = {
    load: load,
    resolve: resolve,
    resolveMode: resolveMode,
    apply: apply,
    templateKey: templateKey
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
})()
