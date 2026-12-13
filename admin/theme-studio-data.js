/* =========================================================
   theme-studio-data.js — catálogo do Estúdio de Tema.

   Este ficheiro é carregado antes de theme-studio.js no admin e também
   é importado pelo script de validação em tools/. Não contém segredos:
   só nomes, cores públicas e valores padrão do projeto.

   As chaves dos campos são as mesmas de _data/theme.yml. Não renomear
   nada aqui sem atualizar admin/config.yml, o Liquid e este catálogo.
   ========================================================= */
(function (root, factory) {
  var data = factory();
  if (typeof module === 'object' && module.exports) module.exports = data;
  if (root) root.ThemeStudioData = data;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var labels = {
    mode: 'Modo de cor',
    template: 'Template',
    palette: 'Paleta de cores',
    custom_bg: 'Fundo principal (modo claro)',
    custom_surface: 'Fundo secundário / superfícies (modo claro)',
    custom_surface_2: 'Fundo terciário / realces (modo claro)',
    custom_text: 'Cor do texto (modo claro)',
    custom_muted: 'Cor do texto secundário',
    custom_border: 'Cor das bordas e divisórias',
    custom_accent: 'Cor de destaque principal',
    custom_accent_on: 'Texto sobre o destaque',
    custom_accent_2: 'Cor de destaque secundária',
    custom_bg_dark: 'Fundo principal (modo escuro)',
    custom_surface_dark: 'Fundo secundário (modo escuro)',
    custom_text_dark: 'Cor do texto (modo escuro)',
    accent: 'Cor de destaque personalizada',
    radius: 'Cantos',
    width: 'Largura do conteúdo',
    font_body: 'Tipo de letra do texto',
    font_headings: 'Tipo de letra dos títulos',
    navbarheight: 'Altura da barra de navegação',
    navbar_layout: 'Tipo de barra de navegação',
    navbar_color_mode: 'Cor da barra de navegação',
    navbar_color: 'Cor da barra',
    navbar_color_to: 'Segunda cor do degradê',
    navbar_text: 'Cor do texto na barra',
    navbar_radius: 'Arredondamento da barra',
    navbar_shadow: 'Sombra da barra',
    navbar_shadow_color: 'Cor da sombra',
    fixednavbar: 'Fixe a navegação no topo?',
    hero_style: 'Cabeçalho inicial',
    card_style: 'Estilo dos cartões',
    footer_style: 'Estilo do rodapé',
    footer_bg: 'Cor de fundo do rodapé',
    footer_color: 'Cor do texto do rodapé',
    footer_highlight: 'Destaque no rodapé',
    show_reading_time: 'Mostrar tempo de leitura',
    show_author: 'Mostrar autor',
    show_tags: 'Mostrar temas',
    show_share: 'Mostrar botões de partilha',
    show_related: 'Mostrar artigos relacionados',
    show_progress: 'Barra de progresso de leitura',
    image_zoom: 'Ampliar imagens (lightbox)',
    comments_default: 'Comentários ligados por omissão'
  };

  var defaults = {
    mode: 'auto',
    template: 'aurora',
    palette: 'tech-saas',
    custom_bg: '',
    custom_surface: '',
    custom_surface_2: '',
    custom_text: '',
    custom_muted: '',
    custom_border: '',
    custom_accent: '',
    custom_accent_on: '',
    custom_accent_2: '',
    custom_bg_dark: '',
    custom_surface_dark: '',
    custom_text_dark: '',
    accent: '',
    radius: 'soft',
    width: 'normal',
    font_body: 'inter',
    font_headings: 'fraunces',
    navbarheight: '64px',
    navbar_layout: 'bar',
    navbar_color_mode: 'palette',
    navbar_color: '',
    navbar_color_to: '',
    navbar_text: '',
    navbar_radius: 'default',
    navbar_shadow: 'default',
    navbar_shadow_color: '',
    fixednavbar: true,
    hero_style: 'template',
    card_style: 'soft',
    footer_style: 'simple',
    footer_bg: '',
    footer_color: '',
    footer_highlight: 'none',
    show_reading_time: true,
    show_author: true,
    show_tags: true,
    show_share: true,
    show_related: true,
    show_progress: true,
    image_zoom: true,
    comments_default: true
  };

  var groups = [
    {
      id: 'base',
      title: 'Base',
      description: 'O ponto de partida: template, paleta e modo de cor. Os cartões abaixo mudam o site inteiro.',
      start: 'mode'
    },
    {
      id: 'colors',
      title: 'Cores',
      description: 'A paleta escolhida manda. As cores personalizadas só entram na paleta “Personalizar”; os campos vazios continuam a seguir a paleta.',
      start: 'custom_bg'
    },
    {
      id: 'shape',
      title: 'Forma e largura',
      description: 'Cantos e largura do conteúdo. Aceitam os nomes predefinidos ou qualquer valor CSS.',
      start: 'radius'
    },
    {
      id: 'typography',
      title: 'Tipografia',
      description: 'As duas famílias que o site usa no corpo e nos títulos. As fontes são carregadas pelo próprio site.',
      start: 'font_body'
    },
    {
      id: 'navigation',
      title: 'Navegação',
      description: 'Altura, desenho, cores e sombra da barra do topo. As opções de cor aparecem quando o modo de cor as usa.',
      start: 'navbarheight'
    },
    {
      id: 'header',
      title: 'Cabeçalho e cartões',
      description: 'O «Padrão do template» desenha o cabeçalho do template escolhido. As outras opções usam um cabeçalho comum. A altura do cabeçalho está em Definições › Geral.',
      start: 'hero_style'
    },
    {
      id: 'footer',
      title: 'Rodapé',
      description: 'Desenho, cores e destaque do rodapé. O conteúdo do rodapé está em Definições › Geral.',
      start: 'footer_style'
    },
    {
      id: 'content',
      title: 'Conteúdo visível',
      description: 'Elementos que podem aparecer ou desaparecer nos artigos. Alguns só se notam em páginas de artigo.',
      start: 'show_reading_time'
    }
  ];

  var templateFields = [
    'radius',
    'width',
    'navbarheight',
    'navbar_layout',
    'navbar_radius',
    'navbar_shadow',
    'fixednavbar',
    'hero_style',
    'card_style',
    'footer_style',
    'footer_highlight',
    'show_reading_time',
    'show_author',
    'show_tags',
    'show_share',
    'show_related',
    'show_progress',
    'image_zoom',
    'comments_default'
  ];

  var paletteFields = [
    'custom_bg',
    'custom_surface',
    'custom_surface_2',
    'custom_text',
    'custom_muted',
    'custom_border',
    'custom_accent',
    'custom_accent_on',
    'custom_accent_2',
    'custom_bg_dark',
    'custom_surface_dark',
    'custom_text_dark',
    'accent',
    'navbar_color_mode',
    'navbar_color',
    'navbar_color_to',
    'navbar_text',
    'navbar_shadow_color',
    'footer_bg',
    'footer_color'
  ];

  var globalFields = ['mode', 'font_body', 'font_headings'];

  var templates = [
    {
      value: 'aurora',
      label: 'Aurora',
      description: 'Editorial horizontal sereno, com hero amplo e grelha.',
      layout: 'aurora'
    },
    {
      value: 'magazine',
      label: 'Magazine',
      description: 'Revista em três colunas, manchete em overlay e regras fortes.',
      layout: 'magazine'
    },
    {
      value: 'portfolio',
      label: 'Portfolio',
      description: 'Galeria visual em placas, com legendas e navegação discreta.',
      layout: 'portfolio'
    },
    {
      value: 'studio',
      label: 'Studio',
      description: 'Dossier arquitetónico com índice numerado e rodapé invertido.',
      layout: 'studio'
    },
    {
      value: 'journal',
      label: 'Journal',
      description: 'Caderno literário com datas à margem e ritmo calmo.',
      layout: 'journal'
    },
    {
      value: 'split',
      label: 'Split',
      description: 'Painel fixo à esquerda e caderno lateral à direita.',
      layout: 'split'
    },
    {
      value: 'grid',
      label: 'Grid',
      description: 'Matriz modular de catálogo, com cartões planos.',
      layout: 'grid'
    },
    {
      value: 'gallery',
      label: 'Gallery',
      description: 'Dípticos alternados de imagens grandes com legenda.',
      layout: 'gallery'
    },
    {
      value: 'minimal',
      label: 'Minimal',
      description: 'Lista sem imagens, muito espaço branco.',
      layout: 'minimal'
    },
    {
      value: 'timeline',
      label: 'Timeline',
      description: 'Cronologia por ano, com linha e marcas.',
      layout: 'timeline'
    },
    {
      value: 'atlas',
      label: 'Atlas',
      description: 'Revista de conhecimento: manchete, índice de áreas e leitura em fio.',
      layout: 'atlas'
    },
    {
      value: 'mosaico',
      label: 'Mosaico',
      description: 'Revista em blocos: artigo em destaque, temas com ícones e grelha de leitura.',
      layout: 'mosaico'
    }
  ];

  var palettes = [
    { value: 'tech-saas', label: 'Tech / SaaS (Padrão)', colors: { bg: '#f8fafc', surface: '#ffffff', accent: '#2563eb', text: '#0f172a' } },
    { value: 'dark-creative', label: 'Dark Criativo', colors: { bg: '#0b0f19', surface: '#1e293b', accent: '#8b5cf6', text: '#f8fafc' } },
    { value: 'education-culture', label: 'Educação / Cultura', colors: { bg: '#faf7f2', surface: '#ffffff', accent: '#1e3a8a', text: '#1c1917' } },
    { value: 'health-wellness', label: 'Saúde / Bem-Estar', colors: { bg: '#f4f9f8', surface: '#ffffff', accent: '#0d9488', text: '#134e4a' } },
    { value: 'finance-corporate', label: 'Finanças / Corporativo', colors: { bg: '#f3f4f6', surface: '#ffffff', accent: '#111827', text: '#111827' } },
    { value: 'ecommerce-minimal', label: 'E-Commerce Minimal', colors: { bg: '#ffffff', surface: '#fafaf9', accent: '#18181b', text: '#18181b' } },
    { value: 'gastronomy-cafe', label: 'Gastronomia / Café', colors: { bg: '#fffbf5', surface: '#ffffff', accent: '#7c2d12', text: '#29150e' } },
    { value: 'sustainability', label: 'Sustentabilidade', colors: { bg: '#f6f8f5', surface: '#ffffff', accent: '#166534', text: '#14261b' } },
    { value: 'architecture-engineering', label: 'Arquitetura / Engenharia', colors: { bg: '#f4f4f5', surface: '#ffffff', accent: '#27272a', text: '#18181b' } },
    { value: 'gaming-esports', label: 'Gaming / Esports', colors: { bg: '#09090b', surface: '#1c1c22', accent: '#ec4899', text: '#fafafa' } },
    { value: 'legal-consulting', label: 'Jurídico / Consultoria', colors: { bg: '#f8f7f4', surface: '#ffffff', accent: '#172554', text: '#1e293b' } },
    { value: 'real-estate', label: 'Imobiliária / Interiores', colors: { bg: '#f9fafb', surface: '#ffffff', accent: '#0f766e', text: '#1f2937' } },
    { value: 'fitness-sports', label: 'Fitness / Desporto', colors: { bg: '#111214', surface: '#22252c', accent: '#ef4444', text: '#ffffff' } },
    { value: 'kids-learning', label: 'Infantil / Educativo', colors: { bg: '#fffdf7', surface: '#ffffff', accent: '#0284c7', text: '#1e293b' } },
    { value: 'digital-brutalism', label: 'Brutalismo Digital', colors: { bg: '#e5e5e5', surface: '#ffffff', accent: '#000000', text: '#000000' } },
    { value: 'ardosia', label: 'Ardósia e Terracota Suave', colors: { bg: '#faf8f5', surface: '#f0ece6', accent: '#c8623e', text: '#1e2022' } },
    { value: 'personalizar', label: 'Personalizar', colors: { bg: '#f7f7f9', surface: '#f1f1f5', accent: '#334155', text: '#14161c' }, colorsExtra: { surface_2: '#e8e8ef', muted: '#5c6472', border: '#e0e0e8', accent_on: '#ffffff', accent_2: '#334155', accent_strong: '#1e293b' }, colorsDark: { bg: '#0b0d10', surface: '#12151a', surface_2: '#1a1e25', text: '#e8ecf2', muted: '#98a1ad', border: '#242931', accent: '#a3c0f2', accent_on: '#0b0d10', accent_2: '#a3c0f2', accent_strong: '#c7d8fa' } }
  ];

  var settingsGroups = [
    {
      id: 'identity',
      title: 'Identidade',
      description: 'Nome, frase e descrição que aparecem no site e nas partilhas.',
      start: 'Nome do site'
    },
    {
      id: 'integrations',
      title: 'Integrações',
      description: 'Analítica sem cookies (Cloudflare Web Analytics) e a lista de emails da página /assinar/.',
      start: 'Analítica'
    },
    {
      id: 'footer',
      title: 'Rodapé',
      description: 'Texto de copyright e ligações fixas do rodapé.',
      start: 'Texto do rodapé'
    },
    {
      id: 'brand',
      title: 'Marca e favicon',
      description: 'Título em texto ou imagem, logótipo e ícone do site. O SVG tem prioridade sobre a imagem quando existe.',
      start: 'Título do site'
    },
    {
      id: 'header',
      title: 'Cabeçalho',
      description: 'Imagem, texto, cor e botão do topo. A altura do cabeçalho também se define aqui.',
      start: 'Imagem do cabeçalho'
    },
    {
      id: 'menu',
      title: 'Menu',
      description: 'Onde o menu aparece e as suas ligações. As páginas com “Mostrar no menu” aparecem a seguir.',
      start: 'Onde aparece o menu'
    }
  ];

  return {
    labels: labels,
    defaults: defaults,
    groups: groups,
    templateFields: templateFields,
    paletteFields: paletteFields,
    globalFields: globalFields,
    templates: templates,
    palettes: palettes,
    settingsGroups: settingsGroups
  };
});
