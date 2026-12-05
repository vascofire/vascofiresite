// Avisos e moderação pelo Telegram.
//
// Opcional: sem TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID não se envia nada e os
// comentários funcionam na mesma. Usa a Bot API por HTTP (fetch), sem
// dependências. Os botões «Aprovar»/«Reprovar» viajam como callback_data e são
// tratados no webhook (ver lib/router.mjs); «Reprovar» apaga o comentário.
//
// O envio é feito a partir da fila (lib/outbox.mjs), para um aviso nunca se
// perder se a função terminar antes de o entregar.

import {
  SITE_URL,
  TELEGRAM_API_BASE,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_IDS,
} from './config.mjs';

export const telegramEnabled = Boolean(TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_IDS.length);

const TIMEOUT_MS = 8000;
const MAX_CONTENT = 1500;

const HEADINGS = {
  new: '💬 <b>Novo comentário</b>',
  reply: '💬 <b>Nova resposta</b>',
  edit: '✏️ <b>Comentário editado</b>',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncate(value, max) {
  const text = String(value ?? '').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function pageLink(pageUrl) {
  const base = SITE_URL.replace(/\/+$/, '');
  const raw = String(pageUrl || '');
  const pathname = raw.startsWith('http') ? raw.replace(/^https?:\/\/[^/]+/i, '') : raw;
  return `${base}${pathname.startsWith('/') ? pathname : `/${pathname}`}#comentarios`;
}

function formatDate(iso) {
  const date = new Date(iso || '');
  if (Number.isNaN(date.getTime())) return '';
  try {
    return date.toLocaleString('pt-PT', {
      timeZone: 'Europe/Lisbon',
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return date.toISOString();
  }
}

// Chama um método da Bot API e devolve o resultado com o motivo da falha.
// Nunca lança: uma falha do Telegram não pode impedir a publicação de um
// comentário. `permanent` separa os erros que se repetem sempre — chat errado,
// bot bloqueado, mensagem inválida — dos que podem passar (rede, 429, 5xx),
// para a fila poder desistir só dos primeiros.
export async function telegramRequest(method, payload) {
  if (!telegramEnabled) {
    return { ok: false, permanent: false, error: 'Telegram não configurado.' };
  }
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const raw = await res.text().catch(() => '');
    if (res.ok) {
      let result = null;
      try {
        result = raw ? JSON.parse(raw).result : null;
      } catch {
        result = null;
      }
      return { ok: true, permanent: false, error: '', result };
    }
    const detail = raw;
    const error = `${res.status} ${detail.slice(0, 200)}`.trim();
    console.error(`[telegram] ${method}: ${error}`);
    // 4xx é o próprio pedido que está mal (400 chat não encontrado, 403 bot
    // bloqueado, 404 chat inexistente): repetir dá o mesmo erro. 429 é só
    // ritmo, e 5xx pode passar.
    const permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
    return { ok: false, permanent, error };
  } catch (err) {
    console.error(`[telegram] ${method}: ${err.message}`);
    return { ok: false, permanent: false, error: err.message };
  }
}

export async function telegramCall(method, payload) {
  return (await telegramRequest(method, payload)).ok;
}

function inlineKeyboard(comment) {
  // Um comentário já publicado só pode ser eliminado; um pendente pode ser
  // aprovado ou reprovado.
  if (comment.status === 'approved') {
    return [[{ text: '🗑 Eliminar', callback_data: `reject:${comment.id}` }]];
  }
  return [
    [
      { text: '✅ Aprovar', callback_data: `approve:${comment.id}` },
      { text: '🚫 Reprovar', callback_data: `reject:${comment.id}` },
    ],
  ];
}

// Texto e botões do aviso, prontos a guardar na fila.
export function commentMessage(comment, kind = 'new') {
  const heading = HEADINGS[kind] || HEADINGS.new;
  const page = comment.pageTitle || comment.pageUrl || comment.pageId;
  const lines = [
    heading,
    '',
    `<b>${escapeHtml(comment.nickname)}</b>`,
    `📄 ${escapeHtml(truncate(page, 200))}`,
    `🔗 ${escapeHtml(pageLink(comment.pageUrl || comment.pageId))}`,
  ];
  const when = formatDate(comment.createdAt);
  if (when) lines.push(`🕒 ${escapeHtml(when)}`);
  if (comment.parentId) lines.push('↳ em resposta a um comentário');
  lines.push('', escapeHtml(truncate(comment.content, MAX_CONTENT)));
  if (comment.status !== 'approved') {
    lines.push('', kind === 'edit' ? '⏳ A edição aguarda aprovação.' : '⏳ À espera de aprovação.');
  }
  return { text: lines.join('\n'), keyboard: inlineKeyboard(comment) };
}

// Envia uma linha da fila para o chat a que se destina e diz por que falhou.
export async function sendTelegramMessage({ chatId, text, keyboard }) {
  if (!telegramEnabled) {
    return { ok: false, permanent: false, error: 'Telegram não configurado.' };
  }
  if (!chatId) return { ok: false, permanent: true, error: 'Chat de destino em falta.' };
  return telegramRequest('sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

// Responde ao clique do botão (o Telegram mostra um aviso breve).
export async function answerCallback(callbackId, message) {
  if (!callbackId) return false;
  return telegramCall('answerCallbackQuery', {
    callback_query_id: callbackId,
    text: truncate(message, 200),
  });
}

// Substitui o aviso original e retira os botões, para não se aprovar duas vezes.
// O texto que o Telegram devolve é texto simples (as etiquetas HTML já foram
// interpretadas no envio), por isso a edição não volta a usar parse_mode — um
// comentário com `<` ou `>` não estraga a mensagem.
export async function settleMessage(message, footer) {
  if (!telegramEnabled || !message || !message.chat || !message.message_id) return false;
  const base = String(message.text || '').slice(0, 3800);
  const ok = await telegramCall('editMessageText', {
    chat_id: message.chat.id,
    message_id: message.message_id,
    text: `${base}\n\n${truncate(footer, 200)}`,
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [] },
  });
  if (ok) return true;
  // Texto inalterável (mensagem antiga, conteúdo igual): pelo menos tira os botões.
  return telegramCall('editMessageReplyMarkup', {
    chat_id: message.chat.id,
    message_id: message.message_id,
    reply_markup: { inline_keyboard: [] },
  });
}

// Confirma, pela Bot API, que um chat existe e que o bot pode lá escrever.
// Serve para diagnosticar um TELEGRAM_CHAT_ID trocado: se devolver ok:false com
// 400, o id não é válido ou o bot não está no chat.
export async function getTelegramChat(chatId) {
  if (!telegramEnabled) {
    return { ok: false, error: 'Telegram não configurado.' };
  }
  if (!chatId) return { ok: false, error: 'Chat de destino em falta.' };
  const res = await telegramRequest('getChat', { chat_id: chatId });
  if (!res.ok) return { ok: false, error: res.error };
  const chat = res.result || {};
  return {
    ok: true,
    id: chat.id ?? chatId,
    type: chat.type || '',
    title: chat.title || chat.first_name || '',
    username: chat.username || null,
  };
}

// Texto do aviso de uma mensagem do formulário de contacto, pronto a guardar na
// fila. Não tem botões: a mensagem fica na caixa de entrada do painel e é
// marcada como lida a partir de lá.
export function formMessage(message) {
  const m = message || {};
  const name = m.name || '';
  const lines = [
    '📩 <b>Nova mensagem do formulário</b>',
    '',
    `<b>${escapeHtml(name || '(sem nome)')}</b>`,
  ];
  if (m.email) lines.push(`✉️ ${escapeHtml(m.email)}`);
  if (m.subject) lines.push(`📌 ${escapeHtml(truncate(m.subject, 120))}`);
  const page = m.pageTitle || m.pageUrl || m.formId || m.form_id;
  if (page) lines.push(`📄 ${escapeHtml(truncate(page, 200))}`);
  if (m.pageUrl) lines.push(`🔗 ${escapeHtml(pageLink(m.pageUrl))}`);
  const when = formatDate(m.createdAt || m.created_at);
  if (when) lines.push(`🕒 ${escapeHtml(when)}`);
  lines.push('', escapeHtml(truncate(m.message || m.content || '', MAX_CONTENT)));
  return { text: lines.join('\n'), keyboard: null };
}

export const formNotice = formMessage;
export const contactMessage = formMessage;
export const formTelegramMessage = formMessage;

// Valida o token do bot (getMe). Útil para confirmar que o token está certo.
export async function getTelegramMe() {
  if (!TELEGRAM_BOT_TOKEN) {
    return { ok: false, error: 'Token do bot em falta.' };
  }
  const res = await telegramRequest('getMe', {});
  if (!res.ok) return { ok: false, error: res.error };
  const me = res.result || {};
  return { ok: true, id: me.id, username: me.username || null, firstName: me.first_name || '' };
}
