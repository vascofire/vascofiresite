// Widget de comentários do site.
//
// Substitui o cusdis.es.js original mantendo o mesmo contrato: lê os
// atributos data-* de #cusdis_thread e usa {host}/api/comments.
// Sem dependências, sem innerHTML em conteúdo de utilizador.
// O aspeto segue os tokens do tema (--surface, --border, --radius, --accent…),
// para a secção de comentários ficar igual aos templates do site.

(function () {
  'use strict';

  var thread = document.getElementById('cusdis_thread');
  if (!thread) return;

  var HOST = (thread.getAttribute('data-host') || '').replace(/\/+$/, '');
  var APP_ID = thread.getAttribute('data-app-id') || '';
  var PAGE_ID = thread.getAttribute('data-page-id') || location.pathname;
  var PAGE_URL = thread.getAttribute('data-page-url') || location.href;
  var PAGE_TITLE = thread.getAttribute('data-page-title') || document.title;
  var THEME = thread.getAttribute('data-theme') || 'auto';

  var LOCALE = Object.assign(
    {
      locale: 'pt-PT',
      loading: 'A carregar comentários…',
      empty: 'Ainda não há comentários. Seja o primeiro.',
      error: 'Não foi possível carregar os comentários.',
      retry: 'Tentar de novo',
      countOne: '1 comentário',
      countMany: '{n} comentários',
      nameLabel: 'O seu nome',
      namePlaceholder: 'Como quer aparecer',
      contentLabel: 'Comentário',
      contentPlaceholder: 'Escreva o seu comentário…',
      submit: 'Publicar comentário',
      sending: 'A enviar…',
      pending: 'Obrigado! O seu comentário ficou a aguardar aprovação.',
      published: 'Comentário publicado.',
      failed: 'Não foi possível enviar o comentário.',
      required: 'Preencha o nome e o comentário.',
      note: 'O comentário só aparece depois de aprovado.',
    },
    window.CUSDIS_LOCALE || {}
  );

  // ------------------------------------------------------------------ estilos

  var CSS = [
    '.cu-root{--cu-fg:var(--text,#14161c);--cu-muted:var(--muted,#5c6472);',
    '--cu-border:var(--border,#e3e6ec);--cu-surface:var(--surface,#f6f7f9);',
    '--cu-surface-2:var(--surface-2,#eceef3);--cu-accent:var(--accent,#2563eb);',
    '--cu-accent-strong:var(--accent-strong,#1d4ed8);--cu-on-accent:var(--accent-on,#fff);',
    '--cu-radius:var(--radius,12px);--cu-ease:var(--ease,cubic-bezier(.2,.7,.2,1));',
    'color:var(--cu-fg);font-size:var(--step-0,.98rem);line-height:1.7;max-width:72ch}',
    '.cu-root *{box-sizing:border-box}',
    '.cu-count{font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;',
    'color:var(--cu-muted);margin:0 0 1.15rem}',
    '.cu-list{list-style:none;margin:0 0 2.25rem;padding:0;display:grid;gap:1rem}',
    '.cu-item{display:grid;grid-template-columns:auto minmax(0,1fr);gap:.9rem;padding:1.1rem 1.25rem;',
    'border:1px solid var(--cu-border);border-radius:var(--cu-radius);background:var(--cu-surface)}',
    '.cu-avatar{width:38px;height:38px;border-radius:999px;display:grid;place-items:center;',
    'background:var(--cu-surface-2);color:var(--cu-muted);font-family:var(--font-head,inherit);',
    'font-weight:600;font-size:.95rem;line-height:1;text-transform:uppercase}',
    '.cu-main{min-width:0}',
    '.cu-meta{display:flex;flex-wrap:wrap;gap:.55rem;align-items:baseline;margin-bottom:.3rem}',
    '.cu-name{font-weight:600}',
    '.cu-date{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--cu-muted)}',
    '.cu-body{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--cu-fg);',
    'color:color-mix(in srgb,var(--cu-fg) 92%,var(--cu-muted))}',
    '.cu-empty{color:var(--cu-muted);font-size:.95rem;margin:0;padding:1rem 0 1.5rem}',
    '.cu-status{color:var(--cu-muted);font-size:.88rem;margin:.25rem 0 1rem}',
    '.cu-status[data-kind="error"]{color:#b42318}',
    '.cu-status[data-kind="ok"]{color:#067647}',
    '.cu-form{display:grid;gap:1rem;max-width:34rem;margin-top:.5rem}',
    '.cu-fields{display:grid;gap:1rem}',
    '.cu-field{display:grid;gap:.4rem}',
    '.cu-label{font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;color:var(--cu-muted)}',
    '.cu-input,.cu-textarea{width:100%;font:inherit;color:inherit;background:var(--cu-surface);',
    'border:1px solid var(--cu-border);border-radius:var(--cu-radius);padding:.8rem 1rem;',
    'transition:border-color .2s var(--cu-ease),background .2s var(--cu-ease)}',
    '.cu-textarea{min-height:7.5rem;resize:vertical;line-height:1.65}',
    '.cu-input:focus-visible,.cu-textarea:focus-visible{outline:2px solid var(--cu-accent);outline-offset:1px}',
    '.cu-actions{display:flex;flex-wrap:wrap;gap:1rem;align-items:center}',
    '.cu-button{display:inline-flex;align-items:center;gap:.5rem;padding:.72rem 1.15rem;',
    'border-radius:999px;border:1px solid transparent;background:var(--cu-accent);',
    'color:var(--cu-on-accent);font:inherit;font-size:.88rem;font-weight:550;line-height:1;',
    'cursor:pointer;transition:background .2s var(--cu-ease),transform .2s var(--cu-ease)}',
    '.cu-button:hover:not([disabled]){background:var(--cu-accent-strong);transform:translateY(-1px)}',
    '.cu-button[disabled]{opacity:.55;cursor:progress}',
    '.cu-note{font-size:.8rem;color:var(--cu-muted);margin:0}',
    '.cu-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}',
    '.cu-retry{font:inherit;background:none;border:0;color:var(--cu-accent);cursor:pointer;',
    'padding:0;text-decoration:underline;text-underline-offset:.18em}',
  ].join('');

  var styleId = 'cu-widget-style';
  if (!document.getElementById(styleId)) {
    var style = document.createElement('style');
    style.id = styleId;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  // ------------------------------------------------------------------ dom

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function formatDate(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    try {
      return date.toLocaleString(LOCALE.locale, {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return date.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function formatCount(total) {
    var n = Number(total) || 0;
    if (n === 1) return LOCALE.countOne;
    return String(LOCALE.countMany || '{n}').replace('{n}', n);
  }

  var root = el('div', 'cu-root');
  if (THEME === 'dark') root.setAttribute('data-theme', 'dark');
  root.setAttribute('data-app-id', APP_ID);

  var count = el('p', 'cu-count');
  count.hidden = true;

  var status = el('p', 'cu-status');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;

  var list = el('ol', 'cu-list');
  var loading = el('p', 'cu-status', LOCALE.loading);

  root.appendChild(count);
  root.appendChild(loading);
  root.appendChild(list);
  root.appendChild(status);
  thread.appendChild(root);

  var form = buildForm();
  root.appendChild(form.node);

  function setStatus(message, kind) {
    if (!message) {
      status.hidden = true;
      status.textContent = '';
      return;
    }
    status.hidden = false;
    status.textContent = message;
    if (kind) status.setAttribute('data-kind', kind);
    else status.removeAttribute('data-kind');
  }

  function initial(name) {
    var trimmed = String(name || '').trim();
    return trimmed ? trimmed.charAt(0) : '?';
  }

  function renderComments(items, total) {
    list.textContent = '';
    count.textContent = formatCount(total);
    count.hidden = false;

    if (!items.length) {
      var empty = el('li');
      empty.appendChild(el('p', 'cu-empty', LOCALE.empty));
      list.appendChild(empty);
      return;
    }

    items.forEach(function (item) {
      var li = el('li', 'cu-item');
      li.appendChild(el('span', 'cu-avatar', initial(item.nickname)));

      var main = el('div', 'cu-main');
      var meta = el('div', 'cu-meta');
      meta.appendChild(el('span', 'cu-name', item.nickname || '—'));

      var date = formatDate(item.createdAt);
      if (date) {
        var time = el('time', 'cu-date', date);
        time.setAttribute('datetime', item.createdAt || '');
        meta.appendChild(time);
      }

      main.appendChild(meta);
      main.appendChild(el('p', 'cu-body', item.content || ''));
      li.appendChild(main);
      list.appendChild(li);
    });
  }

  function request(url, options, timeoutMs) {
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, timeoutMs || 10000);
    var opts = Object.assign({}, options, { signal: controller.signal });
    return fetch(url, opts).finally(function () {
      clearTimeout(timer);
    });
  }

  function loadComments() {
    loading.hidden = false;
    count.hidden = true;
    return request(
      HOST + '/api/comments?pageId=' + encodeURIComponent(PAGE_ID),
      { headers: { accept: 'application/json' }, cache: 'no-store' }
    )
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        loading.hidden = true;
        var items = Array.isArray(data.comments) ? data.comments : [];
        renderComments(items, typeof data.total === 'number' ? data.total : items.length);
      })
      .catch(function () {
        loading.hidden = true;
        count.hidden = true;
        list.textContent = '';
        var li = list.appendChild(el('li'));
        li.appendChild(el('p', 'cu-empty', LOCALE.error + ' '));
        var retry = el('button', 'cu-retry', LOCALE.retry);
        retry.type = 'button';
        retry.addEventListener('click', loadComments);
        li.appendChild(retry);
      });
  }

  // ------------------------------------------------------------------ formulário

  function buildForm() {
    var form = el('form', 'cu-form');
    form.noValidate = true;

    var fields = el('div', 'cu-fields');

    var nameField = el('div', 'cu-field');
    var nameId = 'cu-name-' + Math.random().toString(36).slice(2, 8);
    var nameLabel = el('label', 'cu-label', LOCALE.nameLabel);
    nameLabel.setAttribute('for', nameId);
    var nameInput = el('input', 'cu-input');
    nameInput.id = nameId;
    nameInput.name = 'nickname';
    nameInput.type = 'text';
    nameInput.maxLength = 40;
    nameInput.autocomplete = 'nickname';
    nameInput.placeholder = LOCALE.namePlaceholder;
    nameInput.required = true;
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);

    var contentField = el('div', 'cu-field');
    var contentId = 'cu-content-' + Math.random().toString(36).slice(2, 8);
    var contentLabel = el('label', 'cu-label', LOCALE.contentLabel);
    contentLabel.setAttribute('for', contentId);
    var contentInput = el('textarea', 'cu-textarea');
    contentInput.id = contentId;
    contentInput.name = 'content';
    contentInput.maxLength = 2000;
    contentInput.placeholder = LOCALE.contentPlaceholder;
    contentInput.required = true;
    contentField.appendChild(contentLabel);
    contentField.appendChild(contentInput);

    fields.appendChild(nameField);
    fields.appendChild(contentField);

    // Campo armadilha para bots.
    var trap = el('div', 'cu-hp');
    trap.setAttribute('aria-hidden', 'true');
    var trapInput = el('input');
    trapInput.type = 'text';
    trapInput.name = 'website';
    trapInput.tabIndex = -1;
    trapInput.autocomplete = 'off';
    trap.appendChild(trapInput);

    var actions = el('div', 'cu-actions');
    var button = el('button', 'cu-button', LOCALE.submit);
    button.type = 'submit';
    var note = el('p', 'cu-note', LOCALE.note);
    actions.appendChild(button);
    actions.appendChild(note);

    form.appendChild(fields);
    form.appendChild(trap);
    form.appendChild(actions);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var nickname = nameInput.value.trim();
      var content = contentInput.value.trim();
      if (!nickname || !content) {
        setStatus(LOCALE.required, 'error');
        (nickname ? contentInput : nameInput).focus();
        return;
      }

      button.disabled = true;
      button.textContent = LOCALE.sending;
      setStatus('');

      request(HOST + '/api/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          appId: APP_ID,
          pageId: PAGE_ID,
          pageUrl: PAGE_URL,
          pageTitle: PAGE_TITLE,
          nickname: nickname,
          content: content,
          website: trapInput.value,
        }),
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (data) {
              if (!res.ok) throw new Error(data.error || 'HTTP ' + res.status);
              if (data.pending) {
                setStatus(LOCALE.pending, 'ok');
                contentInput.value = '';
                return;
              }
              setStatus(LOCALE.published, 'ok');
              contentInput.value = '';
              if (data.comment) loadComments();
            });
        })
        .catch(function (err) {
          setStatus((err && err.message) || LOCALE.failed, 'error');
        })
        .finally(function () {
          button.disabled = false;
          button.textContent = LOCALE.submit;
        });
    });

    return { node: form };
  }

  loadComments();
})();
