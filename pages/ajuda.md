---
layout: page
title: Ajuda do gestor de conteúdos
subtitle: O que se pode fazer em /admin/, item por item.
permalink: /ajuda/
show: false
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
| **Definições** | Identidade do site, tema, comentários, redes sociais e partilha. |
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
| **Subtítulo** | Não | Uma linha de apoio por baixo do título, no cabeçalho do artigo. |
| **Data de publicação** | Sim | Define quando o artigo entra na ordem cronológica e o endereço `/ano/mês/dia/titulo/`. Datas no futuro ficam agendadas até esse dia. |
| **Imagem de destaque** | Não | Imagem que aparece no topo do artigo e nos cartões da página inicial. Proporção 16:9, mínimo ~1200 px de largura. |
| **Legenda da imagem** | Não | Texto pequeno por baixo da imagem de destaque. |
| **Temas** | Não | Até quatro etiquetas, escolhidas de uma lista fixa. Alimentam a página `/tags/` e os artigos relacionados. |
| **Comentários** | Não | Liga ou desliga a caixa de comentários só neste artigo. |
| **Corpo do artigo** | Sim | O texto em Markdown. |

O campo **Layout** não aparece porque é fixo (`post`): é ele que aplica o modelo
de artigo do tema escolhido.

### Temas

As opções são Design, Fotografia, Cultura, Viagens, Código, Livros, Cozinha,
Pessoal, Ciência e Música. Escolher mais de quatro não é possível — a lista de
temas foi pensada para agrupar artigos, não para etiquetar tudo. Os temas
aparecem no artigo, na página `/tags/` e na lista de artigos relacionados no fim
de cada texto.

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

## Páginas

**Páginas** são ficheiros em `pages/` com endereço próprio. Não podem ser
apagadas no gestor (proteção contra enganos), mas podem ser editadas e criadas
novas.

| Campo | Para que serve |
| --- | --- |
| **Título** | Cabeçalho da página e título na aba do navegador. |
| **Subtítulo** | Linha de apoio por baixo do título. |
| **Permalink** | O endereço, sempre a começar e acabar em `/` — por exemplo `/contactos/`. |
| **Data** | Opcional; aparece como data no cabeçalho da página. |
| **Imagem de topo** | Imagem grande a seguir ao cabeçalho. |
| **Mostrar no menu?** | Se ligado, a página entra no menu do topo do site, a seguir às ligações definidas em Definições → Geral. |
| **Corpo** | O conteúdo, em Markdown. |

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

Coleção com os cartões que aparecem na página alternativa `/inicio/`. Não é
possível criar ou apagar blocos no gestor (`create: false`, `delete: false`): a
lista é fixa e o que se faz é editar o conteúdo de cada um.

| Campo | Para que serve |
| --- | --- |
| **Título** | Cabeçalho do cartão. É também o texto alternativo da imagem. |
| **Data** | Data guardada com o bloco; não controla a ordem em que aparece. |
| **Imagem** | Fotografia do topo do cartão, com proporção 16:9. Vazia, o cartão fica só com texto. |
| **Texto** | Resumo mostrado no cartão. O cartão corta-o às primeiras 26 palavras, por isso o essencial deve estar no início. |

Os blocos aparecem pela ordem definida no campo `order` de cada ficheiro em
`_homepageitems/` (`order: 1`, `order: 2`, …), e não pela data. Esse campo não
existe no gestor: para reordenar, é preciso editar os ficheiros no GitHub. O
aspeto dos cartões — suave, plano ou com contorno — vem de **Definições › Tema e
aspeto › Estilo dos cartões**.

A coleção só aparece na página `/inicio/`, que está despublicada por omissão. O
passo a passo para a tornar a página inicial está na própria página, em
`pages/home.md`.

## Definições › Geral

Identidade do site e conteúdo do cabeçalho.

| Campo | Utilidade |
| --- | --- |
| **Nome do site** | Aparece na navegação, no rodapé e nos metadados das páginas. |
| **Frase de apoio** | Pequena frase associada ao nome, usada nos metadados. |
| **Descrição** | Texto usado pelos motores de busca e pelas pré-visualizações ao partilhar ligações. |
| **Autor** | Nome que assina os artigos. |
| **Biografia do autor** | Parágrafo curto no fim de cada artigo, por baixo do nome. |
| **Fotografia do autor** | Retrato quadrado mostrado junto à assinatura. |
| **Texto do rodapé** | Normalmente o aviso de copyright. |
| **Logótipo** | Imagem do topo, ao lado do nome do site. |
| **Favicon** | Ícone da aba do navegador (`.ico` ou `.png` quadrado). |
| **Imagem do cabeçalho** | Fotografia grande da página inicial. Mínimo 1600 px de largura. |
| **Título no cabeçalho** | O título grande sobre a imagem inicial. |
| **Frase por baixo do título** | Apoio do título do cabeçalho. |
| **Cor do texto sobre a imagem** | Cor do título e da frase do cabeçalho; ajuste ao fundo da fotografia. |
| **Altura do cabeçalho** | Baixo (40vh), Médio (52vh), Alto (70vh) ou ecrã inteiro (100vh). |
| **Ampliar imagens ao clicar?** | Abre as imagens numa camada maior (*lightbox*). |
| **Botão do cabeçalho** | Texto do botão sobre o cabeçalho. Vazio esconde o botão. |
| **Ligação do botão** | Para onde o botão leva (por exemplo `#artigos` ou `/about/`). |
| **Menu do topo** | Lista de ligações do menu: **Nome**, **Ligação** e **Abrir noutro separador?**. Recomendado até cinco itens; as páginas com **Mostrar no menu** ligado entram depois. |

## Definições › Tema e aspeto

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
Naval (azul-gelo), Vinho (rosado), Oliva (verde-azeitona) e Bronze
(dourado-pálido), Branco (branco-puro) e Preto (preto-puro). No CMS, o quadrado colorido antes do nome é a amostra da
paleta.

| Campo | Utilidade |
| --- | --- |
| **Modo de cor** | Automático (segue o sistema), Claro ou Escuro. O visitante pode sempre alternar no ícone da lua. |
| **Cor de destaque personalizada** | Substitui a cor de destaque da paleta (o fundo mantém-se). Vazio significa “usar a paleta”. |
| **Cantos** | Retos, Suaves ou Arredondados, em cartões, imagens e botões. |
| **Largura do conteúdo** | Estreita, Normal ou Larga — afeta artigos e páginas. |
| **Tipo de letra do texto** | Inter, DM Sans, Work Sans, Space Grotesk, Fraunces, Newsreader, Lora, Playfair Display, IBM Plex Sans ou fonte do sistema. |
| **Tipo de letra dos títulos** | A mesma lista de fontes, aplicada a títulos e manchetes. |
| **Altura da barra de navegação** | Compacta (56px), Normal (64px) ou Ampla (76px). |
| **Tipo de barra de navegação** | Barra completa, flutuante (arredondada com sombra), minimal (sem fundo) ou cápsula (links com fundo). |
| **Cor da barra de navegação** | Padrão da paleta, cor única ou degradê de duas cores — vale em qualquer tipo de barra. |
| **Cor da barra / Segunda cor do degradê** | Cores usadas por cor única ou degradê. |
| **Cor do texto na barra** | Opcional; vazio mantém a cor da paleta. |
| **Arredondamento da barra** | Padrão, sem arredondamento, 10px, 18px, 26px ou cápsula. Nota-se mais na barra flutuante. |
| **Sombra da barra** | Padrão, sem sombra, suave, média ou forte. Só se aplica à barra flutuante; os campos aparecem quando esse tipo está escolhido. |
| **Cor da sombra** | Opcional; vazio usa preto. Só se aplica à barra flutuante. |
| **Fixe a navegação no topo?** | Se ligado, o menu acompanha a leitura. |
| **Cabeçalho inicial** | Automático, Com imagem, Só texto ou Sem cabeçalho. |
| **Estilo dos cartões** | Suave (sombra), Plano ou Com contorno. |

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

## Pré-visualizar templates e paletas

Antes de gravar uma escolha em **Definições › Tema e aspeto**, vale a pena ver os
dez templates com as catorze paletas. Para isso existe a ferramenta
`/pre-visualizacao/`, que não aparece no menu, não entra no sitemap e pede aos
motores de busca para não a indexar.

- A barra do topo escolhe a **paleta** e o **modo** (claro ou escuro). A escolha
  é imediata e aplica-se às dez amostras ao mesmo tempo.
- Cada amostra mostra a página inicial do template seguida de um artigo de
  exemplo, com o título, o subtítulo, a data e a largura de leitura reais.
- **Abrir em nova janela** abre o template a ocupar o ecrã inteiro, com a barra de
  navegação, o cabeçalho, a lista de artigos e o rodapé verdadeiros. Lá dentro, o
  seletor de template, o de paleta e os botões de modo funcionam como na lista,
  e o endereço fica com `?t=`, `palette=` e `mode=`, o que permite guardar ou
  partilhar uma combinação.
- Os links de dentro das amostras estão desligados: levariam às páginas reais,
  que usam a paleta do site e não a que está a ser experimentada. Só os
  controlos abrem alguma coisa.

Nada do que se escolhe ali fica guardado — é só uma simulação. O valor definitivo
continua a gravar-se em **Definições › Tema e aspeto**, e a página `/paletas/`
mostra as paletas com os valores em hexadecimal.

## Definições › Comentários

| Campo | Utilidade |
| --- | --- |
| **Ativar comentários** | Interruptor geral. Desligado, nenhum artigo tem comentários. |
| **Servidor de comentários** | Endereço do serviço Cusdis (pasta `comments-server`), sem barra no fim. |
| **App ID** | Identificador do mesmo serviço; tem de coincidir com o `APP_ID` configurado no alojamento. |
| **Idioma do widget** | Português (Portugal), Português (Brasil), English, Español ou Français. |

Enquanto **Servidor** e **App ID** estiverem vazios, a caixa de comentários não
aparece nos artigos, mesmo com os comentários ligados.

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

- **Pesquisa** — a página `/search/` procura em todos os artigos publicados,
  através do índice gerado em `/search.json`. Não precisa de configuração.
- **Página de temas** — `/tags/` agrupa os artigos por tema, a partir do campo
  **Temas**.
- **Paletas** — `/paletas/` compara as catorze paletas com os valores em
  hexadecimal, e assinala a que está ativa.
- **Pré-visualização** — `/pre-visualizacao/` experimenta os dez templates com
  qualquer paleta e modo, sem gravar nada no site.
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

**O menu ficou com demasiados itens.** Reduza a lista **Menu do topo** ou desligue
**Mostrar no menu?** na página que já não precisa de destaque.

**Um artigo novo não aparece na página inicial.** Verifique a **Data de
publicação**: datas no futuro só aparecem nesse dia. A página inicial mostra oito
artigos por página, os mais recentes primeiro.

**Apaguei algo por engano.** Nada se perde: o histórico do GitHub guarda todas as
versões e a alteração pode ser revertida.
