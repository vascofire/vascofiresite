# cms-oauth — pôr o login do CMS a funcionar

O `/admin/` fala com um **Worker** da Cloudflare: é ele que troca o código do
GitHub por um token, porque o site é estático e não pode guardar segredos.
Tudo o que se segue faz-se nas páginas dos serviços — **não precisa de terminal**.

O login leva um `state` assinado com o client secret (HMAC) e guardado num
cookie só do domínio do Worker: o `/callback` só entrega o token ao site se o
GitHub devolver esse mesmo valor e a assinatura bater certo — sem ele, um site
qualquer podia começar o login e receber o token de quem o terminasse. O token
só sai para uma origem de `ALLOWED_ORIGINS`; sem essa variável, o login falha
fechado (500) em vez de aceitar qualquer origem.

A ordem não é arbitrária: o endereço do Worker (passo 2) é o *callback* da
OAuth App (passo 3), e o mesmo endereço vai para o CMS (passo 5).

| # | Onde | O que fica feito | O que precisa de guardar |
| --- | --- | --- | --- |
| 1 | GitHub Desktop | o código do projeto fica no GitHub | — |
| 2 | Cloudflare | Worker publicado | endereço `…workers.dev` |
| 3 | GitHub | OAuth App criada | Client ID e Client secret |
| 4 | Cloudflare | Worker com o id e o secret | — |
| 5 | GitHub | CMS com o endereço do Worker | — |
| 6 | — | login no `/admin/` | — |

## 1. Publicar o projeto no GitHub

O repositório local tem commits por enviar (o `master` está 14 à frente). Sem
eles, o `admin/config.yml` e o `cms-oauth/worker.mjs` ainda não existem em
github.com e não há nada para copiar nos passos seguintes.

- **GitHub Desktop** → escolha o repositório → botão **Push origin** (canto
  superior direito).
- **(Ou)** diga-me que quer o push e eu faço, sem mais nada.

Confirme em `github.com/vascofire/vascofiresite` que a pasta `cms-oauth/`
aparece. O site em `vascofiresite.pages.dev` também se reconstrói sozinho.

## 2. Criar o Worker na Cloudflare

Use a **mesma conta** que gere o site no Cloudflare Pages. Não é preciso cartão
nem plano pago.

1. Abra **dash.cloudflare.com** e entre. No menu da esquerda escolha
   **Workers & Pages** (em contas mais recentes aparece dentro de
   *Compute (Workers)*).
2. Canto superior direito: **Create** → separador **Workers** →
   **Start with Hello World!** (a etiqueta pode variar: *Create Worker*).
3. Nome: **`vascofiresite-oauth`** — minúsculas, sem espaços. É este nome que
   forma o endereço, e não se muda depois. **Deploy**.
4. Na página do Worker, clique **Edit code** (`</>`). Abre um editor com um
   ficheiro `worker.js` e código de exemplo (*"Hello World!"*).
5. Noutro separador, abra
   `github.com/vascofire/vascofiresite/blob/master/cms-oauth/worker.mjs`,
   clique **Raw** (canto superior direito do código) e **`Ctrl+A`**,
   **`Ctrl+C`**.
6. Volte ao editor da Cloudflare: **`Ctrl+A`** (seleciona o exemplo) e
   **`Ctrl+V`**. O código colado começa em `const AUTHORIZE_URL` e acaba na
   última `}` do ficheiro; se virem dois códigos misturados, apague tudo
   (`Ctrl+A`, `Delete`) e cole outra vez.
7. **Deploy** (canto superior direito) e confirme no aviso que aparece.
8. Copie o endereço do Worker. Está no topo da página do Worker, ou em
   **Settings → Domains & Routes**, na linha terminada em `workers.dev`. Tem a
   forma **`https://vascofiresite-oauth.<subdomínio>.workers.dev`**.

   Copie-o da **barra de endereço** do browser quando abre o Worker — é mais
   seguro do que o escrever à mão, porque este endereço tem de coincidir letra
   por letra com o *callback* do passo 3. **Sem barra no fim.**

Ainda não há login (faltam o id e o secret, passo 4), mas o Worker já responde:
abra o endereço copiado e deve ver *"Proxy OAuth do Decap CMS. O login começa
em /admin/"*. Se vir **"Configuração em falta"**, abriu `/auth`; volte à raiz.

> O nome `vascofiresite-oauth` é só para o endereço bater com o resto do guia.
> Se a Cloudflare recusar o nome, use outro — mas então use sempre o endereço
> que ela mostrar, nos passos 3, 4 e 5.
>
> Nesta conta o subdomínio é **`vascofire`**, por isso o endereço esperado é
> **`https://vascofiresite-oauth.vascofire.workers.dev`**. É esse o endereço dos
> passos 3 e 5; confirme no ecrã antes de copiar.

## 3. Criar a GitHub OAuth App

> **É o *Settings da conta*, não o do repositório.** Chega-se pela **foto de
> perfil** (canto superior direito) → **Settings**; o endereço passa a
> `github.com/settings/profile`. Esse menu tem *Public profile*, *Account*,
> *Appearance*… e, nos últimos itens, *Developer settings*. O *Settings*
> dentro de `vascofire/vascofiresite` é outro: lá há *Branches*, *Webhooks*,
> *Pages* e *Delete this repository*, e **não há** *Developer settings*.
> Atalho directo: `https://github.com/settings/developers`.

1. Em github.com, foto do canto superior direito → **Settings**.
2. Menu esquerdo, nos últimos itens: **Developer settings** → **OAuth Apps** →
   **New OAuth App** (ou *Register a new application*).
3. Preencha exatamente:

   | Campo | O que escrever |
   | --- | --- |
   | Application name | `CMS vascofiresite` |
   | Homepage URL | `https://vascofiresite.pages.dev` |
   | Application description | pode ficar **vazio** |
   | Redirect URI | o endereço do passo 2 **+ `/callback`** |

   O **Redirect URI** é o campo que antes se chamava *Authorization callback
   URL* — é o mesmo. Fica assim, já com o subdomínio desta conta:

   ```text
   https://vascofiresite-oauth.vascofire.workers.dev/callback
   ```

   Tem de ser igual ao endereço do Worker, com `https`, sem barra no fim e com
   `/callback` acrescentado. Qualquer diferença dá `redirect_uri_mismatch` no
   login.

   As duas caixas que aparecem a seguir ficam **desmarcadas**:

   - **Allow wildcard matching** aceitaria coringas no endereço (qualquer
     subdomínio) em vez deste fixo. Não é preciso e é menos seguro.
   - **Enable Device Flow** serve para aparelhos sem browser, com um código em
     `github.com/login/device`. O CMS corre no browser e o GitHub assinala esta
     opção como risco de phishing.

   Se aparecer **Expire user access tokens**, deixe **marcada** (é o valor por
   omissão): ao fim de 8 horas o CMS pede login outra vez, e o login continua
   a funcionar.

4. **Register application**.
5. Na página da app: **Client ID** está à vista — copie.
6. **Generate a new client secret** → copie o valor **agora** (só aparece esta
   vez; se se perder, gere outro).

## 4. Guardar o id e o secret no Worker

1. Cloudflare → **Workers & Pages** → `vascofiresite-oauth` → **Settings**.
2. **Variables and Secrets** → **Add** três vezes:

   | Nome | Tipo | Valor |
   | --- | --- | --- |
   | `GITHUB_CLIENT_ID` | Text | o Client ID do passo 3 |
   | `GITHUB_CLIENT_SECRET` | **Secret** | o Client secret do passo 3 |
   | `ALLOWED_ORIGINS` | Text | `https://vascofire.eu.org,https://www.vascofire.eu.org,https://vascofiresite.pages.dev` (**obrigatório**; são as origens que recebem o token) |

3. **Deploy** (a Cloudflare pede para confirmar a nova versão).

`ALLOWED_ORIGINS` é a lista de endereços de onde o `/admin/` pode estar aberto e receber o token, separados por vírgula, sem barra no fim. Tem de incluir **o endereço exato que tem no browser quando clica no login** — se abrir `https://vascofire.eu.org/admin/`, essa origem tem de estar na lista; só com `https://vascofiresite.pages.dev` o login diz «Sessão iniciada» mas o token não é entregue e o CMS fica no botão de login. Sem esta variável o login responde **500 — Configuração em falta**, e nenhum token é entregue.

Depois de guardar as variáveis, abra `https://oauth.vascofire.eu.org/status` (com o Worker atualizado): a página mostra as origens definidas, sem mostrar segredos. Se o endereço do CMS não aparecer ali, é essa a causa.

## 5. Dizer ao CMS qual é o Worker

No GitHub, sem instalar nada:

1. `github.com/vascofire/vascofiresite` → pasta **admin** → **config.yml**.
2. Ícone do lápis (**Edit this file**).
3. Procure a linha `base_url:` (está com um endereço de exemplo). Troque
   **só a palavra `SUBDOMINIO`** por `vascofire`:

   ```yaml
   base_url: https://vascofiresite-oauth.vascofire.workers.dev
   ```

   Sem barra no fim. O resto do ficheiro não muda.
4. **Commit changes** → **Commit changes** (pode deixar a mensagem sugerida).

O Cloudflare Pages reconstrói sozinho (2 a 3 minutos). Acompanhe em
**Workers & Pages** → o projeto do site → **Deployments**, até aparecer
*Success*.

## 6. Entrar

1. Abra `https://vascofiresite.pages.dev/admin/config.yml` e confirme que a
   linha `base_url:` já tem o endereço do Worker (se ainda tiver `SUBDOMINIO`, o
   Pages não reconstruiu — ver abaixo).
2. Abra `https://vascofiresite.pages.dev/admin/` → **Login with GitHub**.
3. Autorize. Qualquer conta GitHub **com permissão de escrita** em
   `vascofire/vascofiresite` consegue publicar; os commits ficam no nome dela.

## Se algo falhar

| O que vê | Onde está o problema |
| --- | --- |
| Não encontro **Developer settings** | está no *Settings da conta* (foto de perfil), não no *Settings* do repositório — ver o aviso do passo 3 |
| `redirect_uri_mismatch` no GitHub | o **Redirect URI** da OAuth App (passo 3) não é exatamente `<endereço do Worker>/callback` |
| Página **"Configuração em falta"** no endereço do Worker | falta `GITHUB_CLIENT_ID` no passo 4, ou não fez **Deploy** depois de a adicionar |
| Popup **"Falha no login"** com erro do GitHub | Client secret errado/expirado, ou o código já foi usado (tente outra vez) |
| A janela diz «Sessão iniciada» e o CMS continua no login | a origem de onde o `/admin/` está aberto não está em `ALLOWED_ORIGINS` (passo 4): acrescente o endereço exato do browser (ex. `https://vascofire.eu.org`) e faça **Deploy**. Com o Worker atualizado, a própria janela diz qual é a origem recusada. Outra causa possível: o `base_url` (passo 5) tem barra no fim |
| Página **"Login recusado"** (`state` inválido) | o `state` expirou (10 minutos) ou o cookie foi apagado: volte ao `/admin/` e tente outra vez. Se acontecer sempre, o `GITHUB_CLIENT_SECRET` mudou depois de o login começar |
| Página **"Configuração em falta"** no `/callback` | falta `ALLOWED_ORIGINS` no Worker (passo 4) |
| 404 ou "not found" no endereço do Worker | o nome ou o subdomínio no `base_url` está errado |
| `/admin/config.yml` publicado ainda mostra `SUBDOMINIO` | o Pages não reconstruiu: **Workers & Pages** → projeto do site → **Deployments**. Se não mostrar *Connected to Git*, o projeto foi criado por upload direto e é preciso recriá-lo com **Connect to Git** |

## Ficheiros e onde entram

- `cms-oauth/worker.mjs` — o código colado no Worker (passo 2).
- `cms-oauth/wrangler.toml` — só para quem publicar por terminal; não é usado
  pelos passos acima.
- `admin/config.yml` — `backend.base_url` com o endereço do Worker (passo 5).
- Client ID — na OAuth App (passo 3) e no Worker (passo 4).
- Client secret — **só** no Worker (passo 4); nunca no repositório.

## Testes (opcional, por terminal)

```bash
npm test
```

Dez casos, sem rede: `/auth` (sem id, sem origens, e o redirecionamento com
`state` e cookie), o `/callback` sem código e com `state` inválido, a troca do
código, o erro do GitHub, o GitHub inacessível, o `/status` e o 404.
