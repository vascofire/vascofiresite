// Testes das proteções do serviço: estado público sem configuração, CORS a
// falhar fechado e o painel de moderação sem cache partilhada.
//
// Corre com `npm test`. A configuração lê o ambiente ao ser importada, por isso
// o ambiente é definido antes do `import()`.

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const SITE = 'http://site.test';

let api;
let base;
let dataDir;

function send(urlPath, { method = 'GET', origin = SITE, body } = {}) {
  const headers = {};
  if (origin) headers.origin = origin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'comentarios-seguranca-'));
  process.env.DATA_DIR = dataDir;
  process.env.ALLOWED_ORIGINS = SITE;
  // Sem IP_HASH_SECRET e sem ADMIN_TOKEN (que serve de reserva) e sem Supabase:
  // o serviço tem de recusar os envios, em vez de guardar um hash com um sal
  // previsível.
  delete process.env.IP_HASH_SECRET;
  delete process.env.ADMIN_TOKEN;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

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

test('/health não expõe as origens nem o último erro do Telegram', async () => {
  const res = await send('/health');
  assert.equal(res.status, 200);

  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(typeof data.comments, 'number');
  assert.equal('origins' in data, false, 'a lista de origens fica na administração');
  assert.equal('telegramLastError' in data, false, 'o erro e o chat ficam na administração');
});

test('sem IP_HASH_SECRET os comentários são recusados', async () => {
  const res = await send('/api/comments', {
    method: 'POST',
    body: { pageId: '/artigo/', nickname: 'Ana', content: 'Olá' },
  });
  assert.equal(res.status, 503);
});

test('sem IP_HASH_SECRET o formulário é recusado', async () => {
  const res = await send('/api/forms/contacto', {
    method: 'POST',
    body: { name: 'Ana', message: 'Olá' },
  });
  assert.equal(res.status, 503);
});

test('um envio de origem desconhecida é recusado (CORS falha fechado)', async () => {
  const res = await send('/api/comments', {
    method: 'POST',
    origin: 'http://outro.test',
    body: { pageId: '/artigo/', nickname: 'Ana', content: 'Olá' },
  });
  assert.equal(res.status, 403);

  const semOrigem = await send('/api/comments', {
    method: 'POST',
    origin: '',
    body: { pageId: '/artigo/', nickname: 'Ana', content: 'Olá' },
  });
  assert.equal(semOrigem.status, 403);
});

test('só a origem configurada recebe o cabeçalho CORS', async () => {
  const allowed = await send('/api/comments?pageId=/artigo/');
  assert.equal(allowed.headers.get('access-control-allow-origin'), SITE);

  const outro = await send('/api/comments?pageId=/artigo/', { origin: 'http://outro.test' });
  assert.equal(outro.headers.get('access-control-allow-origin'), null);
});

test('o painel de moderação não é guardado em cache partilhada', async () => {
  const res = await send('/admin');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.match(await res.text(), /Moderação de comentários/);
});

test('o widget continua a ser servido com cache pública', async () => {
  const res = await send('/');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=300');
});
