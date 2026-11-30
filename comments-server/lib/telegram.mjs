// Avisos e moderação pelo Telegram.
//
// Opcional: sem TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID não se envia nada e os
// comentários funcionam na mesma. Usa a Bot API por HTTP (fetch), sem
// dependências. Os botões «Aprovar»/«Reprovar» viajam como callback_data e são
// tratados no webhook (ver lib/router.mjs); «Reprovar» apaga o comentário.

import {
  SITE_URL,
  TELEGRAM_API_BASE,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_CHAT_IDS,
} from './config.mjs';

export const telegramEnabled = Boolean(TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_IDS.length);

const TIMEOUT_MS = 8000;
const MAX_CONTENT = 1500;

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

// Chama um método da Bot API. Nunca lança: uma falha do Telegram não pode
// impedir a publicação de um comentário.
export async function telegramCall(method, payload) {
  if (!telegramEnabled) return false;
  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error(`[telegram] ${method} ${res.status}: ${detail.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[telegram] ${method}: ${err.message}`);
    return false;
  }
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

function messageText(comment) {
  const page = comment.pageTitle || comment.pageUrl || comment.pageId;
  const lines = [
    comment.parentId ? '💬 <b>Nova resposta</b>' : '💬 <b>Novo comentário</b>',
    '',
    `<b>${escapeHtml(comment.nickname)}</b> · ${escapeHtml(comment.email || 'sem email')}`,
    `📄 ${escapeHtml(truncate(page, 200))}`,
    `🔗 ${escapeHtml(pageLink(comment.pageUrl || comment.pageId))}`,
  ];
  const when = formatDate(comment.createdAt);
  if (when) lines.push(`🕒 ${escapeHtml(when)}`);
  if (comment.parentId) lines.push('↳ em resposta a um comentário');
  lines.push('', escapeHtml(truncate(comment.content, MAX_CONTENT)));
  if (comment.status !== 'approved') lines.push('', '⏳ À espera de aprovação.');
  return lines.join('\n');
}

// Avisa no Telegram que chegou um comentário, com os botões de moderação.
export async function notifyNewComment(comment) {
  if (!telegramEnabled || !comment) return false;
  const payload = {
    text: messageText(comment),
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: inlineKeyboard(comment) },
  };
  const results = await Promise.all(
    TELEGRAM_CHAT_IDS.map((chatId) => telegramCall('sendMessage', { ...payload, chat_id: chatId }))
  );
  return results.some(Boolean);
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
