// Widget de comentários do site.
//
// Substitui o cusdis.es.js original mantendo o mesmo contrato: lê os
// atributos data-* de #cusdis_thread e usa {host}/api/comments.
// Sem dependências, sem innerHTML em conteúdo de utilizador.
// O aspeto segue os tokens do tema (--surface, --border, --radius, --accent…),
// para a secção de comentários ficar igual aos templates do site.
//
// Qualquer visitante pode responder a um comentário (nome, email e texto).
// Quem escreveu um comentário pode editá-lo ou eliminá-lo: o servidor devolve
// um token no momento da publicação e o widget guarda-o no localStorage deste
// browser, por página.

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
      emailLabel: 'O seu email',
      emailPlaceholder: 'nome@exemplo.pt',
      emailHint: 'Não é publicado. Serve só para o avisar quando houver respostas.',
      contentLabel: 'Comentário',
      contentPlaceholder: 'Escreva o seu comentário…',
      submit: 'Publicar comentário',
      sending: 'A enviar…',
      pending: 'Obrigado! O seu comentário ficou a aguardar aprovação.',
      published: 'Comentário publicado.',
      failed: 'Não foi possível enviar o comentário.',
      required: 'Preencha o nome e o comentário.',
      emailInvalid: 'Indique um email válido.',
      note: 'O comentário só aparece depois de aprovado.',
      reply: 'Responder',
      replyTo: 'Responder a {name}',
      replySubmit: 'Publicar resposta',
      replyPending: 'Obrigado! A sua resposta ficou a aguardar aprovação.',
      replyPublished: 'Resposta publicada.',
      cancel: 'Cancelar',
      edit: 'Editar',
      save: 'Guardar',
      saving: 'A guardar…',
      delete: 'Eliminar',
      deleteConfirm: 'Eliminar este comentário? As respostas também desaparecem.',
      edited: 'editado',
      saved: 'Comentário atualizado.',
      editPending: 'Comentário atualizado. O texto novo fica visível depois de ser aprovado.',
      deleted: 'Comentário eliminado.',
    },
    window.CUSDIS_LOCALE || {}
  );

  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  // Tokens de edição dos comentários deste browser.
  var TOKEN_KEY = 'cu-own:' + (APP_ID || 'app') + '|' + PAGE_ID;
  var NAME_KEY = 'cu-name';
  var tokens = {};
  try {
    tokens = JSON.parse(localStorage.getItem(TOKEN_KEY) || '{}') || {};
  } catch (e) {
    tokens = {};
  }

  var moderation = true;
  var notes = [];

  function uid() {
    return Math.random().toString(36).slice(2, 8);
  }

  function rememberToken(id, token) {
    if (!id || !token) return;
    tokens[id] = token;
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    } catch (e) {
      /* modo privado: edição indisponível, publicação continua a funcionar */
    }
  }

  function forgetToken(id) {
    delete tokens[id];
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens));
    } catch (e) {
      /* ignorar */
    }
  }

  function storedName() {
    try {
      return localStorage.getItem(NAME_KEY) || '';
    } catch (e) {
      return '';
    }
  }

  function rememberName(name) {
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch (e) {
      /* ignorar */
    }
  }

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
    '.cu-children{list-style:none;margin:1rem 0 0;padding:0 0 0 1.1rem;display:grid;gap:.85rem;',
    'border-left:1px solid var(--cu-border)}',
    '.cu-children .cu-item{background:var(--cu-surface-2);padding:.9rem 1rem}',
    '.cu-avatar{width:38px;height:38px;border-radius:999px;display:grid;place-items:center;',
    'background:var(--cu-surface-2);color:var(--cu-muted);font-family:var(--font-head,inherit);',
    'font-weight:600;font-size:.95rem;line-height:1;text-transform:uppercase}',
    '.cu-children .cu-avatar{width:32px;height:32px;font-size:.85rem}',
    '.cu-main{min-width:0}',
    '.cu-meta{display:flex;flex-wrap:wrap;gap:.55rem;align-items:baseline;margin-bottom:.3rem}',
    '.cu-name{font-weight:600}',
    '.cu-date{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--cu-muted)}',
    '.cu-badge{font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:var(--cu-muted)}',
    '.cu-body{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--cu-fg);',
    'color:color-mix(in srgb,var(--cu-fg) 92%,var(--cu-muted))}',
    '.cu-actions{display:flex;flex-wrap:wrap;gap:.9rem;margin-top:.55rem}',
    '.cu-link{font:inherit;font-size:.78rem;letter-spacing:.02em;background:none;border:0;padding:0;',
    'color:var(--cu-muted);cursor:pointer;text-decoration:underline;text-underline-offset:.18em}',
    '.cu-link:hover{color:var(--cu-accent)}',
    '.cu-link--danger:hover{color:#b42318}',
    '.cu-empty{color:var(--cu-muted);font-size:.95rem;margin:0;padding:1rem 0 1.5rem}',
    '.cu-status{color:var(--cu-muted);font-size:.88rem;margin:.25rem 0 1rem}',
    '.cu-status[data-kind="error"]{color:#b42318}',
    '.cu-status[data-kind="ok"]{color:#067647}',
    '.cu-form{display:grid;gap:1rem;max-width:34rem;margin-top:.5rem}',
    '.cu-form--reply{max-width:none;margin-top:.9rem;padding:1rem 1.1rem 1.15rem;',
    'border:1px solid var(--cu-border);border-radius:var(--cu-radius);background:var(--cu-surface)}',
    '.cu-form__title{font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;color:var(--cu-muted);margin:0}',
    '.cu-fields{display:grid;gap:1rem}',
    '.cu-field{display:grid;gap:.4rem}',
    '.cu-label{font-size:.75rem;letter-spacing:.12em;text-transform:uppercase;color:var(--cu-muted)}',
    '.cu-hint{font-size:.74rem;color:var(--cu-muted);margin:0}',
    '.cu-input,.cu-textarea{width:100%;font:inherit;color:inherit;background:var(--cu-surface);',
    'border:1px solid var(--cu-border);border-radius:var(--cu-radius);padding:.8rem 1rem;',
    'transition:border-color .2s var(--cu-ease),background .2s var(--cu-ease)}',
    '.cu-form--reply .cu-input,.cu-form--reply .cu-textarea{background:var(--cu-surface-2)}',
    '.cu-textarea{min-height:7.5rem;resize:vertical;line-height:1.65}',
    '.cu-input:focus-visible,.cu-textarea:focus-visible{outline:2px solid var(--cu-accent);outline-offset:1px}',
    '.cu-button{display:inline-flex;align-items:center;gap:.5rem;padding:.72rem 1.15rem;',
    'border-radius:999px;border:1px solid transparent;background:var(--cu-accent);',
    'color:var(--cu-on-accent);font:inherit;font-size:.88rem;font-weight:550;line-height:1;',
    'cursor:pointer;transition:background .2s var(--cu-ease),transform .2s var(--cu-ease)}',
    '.cu-button:hover:not([disabled]){background:var(--cu-accent-strong);transform:translateY(-1px)}',
    '.cu-button[disabled]{opacity:.55;cursor:progress}',
    '.cu-button--sm{padding:.55rem .9rem;font-size:.8rem}',
    '.cu-button--ghost{background:transparent;border-color:var(--cu-border);color:var(--cu-muted)}',
    '.cu-button--ghost:hover:not([disabled]){background:var(--cu-surface-2);color:var(--cu-fg);transform:none}',
    '.cu-note{font-size:.8rem;color:var(--cu-muted);margin:0}',
    '.cu-form__status{font-size:.84rem;color:#b42318;margin:0}',
    '.cu-inline{display:grid;gap:.65rem;margin:.6rem 0 .2rem}',
    '.cu-inline .cu-textarea{min-height:5.5rem;font-size:.95rem}',
    '.cu-inline-actions{display:flex;gap:.5rem;flex-wrap:wrap;align-items:center}',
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
    } catch (e) {
      return date.toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  function formatCount(total) {
    var n = Number(total) || 0;
    if (n === 1) return LOCALE.countOne;
    return String(LOCALE.countMany || '{n}').replace('{n}', n);
  }

  function initial(name) {
    var trimmed = String(name || '').trim();
    return trimmed ? trimmed.charAt(0) : '?';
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

  // A nota de moderação só faz sentido quando o servidor retém os comentários.
  function applyModeration() {
    notes.forEach(function (note) {
      note.hidden = !moderation;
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

  function readJson(res) {
    return res
      .json()
      .catch(function () {
        return {};
      })
      .then(function (data) {
        return { res: res, data: data };
      });
  }

  // ------------------------------------------------------------------ lista

  function buildItem(item, childMap) {
    var li = el('li', 'cu-item');
    li.setAttribute('data-comment-id', item.id);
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
    if (item.editedAt) meta.appendChild(el('span', 'cu-badge', LOCALE.edited));
    main.appendChild(meta);

    var body = el('p', 'cu-body', item.content || '');
    main.appendChild(body);

    var actions = el('div', 'cu-actions');
    var slot = el('div', 'cu-slot');

    var reply = el('button', 'cu-link', LOCALE.reply);
    reply.type = 'button';
    reply.addEventListener('click', function () {
      if (slot.firstChild) {
        slot.textContent = '';
        return;
      }
      slot.textContent = '';
      slot.appendChild(buildReply(item));
      var area = slot.querySelector('textarea');
      if (area) area.focus();
    });
    actions.appendChild(reply);

    if (tokens[item.id]) {
      var edit = el('button', 'cu-link', LOCALE.edit);
      edit.type = 'button';
      edit.addEventListener('click', function () {
        startEdit(item, body, main);
      });
      actions.appendChild(edit);

      var remove = el('button', 'cu-link cu-link--danger', LOCALE.delete);
      remove.type = 'button';
      remove.addEventListener('click', function () {
        removeComment(item);
      });
      actions.appendChild(remove);
    }

    main.appendChild(actions);
    main.appendChild(slot);

    var kids = childMap[item.id] || [];
    if (kids.length) {
      var sublist = el('ol', 'cu-children');
      kids.forEach(function (child) {
        sublist.appendChild(buildItem(child, childMap));
      });
      main.appendChild(sublist);
    }

    li.appendChild(main);
    return li;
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

    var byId = Object.create(null);
    var childMap = Object.create(null);
    var roots = [];

    items.forEach(function (item) {
      byId[item.id] = item;
    });
    items.forEach(function (item) {
      var parentId = item.parentId && byId[item.parentId] ? item.parentId : '';
      if (parentId) (childMap[parentId] = childMap[parentId] || []).push(item);
      else roots.push(item);
    });

    roots.forEach(function (item) {
      list.appendChild(buildItem(item, childMap));
    });
  }

  function loadComments() {
    loading.hidden = false;
    count.hidden = true;
    return request(HOST + '/api/comments?pageId=' + encodeURIComponent(PAGE_ID), {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        loading.hidden = true;
        moderation = data.moderation !== false;
        applyModeration();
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

  // ------------------------------------------------------------------ editar

  function startEdit(item, body, main) {
    if (main.querySelector('.cu-inline')) return;

    var wrap = el('div', 'cu-inline');
    var area = el('textarea', 'cu-textarea');
    area.value = item.content || '';
    area.maxLength = 2000;
    area.setAttribute('aria-label', LOCALE.contentLabel);

    var message = el('p', 'cu-form__status');
    message.hidden = true;

    var row = el('div', 'cu-inline-actions');
    var save = el('button', 'cu-button cu-button--sm', LOCALE.save);
    save.type = 'button';
    var cancel = el('button', 'cu-button cu-button--sm cu-button--ghost', LOCALE.cancel);
    cancel.type = 'button';
    row.appendChild(save);
    row.appendChild(cancel);

    wrap.appendChild(area);
    wrap.appendChild(row);
    wrap.appendChild(message);

    body.hidden = true;
    main.insertBefore(wrap, body.nextSibling);
    area.focus();

    function close() {
      wrap.remove();
      body.hidden = false;
    }

    cancel.addEventListener('click', close);

    save.addEventListener('click', function () {
      var content = area.value.trim();
      if (!content) {
        message.hidden = false;
        message.textContent = LOCALE.required;
        area.focus();
        return;
      }
      save.disabled = true;
      save.textContent = LOCALE.saving;
      message.hidden = true;

      request(HOST + '/api/comments/' + encodeURIComponent(item.id), {
        method: 'PATCH',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          'x-comment-token': tokens[item.id],
        },
        body: JSON.stringify({ content: content }),
      })
        .then(readJson)
        .then(function (out) {
          if (!out.res.ok) throw new Error(out.data.error || LOCALE.failed);
          // Com moderação, o texto novo fica pendente: avisa-se o autor.
          setStatus(out.data.pending ? LOCALE.editPending : LOCALE.saved, 'ok');
          loadComments();
        })
        .catch(function (err) {
          message.hidden = false;
          message.textContent = (err && err.message) || LOCALE.failed;
        })
        .finally(function () {
          save.disabled = false;
          save.textContent = LOCALE.save;
        });
    });
  }

  function removeComment(item) {
    if (!window.confirm(LOCALE.deleteConfirm)) return;

    request(HOST + '/api/comments/' + encodeURIComponent(item.id), {
      method: 'DELETE',
      headers: { accept: 'application/json', 'x-comment-token': tokens[item.id] },
    })
      .then(readJson)
      .then(function (out) {
        if (!out.res.ok) throw new Error(out.data.error || LOCALE.failed);
        forgetToken(item.id);
        setStatus(LOCALE.deleted, 'ok');
        loadComments();
      })
      .catch(function (err) {
        setStatus((err && err.message) || LOCALE.failed, 'error');
      });
  }

  // ------------------------------------------------------------------ formulários

  function createForm(config) {
    var isReply = Boolean(config.parent);
    var form = el('form', isReply ? 'cu-form cu-form--reply' : 'cu-form');
    form.noValidate = true;

    if (config.title) form.appendChild(el('p', 'cu-form__title', config.title));

    var fields = el('div', 'cu-fields');

    var nameId = 'cu-name-' + uid();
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
    nameInput.value = storedName();
    var nameField = el('div', 'cu-field');
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);

    var emailId = 'cu-email-' + uid();
    var emailLabel = el('label', 'cu-label', LOCALE.emailLabel);
    emailLabel.setAttribute('for', emailId);
    var emailInput = el('input', 'cu-input');
    emailInput.id = emailId;
    emailInput.name = 'email';
    emailInput.type = 'email';
    emailInput.inputMode = 'email';
    emailInput.autocomplete = 'email';
    emailInput.maxLength = 254;
    emailInput.placeholder = LOCALE.emailPlaceholder;
    emailInput.required = true;
    var emailHint = el('p', 'cu-hint', LOCALE.emailHint);
    var emailField = el('div', 'cu-field');
    emailField.appendChild(emailLabel);
    emailField.appendChild(emailInput);
    emailField.appendChild(emailHint);

    var contentId = 'cu-content-' + uid();
    var contentLabel = el('label', 'cu-label', LOCALE.contentLabel);
    contentLabel.setAttribute('for', contentId);
    var contentInput = el('textarea', 'cu-textarea');
    contentInput.id = contentId;
    contentInput.name = 'content';
    contentInput.maxLength = 2000;
    contentInput.placeholder = LOCALE.contentPlaceholder;
    contentInput.required = true;
    if (config.initialContent) contentInput.value = config.initialContent;
    var contentField = el('div', 'cu-field');
    contentField.appendChild(contentLabel);
    contentField.appendChild(contentInput);

    fields.appendChild(nameField);
    fields.appendChild(emailField);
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

    var message = el('p', 'cu-form__status');
    message.setAttribute('role', 'status');
    message.hidden = true;

    var actions = el('div', 'cu-actions');
    var submitLabel = config.submitLabel || LOCALE.submit;
    var button = el('button', config.submitLabel ? 'cu-button cu-button--sm' : 'cu-button', submitLabel);
    button.type = 'submit';
    actions.appendChild(button);

    if (isReply) {
      var cancel = el('button', 'cu-button cu-button--sm cu-button--ghost', LOCALE.cancel);
      cancel.type = 'button';
      cancel.addEventListener('click', function () {
        form.remove();
      });
      actions.appendChild(cancel);
    }

    var note = el('p', 'cu-note', LOCALE.note);
    note.hidden = !moderation;
    notes.push(note);
    actions.appendChild(note);

    form.appendChild(fields);
    form.appendChild(trap);
    form.appendChild(message);
    form.appendChild(actions);

    function fail(text, focus) {
      message.hidden = false;
      message.textContent = text;
      if (focus) focus.focus();
    }

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var nickname = nameInput.value.trim();
      var email = emailInput.value.trim();
      var content = contentInput.value.trim();

      if (!nickname || !content) {
        fail(LOCALE.required, nickname ? contentInput : nameInput);
        return;
      }
      if (!EMAIL_RE.test(email)) {
        fail(LOCALE.emailInvalid, emailInput);
        return;
      }

      message.hidden = true;
      button.disabled = true;
      button.textContent = LOCALE.sending;

      request(HOST + '/api/comments', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          appId: APP_ID,
          pageId: PAGE_ID,
          pageUrl: PAGE_URL,
          pageTitle: PAGE_TITLE,
          parentId: isReply ? config.parent.id : null,
          nickname: nickname,
          email: email,
          content: content,
          website: trapInput.value,
        }),
      })
        .then(readJson)
        .then(function (out) {
          if (!out.res.ok) throw new Error(out.data.error || LOCALE.failed);
          var data = out.data;

          rememberName(nickname);
          if (data.token) rememberToken((data.comment && data.comment.id) || data.id, data.token);

          contentInput.value = '';
          // Uma única mensagem, no aviso geral: o formulário pode desaparecer
          // (respostas) e não vale a pena repetir o mesmo texto duas vezes.
          setStatus(
            data.pending
              ? isReply
                ? LOCALE.replyPending
                : LOCALE.pending
              : isReply
                ? LOCALE.replyPublished
                : LOCALE.published,
            'ok'
          );

          if (config.onSuccess) config.onSuccess(data, form);
          else if (!data.pending) loadComments();
        })
        .catch(function (err) {
          fail((err && err.message) || LOCALE.failed);
        })
        .finally(function () {
          button.disabled = false;
          button.textContent = submitLabel;
        });
    });

    return form;
  }

  function buildReply(parent) {
    var title = String(LOCALE.replyTo || 'Responder a {name}').replace('{name}', parent.nickname || '');
    return createForm({
      parent: parent,
      title: title,
      submitLabel: LOCALE.replySubmit,
      onSuccess: function (data, form) {
        if (form) form.remove();
        loadComments();
      },
    });
  }

  var form = createForm({});
  root.appendChild(form);
  thread.appendChild(root);

  loadComments();
})();
