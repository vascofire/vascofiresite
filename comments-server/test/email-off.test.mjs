// Sem FORM_MAILER_URL e FORM_MAILER_SECRET não há aviso por email: as
// mensagens ficam só na caixa de entrada do painel.
//
// Cada ficheiro de `node --test` corre num processo próprio, por isso o
// ambiente pode ficar vazio sem afetar os outros testes.

import assert from 'node:assert/strict';
import test from 'node:test';

delete process.env.FORM_MAILER_URL;
delete process.env.FORM_MAILER_SECRET;

const { emailEnabled, sendFormEmail } = await import('../lib/email.mjs');

test('sem FORM_MAILER_URL não há aviso por email', async () => {
  assert.equal(emailEnabled, false);
  assert.equal(await sendFormEmail({ name: 'Ana', message: 'Olá' }), false);
});
