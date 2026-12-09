/**
 * Testes do Worker que envia o aviso por email do formulário de contacto.
 *
 *   npm test                                  (na raiz)
 *   node --test form-mailer/worker.test.mjs
 *
 * Sem rede: o binding `send_email` é substituído por uma função falsa.
 */
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.mjs";

const FROM = "contacto@vascofire.eu.org";
const TO = "sitefire22@gmail.com";

function envWith(send) {
  return {
    FORM_SHARED_SECRET: "segredo-do-worker",
    FORM_EMAIL_FROM: FROM,
    FORM_NOTIFY_EMAIL: TO,
    EMAIL: { send },
  };
}

function request(path, { method = "POST", token = "segredo-do-worker", body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  return new Request(`https://mailer.exemplo.workers.dev${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const message = {
  name: "Ana",
  email: "ana@exemplo.pt",
  subject: "Uma pergunta",
  message: "Olá! Gostei do site.\nComo fez o tema?",
  pageUrl: "https://vascofire.eu.org/contactos/",
  pageTitle: "Contacto",
};

test("sem FORM_SHARED_SECRET o Worker falha fechado", async () => {
  let called = false;
  const env = {
    ...envWith(() => {
      called = true;
    }),
    FORM_SHARED_SECRET: "",
  };

  const res = await worker.fetch(request("/send", { body: message }), env);

  assert.equal(res.status, 503);
  assert.equal(called, false);
});

test("com o segredo errado (ou sem ele) responde 401 e não envia", async () => {
  let called = false;
  const send = () => {
    called = true;
  };

  const errado = await worker.fetch(
    request("/send", { token: "outro-segredo", body: message }),
    envWith(send)
  );
  assert.equal(errado.status, 401);

  const semToken = await worker.fetch(
    request("/send", { token: null, body: message }),
    envWith(send)
  );
  assert.equal(semToken.status, 401);

  assert.equal(called, false);
});

test("um pedido válido envia o aviso ao destino", async () => {
  const sent = [];
  const res = await worker.fetch(
    request("/send", { body: message }),
    envWith(async (payload) => {
      sent.push(payload);
    })
  );

  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
  assert.equal(sent.length, 1);

  const [payload] = sent;
  assert.equal(payload.from, FROM);
  assert.equal(payload.to, TO);
  assert.equal(payload.replyTo, "ana@exemplo.pt", "responder ao aviso responde ao visitante");
  assert.match(payload.subject, /^\[Contacto\] Uma pergunta — Ana$/);
  assert.match(payload.text, /Nome: Ana/);
  assert.match(payload.text, /Página: Contacto — https:\/\/vascofire\.eu\.org\/contactos\//);
  assert.match(payload.text, /Como fez o tema\?/);
  assert.match(
    payload.html,
    /<p>Olá! Gostei do site\.<br>Como fez o tema\?<\/p>/,
    "as quebras de linha do texto ficam no HTML"
  );
});

test("sem email do visitante não há Reply-To", async () => {
  const sent = [];
  const res = await worker.fetch(
    request("/send", { body: { ...message, email: "" } }),
    envWith(async (payload) => {
      sent.push(payload);
    })
  );

  assert.equal(res.status, 200);
  assert.equal("replyTo" in sent[0], false);
  assert.match(sent[0].text, /Email: \(não deixou\)/);
});

test("o HTML do visitante não é interpretado", async () => {
  const sent = [];
  await worker.fetch(
    request("/send", { body: { ...message, message: "<b>ola</b> & <script>" } }),
    envWith(async (payload) => {
      sent.push(payload);
    })
  );

  assert.match(sent[0].html, /&lt;b&gt;ola&lt;\/b&gt; &amp; &lt;script&gt;/);
  assert.equal(sent[0].html.includes("<b>ola</b>"), false);
  assert.match(sent[0].text, /<b>ola<\/b> & <script>/, "o texto simples fica tal como escrito");
});

test("um destino por verificar responde 403", async () => {
  const res = await worker.fetch(
    request("/send", { body: message }),
    envWith(async () => {
      throw Object.assign(new Error("recipient not allowed"), {
        code: "E_RECIPIENT_PLAN_RESTRICTED",
      });
    })
  );

  assert.equal(res.status, 403);
});

test("uma falha do binding responde 502", async () => {
  const res = await worker.fetch(
    request("/send", { body: message }),
    envWith(async () => {
      throw new Error("ligação cortada");
    })
  );

  assert.equal(res.status, 502);
});

test("quebras de linha no nome e no assunto não entram nos cabeçalhos", async () => {
  const sent = [];
  const res = await worker.fetch(
    request("/send", {
      body: {
        ...message,
        name: "Ana\r\nBcc: vitima@exemplo.pt",
        subject: "Oi\nX-Custom: injetado",
      },
    }),
    envWith(async (payload) => {
      sent.push(payload);
    })
  );

  assert.equal(res.status, 200);
  assert.equal(sent.length, 1);
  const [payload] = sent;
  assert.equal(/[\r\n]/.test(payload.subject), false, "o assunto não leva CR nem LF");
  assert.equal(
    payload.subject,
    "[Contacto] Oi X-Custom: injetado — Ana Bcc: vitima@exemplo.pt"
  );
  assert.equal(payload.text.includes("\r"), false);
});

test("o estado público não mostra os endereços nem o segredo", async () => {
  const res = await worker.fetch(
    request("/", { method: "GET", token: null }),
    envWith(async () => {})
  );

  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.match(raw, /"ready":true/);
  assert.equal(raw.includes(TO), false);
  assert.equal(raw.includes("segredo-do-worker"), false);

  const desconhecida = await worker.fetch(
    request("/nao-existe", { body: {} }),
    envWith(async () => {})
  );
  assert.equal(desconhecida.status, 404);
});
