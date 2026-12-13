// Testes da newsletter própria (fase 1): inscrição, cancelamento e exportação.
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
const SECRET = 'segredo-da-newsletter-de-teste';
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

async function subscribe(email, extra = {}) {
  const { ip, ...rest } = extra;
  const res = await send('/api/newsletter/subscribe', {
    body: { email, pageUrl: `${SITE}/assinar/`, ...rest },
    headers: ip ? { 'x-forwarded-for': ip } : {},
  });
  return { res, data: await res.json().catch(() => ({})) };
}

async function adminList(status = 'active') {
  const res = await send(`/api/admin/newsletter?status=${status}`, { method: 'GET', token: ADMIN });
  assert.equal(res.status, 200);
  return res.json();
}


before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'newsletter-teste-'));
  process.env.DATA_DIR = dataDir;
  process.env.ADMIN_TOKEN = ADMIN;
  process.env.IP_HASH_SECRET = 'sal-de-teste';
  process.env.ALLOWED_ORIGINS = SITE;
  process.env.SITE_URL = SITE;
  process.env.NEWSLETTER_TOKEN_SECRET = SECRET;
  process.env.NEWSLETTER_RATE_LIMIT = '3';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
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

test('inscrever guarda em minúsculas e devolve a ligação de cancelamento', async () => {
  const { res, data } = await subscribe('Ana@Exemplo.PT');
  assert.equal(res.status, 201);
  assert.equal(data.ok, true);
  assert.match(data.unsubscribeUrl, /\/api\/newsletter\/unsubscribe\?token=/);

  const active = await adminList('active');
  assert.equal(active.total, 1);
  const [sub] = active.subscribers;
  assert.equal(sub.email, 'ana@exemplo.pt');
  assert.equal(sub.estado, 'ativo');
  assert.equal('tokenHash' in sub, false, 'o hash do token fica no servidor');
  assert.equal('ipHash' in sub, false, 'o hash do IP fica no servidor');
});

test('inscrever outra vez não duplica e mantém um token', async () => {
  const { data: first } = await subscribe('ana@exemplo.pt');
  const { res, data: second } = await subscribe('ANA@exemplo.pt');
  assert.equal(res.status, 201);
  assert.equal(second.unsubscribeUrl, first.unsubscribeUrl, 'o token é o mesmo para o mesmo email');

  const active = await adminList('active');
  assert.equal(active.total, 1);
});

test('cancelar com a ligação marca cancelado e some da exportação', async () => {
  const { data } = await subscribe('rui@exemplo.pt');
  const token = new URL(data.unsubscribeUrl).searchParams.get('token');
  assert.ok(token);

  const page = await send(`/api/newsletter/unsubscribe?token=${token}`, { method: 'GET', origin: '' });
  assert.equal(page.status, 200);
  assert.match(await page.text(), /cancelada/i);

  const active = await adminList('active');
  assert.equal(active.subscribers.some((s) => s.email === 'rui@exemplo.pt'), false);
  const cancelled = await adminList('cancelled');
  assert.equal(cancelled.subscribers.some((s) => s.email === 'rui@exemplo.pt'), true);
  assert.ok(cancelled.subscribers.find((s) => s.email === 'rui@exemplo.pt').cancelledAt);

  // Cancelar outra vez com a mesma ligação não falha.
  const again = await send(`/api/newsletter/unsubscribe?token=${token}`, { method: 'GET', origin: '' });
  assert.equal(again.status, 200);
});

test('uma ligação inválida não cancela ninguém', async () => {
  const page = await send('/api/newsletter/unsubscribe?token=inventado', { method: 'GET', origin: '' });
  assert.equal(page.status, 404);
  assert.match(await page.text(), /inválida/i);
});

test('a exportação CSV traz só os ativos, com email e ligação', async () => {
  await subscribe('maria@exemplo.pt');
  const res = await send('/api/admin/newsletter?status=active&format=csv', { method: 'GET', token: ADMIN });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/csv; charset=utf-8');
  const csv = await res.text();
  assert.equal(csv.split('\r\n')[0], 'email,unsubscribe_url');
  assert.match(csv, /"maria@exemplo\.pt","https?:\/\/[^"]+\/api\/newsletter\/unsubscribe\?token=[^"]+"/);
  assert.equal(/rui@exemplo\.pt/.test(csv), false, 'cancelados ficam fora da exportação');

  const semToken = await send('/api/admin/newsletter?format=csv', { method: 'GET', token: null });
  assert.equal(semToken.status, 401);
});

test('a origem com www do SITE_URL também é autorizada', async () => {
  const res = await send('/api/newsletter/subscribe', {
    origin: 'http://www.site.test',
    body: { email: 'www@exemplo.pt', pageUrl: 'http://www.site.test/assinar/' },
    headers: { 'x-forwarded-for': '198.51.100.77' },
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);

  const active = await adminList('active');
  assert.equal(active.subscribers.some((s) => s.email === 'www@exemplo.pt'), true);
});

test('o envio normal de formulário HTML também inscreve', async () => {
  const body = new URLSearchParams({ email: 'formulario@exemplo.pt', pageUrl: `${SITE}/assinar/` });
  const res = await fetch(`${base}/api/newsletter/subscribe`, {
    method: 'POST',
    headers: { origin: SITE, 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-for': '198.51.100.88' },
    body: body.toString(),
  });
  assert.equal(res.status, 201);
  assert.equal((await res.json()).ok, true);

  const active = await adminList('active');
  assert.equal(active.subscribers.some((s) => s.email === 'formulario@exemplo.pt'), true);
});

test('origem errada, armadilha e email inválido são recusados sem guardar', async () => {
  const outro = await send('/api/newsletter/subscribe', {
    origin: 'http://outro.test',
    body: { email: 'x@exemplo.pt' },
  });
  assert.equal(outro.status, 403);

  const armadilha = await subscribe('bot@exemplo.pt', { website: 'http://spam.test' });
  assert.equal(armadilha.res.status, 201);

  const invalido = await subscribe('nao-e-um-email');
  assert.equal(invalido.res.status, 400);

  const active = await adminList('active');
  assert.equal(active.subscribers.some((s) => s.email === 'x@exemplo.pt'), false);
  assert.equal(active.subscribers.some((s) => s.email === 'bot@exemplo.pt'), false);
});

test('o limite por IP corta depois de três inscrições novas', async () => {
  for (let i = 0; i < 3; i += 1) {
    const { res } = await subscribe(`pessoa${i}@exemplo.pt`, { ip: '198.51.100.9' });
    assert.equal(res.status, 201, `a ${i + 1}.ª inscrição cabe no limite`);
  }
  const over = await subscribe('pessoa4@exemplo.pt', { ip: '198.51.100.9' });
  assert.equal(over.res.status, 429);
  assert.equal(over.res.headers.get('retry-after'), '600');
});
