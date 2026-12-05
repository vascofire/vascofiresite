// Testes do formulário de contacto e da caixa de entrada de mensagens.
//
// Sem rede e sem dependências: o router serve-se de um servidor HTTP local e a
// base de dados é um ficheiro JSON em os.tmpdir(). Corre com `npm test`.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const ADMIN = 'token-de-teste';
const SITE = 'http://site.test';

let api;
let base;
let dataDir;

function send(urlPath, { method = 'POST', body, origin = SITE, token, headers = {} } = {}) {
  const all = { ...headers };
  if (origin) all.origin = origin;
  if (body !== undefined) all['content-type'] = 'application/json';
  if (token) all.authorization = `Bearer ${token}`;
  return fetch(`${base}${urlPath}`, {
    method,
    headers: all,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function adminMessages(status = 'all') {
  const res = await send(`/api/admin/forms?status=${status}`, { method: 'GET', token: ADMIN });
  assert.equal(res.status, 200);
  const data = await res.json();
  return data.messages;
}

async function clearMessages() {
  for (const message of await adminMessages('all')) {
    const res = await send(`/api/admin/forms/${message.id}`, { method: 'DELETE', token: ADMIN });
    assert.equal(res.status, 200);
  }
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'comentarios-formulario-'));
  // A configuração lê o ambiente ao ser importada, por isso é importada aqui.
  process.env.DATA_DIR = dataDir;
  process.env.ADMIN_TOKEN = ADMIN;
  process.env.IP_HASH_SECRET = 'sal-de-teste';
  process.env.ALLOWED_ORIGINS = SITE;
  process.env.FORM_RATE_LIMIT = '2';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  // Sem URL do Worker nenhum teste envia um email a sério.
  delete process.env.FORM_MAILER_URL;
  delete process.env.FORM_MAILER_SECRET;

  const router = await import('../lib/router.mjs');
  api = http.createServer(router.createRequestListener());
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${api.address().port}`;
});

after(async () => {
  api.closeAllConnections?.();
  await new Promise((resolve) => api.close(resolve));
  await fs.rm(dataDir, { recursive: true, force: true });
});

test('um envio de fora do site é recusado', async () => {
  const outro = await send('/api/forms/contacto', {
    origin: 'http://outro.test',
    body: { name: 'Bisbilhoteiro', message: 'Olá' },
  });
  assert.equal(outro.status, 403);

  const semOrigem = await send('/api/forms/contacto', {
    origin: '',
    body: { name: 'Bisbilhoteiro', message: 'Olá' },
  });
  assert.equal(semOrigem.status, 403);

  assert.equal((await adminMessages('all')).length, 0, 'nada foi guardado');
});

test('o campo armadilha responde ok mas não guarda nada', async () => {
  const res = await send('/api/forms/contacto', {
    body: { name: 'Bot', message: 'spam', website: 'http://spam.test' },
  });
  assert.equal(res.status, 201);
  assert.equal((await adminMessages('all')).length, 0);
});

test('valida o nome, o email e a mensagem', async () => {
  await clearMessages();

  const semNome = await send('/api/forms/contacto', { body: { message: 'Olá' } });
  assert.equal(semNome.status, 400);

  const semTexto = await send('/api/forms/contacto', { body: { name: 'Ana' } });
  assert.equal(semTexto.status, 400);

  const emailMau = await send('/api/forms/contacto', {
    body: { name: 'Ana', email: 'ana-arroba-exemplo', message: 'Olá' },
  });
  assert.equal(emailMau.status, 400);

  assert.equal((await adminMessages('all')).length, 0, 'nada foi guardado');
});

test('guarda a mensagem e mostra-a na caixa de entrada', async () => {
  await clearMessages();

  const res = await send('/api/forms/contacto', {
    body: {
      name: 'Ana',
      email: 'ana@exemplo.pt',
      subject: 'Uma pergunta',
      message: 'Olá! Gostei do site.\nComo fez o tema?',
      pageUrl: `${SITE}/contactos/`,
      pageTitle: 'Contacto',
    },
  });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.ok, true);

  // A caixa de entrada exige o ADMIN_TOKEN.
  const semToken = await send('/api/admin/forms?status=unread', { method: 'GET', token: null });
  assert.equal(semToken.status, 401);
  const mauToken = await send('/api/admin/forms?status=unread', { method: 'GET', token: 'errado' });
  assert.equal(mauToken.status, 401);

  const unread = await adminMessages('unread');
  assert.equal(unread.length, 1);
  const [message] = unread;
  assert.equal(message.id, created.id);
  assert.equal(message.name, 'Ana');
  assert.equal(message.email, 'ana@exemplo.pt');
  assert.equal(message.subject, 'Uma pergunta');
  assert.match(message.message, /^Olá! Gostei do site\.\nComo fez o tema\?$/);
  assert.equal(message.pageTitle, 'Contacto');
  assert.equal(message.status, 'unread');
  assert.equal(message.formId, 'contacto');
  assert.equal('ipHash' in message, false, 'o hash do IP fica no servidor');
});

test('marca a mensagem como lida e apaga-a', async () => {
  await clearMessages();
  const created = await (
    await send('/api/forms/contacto', { body: { name: 'Rui', message: 'Olá' } })
  ).json();
  assert.equal((await adminMessages('unread')).length, 1);

  const invalid = await send(`/api/admin/forms/${created.id}`, {
    method: 'PATCH',
    token: ADMIN,
    body: { status: 'apagada' },
  });
  assert.equal(invalid.status, 400);

  const read = await send(`/api/admin/forms/${created.id}`, {
    method: 'PATCH',
    token: ADMIN,
    body: { status: 'read' },
  });
  assert.equal(read.status, 200);
  assert.equal((await read.json()).message.status, 'read');
  assert.equal((await adminMessages('unread')).length, 0);
  assert.equal((await adminMessages('read')).length, 1);

  const unreadAgain = await send(`/api/admin/forms/${created.id}`, {
    method: 'PATCH',
    token: ADMIN,
    body: { status: 'unread' },
  });
  assert.equal(unreadAgain.status, 200);
  assert.equal((await adminMessages('read')).length, 0);

  const removed = await send(`/api/admin/forms/${created.id}`, {
    method: 'DELETE',
    token: ADMIN,
  });
  assert.equal(removed.status, 200);
  assert.equal((await adminMessages('all')).length, 0);

  const missing = await send(`/api/admin/forms/${created.id}`, {
    method: 'DELETE',
    token: ADMIN,
  });
  assert.equal(missing.status, 404);
});

test('o limite por IP conta as mensagens da janela', async () => {
  await clearMessages();

  for (let i = 0; i < 2; i += 1) {
    const res = await send('/api/forms/contacto', {
      body: { name: `Ana ${i}`, message: 'Olá' },
    });
    assert.equal(res.status, 201, `a ${i + 1}.ª mensagem cabe no limite`);
  }

  const over = await send('/api/forms/contacto', {
    body: { name: 'Ana 3', message: 'Olá outra vez' },
  });
  assert.equal(over.status, 429);
  assert.equal(over.headers.get('retry-after'), '600');
  assert.equal((await adminMessages('all')).length, 2, 'a terceira não é guardada');
});

test('um id de mensagem que não é UUID é recusado', async () => {
  const patch = await send('/api/admin/forms/nao-e-um-uuid', {
    method: 'PATCH',
    token: ADMIN,
    body: { status: 'read' },
  });
  assert.equal(patch.status, 400);

  const deleted = await send('/api/admin/forms/nao-e-um-uuid', {
    method: 'DELETE',
    token: ADMIN,
  });
  assert.equal(deleted.status, 400);
});

test('método errado no formulário responde 405', async () => {
  const res = await send('/api/forms/contacto', { method: 'GET' });
  assert.equal(res.status, 405);
});
