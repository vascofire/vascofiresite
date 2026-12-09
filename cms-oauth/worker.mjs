/**
 * Proxy OAuth do login do CMS (backend `github` do Decap).
 *
 * O Cloudflare Pages serve o site, mas não pode guardar o client secret do
 * GitHub nem trocar o código OAuth por um token. É isso que este Worker faz:
 *
 *   /auth      → cria o `state` e reenvia para o GitHub (authorize)
 *   /callback  → confirma o `state`, troca o código pelo token e devolve-o à
 *                janela do CMS
 *
 * Variáveis de ambiente:
 *   GITHUB_CLIENT_ID      público, da GitHub OAuth App
 *   GITHUB_CLIENT_SECRET  secreto (`wrangler secret put`); assina o state
 *   ALLOWED_ORIGINS       endereço do site que recebe o token, ex.
 *                         https://vascofiresite.pages.dev (obrigatório)
 *
 * Sem `state`, qualquer site podia iniciar um login (o pop-up dele) e receber o
 * token de quem terminasse a sessão no GitHub — fixação de sessão/CSRF de login.
 * O `/auth` cria um valor aleatório, assina-o com o client secret e guarda-o num
 * cookie só do domínio do Worker; o `/callback` só entrega o token ao site se o
 * GitHub devolver esse mesmo valor e a assinatura bater certo, e só se a origem
 * estiver em ALLOWED_ORIGINS (sem ela falha fechado, em vez de aceitar tudo).
 */

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";

// Nome do cookie que guarda o state (valor aleatório + assinatura).
const STATE_COOKIE = "decap_oauth_state";
// Minutos que o login pode demorar (o cookie e o state expiram ao mesmo tempo).
const STATE_MAX_AGE = 600;

const esc = (value) => String(value).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const allowedOrigins = (env) =>
  String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);

// Base64 do URL (sem Buffer: o Worker não tem APIs do Node).
function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// Assinatura do state com o client secret (HMAC-SHA256).
async function signState(env, value) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.GITHUB_CLIENT_SECRET || ""),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return base64Url(new Uint8Array(mac));
}

// Comparação em tempo constante: uma diferença no primeiro carácter não pode
// demorar menos do que uma no último.
function equal(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function cookieValue(request, name) {
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    return part.slice(index + 1).trim();
  }
  return "";
}

function stateCookie(value, maxAge) {
  return `${STATE_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth") return startAuth(url, env);
    if (url.pathname === "/callback") return finishAuth(request, url, env);
    if (url.pathname === "/") {
      return page(
        "Login do CMS",
        "<p>Proxy OAuth do Decap CMS. O login começa em <code>/admin/</code>.</p>"
      );
    }
    return page("Não encontrado", "<p>Este caminho não existe.</p>", 404);
  },
};

async function startAuth(url, env) {
  if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
    return page(
      "Configuração em falta",
      "<p>Defina <code>GITHUB_CLIENT_ID</code> e <code>GITHUB_CLIENT_SECRET</code>.</p>",
      500
    );
  }
  if (!allowedOrigins(env).length) {
    return page(
      "Configuração em falta",
      "<p>Defina <code>ALLOWED_ORIGINS</code> com o endereço do site, ex. <code>https://vascofiresite.pages.dev</code>.</p>",
      500
    );
  }

  const nonce = crypto.randomUUID();
  const state = `${nonce}.${await signState(env, nonce)}`;

  const authorize = new URL(AUTHORIZE_URL);
  authorize.search = new URLSearchParams({
    client_id: env.GITHUB_CLIENT_ID,
    redirect_uri: `${url.origin}/callback`,
    scope: "repo",
    state,
  }).toString();

  return new Response(null, {
    status: 302,
    headers: {
      location: authorize.toString(),
      "set-cookie": stateCookie(state, STATE_MAX_AGE),
      "cache-control": "no-store",
    },
  });
}

async function finishAuth(request, url, env) {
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
  const origins = allowedOrigins(env);
  if (!origins.length) {
    return page(
      "Configuração em falta",
      "<p>Defina <code>ALLOWED_ORIGINS</code> com o endereço do site: sem ele o token não é entregue a ninguém.</p>",
      500
    );
  }

  // O state tem de ser o que este Worker emitiu (cookie) e a assinatura tem de
  // bater com o client secret: um pedido de login começado noutro site não passa.
  const state = url.searchParams.get("state") || "";
  const expected = cookieValue(request, STATE_COOKIE);
  const dot = state.lastIndexOf(".");
  const nonce = dot > 0 ? state.slice(0, dot) : "";
  const signature = dot > 0 ? state.slice(dot + 1) : "";
  const valid =
    Boolean(expected) &&
    Boolean(nonce) &&
    equal(expected, state) &&
    equal(signature, await signState(env, nonce));
  if (!valid) {
    return page(
      "Login recusado",
      "<p>O pedido de login não começou neste site (<code>state</code> inválido ou expirado). Volte ao CMS e tente outra vez.</p>",
      400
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
        // O GitHub confirma outra vez que o retorno é o deste Worker.
        redirect_uri: `${url.origin}/callback`,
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

  return new Response(messagePage(message, origins), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'",
      "cache-control": "no-store",
      // O state já foi usado: o cookie não serve para outro login.
      "set-cookie": stateCookie("", 0),
    },
  });
}

function messagePage(message, origins) {
  // Falha fechado: sem uma origem configurada não se entrega o token a ninguém.
  if (!origins.length) return "";

  const payload = JSON.stringify(message).replace(/</g, "\\u003c");
  const allowed = JSON.stringify(origins);

  // O Decap CMS só começa a aceitar o token depois de a janela do CMS lhe
  // responder ao handshake "authorizing:github". Sem esse primeiro recado o
  // pop-up diz "Sessão iniciada" mas a janela do CMS fica no botão de login.
  // O handshake vai para "*" porque a origem da janela do CMS não é conhecida
  // aqui (o Worker tem outro domínio); o token, esse, só é enviado depois do
  // handshake e apenas se a origem estiver em ALLOWED_ORIGINS.
  return `<!doctype html>
<html lang="pt">
<head><meta charset="utf-8"><title>Sessão iniciada</title></head>
<body>
<p>Sessão iniciada no GitHub. Pode fechar esta janela.</p>
<script>
  (function () {
    var allowed = ${allowed};
    function isAllowed(origin) {
      return allowed.indexOf(origin) !== -1;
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
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
        "cache-control": "no-store",
      },
    }
  );
}
