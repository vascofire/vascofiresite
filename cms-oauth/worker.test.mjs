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
import worker from "./worker.mjs";

const ENV = {
  GITHUB_CLIENT_ID: "cid",
  GITHUB_CLIENT_SECRET: "segredo",
  ALLOWED_ORIGINS: "https://vascofiresite.pages.dev/",
};

const WORKER = "https://oauth.exemplo.workers.dev";

const request = (path) => new Request(`${WORKER}${path}`);

const json = (body) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

/** Lê os postMessage que a página final executaria no browser. */
function postMessages(html) {
  const pattern = /postMessage\(("(?:[^"\\]|\\.)*"), ("(?:[^"\\]|\\.)*")\)/g;
  const found = [...html.matchAll(pattern)].map((match) => ({
    message: JSON.parse(match[1]),
    target: JSON.parse(match[2]),
  }));
  assert.ok(found.length >= 2, "a página final não tem o handshake e o token");
  return found;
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

test("/auth redireciona para o GitHub com o endereço de retorno e o scope", async () => {
  const res = await worker.fetch(request("/auth?provider=github"), ENV);

  assert.equal(res.status, 302);

  const location = new URL(res.headers.get("location"));
  assert.equal(location.origin + location.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(location.searchParams.get("client_id"), "cid");
  assert.equal(location.searchParams.get("redirect_uri"), `${WORKER}/callback`);
  assert.equal(location.searchParams.get("scope"), "repo");
});

test("/callback troca o código pelo token e entrega-o à origem do site", async () => {
  let posted = null;

  const res = await withFetch(
    async (url, options) => {
      posted = { url, body: JSON.parse(options.body) };
      return json({ access_token: "gho_teste", token_type: "bearer" });
    },
    () => worker.fetch(request("/callback?code=abc123"), ENV)
  );

  assert.equal(res.status, 200);
  assert.equal(posted.url, "https://github.com/login/oauth/access_token");
  assert.deepEqual(posted.body, {
    client_id: "cid",
    client_secret: "segredo",
    code: "abc123",
  });

  const [handshake, token] = postMessages(await res.text());

  // O Decap só passa a aceitar o token depois deste handshake.
  assert.equal(handshake.message, "authorizing:github");
  assert.equal(handshake.target, "https://vascofiresite.pages.dev");

  assert.equal(token.message, 'authorization:github:success:{"token":"gho_teste","provider":"github"}');
  assert.equal(token.target, "https://vascofiresite.pages.dev");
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

test("/callback com erro do GitHub responde 502, sem token nem postMessage", async () => {
  const res = await withFetch(
    async () =>
      json({
        error: "bad_verification_code",
        error_description: "The code passed is incorrect or expired.",
      }),
    () => worker.fetch(request("/callback?code=expirado"), ENV)
  );

  assert.equal(res.status, 502);

  const html = await res.text();
  assert.match(html, /incorrect or expired/);
  assert.doesNotMatch(html, /access_token/);
  assert.doesNotMatch(html, /postMessage/);
});

test("/callback com o GitHub inacessível responde 502", async () => {
  const res = await withFetch(
    async () => {
      throw new Error("rede em baixo");
    },
    () => worker.fetch(request("/callback?code=abc123"), ENV)
  );

  assert.equal(res.status, 502);
});

test("caminho desconhecido responde 404", async () => {
  const res = await worker.fetch(request("/nao-existe"), ENV);

  assert.equal(res.status, 404);
});
