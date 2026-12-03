// Testes da fila dos avisos do Telegram (lib/outbox.mjs).
//
// Sem rede e sem dependências: uma Bot API falsa responde por chat e um
// ficheiro JSON em os.tmpdir() faz de base de dados. Corre com `npm test`.

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, afterEach, before, test } from 'node:test';

let api;
let dataDir;
let store;
let outbox;
let telegram;

function row(chatId) {
  return { id: crypto.randomUUID(), chatId, text: `aviso para ${chatId}`, keyboard: null };
}

async function queued(id) {
  const rows = await store.pendingTelegramMessages(1000);
  return rows.some((r) => r.id === id);
}

before(async () => {
  // Bot API falsa: o comportamento depende do chat de destino.
  api = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body || '{}');
    const chat = String(payload.chat_id);
    const methodName = (req.url || '').split('/').pop().split('?')[0];
    const reply = (status, extra) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: status === 200, ...extra }));
    };
    if (methodName === 'getChat') {
      if (chat === 'wrong' || chat === 'blocked') {
        return reply(400, { description: 'Bad Request: chat not found' });
      }
      return reply(200, { result: { id: chat, type: 'supergroup', title: 'Grupo de Teste' } });
    }
    if (methodName === 'getMe') {
      return reply(200, { result: { id: 123, username: 'test_bot', first_name: 'TestBot' } });
    }
    if (chat === 'slow') return setTimeout(() => reply(200, { result: { message_id: 1 } }), 400);
    if (chat === 'wrong') return reply(400, { description: 'Bad Request: chat not found' });
    if (chat === 'blocked') return reply(403, { description: 'Forbidden: bot was blocked' });
    if (chat === 'flaky') return reply(500, { description: 'Internal Server Error' });
    return reply(200, { result: { message_id: 1 } });
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));

  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'comentarios-fila-'));
  // A configuração lê o ambiente ao ser importada, por isso é importada aqui.
  process.env.DATA_DIR = dataDir;
  process.env.TELEGRAM_BOT_TOKEN = 'test-token';
  process.env.TELEGRAM_CHAT_ID = 'ok';
  process.env.TELEGRAM_API_BASE = `http://127.0.0.1:${api.address().port}`;
  store = await import('../lib/store.mjs');
  outbox = await import('../lib/outbox.mjs');
  telegram = await import('../lib/telegram.mjs');
});

// Cada teste começa com a fila vazia: as linhas que falham são dadas como
// antigas e o flush seguinte descarta-as.
afterEach(async () => {
  for (let pass = 0; pass < 5; pass++) {
    const rows = await store.pendingTelegramMessages(1000);
    if (!rows.length) return;
    const old = new Date(Date.now() - 3600_000).toISOString();
    for (const pending of rows) {
      await store.recordTelegramFailure(pending.id, Math.max(3, pending.attempts || 0), 'limpeza', old);
    }
    await outbox.flushTelegramQueue({ limit: 1000, budgetMs: 0 });
  }
});

after(async () => {
  api.closeAllConnections?.();
  await new Promise((resolve) => api.close(resolve));
  await fs.rm(dataDir, { recursive: true, force: true });
});

test('um erro definitivo é descartado à primeira', async () => {
  const wrong = row('wrong');
  const blocked = row('blocked');
  const ok = row('ok');
  await store.enqueueTelegramMessages([wrong, blocked, ok]);

  const result = await outbox.flushTelegramQueue({ limit: 20, count: true });

  assert.equal(result.sent, 1, 'o aviso do chat bom chega');
  assert.equal(result.dropped, 2, '400 e 403 não se repetem');
  assert.equal(result.pending, 0, 'a fila fica vazia');
  assert.equal(await queued(wrong.id), false);
  assert.equal(await queued(blocked.id), false);
  assert.equal(await queued(ok.id), false);
  // O erro permanente fica consultável (rasto), em vez de desaparecer.
  const lastError = await store.lastTelegramError();
  assert.ok(lastError, 'o erro descartado deixa rasto consultável');
  assert.match(String(lastError.error), /40[03]/);
});

test('conta as tentativas e mantém o aviso dentro da janela', async () => {
  const flaky = row('flaky');
  await store.enqueueTelegramMessages([flaky]);

  const first = await outbox.flushTelegramQueue({ limit: 20, count: true });
  assert.equal(first.dropped, 0);
  assert.equal(first.pending, 1);
  const failedSince = (await store.pendingTelegramMessages(20))[0].firstFailedAt;
  assert.ok(failedSince, 'o início da série fica gravado');

  // É este erro que o /health mostra.
  const lastError = await store.lastTelegramError();
  assert.match(String(lastError && lastError.error), /500/);
  assert.equal(lastError.attempts, 1);
  assert.equal(lastError.since, failedSince);

  for (const attempt of [2, 3]) {
    const result = await outbox.flushTelegramQueue({ limit: 20 });
    assert.equal(result.dropped, 0, `não descarta na ${attempt}.ª tentativa`);
    assert.equal('pending' in result, false, 'sem pedido, não conta a fila');
    const [pending] = await store.pendingTelegramMessages(20);
    assert.equal(pending.id, flaky.id);
    assert.equal(pending.attempts, attempt);
    assert.equal(pending.firstFailedAt, failedSince, 'a série não recomeça a cada falha');
  }
});

test('um aviso novo passa à frente dos que já falharam', async () => {
  const old = row('flaky');
  await store.enqueueTelegramMessages([old]);
  await outbox.flushTelegramQueue({ limit: 20 });

  const fresh = row('ok');
  await store.enqueueTelegramMessages([fresh]);
  assert.equal((await store.pendingTelegramMessages(20))[0].id, fresh.id);

  const result = await outbox.flushTelegramQueue({ limit: 20 });
  assert.equal(result.sent, 1, 'o aviso novo é entregue');
  assert.equal(result.dropped, 0);
  assert.equal(await queued(fresh.id), false);
  assert.equal(await queued(old.id), true, 'o avariado continua à espera');
});

test('descarta quando as tentativas e a janela acabam', async () => {
  const old = row('flaky');
  await store.enqueueTelegramMessages([old]);
  // Já falhou duas vezes, a primeira há 31 minutos: a próxima tentativa fecha a série.
  await store.recordTelegramFailure(old.id, 2, 'já falhou', new Date(Date.now() - 31 * 60_000).toISOString());

  const result = await outbox.flushTelegramQueue({ limit: 20, count: true });

  assert.equal(result.dropped, 1);
  assert.equal(result.pending, 0);
  assert.equal(await queued(old.id), false);
});

test('pending conta a fila toda, não o lote deste flush', async () => {
  await store.enqueueTelegramMessages([row('flaky'), row('flaky'), row('flaky'), row('flaky'), row('flaky')]);

  const result = await outbox.flushTelegramQueue({ limit: 2, count: true });

  assert.equal(result.sent, 0);
  assert.equal(result.dropped, 0);
  assert.equal(result.pending, 5, 'as cinco continuam na fila');
});

test('o orçamento de tempo pára entre avisos', async () => {
  const slow = [row('slow'), row('slow'), row('slow')];
  await store.enqueueTelegramMessages(slow);

  const result = await outbox.flushTelegramQueue({ limit: 20, budgetMs: 150, count: true });

  assert.equal(result.sent, 1, 'só um envio coube no orçamento');
  assert.equal(result.pending, 2, 'as restantes ficam para o próximo flush');
  assert.equal(await queued(slow[0].id), false);
  assert.equal(await queued(slow[1].id), true);
  assert.equal(await queued(slow[2].id), true);
});

test('getChat confirma um chat válido e falha num inválido', async () => {
  const okChat = await telegram.getTelegramChat('ok');
  assert.equal(okChat.ok, true);
  assert.equal(okChat.title, 'Grupo de Teste');

  const badChat = await telegram.getTelegramChat('wrong');
  assert.equal(badChat.ok, false);
  assert.match(badChat.error, /400/);

  const me = await telegram.getTelegramMe();
  assert.equal(me.ok, true);
  assert.equal(me.username, 'test_bot');
});
