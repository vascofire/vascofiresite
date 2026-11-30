# Site e blog com 5 templates, CMS no navegador e comentários próprios

Um projeto completo para publicar um site pessoal ou blog sem base de dados,
sem servidor de aplicação e sem mensalidades obrigatórias:

- **Jekyll** gera o site estático a partir de Markdown.
- **Decap CMS** (sucessor do Netlify CMS) permite escrever e configurar tudo
  pelo navegador.
- **Netlify** constrói e publica o site a cada `git push`.
- **5 templates modernos** e temas de cor escolhidos no CMS.
- **Comentários próprios** (Cusdis auto-hospedado): os dados ficam consigo.
- **Configuração guiada** com um único comando.

---

## Índice

1. [Começar em três passos](#começar-em-três-passos)
2. [Os cinco templates](#os-cinco-templates)
3. [Personalização](#personalização)
4. [Comentários](#comentários)
5. [Gestor de conteúdos](#gestor-de-conteúdos)
6. [Estrutura do projeto](#estrutura-do-projeto)
7. [Comandos](#comandos)
8. [Publicar e atualizar](#publicar-e-atualizar)

---

## Começar em três passos

### 1. Preparar o projeto

Precisa de **Ruby 3.3+**, **Bundler** e **Node 18+**.

```bash
git clone <este-repositório> o-meu-site
cd o-meu-site

bundle install          # instala o Jekyll e os plugins
npm run setup           # pergunta nome, autor, domínio, template, comentários…
npm run dev             # http://127.0.0.1:4000
```

O `npm run setup` escreve `_config.yml`, `_data/settings.yml`,
`_data/theme.yml`, `_data/comments.yml` e `admin/config.yml` — sem mexer no
resto. Também aceita tudo por argumentos, para automação:

```bash
node tools/setup.mjs --yes \
  --title "O meu blog" --author "Ana Silva" \
  --repo ana/meu-blog --url https://meu-blog.netlify.app \
  --template magazine --palette floresta
```

### 2. Publicar no GitHub

```bash
git add -A
git commit -m "Configuração inicial"
git remote add origin https://github.com/<utilizador>/<repositorio>.git
git push -u origin main
```

### 3. Ligar ao Netlify

1. Em [netlify.com](https://www.netlify.com), **Add new site → Import an
   existing project → GitHub** e escolha o repositório.
2. O Netlify lê o `netlify.toml`; confirme:
   - **Build command**: `bundle exec jekyll build`
   - **Publish directory**: `_site`
3. **Site configuration → Identity → Enable Identity**.
4. **Identity → Services → Enable Git Gateway**.
5. **Identity → Invite users** e convide o seu email.
6. Abra `/admin/`, aceite o convite e comece a escrever.

Não é preciso criar aplicações OAuth no GitHub. (Se preferir autenticação
direta com GitHub, o fim de `admin/config.yml` explica a alternativa.)

---

## Os cinco templates

Escolha-se em **CMS → Definições → Tema e aspeto → Template**, ou em
`_data/theme.yml` (`template: …`). A estrutura muda; o conteúdo é o mesmo.

| Template | Carácter | Ideal para |
| --- | --- | --- |
| `aurora` | Editorial minimal: hero amplo, artigo em destaque e grelha de dois | Blogs pessoais, ensaios |
| `magazine` | Revista: manchete em overlay, grelha de três colunas, regras fortes | Publicações com muitos artigos |
| `portfolio` | Mosaico de imagens com legendas em hover, navegação discreta | Fotografia, design, portfólio |
| `studio` | Tipografia enorme, índice numerado, rodapé invertido | Estúdios, agências, projetos |
| `journal` | Coluna estreita, datas à margem, ritmo de leitura calmo | Diários, newsletters |

Cada template tem o seu CSS em `styles/templates/` e partilha os mesmos
componentes (`styles/theme.css`), pelo que melhorias num sítio aplicam-se a
todos.

## Personalização

Tudo o que se segue está em `_data/theme.yml` e é editável no CMS.

| Opção | Valores | Efeito |
| --- | --- | --- |
| `template` | `aurora`, `magazine`, `portfolio`, `studio`, `journal` | Estrutura das páginas |
| `palette` | `oceano`, `floresta`, `ambar`, `violeta`, `grafite`, `rosa` | Cor de destaque |
| `accent` | qualquer hex, ex. `#ff5c35` | Substitui a cor da paleta |
| `mode` | `auto`, `light`, `dark` | Modo de cor inicial (o visitante pode alternar) |
| `radius` | `sharp`, `soft`, `round` | Cantos dos cartões e imagens |
| `width` | `narrow`, `normal`, `wide` | Largura máxima do conteúdo |
| `font_body` / `font_headings` | ver `_data/fonts.yml` | Tipografia (Google Fonts) |
| `hero_style` | `auto`, `image`, `plain`, `none` | Cabeçalho da página inicial |
| `card_style` | `soft`, `flat`, `bordered` | Aspeto dos cartões |
| `show_reading_time` | `true` / `false` | Tempo estimado de leitura |
| `show_author` | `true` / `false` | Autor nos artigos |
| `show_tags` | `true` / `false` | Temas e etiquetas |
| `show_share` | `true` / `false` | Botões de partilha |
| `show_related` | `true` / `false` | Artigos relacionados |
| `show_progress` | `true` / `false` | Barra de progresso de leitura |
| `image_zoom` | `true` / `false` | Ampliar imagens ao clicar |
| `comments_default` | `true` / `false` | Comentários ligados por omissão |

Outros ficheiros de configuração:

- `_data/settings.yml` — nome, descrição, autor, logótipo, favicon, imagem do
  cabeçalho, altura da barra, menu.
- `_data/fonts.yml` — catálogo de tipografias (acrescente as que quiser).
- `_data/ui.yml` — todos os textos da interface.
- `_data/social.yml` e `_data/share_buttons.yml` — ícones e partilha.
- `styles/theme.css` — tokens e componentes; `styles/templates/*.css` — cada
  template.

Quer um sexto template? Copie `styles/templates/journal.css`, acrescente uma
opção no CMS (`admin/config.yml`), um `{%- when "o-seu-nome" -%}` em
`_layouts/blog.html`, um `_includes/home/o-seu-nome.html` e um `when` em
`_includes/head.html`.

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

Também é possível desligar os comentários num artigo específico (campo
**Comentários** no editor) ou globalmente (`comments_default: false`).

## Gestor de conteúdos

- Endereço: `/admin/`.
- **Artigos** — título, subtítulo, imagem, legenda, temas, comentários e corpo.
- **Páginas** — Sobre, Contactos, etc.; o campo *Mostrar no menu* coloca-as na
  navegação.
- **Blocos da página inicial** — cartões da página `/inicio/`.
- **Definições** — Geral, Tema e aspeto, Comentários, Redes sociais, Partilha.

O fluxo editorial está ativo: *Save* → *Set status: Ready* → *Publish*. Cada
publicação faz commit no GitHub e o Netlify reconstrói o site.

Para editar localmente sem publicar:

```bash
npx decap-server     # terminal 1
npm run dev          # terminal 2 → http://127.0.0.1:4000/admin/
```

## Estrutura do projeto

```
admin/                 CMS (Decap) — config.yml e index.html
_data/                 configuração editável (settings, theme, comments, fonts, ui…)
_includes/             componentes (head, nav, hero, cartões, comentários, home/*)
_layouts/              default, blog, post, page, home, tags, search, feed
_posts/                artigos em Markdown
pages/                 páginas fixas
styles/
  theme.css            tokens e componentes comuns
  templates/*.css      um ficheiro por template
assets/js/site.js      menu, modo claro/escuro, progresso, lightbox
assets/js/search.js    pesquisa no navegador (índice em /search.json)
tools/setup.mjs        configuração guiada
search.json            índice de pesquisa gerado no build
netlify.toml           build e cabeçalhos do Netlify
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run setup` | Configuração guiada (site, CMS, tema, comentários) |
| `npm run dev` | Servidor local com recarregamento em `127.0.0.1:4000` |
| `npm run build` | Gera o site em `_site/` |
| `npm run cms` | Servidor local do CMS (usar com `npm run dev`) |
| `npm run clean` | Limpa `_site/` e caches |

## Publicar e atualizar

- **Conteúdo**: escreva no CMS; o Netlify publica em poucos minutos.
- **Código**: `git push` para o ramo configurado.
- **Tema**: mude no CMS e publique uma alteração qualquer (ou faça commit de
  `_data/theme.yml`).
- **Domínio próprio**: Netlify → Domain management → Add a domain; atualize
  depois `url` em `_config.yml` (e `site_url` em `admin/config.yml`).

---

## Créditos

- Estrutura original do projeto por Chris Jennings
  ([publisha/blogbldr](https://github.com/publisha/blogbldr)), reorganizada e
  atualizada nesta versão.
- [Jekyll](https://jekyllrb.com), [Decap CMS](https://decapcms.org),
  [Netlify](https://www.netlify.com).
- [Cusdis](https://github.com/djyde/cusdis), de Randy Lu (GPLv3), base do
  servidor de comentários incluído.

Conteúdo, imagens e logótipos de exemplo em `uploads/` servem apenas de
demonstração.
