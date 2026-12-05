// Testes da entrega do aviso por email do formulário de contacto.
//
// Sem rede: um servidor HTTP local faz de Worker `form-mailer` e guarda o
// pedido. Corre com `npm test`.

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';

let mailer;
let email;
let status = 200;
const received = [];

before(async () => {
  mailer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      received.push({
        method: req.method,
        url: req.url,
        authorization: req.headers.authorization || '',
        body: raw ? JSON.parse(raw) : null,
      });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: status === 200 }));
    });
  });
  await new Promise((resolve) => mailer.listen(0, '127.0.0.1', resolve));
  // A configuração é lida ao importar, por isso o import vem depois de se saber
  // o endereço do servidor (com barra no fim, para testar que é removida).
  process.env.FORM_MAILER_URL = `http://127.0.0.1:${mailer.address().port}/`;
  process.env.FORM_MAILER_SECRET = 'segredo-do-worker';
  email = await import('../lib/email.mjs');
});

after(async () => {
  mailer.closeAllConnections?.();
  await new Promise((resolve) => mailer.close(resolve));
});

const message = {
  id: '00000000-0000-4000-8000-000000000000',
  name: 'Ana',
  email: 'ana@exemplo.pt',
  subject: 'Uma pergunta',
  message: 'Olá! Gostei do site.\nComo fez o tema?',
  pageUrl: 'https://vascofire.eu.org/contactos/',
  pageTitle: 'Contacto',
};

test('o aviso segue para o Worker com o segredo e os campos do formulário', async () => {
  received.length = 0;
  status = 200;

  assert.equal(email.emailEnabled, true);
  assert.equal(await email.sendFormEmail(message), true);
  assert.equal(received.length, 1);

  const [sent] = received;
  assert.equal(sent.method, 'POST');
  assert.equal(sent.url, '/send', 'a barra no fim de FORM_MAILER_URL não fica no caminho');
  assert.equal(sent.authorization, 'Bearer segredo-do-worker');
  assert.deepEqual(sent.body, {
    name: 'Ana',
    email: 'ana@exemplo.pt',
    subject: 'Uma pergunta',
    message: 'Olá! Gostei do site.\nComo fez o tema?',
    pageUrl: 'https://vascofire.eu.org/contactos/',
    pageTitle: 'Contacto',
  });
});

test('sem email do visitante o pedido vai sem endereço', async () => {
  received.length = 0;

  assert.equal(await email.sendFormEmail({ ...message, email: '' }), true);
  assert.equal(received[0].body.email, '');
});

test('um Worker que recusa não faz falhar o formulário', async () => {
  received.length = 0;
  status = 502;

  assert.equal(await email.sendFormEmail(message), false);
  assert.equal(received.length, 1, 'o pedido foi feito');
});

// Depois deste teste o servidor fica fechado: é o último do ficheiro.
test('um Worker inacessível não faz falhar o formulário', async () => {
  await new Promise((resolve) => mailer.close(resolve));

  assert.equal(await email.sendFormEmail(message), false);
});
