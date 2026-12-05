// Fila dos avisos do Telegram.
//
// Gravar a fila antes de responder e só enviar depois dá as duas garantias ao
// mesmo tempo: o visitante não espera pelo Telegram e um aviso não se perde se
// a função for congelada logo após a resposta — a linha fica na base de dados
// e sai no flush seguinte (cada comentário novo, cada webhook do Telegram e o
// endpoint /api/notifications/flush, que pode ser chamado por um cron).

import crypto from 'node:crypto';
import { TELEGRAM_CHAT_IDS, TELEGRAM_RETRY_WINDOW_MS } from './config.mjs';
import { commentMessage, formMessage, sendTelegramMessage, telegramEnabled } from './telegram.mjs';
import {
  countTelegramMessages,
  dropTelegramMessage,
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

// Orçamento de tempo de um flush. Cada envio pode gastar até 8 s (o timeout da
// Bot API): com o Telegram lento, um lote grande ultrapassava o `maxDuration`
// da função na Vercel e morria a meio. O ciclo verifica o tempo entre avisos e,
// quando acaba, deixa os restantes para o próximo flush — a fila é durável, por
// isso parar não perde nada. O pior caso passa a ser o orçamento mais um envio
// (8 s + 8 s), abaixo do `maxDuration` de 30 s do vercel.json.
const FLUSH_BUDGET_MS = 8000;

// Um aviso por chat, com o texto e os botões já resolvidos nesse momento.
export async function queueCommentNotice(comment, kind = 'new') {
  if (!telegramEnabled || !comment) return 0;
  const { text, keyboard } = commentMessage(comment, kind);
  return enqueueTelegramMessages(
    TELEGRAM_CHAT_IDS.map((chatId) => ({ id: crypto.randomUUID(), chatId, text, keyboard }))
  );
}

// Aviso do Telegram para uma mensagem do formulário de contacto. A mensagem
// fica na caixa de entrada do painel; o aviso é só para chamar a atenção.
export async function queueFormNotice(message) {
  if (!telegramEnabled || !message) return 0;
  const { text, keyboard } = formMessage(message);
  return enqueueTelegramMessages(
    TELEGRAM_CHAT_IDS.map((chatId) => ({ id: crypto.randomUUID(), chatId, text, keyboard }))
  );
}

export const queueFormMessage = queueFormNotice;
export const queueFormMessageNotice = queueFormNotice;
export const queueContactNotice = queueFormNotice;

// Um flush de cada vez por instância, para não duplicar envios.
let flushing = null;

// `count` pede o tamanho da fila no fim: é um pedido à base de dados, por isso
// só quem mostra o resultado (o endpoint /api/notifications/flush) o pede.
export function flushTelegramQueue({ limit = 20, budgetMs = FLUSH_BUDGET_MS, count = false } = {}) {
  if (flushing) return flushing;
  flushing = runFlush({ limit, budgetMs, count }).finally(() => {
    flushing = null;
  });
  return flushing;
}

async function runFlush({ limit, budgetMs, count }) {
  const result = { sent: 0, failed: 0, dropped: 0 };

  if (telegramEnabled) {
    let rows = [];
    try {
      rows = await pendingTelegramMessages(limit);
    } catch (err) {
      console.error(`[telegram] não foi possível ler a fila: ${err.message}`);
    }

    const deadline = Date.now() + budgetMs;

    for (const row of rows) {
      // Orçamento esgotado: os restantes saem no próximo flush.
      if (budgetMs > 0 && Date.now() >= deadline) break;

      const delivery = await sendTelegramMessage(row);
      if (delivery.ok) {
        result.sent++;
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
          // Mantém a linha na base de dados, marcada como descartada, para o
          // erro ficar consultável (em /health e em telegram_outbox) em vez de
          // desaparecer.
          await dropTelegramMessage(row.id, attempts, delivery.error, firstFailedAt);
          result.dropped++;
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

    // Cada linha tratada conta como enviada ou falhada.
    const handled = result.sent + result.failed;
    if (handled < rows.length) {
      console.warn(
        `[telegram] orçamento de ${budgetMs} ms esgotado: ${rows.length - handled} aviso(s) ` +
          'ficam para o próximo flush.'
      );
    }
  }

  // Conta a fila toda (e não o lote lido), se pedido. Também com o Telegram
  // desligado: as linhas antigas continuam lá e o número tem de o dizer.
  if (count) {
    try {
      result.pending = await countTelegramMessages();
    } catch (err) {
      console.error(`[telegram] não foi possível contar a fila: ${err.message}`);
      result.pending = null;
    }
  }

  return result;
}
