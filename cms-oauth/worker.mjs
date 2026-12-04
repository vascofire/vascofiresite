/**
 * Proxy OAuth do login do CMS (backend `github` do Decap).
 *
 * O Cloudflare Pages serve o site, mas não pode guardar o client secret do
 * GitHub nem trocar o código OAuth por um token. É isso que este Worker faz:
 *
 *   /auth      → reenvia para o GitHub (authorize)
 *   /callback  → troca o código pelo token e devolve-o à janela do CMS
 *
 * Variáveis de ambiente:
 *   GITHUB_CLIENT_ID      público, da GitHub OAuth App
 *   GITHUB_CLIENT_SECRET  secreto (`wrangler secret put`)
 *   ALLOWED_ORIGINS       endereço do site que recebe o token, ex.
 *                         https://vascofiresite.pages.dev
 */

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const allowedOrigins = (env) =>
  String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export default {
  fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth") return startAuth(url, env);
    if (url.pathname === "/callback") return finishAuth(url, env);
    if (url.pathname === "/") {
      return page(
        "Login do CMS",
        "<p>Proxy OAuth do Decap CMS. O login começa em <code>/admin/</code>.</p>"
      );
    }
    return page("Não encontrado", "<p>Este caminho não existe.</p>", 404);
  },
};

function startAuth(url, env) {
  if (!env.GITHUB_CLIENT_ID) {
    return page("Configuração em falta", "<p>Defina <code>GITHUB_CLIENT_ID</code>.</p>", 500);
  }

  const authorize = new URL(AUTHORIZE_URL);
  authorize.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${url.origin}/callback`,
    scope: "repo",
  }).toString();

  return Response.redirect(authorize.toString(), 302);
}

async function finishAuth(url, env) {
  const code = url.searchParams.get("code");
  if (!code) {
    return page("Login cancelado", "<p>O GitHub não devolveu o código de autorização.</p>", 400);
  }
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return page(
      "Configuração em falta",
      "<p>Defina <code>GITHUB_CLIENT_ID</code> e <code>GITHUB_CLIENT_SECRET</code>.</p>",
      500
    );
  }

  let data = {};
  try {
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
      }),
    });
    data = await res.json();
  } catch (error) {
    data = { error_description: String(error) };
  }

  if (!data.access_token) {
    const detail = data.error_description || data.error || "sem resposta do GitHub";
    return page(
      "Falha no login",
      `<p>O GitHub recusou a troca do código: ${esc(detail)}.</p>`,
      502
    );
  }

  const message = `authorization:github:success:${JSON.stringify({
    token: data.access_token,
    provider: "github",
  })}`;

  return new Response(messagePage(message, allowedOrigins(env)), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function messagePage(message, origins) {
  const payload = JSON.stringify(message).replace(/</g, "\\u003c");
  const allowed = JSON.stringify(origins);

  // O Decap CMS só começa a aceitar o token depois de a janela do CMS lhe
  // responder ao handshake "authorizing:github". Sem esse primeiro recado o
  // pop-up diz "Sessão iniciada" mas a janela do CMS fica no botão de login.
  // Aceitamos qualquer origem configurada em ALLOWED_ORIGINS (ex.: o domínio
  // principal e o domínio *.pages.dev) para o login funcionar em ambos.
  return `<!doctype html>
<html lang="pt">
<head><meta charset="utf-8"><title>Sessão iniciada</title></head>
<body>
<p>Sessão iniciada no GitHub. Pode fechar esta janela.</p>
<script>
  (function () {
    var allowed = ${allowed};
    function isAllowed(origin) {
      return allowed.length === 0 || allowed.indexOf(origin) !== -1;
    }
    function receiveMessage(message) {
      if (!window.opener) return;
      if (!isAllowed(message.origin)) return;
      if (message.data !== "authorizing:github") return;
      window.removeEventListener("message", receiveMessage, false);
      window.opener.postMessage(${payload}, message.origin);
    }
    window.addEventListener("message", receiveMessage, false);
    if (window.opener) {
      window.opener.postMessage("authorizing:github", "*");
    }
  })();
</script>
</body>
</html>`;
}

function page(title, body, status = 200) {
  return new Response(
    `<!doctype html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta name="robots" content="noindex">
  <title>${title}</title>
  <style>
    body { font: 16px/1.6 system-ui, sans-serif; margin: 3rem auto; max-width: 34rem; padding: 0 1.5rem; }
    code { background: #f3f4f6; padding: .1rem .35rem; border-radius: .25rem; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${body}
</body>
</html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    }
  );
}
