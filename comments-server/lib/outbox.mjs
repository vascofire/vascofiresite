// Fila dos avisos do Telegram.
//
// Gravar a fila antes de responder e só enviar depois dá as duas garantias ao
// mesmo tempo: o visitante não espera pelo Telegram e um aviso não se perde se
// a função for congelada logo após a resposta — a linha fica na base de dados
// e sai no flush seguinte (cada comentário novo, cada webhook do Telegram e o
// endpoint /api/notifications/flush, que pode ser chamado por um cron).

import crypto from 'node:crypto';
import { TELEGRAM_CHAT_IDS, TELEGRAM_RETRY_WINDOW_MS } from './config.mjs';
import { commentMessage, sendTelegramMessage, telegramEnabled } from './telegram.mjs';
import {
  enqueueTelegramMessages,
  pendingTelegramMessages,
  recordTelegramFailure,
  removeTelegramMessage,
} from './store.mjs';

// Tentativas antes de desistir de um aviso. Um chat mal configurado (id errado,
// bot removido do grupo) falha em todas: sem limite, as linhas antigas ocupavam
// o limite do flush e os avisos novos ficavam presos atrás delas.
const MAX_ATTEMPTS = 3;

// Mas as tentativas sozinhas não chegam: a fila é esvaziada a cada comentário
// novo, a cada webhook do Telegram, pelo cron e por um `flush` à mão, o que
// gasta as três em segundos. Um apagão curto do Telegram deitaria fora os
// avisos que a fila existe para guardar, por isso o descarte exige também que
// a série de falhas dure TELEGRAM_RETRY_WINDOW_MS (30 minutos por omissão,
// configurável em TELEGRAM_RETRY_WINDOW_MIN).

// Um aviso por chat, com o texto e os botões já resolvidos nesse momento.
export async function queueCommentNotice(comment, kind = 'new') {
  if (!telegramEnabled || !comment) return 0;
  const { text, keyboard } = commentMessage(comment, kind);
  return enqueueTelegramMessages(
    TELEGRAM_CHAT_IDS.map((chatId) => ({ id: crypto.randomUUID(), chatId, text, keyboard }))
  );
}

// Um flush de cada vez por instância, para não duplicar envios.
let flushing = null;

export function flushTelegramQueue({ limit = 20 } = {}) {
  if (flushing) return flushing;
  flushing = runFlush(limit).finally(() => {
    flushing = null;
  });
  return flushing;
}

async function runFlush(limit) {
  const result = { sent: 0, failed: 0, dropped: 0, pending: 0 };
  if (!telegramEnabled) return result;

  let rows = [];
  try {
    rows = await pendingTelegramMessages(limit);
  } catch (err) {
    console.error(`[telegram] não foi possível ler a fila: ${err.message}`);
    return result;
  }

  result.pending = rows.length;
  for (const row of rows) {
    const delivery = await sendTelegramMessage(row);
    if (delivery.ok) {
      result.sent++;
      result.pending--;
      try {
        await removeTelegramMessage(row.id);
      } catch (err) {
        // Já foi enviado; se a remoção falhar, o próximo flush repete o aviso.
        console.error(`[telegram] aviso ${row.id} enviado mas não removido da fila: ${err.message}`);
      }
      continue;
    }

    result.failed++;
    const attempts = (row.attempts || 0) + 1;
    // O instante da primeira falha da série; uma data inválida conta como
    // agora, para o aviso não ser descartado por engano.
    const failedSince = Date.parse(row.firstFailedAt || '');
    const firstFailedAt = Number.isFinite(failedSince)
      ? new Date(failedSince).toISOString()
      : new Date().toISOString();
    const outOfTime =
      Number.isFinite(failedSince) && Date.now() - failedSince >= TELEGRAM_RETRY_WINDOW_MS;
    // Um erro definitivo (chat errado, bot bloqueado) não melhora com o tempo;
    // os restantes só saem depois de MAX_ATTEMPTS tentativas e de a falha já
    // durar TELEGRAM_RETRY_WINDOW_MS.
    const drop = delivery.permanent || (attempts >= MAX_ATTEMPTS && outOfTime);
    try {
      if (drop) {
        await removeTelegramMessage(row.id);
        result.dropped++;
        result.pending--;
        const minutes = Math.round((Date.now() - Date.parse(firstFailedAt)) / 60000);
        console.warn(
          `[telegram] aviso ${row.id} para o chat ${row.chatId} descartado ` +
            `após ${attempts} tentativa(s) em ${minutes} min: ${delivery.error}`
        );
      } else {
        await recordTelegramFailure(row.id, attempts, delivery.error, firstFailedAt);
      }
    } catch (err) {
      console.error(`[telegram] não foi possível registar a falha do aviso ${row.id}: ${err.message}`);
    }
  }
  return result;
}
