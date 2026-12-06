/* =========================================================
   theme-studio.js — camada de experiência do “Estúdio de Tema”.

   Progressive enhancement: não substitui nenhum campo do Decap. Injeta
   cartões, grupos, ajuda e resets por cima do formulário nativo. Se este
   ficheiro falhar (ou se o endereço tiver ?studio=0), o formulário nativo
   continua a funcionar.

   O fluxo editorial não é tocado: os resets só alteram o valor dos campos
   do formulário. Guardar, marcar como pronto e publicar continuam a ser
   ações explícitas do Decap.
   ========================================================= */
(function () {
  'use strict'

  var DATA = window.ThemeStudioData
  if (!DATA) return

  try {
    if (new URLSearchParams(window.location.search).get('studio') === '0') return
  } catch (error) {
    /* sem URLSearchParams: segue com a camada */
  }

  var HELP_KEY = 'theme-studio-help'
  var OPEN_KEY = 'theme-studio-open'
  var MODE_LABELS = { auto: 'Automático', light: 'Claro', dark: 'Escuro' }
  var state = {
    help: false,
    open: false,
    applying: false,
    enhancing: false,
    mutating: false,
    timer: 0,
    tipTimer: 0,
    toastTimer: 0
  }

  try {
    state.help = window.localStorage.getItem(HELP_KEY) === '1'
    state.open = window.localStorage.getItem(OPEN_KEY) === '1'
  } catch (error) {
    /* localStorage indisponível */
  }

  function clean(text) {
    return (text || '').replace(/\s+/g, ' ').trim().replace(/\s*\*+$/, '').replace(/\s*\(optional\)\s*$/i, '')
  }

  function labelText(label) {
    var clone = label.cloneNode(true)
    var actions = clone.querySelector('.tstudio-field-actions')
    if (actions) actions.remove()
    return clean(clone.textContent)
  }

  function labelFor(name) {
    return DATA.labels[name] || name
  }

  function fieldRow(name) {
    return findRowByLabel(labelFor(name))
  }

  function findRowByLabel(text) {
    var wanted = clean(text)
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      if (labelText(labels[i]) !== wanted) continue
      var node = labels[i].parentElement
      for (var depth = 0; depth < 6 && node && node !== document.body; depth++) {
        var controls = node.querySelectorAll('input, select, textarea, [role="switch"]')
        var labelCount = node.querySelectorAll('label').length
        if (controls.length && labelCount <= 1) return node
        node = node.parentElement
      }
    }
    return null
  }

function findGroupAnchor(text) {
    var wanted = clean(text)
    var labels = document.querySelectorAll('label')
    for (var i = 0; i < labels.length; i++) {
      if (labelText(labels[i]) !== wanted) continue
      var node = labels[i].parentElement
      for (var depth = 0; depth < 6 && node && node !== document.body; depth++) {
        var controls = node.querySelectorAll('input, select, textarea, [role="switch"]')
        var buttons = node.querySelectorAll('button')
        var labelCount = node.querySelectorAll('label').length
        if (labelCount <= 1 && (controls.length || buttons.length)) return node
        node = node.parentElement
      }
      node = labels[i].parentElement
      for (var d2 = 0; d2 < 6 && node && node !== document.body; d2++) {
        var controls2 = node.querySelectorAll('input, select, textarea, [role="switch"]')
        var buttons2 = node.querySelectorAll('button')
        if (controls2.length || buttons2.length) return node
        node = node.parentElement
      }
    }
    return findRowByLabel(text)
  }

    function controlFor(row) {
    if (!row) return null
    var select = row.querySelector('select')
    if (select) return select
    var checkbox = row.querySelector('input[type="checkbox"]')
    if (checkbox) return checkbox
    var text = row.querySelector('input[type="text"], input:not([type]), textarea')
    if (text) return text
    var toggle = row.querySelector('[role="switch"]')
    if (toggle) return toggle
    return row.querySelector('input, textarea')
  }

  /* O Decap usa react-select nos campos de lista. A API interna do Select
     expõe getValue/selectOption na fiber do input; usamos isso em vez de
     simular cliques no menu. Continua a ser só estado do formulário: o
     Decap trata do onChange e do fluxo de gravação. */
  function reactSelectProps(el) {
    if (!el) return null
    var key = Object.keys(el).filter(function (name) { return name.indexOf('__reactFiber$') === 0 })[0]
    var fiber = key ? el[key] : null
    for (var depth = 0; fiber && depth < 14; depth++) {
      var props = fiber.memoizedProps
      if (props && typeof props.selectOption === 'function' && props.options) return props
      fiber = fiber.return
    }
    return null
  }

  function read(name) {
    var row = fieldRow(name)
    var el = controlFor(row)
    if (!el) return undefined
    if (el.tagName === 'SELECT') return el.value
    if (el.type === 'checkbox') return !!el.checked
    if (el.getAttribute && el.getAttribute('role') === 'switch') return el.getAttribute('aria-checked') === 'true'

    var selectProps = reactSelectProps(el)
    if (selectProps) {
      var selected = selectProps.getValue ? selectProps.getValue() : selectProps.value
      var first = Array.isArray(selected) ? selected[0] : selected
      if (first && first.value !== undefined) return first.value
      return first === undefined || first === null ? '' : first
    }

    return el.value
  }

  function fire(el, type) {
    el.dispatchEvent(new Event(type, { bubbles: true }))
  }

  function setNativeValue(el, value) {
    var proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype
    var descriptor = Object.getOwnPropertyDescriptor(proto, 'value')
    if (descriptor && descriptor.set) descriptor.set.call(el, value)
    else el.value = value
    fire(el, 'input')
    fire(el, 'change')
  }

  function write(name, value) {
    var row = fieldRow(name)
    var el = controlFor(row)
    if (!el) return false
    try {
      if (el.tagName === 'SELECT') {
        el.value = String(value)
        fire(el, 'input')
        fire(el, 'change')
      } else if (el.type === 'checkbox') {
        var wanted = !!value
        if (el.checked !== wanted) el.click()
      } else if (el.getAttribute && el.getAttribute('role') === 'switch') {
        var on = el.getAttribute('aria-checked') === 'true'
        if (on !== !!value) el.click()
      } else {
        var selectProps = reactSelectProps(el)
        if (selectProps) {
          var options = selectProps.options || []
          var option = options.filter(function (item) { return String(item.value) === String(value) })[0]
          if (!option) return false
          selectProps.selectOption(option)
          return true
        }
        setNativeValue(el, value === undefined || value === null ? '' : String(value))
      }
      return true
    } catch (error) {
      return false
    }
  }

  function isDefault(name) {
    var value = read(name)
    if (value === undefined) return true
    var expected = DATA.defaults[name]
    if (typeof expected === 'boolean') return !!value === expected
    return String(value).trim().toLowerCase() === String(expected).trim().toLowerCase()
  }

  function unique(list) {
    var seen = {}
    return list.filter(function (item) {
      if (seen[item]) return false
      seen[item] = true
      return true
    })
  }

  var RESETTABLE = unique(DATA.templateFields.concat(DATA.paletteFields, DATA.globalFields))

  function hasChanges(fields) {
    return fields.some(function (name) { return !isDefault(name) })
  }

  function categoryFields(category) {
    if (category === 'template') return DATA.templateFields
    if (category === 'palette') return DATA.paletteFields
    return RESETTABLE
  }

  function setNodeText(node, text) {
    if (node && node.textContent !== text) node.textContent = text
  }

  function setDisabled(node, disabled) {
    if (node && node.disabled !== disabled) node.disabled = disabled
  }

  function setHidden(node, hidden) {
    if (node && node.hidden !== hidden) node.hidden = hidden
  }

  function setChecked(node, checked) {
    if (node && node.checked !== checked) node.checked = checked
  }

  /* ---------------------------------------------------------- grupos */

  function ensureGroups(groups, mode) {
    groups.forEach(function (group, index) {
      var row = mode === 'theme' ? fieldRow(group.start) : findGroupAnchor(group.start)
      if (!row) return

      var previous = row.previousElementSibling
      if (
        previous &&
        previous.classList.contains('tstudio-group') &&
        previous.getAttribute('data-tstudio-group') === group.id
      ) {
        setNodeText(previous.querySelector('[data-tstudio-title]'), group.title)
        setNodeText(previous.querySelector('[data-tstudio-description]'), group.description)
        return
      }

      var stale = document.querySelectorAll('[data-tstudio-group="' + group.id + '"]')
      Array.prototype.forEach.call(stale, function (node) {
        if (node !== previous) node.remove()
      })

      var header = document.createElement('div')
      header.className = 'tstudio-group'
      header.setAttribute('data-tstudio-group', group.id)
      header.innerHTML =
        '<span class="tstudio-group__index">' +
        String(index + 1).padStart(2, '0') +
        '</span>' +
        '<div class="tstudio-group__text">' +
        '<h3 data-tstudio-title></h3>' +
        '<p data-tstudio-description></p>' +
        '</div>'
      setNodeText(header.querySelector('[data-tstudio-title]'), group.title)
      setNodeText(header.querySelector('[data-tstudio-description]'), group.description)
      row.parentNode.insertBefore(header, row)
    })
  }

  /* --------------------------------------------------------- toolbar */

  function ensureToolbar(modeRow) {
    var toolbar = document.querySelector('[data-tstudio-toolbar]')
    if (toolbar && !toolbar.isConnected) {
      toolbar.remove()
      toolbar = null
    }

    if (!toolbar) {
      toolbar = document.createElement('div')
      toolbar.className = 'tstudio-bar'
      toolbar.setAttribute('data-tstudio-toolbar', '')
      toolbar.innerHTML =
        '<div class="tstudio-bar__head">' +
        '<div class="tstudio-bar__intro">' +
        '<p class="tstudio-eyebrow">Estúdio de tema</p>' +
        '<div class="tstudio-bar__summary">' +
        '<span class="tstudio-count" data-tstudio-count aria-live="polite">0 alterações</span>' +
        '<span class="tstudio-bar__summary-chips">' +
        '<span class="tstudio-chip" data-tstudio-template></span>' +
        '<span class="tstudio-chip" data-tstudio-palette></span>' +
        '</span>' +
        '<label class="tstudio-help-toggle"><input type="checkbox" data-tstudio-help> Ajuda</label>' +
        '</div>' +
        '</div>' +
        '<button type="button" class="tstudio-button tstudio-bar__toggle" data-tstudio-toggle aria-expanded="false" aria-controls="tstudio-bar-body">Opções</button>' +
        '</div>' +
        '<div class="tstudio-bar__body" id="tstudio-bar-body" data-tstudio-body hidden>' +
        '<p class="tstudio-bar__lede">O template e a paleta mudam o site inteiro. Os grupos abaixo mostram só o que precisa de ser ajustado.</p>' +
        '<div class="tstudio-context">' +
        '<span class="tstudio-chip tstudio-chip--muted" data-tstudio-mode></span>' +
        '</div>' +
        '<div class="tstudio-bar__actions">' +
        '<button type="button" class="tstudio-button" data-tstudio-reset-template>Restaurar template</button>' +
        '<button type="button" class="tstudio-button" data-tstudio-reset-palette>Restaurar paleta</button>' +
        '<button type="button" class="tstudio-button tstudio-button--strong" data-tstudio-reset-all>Restaurar tudo</button>' +
        '</div>' +
        '<div class="tstudio-confirm" data-tstudio-confirm hidden>' +
        '<p>Restaurar tudo repõe todas as personalizações do tema. O template e a paleta escolhidos mantêm-se.</p>' +
        '<div class="tstudio-confirm__actions">' +
        '<button type="button" class="tstudio-button" data-tstudio-confirm-no>Cancelar</button>' +
        '<button type="button" class="tstudio-button tstudio-button--strong" data-tstudio-confirm-yes>Restaurar tudo</button>' +
        '</div>' +
        '</div>' +
        '</div>'

      toolbar.addEventListener('click', onToolbarClick)
      toolbar.addEventListener('change', onToolbarChange)
      modeRow.parentNode.insertBefore(toolbar, modeRow)
    } else if (toolbar.parentNode !== modeRow.parentNode || toolbar.nextElementSibling !== modeRow) {
      modeRow.parentNode.insertBefore(toolbar, modeRow)
    }

    var help = toolbar.querySelector('[data-tstudio-help]')
    setChecked(help, state.help)
    applyOpen(toolbar)
    return toolbar
  }

  function onToolbarClick(event) {
    var target = event.target.closest ? event.target.closest('button') : null
    if (!target) return
    if (target.hasAttribute('data-tstudio-toggle')) {
      state.open = !state.open
      try {
        window.localStorage.setItem(OPEN_KEY, state.open ? '1' : '0')
      } catch (error) {
        /* localStorage indisponível */
      }
      applyOpen(document.querySelector('[data-tstudio-toolbar]'))
      return
    }
    if (target.hasAttribute('data-tstudio-reset-template')) {
      resetCategory('template')
    } else if (target.hasAttribute('data-tstudio-reset-palette')) {
      resetCategory('palette')
    } else if (target.hasAttribute('data-tstudio-reset-all')) {
      showConfirm(true)
    } else if (target.hasAttribute('data-tstudio-confirm-no')) {
      showConfirm(false)
    } else if (target.hasAttribute('data-tstudio-confirm-yes')) {
      showConfirm(false)
      resetCategory('all')
    }
  }

  function applyOpen(toolbar) {
    if (!toolbar) toolbar = document.querySelector('[data-tstudio-toolbar]')
    if (!toolbar) return
    var body = toolbar.querySelector('[data-tstudio-body]')
    var toggle = toolbar.querySelector('[data-tstudio-toggle]')
    if (body) body.hidden = !state.open
    if (toggle) {
      toggle.setAttribute('aria-expanded', state.open ? 'true' : 'false')
      toggle.textContent = state.open ? 'Recolher' : 'Opções'
    }
  }

  function onToolbarChange(event) {
    if (!event.target.matches || !event.target.matches('[data-tstudio-help]')) return
    state.help = !!event.target.checked
    try {
      window.localStorage.setItem(HELP_KEY, state.help ? '1' : '0')
    } catch (error) {
      /* localStorage indisponível */
    }
    applyHelp()
  }

  function showConfirm(show) {
    var bar = document.querySelector('[data-tstudio-toolbar]')
    if (!bar) return
    var confirm = bar.querySelector('[data-tstudio-confirm]')
    setHidden(confirm, !show)
    if (show) {
      var yes = confirm.querySelector('[data-tstudio-confirm-yes]')
      if (yes) yes.focus()
    }
  }

  function applyHelp() {
    document.body.classList.toggle('tstudio-help-on', state.help)
    var help = document.querySelector('[data-tstudio-help]')
    setChecked(help, state.help)
  }

  /* ---------------------------------------------------------- cores */

  var COLOR_FIELDS = [
    'custom_bg', 'custom_surface', 'custom_surface_2', 'custom_text',
    'custom_muted', 'custom_border', 'custom_accent', 'custom_accent_on',
    'custom_accent_2', 'custom_bg_dark', 'custom_surface_dark', 'custom_text_dark',
    'accent', 'navbar_color', 'navbar_color_to', 'navbar_text',
    'navbar_shadow_color', 'footer_bg', 'footer_color'
  ]

  function isColorField(name) {
    return COLOR_FIELDS.indexOf(name) !== -1
  }

  function personalizarPalette() {
    for (var i = 0; i < DATA.palettes.length; i++) {
      if (DATA.palettes[i].value === 'personalizar') return DATA.palettes[i]
    }
    return null
  }

  function establishedColor(name) {
    var paletteValue = read('palette')
    if (!paletteValue) paletteValue = DATA.defaults.palette
    var pal = null
    for (var i = 0; i < DATA.palettes.length; i++) {
      if (DATA.palettes[i].value === paletteValue) { pal = DATA.palettes[i]; break }
    }
    if (!pal) pal = DATA.palettes[0]

    var custom = name.indexOf('custom_') === 0
    var basePal = custom ? (personalizarPalette() || pal) : pal
    var colors = (basePal && basePal.colors) || {}
    var extra = (basePal && basePal.colorsExtra) || {}
    var dark = (basePal && basePal.colorsDark) || colors

    switch (name) {
      case 'custom_bg': return colors.bg
      case 'custom_surface': return colors.surface
      case 'custom_surface_2': return extra.surface_2 || colors.surface
      case 'custom_text': return colors.text
      case 'custom_muted': return extra.muted || colors.text
      case 'custom_border': return extra.border || colors.text
      case 'custom_accent': return colors.accent
      case 'custom_accent_on': return extra.accent_on || '#ffffff'
      case 'custom_accent_2': return extra.accent_2 || colors.accent
      case 'custom_bg_dark': return dark.bg || '#0b0d10'
      case 'custom_surface_dark': return dark.surface || '#12151a'
      case 'custom_text_dark': return dark.text || '#e8ecf2'
      case 'accent': return (pal && pal.colors && pal.colors.accent) || colors.accent
      case 'navbar_color': return colors.accent
      case 'navbar_color_to': return extra.accent_strong || colors.accent
      case 'navbar_text': return colors.text
      case 'navbar_shadow_color': return '#000000'
      case 'footer_bg': return colors.bg
      case 'footer_color': return colors.text
      default: return colors.accent || '#888888'
    }
  }

  function ensureColorSwatches() {
    COLOR_FIELDS.forEach(function (name) {
      var row = fieldRow(name)
      if (!row) return
      var input = row.querySelector('input[type="text"], input:not([type])')
      var swatch = row.querySelector('[class*="ColorSwatch"]:not([class*="Background"])')
      var bgSwatch = row.querySelector('[class*="ColorSwatchBackground"]')
      if (!swatch) return

      var value = ''
      if (input) value = String(input.value || '').trim()
      var readValue = read(name)
      if (readValue !== undefined && readValue !== null && String(readValue).trim() !== '') {
        value = String(readValue).trim()
      }

      if (value !== '') {
        swatch.style.backgroundColor = ''
        swatch.style.color = ''
        swatch.style.textIndent = ''
        swatch.style.overflow = ''
        swatch.removeAttribute('data-tstudio-swatch')
        if (bgSwatch) bgSwatch.style.backgroundColor = ''
        return
      }

      var color = establishedColor(name)
      if (!color) return
      swatch.style.backgroundColor = color
      swatch.style.color = 'transparent'
      swatch.style.textIndent = '-9999px'
      swatch.style.overflow = 'hidden'
      swatch.textContent = ''
      swatch.setAttribute('data-tstudio-swatch', color)
      if (bgSwatch) bgSwatch.style.backgroundColor = color
    })
  }

  /* ----------------------------------------------------- ajuda/reset */

  function hintFor(row) {
    var hint = row.querySelector('[class*="ControlHint"]')
    if (!hint) return ''
    hint.classList.add('tstudio-native-hint')
    return clean(hint.textContent)
  }

  function ensureActions(name, row) {
    var label = row.querySelector('label')
    if (!label) return
    var actions = row.querySelector('[data-tstudio-actions="' + name + '"]')
    if (!actions) {
      actions = document.createElement('span')
      actions.className = 'tstudio-field-actions'
      actions.setAttribute('data-tstudio-actions', name)

      var info = document.createElement('button')
      info.type = 'button'
      info.className = 'tstudio-icon-button tstudio-info'
      info.setAttribute('aria-label', 'Ajuda: ' + labelFor(name))
      info.setAttribute('aria-expanded', 'false')
      info.textContent = 'i'
      actions.appendChild(info)

      if (name !== 'template' && name !== 'palette') {
        var reset = document.createElement('button')
        reset.type = 'button'
        reset.className = 'tstudio-icon-button tstudio-reset'
        reset.setAttribute('data-tstudio-reset', name)
        reset.setAttribute('aria-label', 'Restaurar ' + labelFor(name))
        reset.title = 'Restaurar ' + labelFor(name)
        reset.textContent = '↺'
        reset.addEventListener('click', function () {
          resetField(name)
        })
        actions.appendChild(reset)
      }

      label.appendChild(actions)
    }

    var hint = hintFor(row)
    var info = actions.querySelector('.tstudio-info')
    if (hint) {
      info.setAttribute('data-tstudio-tip', hint)
      info.hidden = false
    } else {
      info.hidden = true
    }

    row.classList.add('tstudio-field')
    row.setAttribute('data-tstudio-field', name)
  }

  function updateFields() {
    Object.keys(DATA.labels).forEach(function (name) {
      var row = fieldRow(name)
      if (!row) return
      var modified = !isDefault(name)
      row.classList.toggle('is-modified', modified)
      var reset = row.querySelector('[data-tstudio-reset]')
      if (reset) setDisabled(reset, !modified)
    })
  }

  function resetField(name) {
    if (isDefault(name)) return
    var before = read(name)
    var target = DATA.defaults[name]
    if (!write(name, target)) return
    window.setTimeout(function () {
      updateAll()
      showToast('“' + labelFor(name) + '” voltou ao padrão.', function () {
        write(name, before)
        window.setTimeout(updateAll, 0)
      })
    }, 0)
  }

  function applySequence(pairs, done) {
    var index = 0
    function next() {
      if (index >= pairs.length) {
        if (done) done()
        return
      }
      var pair = pairs[index++]
      write(pair[0], pair[1])
      window.setTimeout(next, 16)
    }
    next()
  }

  function resetCategory(category) {
    var fields = categoryFields(category).filter(function (name) { return fieldRow(name) })
    if (!hasChanges(fields)) return

    var before = fields.map(function (name) { return [name, read(name)] })
    var after = fields.map(function (name) { return [name, DATA.defaults[name]] })

    state.applying = true
    applySequence(after, function () {
      state.applying = false
      updateAll()
      var message =
        category === 'template'
          ? 'Template restaurado. As escolhas de cor mantêm-se.'
          : category === 'palette'
            ? 'Paleta restaurada. As escolhas de layout mantêm-se.'
            : 'Tema restaurado ao padrão.'
      showToast(message, function () {
        state.applying = true
        applySequence(before, function () {
          state.applying = false
          updateAll()
        })
      })
    })
  }

  function showToast(message, undo) {
    var old = document.querySelector('[data-tstudio-toast]')
    if (old) old.remove()
    window.clearTimeout(state.toastTimer)

    var toast = document.createElement('div')
    toast.className = 'tstudio-toast'
    toast.setAttribute('data-tstudio-toast', '')
    toast.setAttribute('role', 'status')
    toast.setAttribute('aria-live', 'polite')

    var text = document.createElement('span')
    text.textContent = message
    var button = document.createElement('button')
    button.type = 'button'
    button.className = 'tstudio-button'
    button.textContent = 'Desfazer'
    button.addEventListener('click', function () {
      window.clearTimeout(state.toastTimer)
      toast.remove()
      undo()
    })

    toast.appendChild(text)
    toast.appendChild(button)
    document.body.appendChild(toast)

    state.toastTimer = window.setTimeout(function () {
      toast.remove()
    }, 10000)
  }

  /* -------------------------------------------------------- tooltip */

  function tooltip() {
    var tip = document.querySelector('[data-tstudio-tooltip]')
    if (tip) return tip
    tip = document.createElement('div')
    tip.className = 'tstudio-tooltip'
    tip.setAttribute('data-tstudio-tooltip', '')
    tip.setAttribute('role', 'tooltip')
    tip.hidden = true
    document.body.appendChild(tip)
    return tip
  }

  function showTip(button) {
    var text = button.getAttribute('data-tstudio-tip')
    if (!text) return
    window.clearTimeout(state.tipTimer)
    var tip = tooltip()
    tip.textContent = text
    tip.hidden = false
    button.setAttribute('aria-expanded', 'true')

    var rect = button.getBoundingClientRect()
    var width = tip.offsetWidth
    var height = tip.offsetHeight
    var left = Math.min(window.innerWidth - width - 12, Math.max(12, rect.left + rect.width / 2 - width / 2))
    var top = rect.bottom + 8
    if (top + height > window.innerHeight - 12) top = rect.top - height - 8
    tip.style.left = left + 'px'
    tip.style.top = Math.max(12, top) + 'px'
  }

  function hideTip() {
    state.tipTimer = window.setTimeout(function () {
      var tip = document.querySelector('[data-tstudio-tooltip]')
      var active = document.activeElement
      if (active && active.classList && active.classList.contains('tstudio-info')) return
      if (tip) tip.hidden = true
      Array.prototype.forEach.call(document.querySelectorAll('.tstudio-info'), function (button) {
        button.setAttribute('aria-expanded', 'false')
      })
    }, 80)
  }

  function bindTooltips() {
    document.addEventListener('mouseover', function (event) {
      var button = event.target.closest ? event.target.closest('.tstudio-info') : null
      if (button) showTip(button)
    })
    document.addEventListener('mouseout', function (event) {
      var button = event.target.closest ? event.target.closest('.tstudio-info') : null
      if (button) hideTip()
    })
    document.addEventListener('focusin', function (event) {
      if (event.target.classList && event.target.classList.contains('tstudio-info')) showTip(event.target)
    })
    document.addEventListener('focusout', function (event) {
      if (event.target.classList && event.target.classList.contains('tstudio-info')) hideTip()
    })
    document.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('.tstudio-info') : null
      if (!button) return
      if (button.getAttribute('aria-expanded') === 'true') hideTip()
      else showTip(button)
    })
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') hideTip()
    })
    window.addEventListener('resize', hideTip)
    window.addEventListener('scroll', hideTip, true)
  }

  /* --------------------------------------------------------- update */

  function updateToolbar() {
    var toolbar = document.querySelector('[data-tstudio-toolbar]')
    if (!toolbar) return

    var template = read('template') || DATA.defaults.template
    var palette = read('palette') || DATA.defaults.palette
    var mode = read('mode') || DATA.defaults.mode
    var templateInfo = DATA.templates.filter(function (item) { return item.value === template })[0]
    var paletteInfo = DATA.palettes.filter(function (item) { return item.value === palette })[0]

    setNodeText(toolbar.querySelector('[data-tstudio-template]'), 'Template: ' + (templateInfo ? templateInfo.label : template))
    setNodeText(toolbar.querySelector('[data-tstudio-palette]'), 'Paleta: ' + (paletteInfo ? paletteInfo.label : palette))
    setNodeText(toolbar.querySelector('[data-tstudio-mode]'), 'Modo: ' + (MODE_LABELS[mode] || mode))

    var count = RESETTABLE.filter(function (name) { return !isDefault(name) }).length
    setNodeText(toolbar.querySelector('[data-tstudio-count]'), count === 1 ? '1 alteração' : count + ' alterações')

    setDisabled(toolbar.querySelector('[data-tstudio-reset-template]'), !hasChanges(DATA.templateFields))
    setDisabled(toolbar.querySelector('[data-tstudio-reset-palette]'), !hasChanges(DATA.paletteFields))
    setDisabled(toolbar.querySelector('[data-tstudio-reset-all]'), count === 0)

    if (paletteInfo) toolbar.style.setProperty('--tstudio-accent', paletteInfo.colors.accent)
    setChecked(toolbar.querySelector('[data-tstudio-help]'), state.help)
    applyHelp()
    applyOpen(toolbar)
  }

  function updateAll() {
    updateFields()
    updateToolbar()
    ensureColorSwatches()
  }

  /* ---------------------------------------------------------- montar */

  function enhanceTheme() {
    var modeRow = fieldRow('mode')
    var templateRow = fieldRow('template')
    var paletteRow = fieldRow('palette')
    if (!modeRow || !templateRow || !paletteRow) return false

    ensureToolbar(modeRow)
    ensureGroups(DATA.groups, 'theme')

    Object.keys(DATA.labels).forEach(function (name) {
      var row = fieldRow(name)
      if (row) ensureActions(name, row)
    })

    updateAll()
    return true
  }

  function enhanceGeneral() {
    var first = findRowByLabel('Nome do site')
    if (!first) return false
    ensureGroups(DATA.settingsGroups, 'general')
    return true
  }

  function enhanceAll() {
    if (state.enhancing || state.applying) return
    /* Não reprocessar enquanto o utilizador está a interagir com um campo ou
       com as opções injectadas: evita o “piscar” e os cliques perdidos. */
    var active = document.activeElement
    if (active && active !== document.body) {
      var inInjected = active.closest && (active.closest('.tstudio-cards') || active.closest('.tstudio-field-actions') || active.closest('.tstudio-bar'))
      var openMenu = document.querySelector('[role="listbox"]')
      if (inInjected || openMenu) return
    }
    state.enhancing = true
    state.mutating = true
    try {
      if (!enhanceTheme()) enhanceGeneral()
    } finally {
      state.enhancing = false
      window.setTimeout(function () { state.mutating = false }, 0)
    }
  }

  function schedule() {
    if (state.applying) return
    window.clearTimeout(state.timer)
    state.timer = window.setTimeout(enhanceAll, 320)
  }

  function start() {
    bindTooltips()
    enhanceAll()
    if (window.MutationObserver) {
      new window.MutationObserver(function (mutations) {
        if (state.mutating) return
        schedule()
      }).observe(document.body, { childList: true, subtree: true })
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start)
  } else {
    start()
  }
})()
