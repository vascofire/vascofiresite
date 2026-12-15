# Site e blog com 12 templates, CMS no navegador e comentários próprios

Um projeto completo para publicar um site pessoal ou blog sem base de dados,
sem servidor de aplicação e sem mensalidades obrigatórias:

- **Node.js** gera o site estático a partir de Markdown (Liquid + marked).
- **Decap CMS** permite escrever e configurar tudo pelo navegador, com login
  pelo GitHub.
- **Cloudflare Pages** constrói e publica o site a cada `git push`.
- **12 templates modernos**, **16 paletas de cor** (15 temas por setor, mais Ardósia e Terracota Suave) e uma paleta **Personalizar** escolhidos no CMS.
- **Comentários próprios** (Cusdis auto-hospedado): os dados ficam consigo.
- **Configuração guiada** com um único comando.

---

## Índice

1. [Começar em três passos](#começar-em-três-passos)
2. [Os onze templates](#os-onze-templates)
3. [Personalização](#personalização)
4. [Comentários](#comentários)
5. [Gestor de conteúdos](#gestor-de-conteúdos)
6. [Estrutura do projeto](#estrutura-do-projeto)
7. [Comandos](#comandos)
8. [Publicar e atualizar](#publicar-e-atualizar)

---

## Começar em três passos

### 1. Preparar o projeto

Precisa de **Node 18+** (recomendado Node 20 ou superior). O projeto inclui
`bun.lock`; pode usar **Bun** ou **npm** indiferentemente.

```bash
git clone <este-repositório> o-meu-site
cd o-meu-site

bun install             # ou: npm install
npm run setup           # pergunta nome, autor, domínio, template, comentários…
npm run dev             # http://127.0.0.1:3000
```

O `npm run dev` arranca o servidor local em `0.0.0.0:3000`. Para o limitar ao
seu computador, use `HOST=127.0.0.1 npm run dev`; o porta muda com `PORT`.

O `npm run setup` escreve `_config.yml`, `_data/settings.yml`,
`_data/theme.yml`, `_data/comments.yml` e `admin/config.yml` — sem mexer no
resto. Também aceita tudo por argumentos, para automação:

```bash
node tools/setup.mjs --yes \
  --title "O meu blog" --author "Ana Silva" \
  --repo ana/meu-blog --url https://meu-blog.pages.dev \
  --template magazine --palette floresta
```

### 2. Publicar no GitHub

```bash
git add -A
git commit -m "Configuração inicial"
git remote add origin https://github.com/<utilizador>/<repositorio>.git
git push -u origin main
```

### 3. Publicar no Cloudflare Pages

1. Em [dash.cloudflare.com](https://dash.cloudflare.com), **Workers & Pages →
   Create → Pages → Connect to Git** e escolha o repositório.
2. Nas definições do build escolha o preset **None** (o projeto não usa um
   framework de front-end) e indique:
   - **Build command**: `npm run build:cloudflare`
   - **Build output directory**: `_site`
   - **Variáveis de ambiente**: `NODE_VERSION=20` (opcional; qualquer Node 18+
     serve).
3. **Save and Deploy**. O site fica em `https://<projeto>.pages.dev`.
4. Ajuste o endereço final: `npm run setup -- --url https://<projeto>.pages.dev`
   (escreve `url` em `_config.yml` e `site_url` em `admin/config.yml`).
5. O **CMS** precisa de autenticação: o `admin/config.yml` usa o backend
   GitHub, com um proxy OAuth publicado como Worker (`cms-oauth/`) — veja
   [Gestor de conteúdos](#gestor-de-conteúdos).

O comando `build:cloudflare` corre `node build.mjs` e copia `cloudflare/_headers`
para a raiz do site publicado (cabeçalhos de segurança e cache). O build gera
também `sitemap.xml`, `robots.txt`, `feed.xml` e `search.json`.

---

## Os doze templates

Escolha-se em **CMS → Definições → Tema e aspeto → Template**, ou em
`_data/theme.yml` (`template: …`). A estrutura muda; o conteúdo é o mesmo.

| Template | Carácter | Ideal para |
| --- | --- | --- |
| `aurora` | Editorial horizontal sereno: hero amplo, destaque e grelha | Blogs pessoais, ensaios |
| `magazine` | Revista em 3 colunas: manchete em overlay e regras fortes | Publicações com muitos artigos |
| `portfolio` | Galeria visual em placas, com legendas e navegação discreta | Fotografia, design, portfólio |
| `studio` | Dossier arquitetónico com índice numerado e rodapé invertido | Estúdios, agências, projetos |
| `journal` | Caderno literário com datas à margem e ritmo calmo | Diários, newsletters |
| `split` | Painel fixo à esquerda e caderno lateral à direita | Blogs com destaque forte |
| `grid` | Matriz modular de catálogo, com cartões planos | Portefólios, catálogos |
| `gallery` | Dípticos alternados de imagens grandes com legenda | Fotografia, viagens |
| `minimal` | Lista sem imagens, muito espaço branco | Ensaios, texto longo |
| `timeline` | Cronologia por ano, com linha e marcas | Arquivos, diários extensos |
| `atlas` | Revista de conhecimento: manchete, índice de áreas e leitura em fio | Publicações multi-temática, ciência, ensino |
| `mosaico` | Revista em blocos: artigo em destaque, temas com ícones e grelha de leitura | Publicações multi-temática, educação, cultura |

O cabeçalho da página inicial, o cabeçalho do artigo e o cabeçalho da
página fixa seguem o template escolhido, sem passos extra:
`_includes/hero-template.html`, `_includes/post-head.html` e
`_includes/page-head.html`, desenhados em `styles/templates/heroes.css` e
`styles/templates/posts.css`. O artigo e a página fixa mudam de abertura
(data à margem, ficha técnica, título largo ou centrado); o corpo, o
índice, as partilhas, os autores e os comentários são iguais em todos os
templates. A página fixa não tem autor nem tempo de leitura, por isso a
ficha do Studio mostra só a data, a margem só aparece quando a página tem
data, e sem data o cabeçalho fica simples mas com o aspeto do template.

Cada template tem o seu CSS em `styles/templates/` e partilha os mesmos
componentes (`styles/theme.css`), pelo que melhorias num sítio aplicam-se a
todos.

## Personalização

Tudo o que se segue está em `_data/theme.yml` e é editável no CMS.

### HTML embutido em artigos e páginas

Para mini-jogos, mini-apps e widgets pequenos há duas formas no editor de
artigos/páginas:

- **App embutido** — escolha um ficheiro da pasta `embutidos/` do repositório.
  A lista é gerada a cada push por `tools/list-apps.mjs` (workflow
  `apps-list.yml`) e aparece no campo **App embutido (pasta embutidos/)**. O app
  abre num iframe `/embutidos/<nome>.html`.
- **HTML embutido** — cole HTML, CSS e JavaScript num só bloco. É renderizado
  num iframe isolado (`srcdoc`).

A iframe ajusta a altura ao conteúdo do app (`assets/js/site.js` mede o
conteúdo e actualiza a altura), por isso não aparecem barras de rolagem da
iframe. O campo **Altura do embed (px)** é a altura inicial. Escolher um app
substitui o HTML colado.

O campo **Disposição do embed** escolhe **Um bloco** (só o app, largura toda) ou
**Dois blocos** (o app e um texto ao lado, definido em **Texto ao lado do app**,
com Markdown). Com dois blocos, em ecrãs até 820 px ficam um por baixo do outro.

O iframe usa `sandbox="allow-scripts allow-same-origin allow-forms allow-popups
allow-modals"`. O `allow-same-origin` permite que o app use `localStorage`,
`sessionStorage` e cookies da própria origem, por isso pode guardar dados no
navegador. Use apenas conteúdo da autoria do proprietário do site.

Para apps completos e independentes, continue a usar a galeria `/apps/`.

### Analítica sem cookies

O site não carrega Google Analytics nem Tag Manager. Em **Definições › Geral →
Analítica** escolhe-se entre **Sem analítica** e **Cloudflare Web Analytics**,
que não usa cookies, não guarda nada no navegador e por isso dispensa o aviso de
consentimento. Com o Cloudflare escolhido, cole em **Token do Cloudflare Web
Analytics** o token do beacon (Cloudflare → Web analytics → site do domínio).

O beacon é carregado uma única vez em todas as páginas, no `<head>`. Sem token
não é carregada analítica nenhuma.

### Assinatura por email

A página `/assinar/` mostra um formulário que envia o email para a lista do
serviço escolhido (por exemplo, o embed do Buttondown). Basta colar em
**Definições › Geral → Endereço do formulário da lista de emails** o endereço de
embed do serviço: o site não guarda endereços nem precisa de chave de API. Sem
esse endereço, a página mostra apenas a ligação para o RSS.

### Índice «Nesta página»

Os artigos com três ou mais títulos ganham um índice no topo, construído em
`assets/js/toc.js` a partir dos `h2`/`h3` do corpo. O texto do título vem de
`_data/ui.yml` (`toc`); nos artigos curtos o índice não aparece.

### Séries de artigos

O campo `serie` do front matter (CMS: **Artigos → Série**) agrupa artigos em
partes. Os artigos com o mesmo nome aparecem no fim de cada um, por ordem de
data, em `_includes/post_series.html`, e cada série tem uma página própria em
`/series/<nome>/` (`_layouts/serie.html`), gerada em `lib/jekyll.mjs` e listada
no sitemap. A caixa só aparece quando a série tem dois ou mais artigos.

| Opção | Valores | Efeito |
| --- | --- | --- |
| `template` | `aurora`, `magazine`, `portfolio`, `studio`, `journal`, `split`, `grid`, `gallery`, `minimal`, `timeline`, `atlas`, `mosaico` | Estrutura das páginas |
| `palette` | `tech-saas` (padrão), `dark-creative`, `education-culture`, `health-wellness`, `finance-corporate`, `ecommerce-minimal`, `gastronomy-cafe`, `sustainability`, `architecture-engineering`, `gaming-esports`, `legal-consulting`, `real-estate`, `fitness-sports`, `kids-learning`, `digital-brutalism`, `ardosia`, `personalizar` | Fundo principal e destaques que combinam com ele (claro e escuro) |
| `accent` | qualquer hex, ex. `#ff5c35` | Substitui a cor da paleta |
| `mode` | `auto`, `light`, `dark` | Modo de cor inicial (o visitante pode alternar) |
| `radius` | `sharp`, `soft`, `round` ou qualquer valor CSS | Cantos dos cartões e imagens |
| `width` | `narrow`, `normal`, `wide` ou qualquer largura CSS | Largura máxima do conteúdo |
| `font_body` / `font_headings` | ver `_data/fonts.yml` | Tipografia (Google Fonts) |
| `hero_style` | `template`, `image`, `split`, `centered`, `minimal`, `plain`, `none` | Cabeçalho da página inicial. `template` usa o cabeçalho próprio do template; `auto` continua aceite e cai em `template` |
| `card_style` | `soft`, `flat`, `bordered` | Aspeto dos cartões |
| `navbar_layout` | `bar`, `floating`, `minimal`, `pill` | Desenho da barra de navegação |
| `footer_style` | `simple`, `centered`, `minimal`, `statement` | Disposição do rodapé |
| `show_reading_time` | `true` / `false` | Tempo estimado de leitura |
| `show_author` | `true` / `false` | Autor nos artigos |
| `show_tags` | `true` / `false` | Temas e etiquetas |
| `show_share` | `true` / `false` | Botões de partilha |
| `show_related` | `true` / `false` | Artigos relacionados |
| `show_progress` | `true` / `false` | Barra de progresso de leitura |
| `image_zoom` | `true` / `false` | Ampliar imagens ao clicar |
| `comments_default` | `true` / `false` | Comentários ligados por omissão |

Os campos `radius`, `width`, `bannerheight` e `navbarheight` aceitam os valores
predefinidos ou qualquer valor CSS (ex. `10px`, `1100px`, `480px`, `4rem`).

O ícone do olho em **Definições › Tema e aspeto** abre
`/pre-visualizacao/template/`, uma janela com o site real onde se trocam o
template, a paleta e o modo antes de gravar. Fica fora do menu, fora do sitemap
e com `noindex`.

As paletas deixam de ser só uma cor de destaque sobre branco ou preto: cada
uma tem o seu **fundo principal**, superfícies, texto e **destaques que
combinam com esse fundo**, tanto no modo claro como no escuro. O catálogo
completo está em `_data/palettes.yml`; no CMS cada paleta mostra um quadrado
colorido (a amostra) antes do nome.

As seis paletas originais cobrem os casos mais vivos (`rosa`, `ambar`,
`violeta`); as seguintes são tons mais sóbrios, para uso profissional:
`petroleo` (verde-azulado), `indigo` (azul-violeta), `naval` (azul profundo),
`vinho` (bordô), `oliva` (verde terroso) e `ardosia` (areia clara com destaque
terracota). Duas são a preto e branco: `branco` (fundo branco-puro com destaques
pretos) e `preto` (fundo preto-puro com destaques brancos), cada uma com as
versões clara e escura.

O template **Atlas** tem um conjunto próprio de cinco paletas, pensadas para
os seus dois destaques: `cartografia` (papel quente, tinta índigo e siena),
`herbario` (papel verde, musgo e ameixa), `observatorio` (cinza-frio,
azul-meia-noite e cobre), `gazeta` (papel jornal, carmim e azul-ardósia) e
`meridiano` (verde-tinta e latão). Funcionam com qualquer template, mas a
combinação de dois tons foi escolhida a olhar para a página inicial do Atlas:
manchete, índice de áreas, fio de leitura e citações.

A paleta **Personalizar** permite escolher o fundo principal, o fundo
secundário, as superfícies, o texto, o texto secundário, as bordas e dois
destaques. Há também campos próprios para o modo escuro (`custom_bg_dark`,
`custom_surface_dark`, `custom_text_dark`); os campos vazios derivam
automaticamente para manter contraste.

O catálogo de tipografias em `_data/fonts.yml` inclui, além das anteriores,
**Plus Jakarta Sans**, **Outfit**, **Bricolage Grotesque**, **Manrope**,
**Cormorant Garamond** e **Source Serif 4**.

Outros ficheiros de configuração:

- `_data/settings.yml` — nome, descrição, autor, logótipo, favicon, imagem do
  cabeçalho, altura da barra, menu.
- `_data/fonts.yml` — catálogo de tipografias (acrescente as que quiser).
- `_data/ui.yml` — todos os textos da interface.
- `_data/social.yml` e `_data/share_buttons.yml` — ícones e partilha.
- `styles/theme.css` — tokens e componentes; `styles/templates/*.css` — cada
  template.

Quer outro template? Copie `styles/templates/minimal.css`, crie
`_includes/home/o-seu-nome.html` e acrescente o nome em cinco sítios:
`admin/config.yml` (opções do CMS), `tools/setup.mjs` (`TEMPLATES`),
`_includes/head.html` e `_layouts/blog.html` (um `{%- when "o-seu-nome" -%}`
em cada) e `_data/theme.yml` (comentário). Uma paleta nova é um bloco em
`_data/palettes.yml`, a opção no CMS e o nome em `tools/setup.mjs`. O
`_includes/theme-tokens.html` lê o catálogo e injeta os tokens; não é preciso
mexer em CSS.

## Galeria de apps, jogos e documentos

A página `/apps/` reúne os apps e jogos criados para o site e os documentos
publicados, filtrados por categoria. Cada cartão é um ficheiro em `_apps/`
(editável no CMS, em **Aplicações e jogos**) ou em `_docs/`, e aponta para o
item real:

| O que publica | Onde fica o ficheiro | Botão no cartão |
| --- | --- | --- |
| Jogo ou app em HTML | pasta `apps/` do GitHub, escolhida no campo **Ficheiro no GitHub** (ou upload, campo **Ficheiro**) | **Iniciar** (abre o jogo) |
| `.exe`, `.apk` ou ficheiro grande | **GitHub Releases** do repositório (até 2 GiB por ficheiro) | **Transferir** (com plataforma e tamanho) |
| Documento PDF, EPUB ou Markdown | pasta `documentos/` do GitHub, escolhida no campo **Ficheiro no GitHub**; maior que 25 MiB em Releases ou R2 | **Abrir documento** |

O HTML e os documentos não passam pelo build: `apps/` e `documentos/` são
copiados tal e qual, por isso um jogo pode ter os seus CSS, JS e `.wasm`.

Onde fica cada ficheiro:

- App de um ficheiro: `apps/<nome>.html`.
- App com vários ficheiros: `apps/<nome>/index.html`, com os restantes ficheiros
  na mesma pasta. O cartão aponta para a pasta, que abre o `index.html`.
- Documento: `documentos/<nome>.pdf` (ou `.epub`, `.md`).
- `.exe`, `.apk`, `.zip`: nunca no repositório, só num Release.

O ficheiro deve estar no GitHub antes de o cartão ser publicado. O campo
**Ficheiro no GitHub** do CMS mostra uma lista do que já existe em `apps/` e
`documentos/`; não é preciso escrever endereços. A lista vem de
`_data/apps_ficheiros.yml` e `_data/documentos_ficheiros.yml`, que o workflow
`.github/workflows/apps-list.yml` refaz a cada push com
`node tools/list-apps.mjs`. Um ficheiro novo aparece no CMS depois de o workflow
correr. O campo **Ficheiro (upload)** continua como reserva para HTML pequeno.

Regras:

- O jogo vive no ficheiro carregado em **Ficheiro** (por exemplo `apps/jogo.html`);
  **nunca** crie `apps/index.html`, que é a página da galeria.
- Os ficheiros carregam-se no gestor, no campo **Ficheiro** do cartão; um jogo
  com vários ficheiros fica numa pasta de `apps/`, indicada em **Ligação externa**.
- **Não** coloque `.exe`/`.apk` no repositório: o Cloudflare Pages limita cada
  ficheiro a 25 MiB e os binários ficam no histórico Git para sempre. Publique
  um Release (**Releases → Draft a new release**) e cole o link do ficheiro no
  campo **Ligação externa**, no formato
  `https://github.com/<utilizador>/<repo>/releases/latest/download/<ficheiro>`.
  Este endereço continua certo quando sobe a versão; um link com
  `releases/download/v1.2/...` parte na versão seguinte.
- A miniatura do cartão é uma imagem em `uploads/`, 16:9 (cerca de
  1200×675 px).
- O total de ficheiros do site é 20 000 (plano gratuito do Pages); um jogo
  grande com muitos ficheiros pode aproximar-se desse limite.
- Para ligar diretamente a uma categoria, use `/apps/#jogos` (ou o endereço da
  categoria em minúsculas).
- **Segurança:** um `.exe`/`.apk` descarregado do site pode gerar avisos do
  sistema (o ficheiro não é assinado); mostre sempre a versão e o tamanho no
  cartão.

## Comentários

Os comentários são servidos pelo serviço em `comments-server/`, compatível com o
widget que `_includes/comments.html` carrega. Corre como função serverless na
Vercel e guarda os comentários no PostgreSQL do Supabase.

1. Siga `comments-server/README.md` para criar a tabela no Supabase e publicar
   o serviço na Vercel.
2. Gere o identificador do serviço (`cd comments-server && npm run --silent
   app-id`) e defina-o como `APP_ID` na Vercel.
3. Preencha `_data/comments.yml` com o URL do serviço e o mesmo `app_id`:

```yaml
enabled: true
host: "https://comentarios.o-seu-dominio.pt"
app_id: "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
lang: pt-pt
```

Enquanto `host` ou `app_id` estiverem vazios, a secção de comentários não é
renderizada — o site funciona normalmente.

O **formulário de contacto** usa o mesmo serviço: uma página com `form: true` no
cabeçalho mostra a caixa de `_includes/form.html`, e o envio vai para
`POST <host>/api/forms/<id>`. As mensagens ficam na caixa de entrada do painel
`<host>/admin`, no separador **Mensagens**, com o mesmo `ADMIN_TOKEN` — não
aparecem no site. O aviso por email é enviado por um Worker da Cloudflare
(pasta `form-mailer`), a que o serviço entrega cada mensagem; o email do
visitante vai em **Reply-To** (responder ao email responde-lhe). Sem o Worker
configurado (`FORM_MAILER_URL` e `FORM_MAILER_SECRET` no serviço), as
mensagens ficam só no painel.

```yaml
# _data/forms.yml
enabled: true
host: "https://comentarios.o-seu-dominio.pt"
```

O limite é `FORM_RATE_LIMIT` mensagens por IP em 10 minutos (3 por omissão; um
valor inválido também usa 3) e o
serviço responde 403 a origens fora de `ALLOWED_ORIGINS`. A página
[`pages/contact.md`](pages/contact.md) já está ligada (`/contactos/`).

Também é possível desligar os comentários num artigo específico (campo
**Comentários** no editor) ou globalmente (`comments_default: false`).

## Gestor de conteúdos

- Endereço: `/admin/`.
- **Artigos** — título, subtítulo, imagem (ou SVG), legenda, temas,
  comentários e corpo.
- **Páginas** — Sobre, Contactos, etc.; o campo *Mostrar no menu* coloca-as na
  navegação.
- **Blocos da página inicial** — cartões da página `/inicio/`.
- **Autores** — nome, biografia e fotografia de cada autor, guardados em
  `_data/authors.yml`. Marque um como **autor principal**: ele entra nos artigos
  que não escolhem autores. No artigo, o campo **Autores** deixa escolher um ou
  vários nomes da lista, pela ordem em que aparecem.
- **Definições** — Geral, Tema e aspeto, Comentários, Formulário de contacto,
  Redes sociais, Partilha.

Os artigos antigos continuam a funcionar com o campo `author` (texto). Um
artigo sem autores nem `author` recebe o autor principal.

O fluxo editorial está ativo: *Save* → *Set status: Ready* → *Publish*. Cada
publicação faz commit no GitHub e o Cloudflare Pages reconstrói o site.

### Estúdio de Tema

Em **Tema e aspeto**, o formulário nativo do Decap continua a ser a fonte de
verdade, mas ganha uma camada de experiência por cima:

- **Template e paleta em cartões**, com mini-esquemas de layout e amostras de
  cor. A escolha atual fica marcada e a pré-visualização reage logo.
- **Grupos** (Base, Cores, Forma, Tipografia, Navegação, Cabeçalho, Rodapé e
  Conteúdo visível) em vez de uma lista plana.
- **Ajuda contextual**: o botão `i` ao lado de cada opção mostra a descrição;
  há também um interruptor “Ajuda sempre visível”.
- **Reset por campo** (`↺`) e três ações no topo: **Restaurar template**,
  **Restaurar paleta** e **Restaurar tudo**. O template e a paleta escolhidos
  mantêm-se; os resets só limpam personalizações e podem ser desfeitos durante
  10 segundos.
- **Pré-visualização** com tamanhos desktop/tablet/telemóvel e ligação para
  abrir a janela real. Os toggles de partilha, relacionados, progresso e zoom
  também aparecem na amostra.

O fluxo editorial não muda: os resets apenas alteram valores no formulário;
guardar, marcar como pronto e publicar continuam a ser ações explícitas. Se a
camada JavaScript falhar, o formulário nativo do Decap continua a funcionar;
`/admin/?studio=0` desliga-a para diagnóstico. Para validar o catálogo e os
defaults contra os YAML, corra `node tools/check-theme-studio.mjs`.

### Autenticação (login) no CMS

O `admin/config.yml` usa o backend `github` do Decap: o login é feito com uma
conta do GitHub e cada publicação é um commit no repositório. O site é
estático, por isso a troca do código OAuth por um token não pode acontecer no
Cloudflare Pages — faz-se num **Worker** incluído no projeto, em `cms-oauth/`.

O passo-a-passo completo — todo pelas páginas do GitHub e da Cloudflare, sem
terminal — está em [`cms-oauth/README.md`](cms-oauth/README.md).

Enquanto `base_url` tiver o endereço de exemplo, `/admin/` abre mas o login
falha. Sem esse Worker, pode sempre editar os ficheiros Markdown diretamente no
GitHub ou correr `npx decap-server` localmente.

Para editar localmente sem publicar:

```bash
npx decap-server     # terminal 1
npm run dev          # terminal 2 → http://127.0.0.1:3000/admin/
```

## Estrutura do projeto

```
admin/                 CMS (Decap) — config.yml e index.html
cms-oauth/             proxy OAuth do login do CMS (Worker do Cloudflare)
form-mailer/           aviso por email do formulário (Worker do Cloudflare)
_data/                 configuração editável (settings, theme, comments, fonts, ui…)
_includes/             componentes (head, nav, hero, cartões, comentários, formulário, home/*)
_layouts/              default, blog, post, page, home, tags, search, preview, custom, feed
_posts/                artigos em Markdown
pages/                 páginas fixas
styles/
  theme.css            tokens e componentes comuns
  templates/*.css      um ficheiro por template
assets/js/site.js      menu, modo claro/escuro, progresso, lightbox e SVG
assets/js/form.js      envia o formulário de contacto sem recarregar
assets/js/search.js    pesquisa no navegador (índice em /search.json)
build.mjs              gera o site em _site/ (inclui sitemap.xml e robots.txt)
server.mjs             servidor local (Express) que renderiza a cada pedido
lib/jekyll.mjs         motor de build: Liquid, Markdown, coleções, paginação
tools/setup.mjs        configuração guiada
search.json            índice de pesquisa gerado no build
feed.xml               RSS gerado no build
sitemap.xml            gerado em _site/sitemap.xml
robots.txt             gerado em _site/robots.txt
cloudflare/_headers    cabeçalhos do Cloudflare Pages
tools/pages-files.mjs  copia cloudflare/* para _site
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run setup` | Configuração guiada (site, CMS, tema, comentários) |
| `npm run dev` | Servidor local em `127.0.0.1:3000` (mude com `HOST`/`PORT`) |
| `npm run build` | Gera o site em `_site/` |
| `npm run build:cloudflare` | Build + ficheiros do Cloudflare Pages (`_headers`) |
| `npm run lint` | Verifica a sintaxe de `server.mjs`, `build.mjs` e `lib/jekyll.mjs` |
| `npm run cms` | Servidor local do CMS (usar com `npm run dev`) |
| `npm test` | Testes do proxy OAuth do CMS e do Worker de email (`node:test`); os do serviço correm em `comments-server` (`npm test` lá) |
| `npm run clean` | Limpa `_site/` |

## Publicar e atualizar

- **Conteúdo**: escreva no CMS; o Cloudflare Pages publica em poucos minutos.
- **Código**: `git push` para o ramo configurado (cada push reconstrói o site).
- **Tema**: mude no CMS e publique uma alteração qualquer (ou faça commit de
  `_data/theme.yml`).
- **Domínio próprio**: Workers & Pages → o projeto → *Custom domains*; atualize
  depois `url` em `_config.yml` e `site_url` em `admin/config.yml` (ou use
  `npm run setup -- --url https://o-seu-dominio`).

---

## Créditos

- Estrutura original do projeto por Chris Jennings
  ([publisha/blogbldr](https://github.com/publisha/blogbldr)), reorganizada e
  atualizada nesta versão.
- [LiquidJS](https://liquidjs.com), [marked](https://marked.js.org),
  [Decap CMS](https://decapcms.org),
  [Cloudflare Pages](https://pages.cloudflare.com).
- [Cusdis](https://github.com/djyde/cusdis), de Randy Lu (GPLv3), base do
  servidor de comentários incluído.

Conteúdo, imagens e logótipos de exemplo em `uploads/` servem apenas de
demonstração.
