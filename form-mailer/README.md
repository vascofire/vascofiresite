# form-mailer — aviso por email do formulário de contacto

O serviço dos comentários (`comments-server`, na Vercel) **guarda** as mensagens
do formulário de contacto, mas não envia email. O envio é feito por este **Worker**
da Cloudflare: o serviço chama-o com `POST /send` e um segredo partilhado, e é ele
que envia o email com o binding `send_email` do Email Service da Cloudflare.

É um Worker à parte porque a Vercel não tem esse binding e o site é estático. O
código está em `worker.mjs`; o `wrangler.toml` tem os endereços e o binding.

A ordem importa: sem o domínio onboardado (passo 1) e sem o destino verificado
(passo 1), o envio falha; sem o segredo (passo 2) o Worker recusa todos os
pedidos (503); sem a URL e o segredo no serviço (passo 3) não há aviso nenhum.

| # | Onde | O que fica feito | O que precisa de guardar |
| --- | --- | --- | --- |
| 1 | Cloudflare | domínio e destino prontos no Email Service | — |
| 2 | Cloudflare / terminal | Worker publicado com o binding | endereço `…workers.dev` e o segredo |
| 3 | Vercel | o serviço entrega o aviso ao Worker | — |
| 4 | — | mensagem de teste no formulário | — |

## 1. Preparar o Email Service

1. Abra **dash.cloudflare.com** e entre. No menu da esquerda: **Compute (Workers)**
   → **Email Service**.
2. **Email Routing → Destination Addresses** → acrescente `sitefire22@gmail.com` e
   abra o email de verificação. No plano Free o envio **só** vai para endereços de
   destino verificados; sem esta verificação o Worker responde `403`.
3. **Email Service → Domains** (ou *Sending domains*) → **Onboard domain** →
   `vascofire.eu.org`. A Cloudflare acrescenta os registos DNS que faltam (DKIM,
   SPF e MX de envio). Sem este passo o envio falha com
   `E_SENDER_DOMAIN_NOT_ONBOARDED` no log do Worker.

O remetente (`contacto@vascofire.eu.org`) e o destino
(`sitefire22@gmail.com`) estão no `wrangler.toml`, na secção `[vars]` — mude-os
lá se quiser outros.

## 2. Publicar o Worker

Por terminal, na pasta do site:

```bash
cd form-mailer
npx wrangler deploy
npx wrangler secret put FORM_SHARED_SECRET
```

O `wrangler deploy` mostra o endereço do Worker (algo como
`https://vascofiresite-mailer.<subdomínio>.workers.dev`). Copie-o **sem barra no
fim** — é o `FORM_MAILER_URL` do passo 3.

Para o segredo, use um valor aleatório; por exemplo este comando imprime um:

```bash
node -e "console.log(crypto.randomBytes(24).toString('base64url'))"
```

Guarde-o: é o mesmo valor que vai no `FORM_MAILER_SECRET` do serviço. Ele nunca
vai para o repositório.

Na página do Worker na Cloudflare, **Settings → Bindings** deve mostrar o binding
**Email (`EMAIL`)**; é o que o `worker.mjs` usa.

## 3. Dizer ao serviço qual é o Worker

Na Vercel, no projeto do `comments-server` (**Settings → Environment Variables**),
acrescente em **Production** e **Preview**:

| Nome | Valor |
| --- | --- |
| `FORM_MAILER_URL` | o endereço do passo 2, sem barra no fim |
| `FORM_MAILER_SECRET` | o mesmo segredo do `wrangler secret put` |

Depois **Deployments → Redeploy** para as variáveis entrarem. Sem as duas, as
mensagens ficam só na caixa de entrada do painel — o formulário continua a
funcionar na mesma.

## 4. Testar

Envie uma mensagem em `/contactos/`. Deve chegar um email com o assunto
`[Contacto] <assunto> — <nome>`; **Reply-To** é o endereço do visitante, por
isso responder ao aviso responde-lhe. A mensagem fica sempre no painel
`<servidor>/admin`, separador **Mensagens**.

Para testar o Worker sem o site, no terminal:

```bash
curl -s "https://vascofiresite-mailer.<subdomínio>.workers.dev/send" \
  -H "Authorization: Bearer <FORM_SHARED_SECRET>" \
  -H 'content-type: application/json' \
  -d '{"name":"Teste","message":"Olá do terminal."}'
```

Resposta `{"ok":true}` = o Email Service aceitou o pedido. Os logs do Worker
(`npx wrangler tail`, na pasta `form-mailer`) mostram `[email] …` quando algo
falha.

## Se algo falhar

| O que vê | Onde está o problema |
| --- | --- |
| `503` «O aviso por email não está configurado» | falta o `FORM_SHARED_SECRET` (passo 2) ou o binding `EMAIL` no Worker |
| `503` «Falta o remetente ou o destino» | falta `FORM_EMAIL_FROM` ou `FORM_NOTIFY_EMAIL` nas `[vars]` |
| `401` «Segredo inválido» | o `FORM_MAILER_SECRET` do serviço não é o mesmo do `wrangler secret put` |
| `403` «destino não está verificado» | passo 1.2: o endereço de destino não foi verificado na conta (ou o plano Free não o permite) |
| `502` «O email não foi aceite» | log do Worker: `E_SENDER_DOMAIN_NOT_ONBOARDED` = passo 1.3; outro erro vem do Email Service |
| `200` mas o email não chega | caixa de spam; ou o **Email Routing → Activity Log** mostra a entrega |
| `404` no endereço do Worker | o nome ou o subdomínio no `FORM_MAILER_URL` está errado |

## Ficheiros e onde entram

- `form-mailer/worker.mjs` — o código publicado no Worker.
- `form-mailer/wrangler.toml` — nome, remetente, destino e o binding `EMAIL`.
- `form-mailer/worker.test.mjs` — testes do Worker (`npm test` na raiz).
- `FORM_SHARED_SECRET` — só no Worker (secret) e no `FORM_MAILER_SECRET` da
  Vercel; nunca no repositório.
