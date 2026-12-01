# cms-oauth — login do CMS

Proxy OAuth do `/admin/`. É um **Worker** do Cloudflare: recebe `/auth`, manda o
pedido ao GitHub, recebe o código em `/callback`, troca-o pelo token com o
`client secret` e entrega o token à janela do CMS por `postMessage`. O site é
estático, por isso esta troca não pode acontecer no Cloudflare Pages.

| Rota | O que faz |
| --- | --- |
| `GET /auth?provider=github` | redireciona para o GitHub (autorização) |
| `GET /callback?code=…` | troca o código pelo token e devolve-o ao CMS |
| `GET /` | página mínima, para confirmar que o Worker está publicado |

Variáveis: `GITHUB_CLIENT_ID` (público), `GITHUB_CLIENT_SECRET` (secret) e
`ALLOWED_ORIGINS` (origem do site que recebe o token).

## Pôr o login a funcionar

A ordem importa num ponto: o **callback URL** da OAuth App é o endereço do
Worker, que só se conhece depois do primeiro deploy. Por isso o Worker vem
primeiro.

### 1. Publicar o Worker

```bash
cd cms-oauth
npx wrangler login          # só na primeira vez
npx wrangler deploy
```

O deploy imprime o endereço, algo como
`https://vascofiresite-oauth.<subdominio>.workers.dev` — o nome vem de
`name` no `wrangler.toml` e `<subdominio>` é o da conta Cloudflare. Aponte-o.

Neste passo o client id ainda é o marcador de exemplo: é normal, ainda não há
OAuth App criada.

### 2. Criar a GitHub OAuth App

GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**:

| Campo | Valor |
| --- | --- |
| Application name | `CMS vascofiresite` |
| Homepage URL | `https://vascofiresite.pages.dev` |
| Authorization callback URL | `https://vascofiresite-oauth.<subdominio>.workers.dev/callback` |

O callback tem de ser **exatamente** o endereço que o `wrangler deploy` mostrou,
mais `/callback` no fim: `https`, sem barra final depois de `callback`, sem
barra no fim do endereço. É para lá que o GitHub entrega o código; qualquer
diferença dá `redirect_uri_mismatch`.

Depois de criar a app, o **Client ID** está à vista e o **Client secret** sai de
*Generate a new client secret* (só aparece uma vez — copie-o logo).

### 3. Pôr o client id e o secret no Worker

```bash
# o client id é público: fica no wrangler.toml, em [vars] GITHUB_CLIENT_ID
# (substitua COLOQUE_AQUI_O_CLIENT_ID)
npx wrangler deploy

# o secret nunca vai para o repositório
npx wrangler secret put GITHUB_CLIENT_SECRET
```

Ajuste também `ALLOWED_ORIGINS` no `wrangler.toml` se o site tiver domínio
próprio: é a origem que recebe o token, sem barra no fim.

Confirme que o Worker responde: abra `https://…workers.dev/` e deve ver a página
que diz que o login começa em `/admin/`.

### 4. Dizer ao CMS qual é o Worker

```bash
npm run setup -- --cms-proxy https://vascofiresite-oauth.<subdominio>.workers.dev
```

Escreve `backend.base_url` no `admin/config.yml` (mantém o resto do ficheiro e
pergunta só o que falta; `--yes` aceita os valores atuais). Confirme que ficou:

```yaml
backend:
  name: github
  repo: vascofire/vascofiresite
  branch: master
  base_url: https://vascofiresite-oauth.<subdominio>.workers.dev
  auth_endpoint: auth
```

Também pode trocar a linha à mão — o `setup` é só conveniência e validação.

### 5. Publicar o site

```bash
git add admin/config.yml
git commit -m "Liga o login do CMS ao Worker"
git push
```

O Cloudflare Pages reconstrói e passa a servir `admin/config.yml` com o
`base_url` novo. O ficheiro é copiado tal como está no repositório, por isso
`npm run build` antes do push mostra exatamente o que vai ser publicado em
`_site/admin/config.yml`. Antes deste push, o site publicado continua com o
`base_url` antigo e não autentica.

### 6. Entrar

`https://vascofiresite.pages.dev/admin/` → **Login with GitHub**.

Qualquer conta GitHub **com permissão de escrita** em
`vascofire/vascofiresite` consegue publicar: o token é dessa conta e os commits
ficam no nome dela. O scope pedido é `repo`, necessário para o fluxo editorial
(ramo + pull request).

## Se o login falhar

| Sintoma | Causa provável |
| --- | --- |
| `redirect_uri_mismatch` no GitHub | callback da OAuth App diferente de `<worker>/callback` |
| `/auth` diz "Configuração em falta" | falta `GITHUB_CLIENT_ID` no Worker (passo 3, com deploy) |
| "Falha no login" com erro do GitHub | client secret errado/expirado, ou código já usado |
| O popup fecha e o CMS fica no login | `ALLOWED_ORIGINS` não é a origem do site, ou `base_url` com barra no fim |
| 404 ou erro de rede no Worker | deploy não correu, ou `base_url` com nome/subdomínio errado |

## Testes

```bash
npm test                                   # na raiz do projeto
node --test cms-oauth/worker.test.mjs
```

Sem rede: o pedido ao GitHub é substituído por um `fetch` falso. Cobrem `/auth`
(sem e com client id), a troca do código e o `postMessage` entregue à origem do
site, `/callback` sem código, o erro do GitHub, o GitHub inacessível e o 404.
