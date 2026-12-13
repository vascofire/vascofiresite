/**
 * Testes do proxy OAuth do login do CMS.
 *
 *   npm test                                     (na raiz)
 *   node --test cms-oauth/worker.test.mjs
 *
 * Não há rede: o pedido ao GitHub é substituído por um fetch falso.
 */
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import worker from "./worker.mjs";

const ENV = {
  GITHUB_CLIENT_ID: "cid",
  GITHUB_CLIENT_SECRET: "segredo",
  ALLOWED_ORIGINS: "https://vascofiresite.pages.dev/",
};

const WORKER = "https://oauth.exemplo.workers.dev";

const request = (path, headers = {}) => new Request(`${WORKER}${path}`, { headers });

const json = (body) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

// O mesmo state que o Worker emite: valor aleatório + HMAC do client secret.
async function stateFor(secret, nonce) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(nonce)));
  return `${nonce}.${Buffer.from(mac).toString("base64url")}`;
}

async function withFetch(impl, run) {
  const real = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await run();
  } finally {
    globalThis.fetch = real;
  }
}

test("/auth sem client id responde 500 e não redireciona", async () => {
  const res = await worker.fetch(request("/auth"), {});

  assert.equal(res.status, 500);
  assert.equal(res.headers.get("location"), null);
});

test("/auth sem ALLOWED_ORIGINS responde 500 (falha fechado)", async () => {
  const res = await worker.fetch(
    request("/auth?provider=github"),
    { GITHUB_CLIENT_ID: "cid", GITHUB_CLIENT_SECRET: "segredo" }
  );

  assert.equal(res.status, 500);
  assert.equal(res.headers.get("location"), null);
});

test("/auth redireciona para o GitHub com o endereço de retorno, o scope e o state", async () => {
  const res = await worker.fetch(request("/auth?provider=github"), ENV);

  assert.equal(res.status, 302);

  const location = new URL(res.headers.get("location"));
  assert.equal(location.origin + location.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(location.searchParams.get("client_id"), "cid");
  assert.equal(location.searchParams.get("redirect_uri"), `${WORKER}/callback`);
  assert.equal(location.searchParams.get("scope"), "repo");

  // O state é aleatório e assinado, e fica num cookie só do Worker.
  const state = location.searchParams.get("state");
  assert.match(state, /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/);
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /decap_oauth_state=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});

test("/callback sem código responde 400 e não fala com o GitHub", async () => {
  let called = false;

  const res = await withFetch(
    async () => {
      called = true;
      return json({ access_token: "nunca" });
    },
    () => worker.fetch(request("/callback"), ENV)
  );

  assert.equal(res.status, 400);
  assert.equal(called, false);
});

test("/callback sem state válido responde 400 e não troca o código", async () => {
  let called = false;

  const res = await withFetch(
    async () => {
      called = true;
      return json({ access_token: "nunca" });
    },
    () => worker.fetch(request("/callback?code=abc123"), ENV)
  );

  assert.equal(res.status, 400);
  assert.equal(called, false);

  // State começado noutro site: assinatura válida mas sem o cookie deste login.
  const forged = await stateFor("segredo", "nonce-de-outro-site");
  const forgedRes = await worker.fetch(
    request(`/callback?code=abc123&state=${encodeURIComponent(forged)}`),
    ENV
  );
  assert.equal(forgedRes.status, 400);
  assert.equal(called, false);

  // State assinado com outro segredo (não é este Worker que o emitiu).
  const wrongKey = await stateFor("outro-segredo", "nonce");
  const wrongRes = await worker.fetch(
    request(`/callback?code=abc123&state=${encodeURIComponent(wrongKey)}`, {
      cookie: `decap_oauth_state=${wrongKey}`,
    }),
    ENV
  );
  assert.equal(wrongRes.status, 400);
  assert.equal(called, false);
});

test("/callback com o state certo troca o código e entrega o token à origem do site", async () => {
  let posted = null;
  const state = await stateFor(ENV.GITHUB_CLIENT_SECRET, "nonce-certo");

  const res = await withFetch(
    async (url, options) => {
      posted = { url, body: JSON.parse(options.body) };
      return json({ access_token: "gho_teste", token_type: "bearer" });
    },
    () =>
      worker.fetch(
        request(`/callback?code=abc123&state=${encodeURIComponent(state)}`, {
          cookie: `decap_oauth_state=${state}`,
        }),
        ENV
      )
  );

  assert.equal(res.status, 200);
  assert.equal(posted.url, "https://github.com/login/oauth/access_token");
  assert.deepEqual(posted.body, {
    client_id: "cid",
    client_secret: "segredo",
    code: "abc123",
    redirect_uri: `${WORKER}/callback`,
  });

  const html = await res.text();

  // Handshake inicial para "*" (o Decap responde com a mesma string).
  assert.match(html, /postMessage\("authorizing:github", "\*"\)/);

  // O token só é enviado depois do handshake, para a origem do recado.
  assert.match(html, /window\.opener\.postMessage\("authorization:github:success:/);
  assert.match(html, /gho_teste/, "o token do GitHub vai no recado");
  assert.match(html, /provider/, "o recado leva o formato do Decap (token e provider)");
  assert.match(html, /, message\.origin\);/, "o token vai para a origem que respondeu, não para *");

  // A origem configurada é aceite; qualquer outra não.
  assert.match(html, /allowed\.indexOf\(message\.origin\) === -1/);
  assert.match(html, /https:\/\/vascofiresite\.pages\.dev/);

  // O state já foi usado: o cookie é apagado.
  assert.match(res.headers.get("set-cookie"), /Max-Age=0/);
});

test("/callback com erro do GitHub responde 502, sem token nem postMessage", async () => {
  const state = await stateFor(ENV.GITHUB_CLIENT_SECRET, "nonce-erro");

  const res = await withFetch(
    async () =>
      json({
        error: "bad_verification_code",
        error_description: "The code passed is incorrect or expired.",
      }),
    () =>
      worker.fetch(
        request(`/callback?code=expirado&state=${encodeURIComponent(state)}`, {
          cookie: `decap_oauth_state=${state}`,
        }),
        ENV
      )
  );

  assert.equal(res.status, 502);

  const html = await res.text();
  assert.match(html, /incorrect or expired/);
  assert.doesNotMatch(html, /access_token/);
  assert.doesNotMatch(html, /postMessage/);
});

test("/callback com o GitHub inacessível responde 502", async () => {
  const state = await stateFor(ENV.GITHUB_CLIENT_SECRET, "nonce-rede");

  const res = await withFetch(
    async () => {
      throw new Error("rede em baixo");
    },
    () =>
      worker.fetch(
        request(`/callback?code=abc123&state=${encodeURIComponent(state)}`, {
          cookie: `decap_oauth_state=${state}`,
        }),
        ENV
      )
  );

  assert.equal(res.status, 502);
});

test("/status mostra as origens e se o id/secret existem, sem mostrar o secret", async () => {
  const res = await worker.fetch(request("/status"), ENV);

  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /https:\/\/vascofiresite\.pages\.dev/);
  assert.match(html, /definido \(cid\)/);
  assert.match(html, /GITHUB_CLIENT_SECRET/);
  assert.doesNotMatch(html, />segredo</, "o valor do secret nunca aparece");
});

test("caminho desconhecido responde 404", async () => {
  const res = await worker.fetch(request("/nao-existe"), ENV);

  assert.equal(res.status, 404);
});
