---
layout: page
title: Ajuda do gestor de conteúdos
subtitle: O que se pode fazer em /admin/, item por item.
permalink: /ajuda/
show_header: false
show_footer: false
---

Esta página explica, ao pormenor, tudo o que o gestor de conteúdos (`/admin/`) permite
fazer: cada coleção, cada campo e para que serve. O gestor não guarda o site num
servidor próprio — escreve diretamente nos ficheiros do repositório GitHub
(`vascofire/vascofiresite`) e o Cloudflare Pages reconstrói o site a partir deles.

## Entrar e sair

1. Abra `https://vascofire.eu.org/admin/`.
2. Clique em **Login com GitHub** e autorize a aplicação na janela que abre.
3. Volta ao gestor já com sessão iniciada.

O login passa pelo Worker `vascofiresite-oauth` (pasta `cms-oauth/`), que troca o
código de autorização por um token do GitHub. Se a janela abrir e não voltar, é
sinal de que o Worker está em baixo ou com o endereço `base_url` desatualizado em
`admin/config.yml`.

Para sair, clique no avatar no canto superior direito → **Log out**. A sessão
também termina ao limpar os dados do site no navegador.

## O ecrã principal

Depois do login aparecem, à esquerda, as coleções:

| Item da barra lateral | Para que serve |
| --- | --- |
| **Artigos** | Todos os artigos do blog (`_posts/`). É aqui que se escreve. |
| **Páginas** | Páginas fixas como Sobre, Contactos ou esta Ajuda (`pages/`). |
| **Blocos da página inicial** | Os cartões da página alternativa `/inicio/` (`_homepageitems/`). |
| **Aplicações e jogos** | Os cartões da galeria `/apps/`: jogos em HTML e ficheiros para transferir (`_apps/`). |
| **Documentos** | Os documentos da galeria, em PDF, EPUB ou Markdown (`_docs/`). |
| **Tema e aspeto** | Template, paleta, tipos de letra, barra de navegação e rodapé (`_data/theme.yml`). |
| **Definições** | Identidade do site, comentários, formulário, redes sociais e partilha. |
| **Fluxo editorial** | Quadro com os artigos por estado: Rascunho, Em revisão, Pronto. |
| **Multimédia** | Biblioteca de imagens carregadas (`uploads/`). |

No topo estão ainda a pesquisa global (procura por título dentro das coleções), o
avatar com os dados da conta e o botão **View Site**, que abre o site publicado.

### Guardar, rascunho e publicar

O gestor está em **modo editorial**: nada é escrito no site público enquanto não
for publicado.

- **Guardar** (Save) deixa a alteração como **Rascunho**. Só você a vê.
- **Em revisão** serve para pedir uma segunda leitura antes de publicar.
- **Pronto** (ou **Publicar**) aplica a alteração ao ramo `master`, o Cloudflare
  Pages reconstrói o site e o artigo fica visível em 1 a 2 minutos.

Cada estado é guardado como um *pull request* no GitHub. Isto significa que pode
ter vários artigos a meio, sem que apareçam no site, e que todo o histórico fica
registado.

## Artigos

**Artigos → Novo artigo** cria um ficheiro em `_posts/` com o nome
`ano-mês-dia-titulo.md`. O formulário tem estes campos:

| Campo | Obrigatório | Para que serve |
| --- | --- | --- |
| **Título** | Sim | O `h1` do artigo, o título nas listagens, no RSS e no resultado da pesquisa. É também a base do endereço do artigo. |
| **Subtítulo** | Não | Uma linha de apoio por baixo do título, no cabeçalho da página. O desenho do cabeçalho segue o template escolhido, tal como no artigo. |
| **Data de publicação** | Sim | Define quando o artigo entra na ordem cronológica e o endereço `/ano/mês/dia/titulo/`. Datas no futuro ficam agendadas até esse dia. |
| **Imagem de destaque** | Não | Imagem que aparece no topo do artigo e nos cartões da página inicial. Proporção 16:9, mínimo ~1200 px de largura. |
| **Imagem em código SVG** | Não | Código `<svg>…</svg>` que substitui a imagem de destaque no cartão e no topo do artigo. |
| **Legenda da imagem** | Não | Texto pequeno por baixo da imagem de destaque. |
| **Temas** | Não | Etiquetas escolhidas da lista de temas, em **Definições › Temas**. Pode escolher as que quiser; alimentam as páginas `/tags/<tema>/` e os artigos relacionados. |
| **Série** | Não | Nome da série a que o artigo pertence. Todos os artigos com o mesmo nome ficam ligados entre si, por ordem de data, em `/series/<nome>/`. |
| **Artigos relacionados** | Não | Escolha até três artigos para aparecerem no fim deste. Vazio, o site escolhe artigos com o mesmo tema. |
| **Comentários** | Não | Liga ou desliga a caixa de comentários só neste artigo. |
| **Autor** | Não | Outro nome para assinar este artigo. Vazio usa o autor de **Definições › Geral**. |
| **Biografia** | Não | Parágrafo no fim do artigo. Vazio usa a biografia de **Definições › Geral**. |
| **Fotografia** | Não | Retrato mostrado na assinatura. Vazio usa a fotografia de **Definições › Geral**. |
| **Corpo do artigo** | Sim | O texto em Markdown. |
| **App embutido (pasta embutidos/)** | Não | Escolha um app da pasta `embutidos/` do repositório (ver [HTML embutido](#html-embutido-em-artigos-e-páginas)). |
| **HTML embutido** | Não | Mini-jogo, mini-app ou widget em HTML/CSS/JS, mostrado num iframe isolado (ver [HTML embutido](#html-embutido-em-artigos-e-páginas)). |
| **Altura do embed (px)** | Não | Altura inicial desse iframe. O site ajusta depois à altura real do app. |
| **Disposição do embed** | Não | **Um bloco** (só o app) ou **Dois blocos** (app e texto lado a lado). |
| **Texto ao lado do app (dois blocos)** | Não | Texto em Markdown para o segundo bloco, quando escolhe **Dois blocos**. |

O campo **Layout** não aparece porque é fixo (`post`): é ele que aplica o modelo
de artigo do tema escolhido.

### Temas

As opções vêm da lista de temas, em **Definições › Temas**. A lista começa com
Design, Fotografia, Cultura, Viagens, Código, Livros, Cozinha, Pessoal, Ciência,
Música, Entretenimento, Jogos, Aplicativos, Programação, Educação, Sociedade,
Desporto, Tecnologia, Saúde, Negócios, Política e Opinião; pode acrescentar,
mudar o nome ou apagar temas nessa lista. Os temas aparecem no artigo, na página
`/tags/` e na lista de artigos relacionados no fim de cada texto; cada tema tem
a sua própria página em `/tags/<tema>/`, com os artigos, apps e documentos que o
usam.

### Séries

Para publicar um texto em partes, escreva o mesmo nome no campo **Série** de
cada artigo que pertence à série (ex.: `Fotografia de rua`). Não há mais nada a
configurar:

- no fim de cada artigo aparece uma caixa com a lista das partes, por ordem de
  data, com a parte atual realçada;
- cada série tem uma página em `/series/<nome>/` com todos os artigos seguidos,
  útil para partilhar o conjunto;
- um artigo só entra numa série quando o campo não está vazio, e a caixa só
  aparece quando a série tem dois ou mais artigos.

A ordem é sempre a das datas de publicação. Se precisar de outra ordem, ajuste as
datas dos artigos.

### Escrever o corpo

O editor tem duas vistas: **Rich Text** (botões, como num processador de texto) e
**Markdown** (texto simples com marcas). Ambas produzem o mesmo ficheiro.

- A barra de ferramentas tem negrito, itálico, títulos, listas, citações,
  ligações, tabelas e blocos de código.
- O botão **+** insere blocos: imagem, código, citação e o componente
  **Vídeo do YouTube** (basta colar o ID do vídeo — os caracteres finais de
  `https://youtu.be/dQw4w9WgXcQ`).
- Para inserir imagens no meio do texto, use **+ → Imagem**: abre a biblioteca de
  multimédia e devolve o caminho `/uploads/nome-do-ficheiro.jpg`. Não é preciso
  escrever o caminho à mão.
- Separadores de secção com `---` e citações com `>` funcionam como no site.

## Multimédia

Tudo o que é carregado fica em `uploads/` e é servido a partir de `/uploads/`.
A biblioteca mostra as imagens já usadas e permite procurar por nome, carregar
novas e apagar as que não interessam.

Boas práticas: exportar fotografias com 1400–1600 px de largura, usar nomes sem
acentos nem espaços (`caderno-fotografia-01.jpg`) e reutilizar a mesma imagem em
vários artigos, em vez de carregar cópias.

Não é preciso preparar versões pequenas: o build gera cópias a 480, 960 e
1440 px e o site mostra a mais adequada a cada ecrã.

## Páginas

**Páginas** são ficheiros em `pages/` com endereço próprio. Não podem ser
apagadas no gestor (proteção contra enganos), mas podem ser editadas e criadas
novas.

| Campo | Para que serve |
| --- | --- |
| **Título** | Cabeçalho da página e título na aba do navegador. |
| **Subtítulo** | Linha de apoio por baixo do título. |
| **Permalink** | O endereço, sempre a começar e acabar em `/` — por exemplo `/contactos/`. |
| **Data** | Opcional; aparece como data no cabeçalho da página, no desenho próprio do template (à margem, em ficha técnica ou numa linha, conforme o template) |
| **Imagem de topo** | Imagem grande a seguir ao cabeçalho. |
| **Imagem de topo em código SVG** | Opcional. Código `<svg>…</svg>` que substitui a imagem de topo. |
| **Mostrar no menu do topo?** | Se ligado, a página entra no menu do topo. É este campo, e não a lista **Menu do site**, que decide se a página aparece. |
| **Mostrar no menu do rodapé?** | Se ligado, a página entra no menu do rodapé. Pode estar nos dois menus, só num, ou em nenhum. |
| **Formulário de contacto?** | Mostra o formulário de contacto nesta página (ver [Definições › Formulário de contacto](#definições--formulário-de-contacto)). |
| **Identificador do formulário** | Só separa os formulários no servidor; por omissão `contacto`. Não aparece a quem visita. |
| **Corpo** | O conteúdo, em Markdown. Opcional: pode guardar a página sem texto. |
| **App embutido (pasta embutidos/)** | Escolha um app da pasta `embutidos/` do repositório (ver [HTML embutido](#html-embutido-em-artigos-e-páginas)). |
| **HTML embutido** | Mini-jogo, mini-app ou widget em HTML/CSS/JS, num iframe isolado (ver [HTML embutido](#html-embutido-em-artigos-e-páginas)). |
| **Altura do embed (px)** | Altura inicial desse iframe. O site ajusta depois à altura real do app. |
| **Disposição do embed** | **Um bloco** (só o app) ou **Dois blocos** (app e texto lado a lado). |
| **Texto ao lado do app (dois blocos)** | Texto em Markdown para o segundo bloco, quando escolhe **Dois blocos**. |

Alterar o **Permalink** de uma página muda o endereço e quebra as ligações
antigas; faça-o só quando for mesmo preciso.

### Blocos do corpo

O corpo de uma página é Markdown, como o de um artigo, e o editor oferece os
mesmos blocos nos dois casos. Os mais usados:

| Bloco | Como se insere | Resultado |
| --- | --- | --- |
| **Título de secção** | **+ → Título** (ou `##` no Markdown) | Cria uma secção no índice da página e no estilo do template. |
| **Lista** | **+ → Lista** | Lista com marcas ou numerada. |
| **Citação** | **+ → Citação** (ou `>`) | Bloco destacado, com barra lateral. |
| **Imagem** | **+ → Imagem** | Abre a biblioteca de multimédia e devolve `/uploads/…`. |
| **Código** | **+ → Código** | Bloco monoespaçado, com fundo próprio. |
| **Tabela** | **+ → Tabela** | Tabela com cabeçalho; em ecrãs pequenos ganha deslocamento horizontal. |
| **Vídeo do YouTube** | **+ → Vídeo do YouTube** | Basta o ID do vídeo (o fim de `https://youtu.be/dQw4w9WgXcQ`). |
| **Separador** | `---` no Markdown | Linha de separação entre assuntos. |

Um bloco mal formado estraga a página até ser corrigido, por isso convém abrir a
pré-visualização do editor depois de colar texto de outro sítio.

## Blocos da página inicial

Coleção com os cartões que aparecem na página alternativa `/inicio/`. Pode criar
e apagar blocos no gestor.

| Campo | Para que serve |
| --- | --- |
| **Título** | Cabeçalho do cartão. É também o texto alternativo da imagem. |
| **Ordem** | Menor aparece primeiro. Vazio usa a data. |
| **Data** | Data guardada com o bloco; não controla a ordem em que aparece. |
| **Imagem** | Fotografia do topo do cartão, com proporção 16:9. Vazia, o cartão fica só com texto. |
| **Imagem em código SVG** | Opcional. Código `<svg>…</svg>` que substitui a imagem do cartão. |
| **Texto** | Resumo mostrado no cartão. O cartão corta-o às primeiras 26 palavras, por isso o essencial deve estar no início. |

Os blocos aparecem pela ordem do campo **Ordem** (`order` em cada ficheiro de
`_homepageitems/`), e não pela data. O aspeto dos cartões — suave, plano ou com
contorno — vem de **Tema e aspeto › Estilo dos cartões**.

A coleção só aparece na página `/inicio/`, que está despublicada por omissão. O
passo a passo para a tornar a página inicial está na própria página, em
`pages/home.md`.

## Aplicações, jogos e documentos

**Aplicações e jogos** (`_apps/`) e **Documentos** (`_docs/`) alimentam a
galeria `/apps/`. O ficheiro fica primeiro no GitHub, na pasta `apps/` ou
`documentos/`. No cartão, o campo **Ficheiro no GitHub** mostra esses ficheiros
numa lista: escolha um e o cartão passa a apontar para ele, sem escrever
endereços à mão. A lista é refeita em cada push, por isso um ficheiro novo
aparece alguns minutos depois de o carregar.

| O que publica | No gestor | Botão no cartão |
| --- | --- | --- |
| Jogo ou app que corre no navegador | **Tipo** *Jogo ou app no browser* e o ficheiro da pasta `apps/` em **Ficheiro no GitHub** | **Iniciar** |
| `.exe`, `.apk` ou ficheiro grande | **Ficheiro para transferir** e o link do Release em **Ligação externa** | **Transferir** |
| PDF, EPUB ou Markdown | Em **Documentos**, o ficheiro da pasta `documentos/` em **Ficheiro no GitHub** | **Abrir documento** |

### 1. Jogo ou app que corre no navegador

1. Em **Aplicações e jogos**, crie o cartão: **Título**, **Subtítulo**, **Data**,
   **Miniatura** (16:9, cerca de 1200×675 px, carregada em Multimédia) e
   **Descrição**.
2. Escolha **Tipo** *Jogo ou app no browser*.
3. Em **Ficheiro no GitHub**, escolha o `.html` do jogo. Um jogo simples é um só
   ficheiro, com o CSS e o JavaScript dentro, em `apps/<nome>.html`. Se o ficheiro
   ainda não estiver na lista, carregue-o primeiro no GitHub, em `apps/`, e
   espere que o workflow corra. Sem ficheiro no repositório, o campo
   **Ficheiro (upload)** carrega um `.html` pequeno para `apps/`.
4. Preencha **Categoria**, **Temas**, **Ordem**, **Em destaque** e **Estado**.
5. Publique. O cartão aparece em `/apps/` com **Iniciar**, que abre o jogo, e a
   página de detalhe em `/apps/<endereço>/detalhes/`.

Se o jogo tiver vários ficheiros (imagens, sons), deixe a pasta
`apps/<endereço>/` no GitHub com o `index.html` dentro e escolha-a em
**Ficheiro no GitHub**: o cartão aponta para a pasta. Use ficheiros até cerca de
20 MB; acima disso, um Release do GitHub.

### 2. App para transferir (`.exe`, `.apk`)

1. No GitHub, abra **Releases → Draft a new release** e anexe o ficheiro.
2. Crie o cartão como no caso 1, mas com **Tipo** *Ficheiro para transferir*.
3. Em **Ligação externa**, cole o endereço do ficheiro do Release:
   `https://github.com/<utilizador>/<repo>/releases/latest/download/<ficheiro>`.
   Este endereço continua certo quando sobe a versão.
4. Preencha **Plataforma**, **Tamanho** e **Versão**: aparecem por baixo do
   botão **Transferir**.

Não ponha `.exe` ou `.apk` no repositório: o Cloudflare Pages limita cada
ficheiro a 25 MiB e os binários ficam no histórico Git para sempre. Um ficheiro
pequeno (até cerca de 20 MB) pode ir em **Ficheiro**.

### 3. Documento

1. Em **Documentos**, crie o cartão: **Título**, **Subtítulo**, **Data**, **Capa**,
   **Categoria**, **Formato**, **Tamanho** e **Resumo**.
2. Em **Ficheiro no GitHub**, escolha o PDF, EPUB ou Markdown da pasta
   `documentos/`. Se ainda não estiver na lista, carregue-o primeiro no GitHub e
   espere que o workflow corra. Acima de cerca de 20 MB, cole antes o link de um
   Release ou do R2 no campo **Ficheiro (upload)**.
3. Preencha **Ordem**, **Em destaque** e **Estado**, e publique. O cartão entra em
   `/apps/` com **Abrir documento** e a página de detalhe em
   `/documentos/<endereço>/`.

### O que aparece onde

O texto de **Descrição** (apps) e **Resumo** (documentos) não fica no cartão:
aparece na página de detalhe de cada item, em `/apps/<endereço>/detalhes/` ou
`/documentos/<endereço>/`, a que se chega pelo botão **Detalhes** do cartão.

O endereço da página de detalhe sai do **título**: «Jogo da Memória» dá
`jogo-da-memoria`. O jogo em si fica no endereço que escolheu em **Ficheiro no
GitHub**, como `/apps/<nome-do-ficheiro>.html` ou a pasta `/apps/<nome>/`. Os **Temas** vêm da lista em
**Definições › Temas**.

O guia técnico, com os limites de tamanho e de ficheiros, está no `README.md`, em
“Galeria de apps, jogos e documentos”.

## Definições › Geral

Identidade do site e conteúdo do cabeçalho.

| Campo | Utilidade |
| --- | --- |
| **Nome do site** | Aparece na navegação, no rodapé e nos metadados das páginas. |
| **Frase de apoio** | Pequena frase associada ao nome, usada nos metadados. |
| **Descrição** | Texto usado pelos motores de busca e pelas pré-visualizações ao partilhar ligações. |
| **Analítica** | Sem analítica ou Cloudflare Web Analytics, que não usa cookies nem pede consentimento. |
| **Token do Cloudflare Web Analytics** | Token do beacon; vazio, não é carregada analítica nenhuma. |
| **Endereço do formulário da lista de emails** | URL de embed do serviço da lista; liga o formulário de `/assinar/`. Vazio, essa página mostra só o RSS. |
| **Autor** | Nome que assina os artigos. |
| **Biografia do autor** | Parágrafo curto no fim de cada artigo, por baixo do nome. |
| **Fotografia do autor** | Retrato quadrado mostrado junto à assinatura. |
| **Texto do rodapé** | Normalmente o aviso de copyright. |
| **Ligações do rodapé** | Ligações extra do rodapé: **Nome**, **Ligação** e **Abrir noutro separador?**. Use para RSS, arquivo ou sites externos. As páginas do site entram pelo campo **Mostrar no menu do rodapé?** de cada página; uma ligação aqui para a mesma página é ignorada. Vazio, o site usa Início, RSS e Editar. |
| **Título do site** | Texto (o nome do site) ou imagem/SVG (o logótipo). Em imagem, o logótipo ocupa o lugar do nome no topo e no rodapé. |
| **Logótipo** | Imagem do topo. Em modo texto fica ao lado do nome; em modo imagem é o próprio título. |
| **Favicon** | Ícone da aba do navegador (`.ico` ou `.png` quadrado). |
| **Imagem do cabeçalho** | Fotografia grande da página inicial. Mínimo 1600 px de largura. |
| **Título no cabeçalho** | O título grande sobre a imagem inicial. |
| **Frase por baixo do título** | Apoio do título do cabeçalho. |
| **Cor do texto sobre a imagem** | Cor do título e da frase do cabeçalho; ajuste ao fundo da fotografia. |
| **Altura do cabeçalho** | Altura da imagem grande do topo (o *hero*): baixo (40vh), médio (52vh), alto (70vh) ou ecrã inteiro (100vh). Não é a altura do menu do topo — essa está em **Tema e aspeto**, em **Altura da barra de navegação**. |
| **Ampliar imagens ao clicar?** | Abre as imagens numa camada maior (*lightbox*). |
| **Botão do cabeçalho** | Texto do botão sobre o cabeçalho. Vazio esconde o botão. |
| **Ligação do botão** | Para onde o botão leva (por exemplo `#artigos` ou `/about/`). |
| **Onde aparece o menu** | No topo e no rodapé, só no topo, só no rodapé ou em nenhum. O rodapé mostra sempre as suas ligações extra, definidas em **Ligações do rodapé**, e as páginas com **Mostrar no menu do rodapé?** ligado. |
| **Botão «Editar» no topo** | Mostra ou esconde o botão que abre `/admin/` no topo. |
| **Ligação «Editar» no rodapé** | Mostra ou esconde as ligações para `/admin/` no rodapé. |
| **Menu do site** | Serve só para dar ordem às páginas e acrescentar ligações externas. Numa página do site, o nome e o endereço vêm sempre da página, e a lista não a mostra se o campo **Mostrar no menu** dessa página estiver desligado. As páginas ligadas e sem item nesta lista entram no fim, por ordem da lista **Páginas**. |

## Definições › Temas

A lista de temas que aparece no campo **Temas** dos artigos e das apps.

| Campo | Utilidade |
| --- | --- |
| **Lista de temas** | Cada linha é um tema, com um **Nome**. Use os botões de acrescentar e apagar para mudar a lista. |

Um tema novo fica logo disponível nos artigos. Apagar um tema não altera os
artigos que já o usam: o nome antigo continua no artigo até o mudar. Os temas
com artigos têm sempre página em `/tags/<tema>/`.

## Definições › Textos do site

As palavras e frases fixas que aparecem em todas as páginas: títulos de secções,
botões, avisos e ligações. Mudar aqui o texto não mexe no código nem no conteúdo.

| Campo | Onde aparece |
| --- | --- |
| **Áreas do conhecimento** e **Frase das áreas** | Título e frase da lista de temas na página inicial do template Atlas. |
| **Nesta página** | Título do índice de secções, no topo dos artigos longos. |
| **Temas**, **Todos os temas**, **Assinar o RSS** | Nomes dos temas e ligações das páginas `/tags/`. |
| **Aviso por email** e os restantes campos da assinatura | Caixa de assinatura da página `/assinar/`. |
| **Comentários** e **Comentários fechados** | Caixa de comentários no fim dos artigos. |
| **Enviar mensagem** e os restantes campos do formulário | Formulário de contacto das páginas. |
| **Pode também gostar**, **Série**, **Parte**, **de** | Caixas de artigos relacionados e de séries. |
| **Pesquisar** e os restantes campos da pesquisa | Caixa e página de pesquisa. |
| **Apps e jogos**, **Documentos**, **Iniciar**, **Transferir**, **Abrir documento** | Galeria `/apps/` e páginas de detalhe. |
| **Nota do rodapé** e **Entrar** | Frase pequena no fundo do rodapé e a ligação para o gestor. |

Os campos que não estão nesta tabela são textos de apoio, como «Ler artigo»,
«Artigo anterior» ou «Sem resultados». Todos se podem mudar.

## Tema e aspeto

Muda a estrutura e o estilo sem tocar no conteúdo.

**Template** — a forma da página inicial e do artigo:

| Template | Carácter |
| --- | --- |
| Aurora | Editorial minimal, manchete grande e lista limpa. |
| Magazine | Revista, com grelha de destaques. |
| Portfolio | Mosaico de imagens, pensado para fotografia. |
| Studio | Tipografia muito grande, tipo estúdio de design. |
| Journal | Leitura calma, uma coluna, ritmo lento. |
| Split | Manchete fixa de um lado e lista lateral do outro. |
| Grid | Grelha uniforme de três colunas. |
| Gallery | Duas colunas de imagens. |
| Minimal | Lista sem imagens, só títulos. |
| Timeline | Cronologia organizada por ano. |

**Paleta de cores** — cada paleta define o **fundo principal** do site e os
**destaques que combinam com ele**, no modo claro e no modo escuro: Oceano
(azul), Floresta (verde), Âmbar (creme quente), Violeta (lilás), Grafite
(neutro), Rosa (rosa-pálido), Petróleo (verde-água), Índigo (azul-lavanda),
Naval (azul-gelo), Vinho (rosado), Oliva (verde-azeitona), Ardósia e Terracota
Suave (areia clara com destaque terracota), Branco (branco-puro) e Preto
(preto-puro). No CMS, o quadrado colorido antes do nome é a amostra da paleta.

**Personalizar** é a paleta sem cores fixas: o **fundo da página**, a **cor do
texto** e o **destaque** são escolhidos em campos próprios, logo abaixo e
aplicam-se ao **modo claro**. As superfícies, o texto suave e as bordas derivam
dessas três cores para o conjunto continuar legível. No **modo escuro** a paleta
fica numa escala equilibrada de preto e cinza, com os mesmos destaques do modo
claro. Enquanto um campo estiver vazio, usa-se o tom neutro de reserva. As
opções de personalização ficam escondidas nas outras paletas, tal como a **Cor de
destaque personalizada**, que a Personalizar substitui.

| Campo | Utilidade |
| --- | --- |
| **Modo de cor** | Automático (segue o sistema), Claro ou Escuro. O visitante pode sempre alternar no ícone da lua. |
| **Cor de destaque personalizada** | Substitui a cor de destaque da paleta (o fundo mantém-se). Vazio significa “usar a paleta”. Escondida na paleta Personalizar, que tem o seu próprio destaque. |
| **Cantos** | Retos, Suaves ou Arredondados, em cartões, imagens e botões. |
| **Largura do conteúdo** | Estreita, Normal ou Larga — afeta artigos e páginas. |
| **Tipo de letra do texto** | Inter, DM Sans, Work Sans, Space Grotesk, Fraunces, Newsreader, Lora, Playfair Display, IBM Plex Sans ou fonte do sistema. |
| **Tipo de letra dos títulos** | A mesma lista de fontes, aplicada a títulos e manchetes. |
| **Altura da barra de navegação** | Altura do menu do topo (a barra com o logótipo e as ligações): compacta (56px), normal (64px) ou ampla (76px). A imagem grande do cabeçalho tem uma altura separada, em **Definições › Geral**. |
| **Tipo de barra de navegação** | Barra completa, flutuante (arredondada com sombra), minimal (sem fundo) ou cápsula (links com fundo). |
| **Cor da barra de navegação** | Padrão da paleta, cor única ou degradê de duas cores — vale em qualquer tipo de barra. |
| **Cor da barra / Segunda cor do degradê** | Cores usadas por cor única ou degradê. |
| **Cor do texto na barra** | Opcional; vazio mantém a cor da paleta. |
| **Arredondamento da barra** | Padrão, sem arredondamento, 10px, 18px, 26px ou cápsula. Nota-se mais na barra flutuante. |
| **Sombra da barra** | Padrão, sem sombra, suave, média ou forte. Só se aplica à barra flutuante; os campos aparecem quando esse tipo está escolhido. |
| **Cor da sombra** | Opcional; vazio usa preto. Só se aplica à barra flutuante. |
| **Fixe a navegação no topo?** | Se ligado, o menu acompanha a leitura. |
| **Cabeçalho inicial** | Padrão do template, Com imagem, Dividido, Centrado, Minimal, Só texto ou Sem cabeçalho. O «Padrão do template» usa o cabeçalho desenhado para o template escolhido. |
| **Estilo dos cartões** | Suave (sombra), Plano ou Com contorno. |
| **Estilo do rodapé** | Simples (três colunas), Centrado, Minimal (só marca e copyright) ou Destaque (nome grande, menu por baixo). |
| **Cor de fundo do rodapé** | Opcional; vazio mantém o fundo do template. |
| **Cor do texto do rodapé** | Opcional; vazio mantém o texto do template. |
| **Destaque no rodapé** | Nenhum, nome do site, frase de apoio ou texto do copyright — o escolhido fica na cor de destaque. |

Interruptores, todos ligados por omissão:

| Interruptor | O que mostra ou esconde |
| --- | --- |
| **Mostrar tempo de leitura** | Estimativa de minutos no topo do artigo. |
| **Mostrar autor** | Nome (e fotografia) do autor no artigo. |
| **Mostrar temas** | Etiquetas no artigo e nas listagens. |
| **Mostrar botões de partilha** | Botões de partilha depois do texto. |
| **Mostrar artigos relacionados** | Sugestões com base nos temas, no fim do artigo. |
| **Barra de progresso de leitura** | Linha fina no topo que avança com a leitura. |
| **Ampliar imagens (lightbox)** | Clique na imagem abre-a em grande. |
| **Comentários ligados por omissão** | Valor inicial do campo **Comentários** de cada artigo novo. |

## Pré-visualizar o tema

Antes de gravar uma escolha em **Tema e aspeto**, use o ícone do
olho: abre uma janela com o site real, já com as escolhas feitas no editor. A
página não aparece no menu, não entra no sitemap e pede aos motores de busca
para não a indexar.

- No topo da janela escolhem-se o **template**, a **paleta** e o **modo** (claro
  ou escuro). O resultado é imediato e o endereço fica com `?t=`, `palette=` e
  `mode=`, o que permite guardar ou partilhar uma combinação.
- Todas as escolhas dos dropdowns de **Tema e aspeto** aparecem na hora, sem
  recarregar a janela: o template, a paleta, o modo, os cantos, a largura, os
  tipos de letra, o cabeçalho inicial, o estilo dos cartões, o estilo e as cores
  do rodapé e cada opção da barra de navegação. Os campos que não se aplicam à
  escolha atual ficam escondidos — a sombra e a sua cor fora da barra flutuante,
  a segunda cor do degradê fora do degradê e as cores personalizadas fora da
  paleta Personalizar.
- A janela mostra a página inicial do template seguida de um artigo de exemplo,
  com a barra de navegação, o cabeçalho, a lista de artigos e o rodapé reais. Uma
  faixa **Fim da página inicial** separa as duas partes, para não parecerem uma
  única página.
- Os links de dentro da janela estão desligados: levariam às páginas reais, que
  usam a paleta do site e não a que está a ser experimentada. Só a marca, o
  «Início» e os controlos funcionam.

Nada do que se escolhe ali fica guardado — é só uma simulação. O valor definitivo
continua a gravar-se em **Tema e aspeto**.

## Definições › Comentários

| Campo | Utilidade |
| --- | --- |
| **Ativar comentários** | Interruptor geral. Desligado, nenhum artigo tem comentários. |
| **Servidor de comentários** | Endereço do serviço Cusdis (pasta `comments-server`), sem barra no fim. |
| **App ID** | Identificador do mesmo serviço; tem de coincidir com o `APP_ID` configurado no alojamento (`cd comments-server && npm run --silent app-id` gera um). |
| **Idioma do widget** | Português (Portugal), Português (Brasil), English, Español ou Français. |

Enquanto **Servidor** e **App ID** estiverem vazios, a caixa de comentários não
aparece nos artigos, mesmo com os comentários ligados.

No servidor, as origens que podem publicar (`ALLOWED_ORIGINS`) e o sal do hash
dos IPs (`IP_HASH_SECRET`) são obrigatórios: sem eles o serviço recusa os
envios e a caixa parece não funcionar. O estado público (`/health`) deixou de
mostrar a lista de origens e o último erro do Telegram — esses continuam em
`/api/admin/telegram`, com o `ADMIN_TOKEN`.

## Definições › Formulário de contacto

Uma página com **Formulário de contacto?** ligado mostra uma caixa com nome,
email, assunto e mensagem. O envio vai para o **mesmo serviço dos comentários**
(pasta `comments-server`), mas as mensagens são privadas: não aparecem no site,
ficam na caixa de entrada do painel do serviço.

| Campo | Utilidade |
| --- | --- |
| **Ativar formulário** | Interruptor geral. Desligado, todas as páginas ficam sem a caixa. |
| **Servidor do formulário** | O mesmo endereço do serviço dos comentários, sem barra no fim. Sem ele o formulário não aparece. |

Limites: nome e mensagem são obrigatórios (a mensagem até 4000 caracteres), o
email é opcional mas tem de parecer válido, e cada visitante pode enviar
`FORM_RATE_LIMIT` mensagens em 10 minutos (3 por omissão, também quando o valor é
inválido). Um campo escondido
(`website`) apanha os bots: quem o preenche vê «enviada» mas nada é guardado.

### Aviso por email

Cada mensagem chega também por email ao endereço configurado no Worker
`form-mailer` (Cloudflare), com o nome, o email, o assunto, a página de origem
e o texto. O envio é feito por esse Worker, não pelo serviço dos comentários:
sem `FORM_MAILER_URL` e `FORM_MAILER_SECRET` no serviço, as mensagens ficam
só no painel — o resto do site não muda.

Responder ao aviso responde ao visitante: o endereço dele vai em *Reply-To*,
por isso não é preciso copiá-lo. Se a mensagem não tinha email, o aviso diz
que não há como responder. O aviso é uma cópia: a mensagem fica sempre na
caixa de entrada do painel.

### Ler as mensagens

As mensagens não aparecem no site: abra
`https://<servidor-do-serviço>/admin`, entre com o `ADMIN_TOKEN` e escolha o
separador **Mensagens**. Com o aviso por email ligado, chega também uma cópia
ao endereço do Worker `form-mailer`: **responder a esse email responde ao
visitante**, porque o endereço dele vai em *Reply-To*.

- **Por ler**, **Lidas** e **Todas** filtram a lista; **Marcar como lida**
  arruma a mensagem e **Apagar** remove-a.
- Cada mensagem mostra o nome, o email (se foi dado), a página de origem, o
  assunto e o texto, com a data.
- O painel de comentários fica no separador **Comentários**; a entrada é a mesma
  no `ADMIN_TOKEN`.

## Definições › Redes sociais e Partilha

**Redes sociais** guarda apenas os nomes de utilizador (Twitter/X sem `@`,
GitHub como `utilizador/repositorio`). As ligações aparecem no rodapé; deixar um
campo vazio esconde o ícone respetivo.

**Botões de partilha** liga ou desliga cada serviço por artigo: Facebook,
Twitter/X, LinkedIn, WhatsApp, Telegram, Pinterest, Tumblr e Email. A lista
aplica-se a todo o site; o interruptor **Mostrar botões de partilha** do tema é
que decide se a fila aparece.

## Publicar e confirmar

1. Escreva ou edite.
2. Confirme o resultado na pré-visualização à direita do editor.
3. **Publicar** (ou mudar o estado para **Pronto** no fluxo editorial).
4. O Cloudflare Pages recebe a alteração e reconstrói o site em 1 a 2 minutos.
5. Abra o artigo no site para confirmar. Se a página ainda não mudou, espere um
   minuto e recarregue sem cache.

Para anular uma alteração, use o histórico do GitHub: cada publicação é um
*commit* com data, autor e diff, e pode ser revertida sem perder o resto.

## Fora do gestor

Algumas coisas vivem no código, não em `/admin/`:

- **Pesquisa** — a página `/search/` procura em todos os artigos, apps,
  documentos e páginas com `show` ligado, através do índice gerado em
  `/search.json`. Abre-se com a tecla `/` ou `Ctrl/⌘ + K`. Não precisa de
  configuração.
- **Páginas de tema** — `/tags/` agrupa os conteúdos por tema, a partir do campo
  **Temas**, e cada tema tem a sua página em `/tags/<tema>/`.
- **Arquivo e feeds** — `/arquivo/` lista os artigos por ano (entra no menu
  porque a página tem `show` ligado). O site tem `/feed.xml`, e cada tema tem o
  seu próprio RSS em `/tags/<tema>/feed.xml`.

- **Pré-visualização** — `/pre-visualizacao/template/` mostra o site real com o
  template, a paleta e o modo escolhidos, sem gravar nada. É a janela do ícone do
  olho.
- **Página inicial alternativa** — `/inicio/` mostra os blocos da coleção
  **Blocos da página inicial**.
- **Estilo e layout** — `styles/theme.css` e `_layouts/`. Só é preciso mexer aqui
  para mudanças que o tema não cobre.
- **Autenticação** — o Worker em `cms-oauth/`, publicado no Cloudflare. As
  instruções estão no `README.md`.

## Problemas comuns

**A janela de login abre e fecha sem entrar.** O Worker de autenticação está
indisponível ou o `base_url` em `admin/config.yml` não corresponde ao endereço do
Worker.

**Publiquei mas o site continua igual.** A reconstrução do Cloudflare Pages pode
levar até dois minutos; depois recarregue sem cache. Se persistir, confirme que a
alteração ficou em **Pronto** e não em Rascunho.

**A imagem não aparece.** Confirme que ficou em `uploads/` (biblioteca de
multimédia) e que o caminho começa por `/uploads/`.

**O formulário de contacto não aparece.** Confirme **Definições › Formulário de
contacto**: o interruptor tem de estar ligado e o servidor preenchido. Na página,
**Formulário de contacto?** tem de estar ligado. Se a mensagem não sair, veja se
o serviço está de pé e se o endereço do site está em `ALLOWED_ORIGINS` — fora
dessa lista o envio recebe 403.

**Enviei uma mensagem mas não a encontro.** Ela fica no painel do serviço em
`/admin`, separador **Mensagens**, e não no `/admin/` diferentes. Se o aviso por email estiver ligado, procure também em
`contacto@vascofire.eu.org` (e no correio não desejado).

**O menu ficou com demasiados itens.** Reduza a lista **Menu do site** ou desligue
**Mostrar no menu do topo?** e **Mostrar no menu do rodapé?** na página que já não precisa de destaque.

**Um artigo novo não aparece na página inicial.** Verifique a **Data de
publicação**: datas no futuro só aparecem nesse dia. A página inicial mostra oito
artigos por página, os mais recentes primeiro.

**Apaguei algo por engano.** Nada se perde: o histórico do GitHub guarda todas as
versões e a alteração pode ser revertida.

## HTML embutido em artigos e páginas

Para mini-jogos, mini-apps e widgets pequenos, use o campo **App embutido
(pasta embutidos/)** no editor de artigos ou páginas. Os apps ficam na pasta
`embutidos/` do repositório GitHub (um ficheiro `.html`, ou uma pasta com
`index.html`). A lista do campo é refeita a cada push que mexe nessa pasta.

Também pode colar código em **HTML embutido**, para widgets pequenos sem
ficheiro próprio. Se escolher um app, o HTML colado é ignorado.

A iframe ajusta a altura ao conteúdo do app, por isso o app não ganha barras de
rolamento próprias da iframe. O campo **Altura do embed (px)** é só a altura
inicial, antes de o app carregar.

O campo **Disposição do embed** escolhe **Um bloco** (o app ocupa a largura
toda) ou **Dois blocos** (o app e um texto lado a lado). Com **Dois blocos**,
escreva o texto em **Texto ao lado do app (dois blocos)**, em Markdown. Em
ecrãs pequenos, os dois blocos ficam um por baixo do outro.

O iframe é isolado, mas tem permissão para usar o armazenamento do navegador
(`localStorage` e `sessionStorage`): um app pode guardar dados no navegador do
visitante, se for feito para isso.

Recomendações:
- inclua HTML, CSS e JavaScript num único ficheiro autocontido;
- deixe o app ajustar-se à largura disponível, sem largura fixa maior do que a coluna;
- use apenas conteúdo da autoria do proprietário do site;
- para aplicações completas e independentes, use a galeria em `/apps/`.
