# comments-server

Serviço de comentários do site. Substitui a instância Cusdis original
mantendo o **mesmo contrato** que `_includes/comments.html` já usa:

- serve o widget em `/js/cusdis.es.js`;
- serve as etiquetas em `/js/widget/lang/<lang>.js`;
- lê `data-host`, `data-app-id`, `data-page-id`, `data-page-url`,
  `data-page-title` e `data-theme` do `#cusdis_thread`;
- guarda os comentários no PostgreSQL do Supabase.

Corre como **função serverless na Vercel** (`api/[...route].mjs`), com os
ficheiros estáticos servidos a partir de `public/`. Sem dependências: só Node 20+
e as credenciais do Supabase.

## O que o serviço faz

| Rota | Método | Descrição |
| --- | --- | --- |
| `/js/cusdis.es.js` | GET | widget que desenha a lista e o formulário |
| `/js/widget/lang/<lang>.js` | GET | etiquetas (`pt-br`, `pt-pt`, `en`, `es`, `fr`; o resto cai em `en`) |
| `/api/comments?pageId=…` | GET | conversa **aprovada** de uma página, com `moderation` |
| `/api/comments` | POST | novo comentário ou resposta; devolve `token` do autor |
| `/api/comments/<id>` | PATCH | `{"content":"…"}` com o `token` do autor |
| `/api/comments/<id>` | DELETE | apagar o próprio comentário (e as respostas) |
| `/api/admin/comments?status=…` | GET | moderação: `pending`, `approved` ou `all` |
| `/api/admin/comments/<id>` | PATCH | `{"status":"approved"}` ou `{"status":"pending"}` |
| `/api/admin/comments/<id>` | DELETE | apagar |
| `/api/forms/<id>` | POST | formulário de contacto: guarda a mensagem (origem verificada, campo armadilha e limite por IP). Responde `{ok:true}` sem devolver o texto |
| `/api/newsletter/subscribe` | POST | newsletter própria: guarda o email na tabela `inscritos` (minúsculas, `estado=ativo`) e devolve a ligação de cancelamento. Origem verificada, armadilha e limite por IP |
| `/api/newsletter/unsubscribe?token=…` | GET/POST | cancela a inscrição dessa ligação e mostra uma página simples. Sem origem exigida (é a navegação do email) |
| `/api/admin/newsletter?status=active&format=csv` | GET | exportação dos ativos (CSV: email e ligação de cancelamento) ou lista JSON com o `ADMIN_TOKEN` |
| `/api/admin/forms?status=…` | GET | caixa de entrada do formulário: `unread`, `read` ou `all` |
| `/api/admin/forms/<id>` | PATCH | `{"status":"read"}` ou `{"status":"unread"}` |
| `/api/admin/forms/<id>` | DELETE | apagar uma mensagem do formulário |
| `/api/admin/telegram` | GET | diagnóstico do Telegram: valida o token do bot (`getMe`) e cada chat configurado (`getChat`), e mostra o último erro da fila |
| `/health` | GET | estado, contagem, motor de armazenamento |
| `/` | GET | página mínima para confirmar que o deploy responde |

As mesmas rotas existem no servidor local (`server.mjs`), para desenvolvimento.

## Limite por IP atrás do proxy

Na Vercel — como em qualquer alojamento com proxy à frente — o socket do pedido
mostra o IP do proxy, igual para todos os visitantes: usar `remoteAddress` fazia
com que o limite de `RATE_LIMIT` comentários em 10 minutos bloqueasse o site
inteiro de uma vez.

O serviço lê o IP real de `x-forwarded-for` (a Vercel reescreve esse cabeçalho
com o IP público do cliente), depois `x-real-ip`/`x-vercel-forwarded-for`, e só
no fim o socket. Só se guarda um **HMAC do IP** (`ip_hash`), nunca o endereço:
serve exclusivamente para contar envios. A contagem é feita na base de dados,
por isso o limite mantém-se entre instâncias da função (uma `Map` em memória
seria reiniciada a cada arranque e não seria partilhada).

Para desligar a leitura dos cabeçalhos de proxy (serviço exposto diretamente,
sem proxy): `TRUST_PROXY=off`.

## Base de dados (Supabase)

1. Crie um projeto em <https://supabase.com>.
2. **SQL Editor → New query**, cole o conteúdo de
   [`supabase/schema.sql`](supabase/schema.sql) e execute.
3. Em **Project Settings → API**, copie:
   - *Project URL* → `SUPABASE_URL`
   - *service_role* (secret) → `SUPABASE_SERVICE_ROLE_KEY`

O `schema.sql` pode ser executado outra vez numa base já existente: as colunas
`parent_id`, `token_hash` e `edited_at`, a tabela `telegram_outbox`
(fila dos avisos) e as suas colunas `attempts`, `first_failed_at`, `last_error`
e `dropped_at` só são criados se faltarem. A tabela `inscritos` da newsletter
também é repetível: a restrição única `inscritos_email_key` sobre `email` é
criada num bloco `DO … EXCEPTION WHEN duplicate_object`, pelo que correr o
ficheiro outra vez não falha nem cria duplicados.

A `service_role` ignora as políticas de RLS e nunca pode ir para o browser: só
existe nas variáveis de ambiente da função. A tabela tem RLS ligado e nenhuma
política, portanto a chave pública (`anon`) não lê nem escreve nada.

Campos guardados: `id`, `page_id`, `page_url`, `page_title`, `nickname`,
`content`, `parent_id`, `token_hash`, `edited_at`, `ip_hash`,
`status` (`pending`/`approved`) e `created_at`. O `token_hash` nunca sai na API
pública.

Os avisos do Telegram que ainda não foram enviados vivem em
`public.telegram_outbox` (uma linha por chat, apagada depois do envio): é essa
tabela que garante que um aviso não se perde se a função for congelada antes de
o entregar.

## Variáveis de ambiente

| Variável | Obrigatória | O que faz |
| --- | --- | --- |
| `SUPABASE_URL` | sim, em produção | URL do projeto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | sim, em produção | chave secreta que escreve na tabela |
| `APP_ID` | sim, em produção | identificador público do serviço; o site envia-o em `data-app-id` e o serviço rejeita pedidos com outro valor. Vazio = aceita qualquer app_id |
| `ADMIN_TOKEN` | sim | segredo da API de administração. Vazio = moderação indisponível (503) |
| `ALLOWED_ORIGINS` | sim | origens que podem publicar comentários e mensagens, separadas por vírgula e sem barra final. Sem nenhuma, os envios recebem 403 — não há `*` por omissão. O `SITE_URL` entra sempre na lista, com e sem `www.`; `ALLOWED_ORIGINS` só serve para origens extra. `*` explícito aceita todas (só para testes) |
| `MODERATION` | não | `on` (por omissão): comentários novos ficam pendentes; `off`: aparecem imediatamente |
| `RATE_LIMIT` | não | comentários por IP em 10 minutos (por omissão 6) |
| `FORM_RATE_LIMIT` | não | mensagens do formulário por IP em 10 minutos (por omissão 3; um valor inválido também usa 3) |
| `FORM_MAILER_URL` | não | endereço do Worker `form-mailer` (pasta `../form-mailer`), sem barra no fim. Vazio = sem aviso por email, só o painel |
| `FORM_MAILER_SECRET` | não | segredo do Worker (`wrangler secret put FORM_SHARED_SECRET`); sem ele também não há aviso |
| `IP_HASH_SECRET` | sim, na prática | sal do hash dos IPs (limite por IP e do formulário). Só cai para o `ADMIN_TOKEN`; sem nenhum dos dois os envios recebem 503, em vez de um sal previsível. Mudá-lo reinicia as contagens |
| `NEWSLETTER_TOKEN_SECRET` | recomendada | segredo das ligações de cancelamento da newsletter. Sem ele, cai para o `ADMIN_TOKEN`. Se não houver nenhum dos dois, inscrição e cancelamento respondem 503 |
| `NEWSLETTER_RATE_LIMIT` | não | inscrições novas por IP em 10 minutos (por omissão 3) |
| `TRUST_PROXY` | não | `on` (por omissão): lê o IP de `x-forwarded-for`. `off` usa só o socket |
| `SITE_URL` | não | endereço público do site, sem barra no fim. Por omissão `https://vascofire.eu.org`. Entra sempre em `ALLOWED_ORIGINS` com e sem `www.`; também é a base dos links dos avisos do Telegram e do botão «Voltar» da página de cancelamento |
| `TELEGRAM_BOT_TOKEN` | não | token do bot (BotFather) que envia o aviso de cada comentário |
| `TELEGRAM_CHAT_ID` | não | chat ou grupo que recebe os avisos; vários separados por vírgula. Em grupos o id é negativo |
| `TELEGRAM_WEBHOOK_SECRET` | não | segredo combinado no `setWebhook`; sem ele não há botões de aprovar/reprovar (o webhook responde 503) |
| `CRON_SECRET` | não | segredo do cron que esvazia a fila de avisos; a Vercel envia-o em `Authorization: Bearer`. Sem ele, `/api/notifications/flush` só aceita o `ADMIN_TOKEN` |
| `TELEGRAM_RETRY_WINDOW_MIN` | não | minutos que um aviso que falha sempre fica na fila antes de ser descartado (por omissão 30). `0` descarta assim que as 3 tentativas acabarem |
| `DATA_DIR` | não | pasta do `comments.json` quando **não** há Supabase (desenvolvimento local). Por omissão `./data` |
| `PORT` / `HOST` | não | `8787` e `0.0.0.0`, só no servidor local |

## Desenvolvimento local

Sem Supabase, o serviço usa um ficheiro JSON em `DATA_DIR` — suficiente para
desenvolver e testar o widget.

```bash
cd comments-server
export APP_ID="$(npm run --silent app-id)"
export ADMIN_TOKEN="$(npm run --silent token)"
export IP_HASH_SECRET="$(npm run --silent token)"
export MODERATION=on
export ALLOWED_ORIGINS="http://127.0.0.1:3000"
export DATA_DIR="$PWD/data"
npm start
```

Depois abra <http://127.0.0.1:8787/> (página de estado) ou
<http://127.0.0.1:8787/health>.

Para testar com a base de dados real, acrescente `SUPABASE_URL` e
`SUPABASE_SERVICE_ROLE_KEY` ao ambiente. Comece por copiar `.env.example`; o
`.env` está no `.gitignore` e nunca deve ser versionado.

## Deploy: Vercel + Supabase

1. **Supabase**: crie a tabela como em [Base de dados](#base-de-dados-supabase).
2. **Vercel → Add New → Project → Import Git Repository**
   (`vascofire/vascofiresite`).
3. **Root Directory**: `comments-server`. O `vercel.json` incluído já trata do
   resto: `public/` como output estático, `api/[...route].mjs` como função e
   `/health` encaminhado para a função.
4. **Environment Variables** (Production e Preview): `SUPABASE_URL`,
   `SUPABASE_SERVICE_ROLE_KEY`, `APP_ID`, `ADMIN_TOKEN`, `MODERATION=on`,
   `SITE_URL=https://vascofire.eu.org`. Não é preciso pôr
   `https://vascofire.eu.org` nem `https://www.vascofire.eu.org` em
   `ALLOWED_ORIGINS`: o código acrescenta sempre as duas variantes do
   `SITE_URL`. Só meta em `ALLOWED_ORIGINS` origens extra (por exemplo, um
   endereço de desenvolvimento local).
   Para a newsletter, defina `NEWSLETTER_TOKEN_SECRET` (recomendado; gera-se
   com `npm run --silent token`). Sem ele, o código usa o `ADMIN_TOKEN`; sem
   os dois, a inscrição responde 503. Opcional, para os avisos
   no Telegram: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`,
   `TELEGRAM_WEBHOOK_SECRET` e `CRON_SECRET` (o cron de `vercel.json` esvazia a
   fila de avisos uma vez por dia; o `CRON_SECRET` tem de ser o mesmo da Vercel).
5. **Deploy**. O domínio `https://<projeto>.vercel.app` é o `host` a usar no
   site (também pode ligar um domínio próprio em *Settings → Domains*).

Como a Vercel não tem disco persistente, sem `SUPABASE_URL` os comentários
perdem-se a cada arranque da função — o `/health` mostra `"store": "file"`
nesse caso.

Atenção ao plano gratuito do Supabase: um projeto com pouca atividade é
**suspenso ao fim de 7 dias** e passa a responder HTTP 540 a todos os pedidos
(os dados ficam guardados). Nesse caso os comentários deixam de carregar até o
projeto ser retomado em *Dashboard → Restore project*; o plano Pro nunca
suspende por inatividade, e algumas leituras por dia costumam chegar para o
projeto não ser considerado inativo.

### Servidor autónomo (opcional)

O `server.mjs` e o `Dockerfile` continuam a funcionar para VPS ou Docker, com
`SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` definidos (ou `DATA_DIR` num volume,
se preferir o ficheiro JSON):

```bash
cd comments-server
docker build -t comentarios .
docker run -d --name comentarios --restart unless-stopped \
  -p 8787:8787 \
  -e SUPABASE_URL=... \
  -e SUPABASE_SERVICE_ROLE_KEY=... \
  -e APP_ID=... \
  -e ADMIN_TOKEN=... \
  -e ALLOWED_ORIGINS=https://vascofiresite.pages.dev \
  comentarios
```

Atrás de Nginx/Traefik, encaminhe o prefixo todo (`/js/…` e `/api/…`) para a
porta 8787, com `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`
— é esse cabeçalho que dá o IP real ao limite de envios.

## Ligar o site ao serviço

1. Gere o identificador uma vez e guarde-o:

   ```bash
   cd comments-server && npm run --silent app-id
   ```

   O mesmo valor vai para `APP_ID` na Vercel e para `app_id` no site.

2. Preencha `_data/comments.yml` na raiz do site:

   ```yaml
   enabled: true

   # URL do serviço, sem barra no fim e sem /js:
   host: "https://vascofire-comentarios.vercel.app"

   # O mesmo valor de APP_ID
   app_id: "3f6c1c1e-..."

   # pt-br, pt-pt, en, es ou fr
   lang: pt-pt
   ```

3. Faça commit e deixe o site reconstruir. Enquanto `host` ou `app_id` estiverem
   vazios, a secção de comentários não aparece.

4. Confirme no browser: abra um artigo, publique um comentário de teste e
   aprove-o com os comandos abaixo. Se o widget ficar em "A carregar…",
   verifique `ALLOWED_ORIGINS` (tem de incluir o domínio exato do site, com
   `https://` e sem barra final), o `app_id` e os logs da função na Vercel.

## Respostas e edição

Qualquer visitante pode **responder** a um comentário: o botão *Responder* abre
um formulário com nome e texto. As respostas aparecem encadeadas debaixo do
comentário a que respondem, e o total inclui-as.

Quem escreveu um comentário pode **editá-lo ou eliminá-lo**: no momento da
publicação o servidor devolve um `token` aleatório, o widget guarda-o no
`localStorage` desse browser e envia-o no cabeçalho `x-comment-token`. Só o
SHA-256 do token fica na base de dados. Apagar um comentário apaga também as
suas respostas. Limpar os dados do browser perde o acesso à edição — o
comentário continua no site.

Com `MODERATION=on`, editar um comentário **já aprovado** volta a pô-lo
`pending`: o texto novo só aparece no site depois de aprovado, e o widget avisa
o autor de que a edição aguarda aprovação. Editar com `MODERATION=off` mantém o
comentário visível, com o selo de editado.

## Moderar comentários

Com `MODERATION=on`, os comentários novos ficam com `status: pending` e não
aparecem no site até serem aprovados.

```bash
HOST=https://vascofire-comentarios.vercel.app
TOKEN=...   # o ADMIN_TOKEN

# o que está à espera
curl -s -H "Authorization: Bearer $TOKEN" "$HOST/api/admin/comments?status=pending"

# aprovar
curl -s -X PATCH "$HOST/api/admin/comments/<id>" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"status":"approved"}'

# voltar a esconder
curl -s -X PATCH "$HOST/api/admin/comments/<id>" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"status":"pending"}'

# apagar
curl -s -X DELETE "$HOST/api/admin/comments/<id>" -H "Authorization: Bearer $TOKEN"
```

O `ADMIN_TOKEN` dá acesso a tudo (ler pendentes, aprovar, apagar): trate-o como
uma palavra-passe e não o coloque no repositório. O mesmo token abre o painel
`/admin`, no browser — o separador **Mensagens** é a caixa de entrada do
formulário de contacto.

## Formulário de contacto

Uma página pode mostrar um formulário que envia para este serviço, no mesmo
modelo dos comentários mas privado: as mensagens não ficam no site, só na caixa
de entrada do painel.

No site, a página liga-o com `form: true` no cabeçalho (e, se quiser, um
`form_id`; por omissão `contacto`), e o formulário só é desenhado se
`_data/forms.yml` estiver ligado e com `host` preenchido:

```yaml
enabled: true
host: "https://vascofiresite.vercel.app"   # o mesmo dos comentários
```

O formulário (`_includes/form.html`, enviado por `assets/js/form.js`) faz
`POST <host>/api/forms/<id>` com `{name, email, subject, message, pageUrl,
pageTitle}`. O nome e a mensagem são obrigatórios; o email é opcional mas, se
vier, tem de parecer válido. O campo `website` é uma armadilha escondida: quem
o preenche recebe `{ok:true}` e nada é guardado.

A caixa de entrada lê-se com o `ADMIN_TOKEN`:

```bash
HOST=https://vascofiresite.vercel.app
TOKEN=...   # o ADMIN_TOKEN

# por ler
curl -s -H "Authorization: Bearer $TOKEN" "$HOST/api/admin/forms?status=unread"

# marcar como lida
curl -s -X PATCH "$HOST/api/admin/forms/<id>" \
  -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"status":"read"}'

# apagar
curl -s -X DELETE "$HOST/api/admin/forms/<id>" -H "Authorization: Bearer $TOKEN"
```

No browser, o painel `/admin` faz o mesmo no separador **Mensagens**. As
mensagens não geram aviso no Telegram e não se apagam sozinhas: ficam até serem
apagadas no painel. Do IP guarda-se só o HMAC, como nos comentários. O resumo do
estado público (`/health`) não mostra a lista de origens nem o último erro do
Telegram: isso está em `/api/admin/telegram`, com o `ADMIN_TOKEN`.

### Aviso por email

O envio do aviso **não é feito por este serviço**: este guarda a mensagem e
entrega-a ao Worker `form-mailer` (pasta [`../form-mailer`](../form-mailer)),
que envia o email com o binding `send_email` do Email Service da Cloudflare —
a Vercel não tem esse binding e o site é estático. Sem `FORM_MAILER_URL` e
`FORM_MAILER_SECRET` nada é enviado: as mensagens ficam só no painel.

O aviso leva o nome, o email, o assunto, a página de origem e o texto, e o
email do visitante vai em **Reply-To**: responder ao aviso na caixa de entrada
responde-lhe diretamente, sem copiar o endereço.

O envio é feito fora do caminho da resposta: o visitante recebe «enviada»
mesmo que o email falhe, e a mensagem fica sempre no painel. Uma falha do
Worker é registada no log (`[email] …`) e não muda a resposta.

Para pôr o aviso a funcionar siga o [`form-mailer/README.md`](../form-mailer/README.md)
(domínio onboardado, destino verificado, Worker publicado e segredo) e defina
`FORM_MAILER_URL` e `FORM_MAILER_SECRET` na Vercel.

## Newsletter própria (fase 1)

A caixa de assinatura do site (`_includes/subscribe.html`) envia sem recarregar
para `POST /api/newsletter/subscribe`, no mesmo serviço dos comentários. Os
emails vivem na tabela `public.inscritos` do Supabase: um email, uma linha;
cancelar marca `estado='cancelado'` com a data.

- `POST /api/newsletter/subscribe` — `{email, pageUrl}`. Normaliza para
  minúsculas, rejeita origem errada (403), campo armadilha `website` responde
  `ok` sem guardar, limite `NEWSLETTER_RATE_LIMIT` (por omissão 3) por IP em
  10 minutos. Reinscrever um email cancelado volta a pô-lo `ativo` com a mesma
  ligação de cancelamento.
- Ligação de cancelamento: `GET /api/newsletter/unsubscribe?token=…`. O token é
  um HMAC do email com `NEWSLETTER_TOKEN_SECRET` (por omissão cai para o
  `ADMIN_TOKEN`); só o SHA-256 fica na base de dados. Sem segredo configurado,
  inscrição e cancelamento respondem 503.
- Exportação: `GET /api/admin/newsletter?status=active&format=csv` (ou
  `?status=cancelled`, `?status=all`; sem `format=csv` devolve JSON). Só
  entram os ativos. O CSV tem duas colunas — email e ligação de cancelamento —
  para colar em Cco no Gmail e para cada aviso poder trazer a ligação.

```bash
HOST=https://vascofiresite.vercel.app
TOKEN=...   # o ADMIN_TOKEN

curl -s -H "Authorization: Bearer $TOKEN" \
  "$HOST/api/admin/newsletter?status=active&format=csv" -o inscritos.csv
```

O envio continua **manual** nesta fase: exportar, colar em Cco no Gmail e
enviar a partir de um só remetente bem configurado (SPF/DKIM/DMARC alinhados).

### Ativação exata no Supabase e na Vercel

Faça estes passos por esta ordem. Depois do passo 3, o formulário de
`/assinar/` passa a gravar na tabela `public.inscritos`.

1. **Supabase → SQL Editor.** Abra a base de dados do site e crie uma
   `New query`.
2. Cole o conteúdo completo de
   [`supabase/schema.sql`](supabase/schema.sql) e clique em **Run**.
   O ficheiro é repetível: pode corrê-lo outra vez sem erro. Cria ou atualiza
   `comments`, `telegram_outbox`, `form_messages` e `inscritos`; a newsletter
   ganha a restrição `inscritos_email_key` (`unique (email)`), que o código usa
   para não duplicar inscrições.
3. **Vercel → projeto `comments-server` → Settings → Environment Variables.**
   Confirme ou defina, em **Production** (e em **Preview** se testar lá):

   | Variável | Valor |
   | --- | --- |
   | `SUPABASE_URL` | Project URL do Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | chave `service_role` do Supabase |
   | `APP_ID` | o mesmo `app_id` do site |
   | `ADMIN_TOKEN` | segredo de administração já em uso |
   | `SITE_URL` | `https://vascofire.eu.org` (sem barra no fim) |
   | `NEWSLETTER_TOKEN_SECRET` | segredo novo e longo; recomendado. Sem ele, vale o `ADMIN_TOKEN` |
   | `ALLOWED_ORIGINS` | só origens extra. Não precisa de pôr a origem sem `www` nem a com `www`: o código acrescenta sempre as duas a partir de `SITE_URL` |

   Opcional: `NEWSLETTER_RATE_LIMIT=3` (valor por omissão).

4. **Vercel → Deployments → … → Redeploy** do `comments-server` (ou faça
   push; a Vercel volta a publicar sozinha se a integração Git estiver ativa).
   Sem este deploy, o código novo — incluindo a aceitação da origem `www` —
   não entra.
5. **Teste.** Abra `https://vascofire.eu.org/assinar/` e inscreva um email de
   teste. Repita em `https://www.vascofire.eu.org/assinar/` se o site responder
   nesse endereço.

   - `201` com `unsubscribeUrl`: inscrição gravada.
   - `403` «Origem não autorizada»: a origem exata não está em
     `ALLOWED_ORIGINS` nem é uma variante do `SITE_URL`. Corrija
     `SITE_URL`/`ALLOWED_ORIGINS` e volte a fazer deploy.
   - `503`: falta um segredo. Verifique `IP_HASH_SECRET` ou `ADMIN_TOKEN` e
     `NEWSLETTER_TOKEN_SECRET` ou `ADMIN_TOKEN`.
   - `400` do Supabase com `42P10` («no unique or exclusion constraint
     matching the ON CONFLICT specification»): o SQL do passo 2 ainda não
     correu nesta base. Corra `supabase/schema.sql` outra vez.
6. **Confirme a lista.** Com o seu `ADMIN_TOKEN`:

   ```bash
   HOST=https://vascofiresite.vercel.app
   TOKEN=...   # o ADMIN_TOKEN

   curl -s -H "Authorization: Bearer $TOKEN" \
     "$HOST/api/admin/newsletter?status=active"
   ```

   O email de teste tem de aparecer em `subscribers`, com `estado` `ativo`.
   Sem o cabeçalho `Authorization: Bearer …`, a resposta é `401`.
7. **Teste o cancelamento.** Abra a `unsubscribeUrl` do passo 5 (ou exporte o
   CSV com `?status=active&format=csv` e abra a ligação da segunda coluna).
   Deve ver «Inscrição cancelada». Depois, confirme que o email saiu dos
   ativos com o passo 6.

Se voltar a correr o SQL mais tarde, não precisa de apagar nada: o ficheiro é
repetível e mantém as linhas existentes.

## Avisos e moderação pelo Telegram

Com `TELEGRAM_BOT_TOKEN` e `TELEGRAM_CHAT_ID` definidos, cada comentário novo
origina um aviso no Telegram com o nome, a página, a data e o texto — e
com botões para **aprovar** ou **reprovar** sem abrir o terminal. *Reprovar*
**apaga** o comentário (e as respostas, como na API). Com `MODERATION=off`, o
aviso chega na mesma altura em que o comentário é publicado e traz apenas o
botão *Eliminar*.

O aviso é gravado numa fila (`telegram_outbox`, criada pelo `schema.sql`)
**antes** de a resposta ao visitante sair e só depois é enviado: um Telegram
lento não atrasa o comentário e um aviso não se perde se a função for congelada
logo a seguir. A fila é esvaziada a cada comentário novo, a cada pedido do
webhook do Telegram e pelo cron de `vercel.json`
(`/api/notifications/flush`, com `CRON_SECRET`); também pode ser forçada à mão:

```bash
curl -s -X POST "$HOST/api/notifications/flush" -H "Authorization: Bearer $TOKEN"
```

A resposta conta o que aconteceu: `sent` (entregues), `failed` (falharam nesta
passagem), `dropped` (desistimos deles) e `pending` (quantos ficam na fila
depois do flush). O `pending` é contado na base de dados e só este endpoint o
pede — os flushes automáticos não gastam esse pedido, e no resultado deles o
campo não aparece. Vale `null` se a contagem falhar e conta na mesma as linhas
antigas quando o Telegram está desligado.

O flush tem um **orçamento de 8 segundos**: se o Telegram estiver lento, para
entre avisos e deixa os restantes para o próximo flush — a fila é durável, por
isso parar não perde nada. Por isso `pending` pode ser maior do que o que
sobrou do lote. É esse orçamento, junto com `maxDuration: 30` no `vercel.json`
(cada envio pode gastar até 8 s), que impede a função de morrer a meio.

Enquanto um aviso que falhou estiver na fila, o `/health` mostra o último erro
em `telegramLastError` (`error`, `attempts` e `since`, o início da série de
falhas). Não inclui o chat porque a rota é pública — para o ver, consulte a
`telegram_outbox`. Depois de a linha ser entregue, o erro desaparece; as descartadas
mantêm o erro gravado (rasto consultável em `telegram_outbox` e em `/health`).

Um aviso que falha sempre — chat com o id errado, bot removido do grupo, ou,
com menos frequência, um erro repetido do Telegram — não pode ficar a bloquear
a fila. Cada linha guarda as tentativas que falharam (`attempts`), o início da
série de falhas (`first_failed_at`) e o último erro (`last_error`), e é
descartada:

- logo à primeira, quando o Telegram responde com um erro definitivo (4xx:
  chat não encontrado, bot bloqueado, mensagem inválida — repetir dava o mesmo);
- ao fim de 3 tentativas **e** de `TELEGRAM_RETRY_WINDOW_MIN` desde a primeira
  falha (30 minutos por omissão), nos restantes casos (rede, 429, 5xx).

O tempo conta porque a fila é esvaziada várias vezes em segundos — a cada
comentário novo, a cada webhook do Telegram, pelo cron e por um `flush` à mão —
e só as tentativas bastariam para um apagão curto do Telegram deitar fora os
avisos que a fila existe justamente para guardar. Enquanto a janela não passar,
o aviso fica na fila e volta a ser tentado. A janela é ajustável em
`TELEGRAM_RETRY_WINDOW_MIN` (minutos, 30 por omissão): aumente-a para tolerar
apagões mais longos, ou use `0` se preferir que um aviso saia da fila assim que
as tentativas acabarem.

Os avisos com menos tentativas saem primeiro, por isso os avisos novos são
entregues mesmo enquanto um chat mal configurado está a ser descartado. Cada
descarte fica nos logs com o motivo (`[telegram] aviso … descartado após N
tentativa(s) em M min: …`), o que identifica logo o `TELEGRAM_CHAT_ID` errado.

Aprovar pelo Telegram faz o mesmo que aprovar pela API: o comentário aparece no
site. Depois do clique, os botões desaparecem e o aviso passa a mostrar *Aprovado* ou
*Reprovado e eliminado*.

Quando uma edição volta a pôr um comentário pendente (`MODERATION=on`), chega
um aviso **Comentário editado** com os mesmos botões, para rever o texto novo.

### Configurar

1. Fale com [@BotFather](https://t.me/BotFather), use `/newbot` e guarde o token.
2. Junte o bot ao chat ou grupo que deve receber os avisos e escreva-lhe uma
   mensagem.
3. Descubra o `chat_id`:

   ```bash
   curl -s "https://api.telegram.org/bot<TOKEN>/getUpdates" | grep -o '"chat":{"id":[-0-9]*'
   ```

   Em grupos o id é negativo (p. ex. `-1001234567890`).
4. Defina na Vercel `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` e um
   `TELEGRAM_WEBHOOK_SECRET` inventado (uma palavra-passe longa).
5. Aponte o webhook para o serviço, com o mesmo segredo:

   ```bash
   curl -s "https://api.telegram.org/bot<TOKEN>/setWebhook" \
     -d "url=https://vascofire-comentarios.vercel.app/api/telegram/webhook" \
     -d "secret_token=<TELEGRAM_WEBHOOK_SECRET>"
   ```

   A resposta deve ser `{"ok":true,...}`; confirme com `getWebhookInfo`.
6. Publique um comentário de teste: o aviso deve chegar com os botões. Depois de
   aprovar ou reprovar, os botões desaparecem e o aviso mostra o que foi feito.

Sem `TELEGRAM_WEBHOOK_SECRET` o aviso chega na mesma, mas o webhook responde
503: ninguém pode aprovar comentários chamando o URL diretamente. O webhook
ignora ainda cliques que não venham de um dos chats de `TELEGRAM_CHAT_ID`.

O webhook é uma rota normal (`POST /api/telegram/webhook`, com o cabeçalho
`x-telegram-bot-api-secret-token`), pelo que pode ser testado localmente com
`curl` — é assim que o aviso do Telegram chega à função da Vercel.

## Dados e cópias de segurança

No Supabase, os comentários vivem na tabela `public.comments`. Para exportar:

```bash
# Project Settings → Database → Connection string, ou no SQL Editor:
#   copy (select * from public.comments) to stdout with (format csv);
```

### Migrar de um `comments.json` antigo

Se já tinha comentários no ficheiro local, copie-os para o Supabase uma vez:

```bash
cd comments-server
export SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=...
DATA_DIR=/caminho/para/data node --input-type=module \
  -e "import('./lib/store.mjs').then((m) => m.migrateFileToSupabase())"
```

A migração ignora os `id` já existentes, por isso pode ser repetida sem duplicar.

## Testes

Os testes são 27, com `node:test` e sem rede, dependências ou Supabase (usam um
`comments.json` temporário):

- `test/outbox.test.mjs` (7) — fila dos avisos do Telegram, com uma Bot API
  falsa: erro definitivo, tentativas dentro da janela, ordem, descarte, o
  `pending` da fila toda e o orçamento de tempo.
- `test/forms.test.mjs` (8) — formulário de contacto: origem recusada, campo
  armadilha, validação, gravação e caixa de entrada, marcar lida e apagar, limite
  por IP e método errado.
- `test/security.test.mjs` (7) — `/health` sem configuração exposta, envios
  recusados sem `IP_HASH_SECRET`, CORS a falhar fechado, painel sem cache
  partilhada e widget com cache pública.
- `test/email.test.mjs` (4) — entrega do aviso ao Worker: segredo e campos no
  pedido, sem email do visitante, recusa do Worker e falha do Worker.
- `test/email-off.test.mjs` (1) — sem `FORM_MAILER_URL` não há aviso e o
  formulário continua a funcionar.

```bash
cd comments-server
npm test
```

## Limites e proteções

- `pageId` tem de bater com o `page.url | absolute_url` do artigo; mudar o URL de
  um artigo (ou `url` no `_config.yml`) faz os comentários antigos deixarem de
  aparecer — o `pageId` muda.
- Máximo 40 caracteres de nome e 2000 de comentário.
- A conversa de cada página é servida até 500 comentários (incluindo respostas);
  o `total` devolvido pode ser maior.
- Máximo `RATE_LIMIT` envios (comentários e respostas) por IP em 10 minutos (429
  acima disso, com `Retry-After`); o IP vem de `x-forwarded-for`, não do socket.
- No formulário, máximo `FORM_RATE_LIMIT` mensagens por IP em 10 minutos
  (por omissão 3), os mesmos limites de 10 minutos e `Retry-After`; nome até 80
  caracteres, email até 160, assunto até 120 e mensagem até 4000.
- Campo armadilha (`website`) nos dois; pedidos sem uma origem em
  `ALLOWED_ORIGINS` recebem 403 (não há `*` por omissão).
- O aviso por email leva o texto escapado, o email do visitante em `Reply-To`
  e nunca falha o envio: a mensagem já está guardada.
- Sem `IP_HASH_SECRET` (nem `ADMIN_TOKEN`) os envios recebem 503 em vez de
  guardarem um hash com um sal previsível.
- O texto é guardado tal como escrito e desenhado com `textContent`: HTML não é
  interpretado, portanto `<b>ola</b>` aparece literalmente.
- Do IP só se guarda um HMAC. Não há cookies nem login de leitores.
- O serviço não faz TLS. Use o certificado do alojamento (a Vercel já o faz).

## Estrutura

```
comments-server/
├── api/[...route].mjs   função serverless da Vercel
├── lib/
│   ├── config.mjs       variáveis de ambiente
│   ├── http.mjs         CORS, JSON, IP real e hash do IP
│   ├── background.mjs   trabalho fora do caminho da resposta (waitUntil)
│   ├── outbox.mjs       fila durável dos avisos do Telegram
│   ├── email.mjs        entrega do aviso ao Worker form-mailer
│   ├── telegram.mjs     avisos e botões de moderação no Telegram
│   ├── router.mjs       rotas da API e ficheiros estáticos
│   └── store.mjs        Supabase (produção) e ficheiro JSON (local)
├── public/
│   ├── index.html       página de estado
│   ├── admin.html       painel: comentários e mensagens (ADMIN_TOKEN)
│   └── js/
│       ├── cusdis.es.js widget
│       └── widget/lang/ etiquetas por idioma
├── supabase/schema.sql  tabela, índices e RLS
├── test/
│   ├── outbox.test.mjs   testes da fila (node:test)
│   ├── forms.test.mjs    testes do formulário de contacto
│   ├── email.test.mjs    testes do aviso por email
│   └── security.test.mjs testes das proteções (CORS, /health, cache)
├── server.mjs           servidor local / Docker
├── vercel.json
└── Dockerfile
```

## Desligar comentários

- Globalmente: `comments_default: false` em `_data/theme.yml`, ou
  `enabled: false` em `_data/comments.yml`.
- Formulário de contacto: desligue **Definições › Formulário de contacto**
  (`enabled: false` em `_data/forms.yml`) ou tire `form: true` da página.
- Num artigo: campo **Comentários** no editor do CMS.
