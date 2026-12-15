import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import * as yaml from 'js-yaml';
import { Liquid } from 'liquidjs';
import { marked } from 'marked';

function kramdownHeadingId(text) {
  let id = stripHtml(String(text ?? ''));
  id = id.replace(/^[^\p{L}]+/u, '');
  id = id.replace(/[^\p{L}\p{N}\s_-]/gu, '');
  id = id.trim().replace(/ /g, '-').toLowerCase();
  return id;
}

marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const id = kramdownHeadingId(text);
      return `<h${depth}${id ? ` id="${id}"` : ''}>${text}</h${depth}>`;
    },
  },
});

marked.setOptions({
  gfm: true,
  breaks: false,
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripHtml(str) {
  return String(str ?? '').replace(/<[^>]*>/g, '');
}

function normalizeWhitespace(str) {
  return String(str ?? '').replace(/\s+/g, ' ').trim();
}

function slugify(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function toDate(val) {
  if (val instanceof Date) return val;
  if (typeof val === 'number') return new Date(val);
  if (typeof val === 'string' && val.trim()) {
    const normalized = val.trim().replace(/^(\d{4}-\d{2}-\d{2})\s+/, '$1T');
    const naive = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(normalized);
    const parsed = new Date(naive ? `${normalized}Z` : normalized);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function extractExcerpt(htmlContent, rawContent) {
  if (rawContent && rawContent.includes('<!--more-->')) {
    const beforeMore = rawContent.split('<!--more-->')[0];
    return marked.parse(beforeMore);
  }
  const match = String(htmlContent ?? '').match(/<p\b[^>]*>[\s\S]*?<\/p>/i);
  if (match) return match[0];
  return String(htmlContent ?? '');
}

async function listFiles(dir, extensions) {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await listFiles(fullPath, extensions)));
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!extensions || extensions.includes(ext)) {
          files.push(fullPath);
        }
      }
    }
    return files;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

async function collectStaticHtmlUrls(rootDir) {
  const dirs = ['apps', 'admin', 'aboutme'];
  const urls = [];
  for (const dir of dirs) {
    const files = await listFiles(path.join(rootDir, dir), ['.html']);
    for (const filePath of files) {
      const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
      const url = rel.endsWith('/index.html')
        ? `/${rel.slice(0, -'index.html'.length)}`
        : `/${rel}`;
      urls.push(url);
    }
  }
  return urls;
}

async function loadDataDir(dataDir) {
  const data = {};
  try {
    const entries = await fs.readdir(dataDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (ext !== '.yml' && ext !== '.yaml' && ext !== '.json') continue;
      const name = path.basename(entry.name, ext);
      const raw = await fs.readFile(path.join(dataDir, entry.name), 'utf8');
      data[name] = ext === '.json' ? JSON.parse(raw) : yaml.load(raw) ?? {};
    }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  return data;
}

function parsePostFilename(filePath) {
  const base = path.basename(filePath, path.extname(filePath));
  const match = base.match(/^(\d{4})-(\d{2})-(\d{2})-(.+)$/);
  if (!match) return null;
  return {
    year: match[1],
    month: match[2],
    day: match[3],
    slug: match[4],
    date: new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`),
  };
}

function normalizeUrl(urlPath) {
  if (!urlPath) return '/';
  let u = String(urlPath);
  if (!u.startsWith('/')) u = '/' + u;
  return u;
}

function compareSortValues(a, b) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa.localeCompare(sb, 'pt');
}

/**
 * Autores: lê o catálogo de _data/authors.yml, publica o autor principal nas
 * definições do site e completa cada artigo com os dados dos autores que
 * escolheu. Um artigo sem autores recebe o autor principal.
 */
function normalizeAuthors(data, posts) {
  const catalog = data.authors && Array.isArray(data.authors.authors) ? data.authors.authors : [];
  const authors = catalog.filter((a) => a && typeof a === 'object' && a.name);
  if (!authors.length) return;

  const primary = authors.find((a) => a.primary === true) || authors[0];
  const byName = new Map(authors.map((a) => [String(a.name).toLowerCase(), a]));

  const settings = data.settings || (data.settings = {});
  settings.author = primary.name;
  settings.author_bio = primary.bio || '';
  settings.author_image = primary.image || '';

  for (const post of posts) {
    const declared = (Array.isArray(post.authors) ? post.authors : [])
      .map((a) => (typeof a === 'string' ? { name: a } : a && a.name ? a : null))
      .filter(Boolean);

    // Artigos antigos têm `author` como texto. Só o autor principal entra
    // quando o artigo não declara autores de nenhuma das duas formas.
    if (declared.length === 0 && post.author) continue;

    const chosen = declared.length > 0 ? declared : [{ name: primary.name }];
    post.authors = chosen.map((author) => {
      const known = byName.get(String(author.name).toLowerCase());
      return known ? { ...known, ...author } : author;
    });
    post.author = post.authors.map((author) => author.name).join(', ');
  }
}

export async function loadSite(rootDir, siteUrlOverride = null) {
  const configRaw = await fs.readFile(path.join(rootDir, '_config.yml'), 'utf8');
  const config = yaml.load(configRaw) || {};
  const data = await loadDataDir(path.join(rootDir, '_data'));

  const baseurl = config.baseurl ? String(config.baseurl).replace(/\/+$/, '') : '';
  const siteUrl = (siteUrlOverride || config.url || 'http://localhost:3000').replace(/\/+$/, '');

  const site = {
    ...config,
    baseurl,
    url: siteUrl,
    time: new Date(),
    data,
    posts: [],
    pages: [],
    apps: [],
    docs: [],
    homepageitems: [],
  };

  // Load _posts
  const postFiles = await listFiles(path.join(rootDir, '_posts'), ['.md', '.markdown', '.html']);
  const posts = [];
  for (const filePath of postFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data || {};
    if (fm.published === false) continue;

    const fromName = parsePostFilename(filePath);
    const postDate = fm.date ? toDate(fm.date) : fromName?.date || new Date();
    if (!config.future && postDate.getTime() > Date.now()) continue;
    const year = fromName?.year || String(postDate.getUTCFullYear());
    const month = fromName?.month || String(postDate.getUTCMonth() + 1).padStart(2, '0');
    const day = fromName?.day || String(postDate.getUTCDate()).padStart(2, '0');
    const slug = fm.slug || fromName?.slug || slugify(fm.title || path.basename(filePath));
    const url = fm.permalink
      ? normalizeUrl(fm.permalink)
      : `/${year}/${month}/${day}/${slug}/`;

    const isHtml = path.extname(filePath).toLowerCase() === '.html';
    const content = isHtml ? parsed.content : marked.parse(parsed.content);
    const excerpt = fm.excerpt || extractExcerpt(content, parsed.content);

    posts.push({
      ...fm,
      layout: fm.layout ?? 'post',
      title: fm.title || slug,
      date: postDate,
      tags: Array.isArray(fm.tags) ? fm.tags : [],
      url,
      slug,
      content,
      excerpt,
      rawContent: parsed.content,
      filePath,
    });
  }

  // Sort posts newest-first (Jekyll convention)
  posts.sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());

  // Wire previous (older) / next (newer) just like Jekyll
  for (let i = 0; i < posts.length; i++) {
    posts[i].previous = i + 1 < posts.length ? posts[i + 1] : null;
    posts[i].next = i - 1 >= 0 ? posts[i - 1] : null;
  }
  normalizeAuthors(data, posts);
  site.posts = posts;

  // Load _apps (output: false)
  const appFiles = await listFiles(path.join(rootDir, '_apps'), ['.md', '.markdown', '.html']);
  for (const filePath of appFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data || {};
    if (fm.published === false) continue;
    const isHtml = path.extname(filePath).toLowerCase() === '.html';
    const content = isHtml ? parsed.content : marked.parse(parsed.content);
    const slug =
      fm.slug || slugify(fm.title || path.basename(filePath, path.extname(filePath)));
    site.apps.push({
      ...fm,
      slug,
      detail_url: `/apps/${slug}/detalhes/`,
      date: fm.date ? toDate(fm.date) : new Date(),
      tags: Array.isArray(fm.tags) ? fm.tags : [],
      content,
      filePath,
    });
  }

  // Load _docs (output: false)
  const docFiles = await listFiles(path.join(rootDir, '_docs'), ['.md', '.markdown', '.html']);
  for (const filePath of docFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data || {};
    if (fm.published === false) continue;
    const isHtml = path.extname(filePath).toLowerCase() === '.html';
    const content = isHtml ? parsed.content : marked.parse(parsed.content);
    const docSlug =
      fm.slug || slugify(fm.title || path.basename(filePath, path.extname(filePath)));
    site.docs.push({
      ...fm,
      slug: docSlug,
      detail_url: `/documentos/${docSlug}/`,
      date: fm.date ? toDate(fm.date) : new Date(),
      content,
      filePath,
    });
  }

  // Load _homepageitems (output: true)
  const homeItemFiles = await listFiles(path.join(rootDir, '_homepageitems'), ['.md', '.markdown', '.html']);
  for (const filePath of homeItemFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const parsed = matter(raw);
    const fm = parsed.data || {};
    if (fm.published === false) continue;
    const slug = path.basename(filePath, path.extname(filePath));
    const url = fm.permalink ? normalizeUrl(fm.permalink) : `/homepageitems/${slug}/`;
    const isHtml = path.extname(filePath).toLowerCase() === '.html';
    const content = isHtml ? parsed.content : marked.parse(parsed.content);
    site.homepageitems.push({
      ...fm,
      layout: fm.layout ?? 'page',
      date: fm.date ? toDate(fm.date) : new Date(),
      url,
      slug,
      content,
      rawContent: parsed.content,
      filePath,
    });
  }
  site.homepageitems.sort((a, b) => compareSortValues(a.order, b.order));
  site.staticHtmlUrls = await collectStaticHtmlUrls(rootDir);

  // Load pages/* and root templates
  const pageFiles = [
    path.join(rootDir, 'index.html'),
    path.join(rootDir, 'blog', 'index.html'),
    path.join(rootDir, 'search.json'),
    path.join(rootDir, 'feed.xml'),
    ...(await listFiles(path.join(rootDir, 'pages'), ['.md', '.markdown', '.html'])),
  ];

  for (const filePath of pageFiles) {
    let raw;
    try {
      raw = await fs.readFile(filePath, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') continue;
      throw err;
    }
    const parsed = matter(raw);
    const fm = parsed.data || {};
    if (fm.published === false) continue;

    const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
    let defaultUrl;
    if (rel === 'index.html') defaultUrl = '/';
    else if (rel === 'blog/index.html') defaultUrl = '/blog/';
    else if (rel === 'search.json') defaultUrl = '/search.json';
    else if (rel === 'feed.xml') defaultUrl = '/feed.xml';
    else {
      const base = path.basename(rel, path.extname(rel));
      defaultUrl = `/${slugify(base)}/`;
    }

    const url = fm.permalink ? normalizeUrl(fm.permalink) : defaultUrl;
    const ext = path.extname(filePath).toLowerCase();
    const isMarkdown = ext === '.md' || ext === '.markdown';
    const content = isMarkdown ? marked.parse(parsed.content) : parsed.content;

    site.pages.push({
      ...fm,
      layout: fm.layout === undefined ? 'page' : fm.layout,
      url,
      content,
      rawContent: parsed.content,
      isTemplateOnly: !isMarkdown && rel !== 'index.html' && rel !== 'blog/index.html',
      isRawTemplate: rel === 'search.json' || rel === 'feed.xml',
      filePath,
    });
  }

  return site;
}

export function createLiquidEngine(rootDir, site) {
  const engine = new Liquid({
    root: [path.join(rootDir, '_includes'), path.join(rootDir, '_layouts')],
    partials: path.join(rootDir, '_includes'),
    layouts: path.join(rootDir, '_layouts'),
    jekyllInclude: true,
    strictFilters: false,
    strictVariables: false,
  });

  const relativeUrl = (val) => {
    if (val === null || val === undefined || val === '') return site.baseurl || '/';
    const str = String(val);
    if (/^(https?:)?\/\//i.test(str) || str.startsWith('mailto:') || str.startsWith('#')) {
      return str;
    }
    const clean = str.startsWith('/') ? str : '/' + str;
    return site.baseurl ? `${site.baseurl}${clean}` : clean;
  };

  const absoluteUrl = (val) => {
    if (val === null || val === undefined) return site.url;
    const str = String(val);
    if (/^(https?:)?\/\//i.test(str) || str.startsWith('mailto:')) return str;
    return `${site.url}${relativeUrl(str)}`;
  };

  engine.registerFilter('relative_url', relativeUrl);
  engine.registerFilter('absolute_url', absoluteUrl);
  engine.registerFilter('jsonify', (val) => JSON.stringify(val));
  engine.registerFilter('slugify', slugify);
  engine.registerFilter('strip_html', stripHtml);
  engine.registerFilter('markdownify', (val) => marked.parse(String(val ?? '')));
  engine.registerFilter('normalize_whitespace', normalizeWhitespace);
  engine.registerFilter('number_of_words', (val) => {
    const clean = stripHtml(val).trim();
    return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  });
  engine.registerFilter('xml_escape', (val) =>
    String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  );
  engine.registerFilter('url_encode', (val) => encodeURIComponent(String(val ?? '')));
  engine.registerFilter('date_to_xmlschema', (val) => toDate(val).toISOString());
  engine.registerFilter('date_to_rfc822', (val) => {
    const d = toDate(val);
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = (n) => String(n).padStart(2, '0');
    return `${days[d.getUTCDay()]}, ${pad(d.getUTCDate())} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`;
  });

  // Override divided_by to match Ruby integer floor division when both args are integers
  engine.registerFilter('divided_by', (v, arg) => {
    const a = Number(v);
    const b = Number(arg);
    if (!b) return 0;
    if (Number.isInteger(a) && Number.isInteger(b)) {
      return Math.trunc(a / b);
    }
    return a / b;
  });

  // Override sort to support object property names like `sort: "order"`
  engine.registerFilter('sort', (arr, prop) => {
    if (!Array.isArray(arr)) return arr;
    const copy = arr.slice();
    if (prop) {
      copy.sort((a, b) => compareSortValues(a?.[prop], b?.[prop]));
    } else {
      copy.sort((a, b) => compareSortValues(a, b));
    }
    return copy;
  });

  engine.registerFilter('compact', (arr) => {
    if (!Array.isArray(arr)) return [];
    return arr.filter((item) => item !== null && item !== undefined);
  });

  engine.registerFilter('concat', (arr, other) => {
    const left = Array.isArray(arr) ? arr : [];
    const right = Array.isArray(other) ? other : [];
    return [...left, ...right];
  });

  engine.registerFilter('where', (arr, prop, value) => {
    if (!Array.isArray(arr)) return [];
    return arr.filter((item) => item && item[prop] === value);
  });

  engine.registerFilter('where_exp', async function (arr, varName, expr) {
    if (!Array.isArray(arr)) return [];
    const results = [];
    const tpl = engine.parse(`{% if ${expr} %}1{% endif %}`);
    for (const item of arr) {
      this.context.push({ [varName]: item });
      try {
        const out = await engine.render(tpl, this.context);
        if (out === '1') results.push(item);
      } finally {
        this.context.pop();
      }
    }
    return results;
  });

  engine.registerFilter('group_by_exp', async function (arr, varName, expr) {
    if (!Array.isArray(arr)) return [];
    const groups = new Map();
    const tpl = engine.parse(`{{ ${expr} }}`);
    for (const item of arr) {
      this.context.push({ [varName]: item });
      let key;
      try {
        key = await engine.render(tpl, this.context);
      } finally {
        this.context.pop();
      }
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return Array.from(groups.entries()).map(([name, items]) => ({ name, items }));
  });

  // Override date filter so YAML strings like "2026-01-12 09:00" parse reliably
  const builtinDate = engine.options.operators ? null : null;
  engine.registerFilter('date', (val, format) => {
    if (val === null || val === undefined || val === '') return '';
    const d = val === 'now' || val === 'today' ? new Date() : toDate(val);
    if (!format) return d.toUTCString();
    const pad = (n) => String(n).padStart(2, '0');
    const monthsFull = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return String(format).replace(/%-?[YmdHMSsbB]/g, (token) => {
      switch (token) {
        case '%Y': return String(d.getFullYear());
        case '%m': return pad(d.getMonth() + 1);
        case '%-m': return String(d.getMonth() + 1);
        case '%d': return pad(d.getDate());
        case '%-d': return String(d.getDate());
        case '%H': return pad(d.getHours());
        case '%-H': return String(d.getHours());
        case '%M': return pad(d.getMinutes());
        case '%-M': return String(d.getMinutes());
        case '%S': return pad(d.getSeconds());
        case '%-S': return String(d.getSeconds());
        case '%s': return String(Math.floor(d.getTime() / 1000));
        case '%b': return monthsShort[d.getMonth()];
        case '%B': return monthsFull[d.getMonth()];
        default: return token;
      }
    });
  });

  // {% seo %} tag compatible with jekyll-seo-tag
  engine.registerTag('seo', {
    parse() {},
    render(ctx) {
      const page = ctx.get(['page']) || {};
      const s = ctx.get(['site']) || {};
      const settings = s.data?.settings || {};
      const siteTitle = settings.title || s.title || '';
      const pageTitle = page.title ? `${page.title} | ${siteTitle}` : siteTitle;
      const desc = normalizeWhitespace(
        stripHtml(page.description || page.excerpt || settings.description || s.description || '')
      ).slice(0, 160);
      const canonical = absoluteUrl(page.url || '/');
      const ogImage = page.image ? absoluteUrl(page.image) : '';
      const ogType = page.layout === 'post' ? 'article' : 'website';
      const author = page.author || settings.author || s.author || '';
      const locale = (s.lang || 'pt-PT').replace('-', '_');

      const lines = [
        `<title>${escapeHtml(pageTitle)}</title>`,
        `<meta property="og:title" content="${escapeHtml(page.title || siteTitle)}" />`,
        `<meta property="og:locale" content="${escapeHtml(locale)}" />`,
        desc ? `<meta name="description" content="${escapeHtml(desc)}" />` : '',
        desc ? `<meta property="og:description" content="${escapeHtml(desc)}" />` : '',
        `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
        `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
        siteTitle ? `<meta property="og:site_name" content="${escapeHtml(siteTitle)}" />` : '',
        author ? `<meta name="author" content="${escapeHtml(author)}" />` : '',
        `<meta property="og:type" content="${ogType}" />`,
        ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
        `<meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}" />`,
        `<meta name="twitter:title" content="${escapeHtml(page.title || siteTitle)}" />`,
        desc ? `<meta name="twitter:description" content="${escapeHtml(desc)}" />` : '',
      ].filter(Boolean);
      const ld = {
        '@context': 'https://schema.org',
        '@type': page.url === '/' ? 'WebSite' : page.layout === 'post' ? 'BlogPosting' : 'WebPage',
        headline: page.title || siteTitle,
        name: page.title || siteTitle,
        description: desc,
        url: canonical,
      };
      if (author) ld.author = { '@type': 'Person', name: author };
      if (ogImage) ld.image = ogImage;
      if (page.date) ld.datePublished = toDate(page.date).toISOString();
      lines.push(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`);

      return lines.join('\n  ');
    },
  });

  return engine;
}

async function loadLayout(rootDir, layoutName) {
  const layoutPath = path.join(rootDir, '_layouts', `${layoutName}.html`);
  let raw;
  try {
    raw = await fs.readFile(layoutPath, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const xmlPath = path.join(rootDir, '_layouts', `${layoutName}.xml`);
    raw = await fs.readFile(xmlPath, 'utf8');
  }
  const parsed = matter(raw);
  return {
    data: parsed.data || {},
    template: parsed.content,
  };
}

export async function renderWithLayouts(rootDir, engine, site, page, initialContent, extraScope = {}) {
  let content = initialContent;
  let currentLayout = page.layout;

  // First render any Liquid tags inside raw page template if needed (e.g. search.json)
  if (page.renderContentAsLiquid) {
    content = await engine.parseAndRender(content, {
      site,
      page,
      ...extraScope,
    });
  }

  const visited = new Set();
  while (currentLayout && currentLayout !== 'null' && currentLayout !== 'none') {
    if (visited.has(currentLayout)) break;
    visited.add(currentLayout);

    const layout = await loadLayout(rootDir, currentLayout);
    content = await engine.parseAndRender(layout.template, {
      site,
      page,
      layout: layout.data,
      content,
      ...extraScope,
    });
    currentLayout = layout.data.layout;
  }

  return content;
}

export function buildPaginator(posts, perPage, pageNum, baseUrl = '/') {
  const totalPosts = posts.length;
  const totalPages = Math.max(1, Math.ceil(totalPosts / perPage));
  const current = Math.min(Math.max(1, pageNum), totalPages);
  const start = (current - 1) * perPage;
  const pagePosts = posts.slice(start, start + perPage);

  const pageUrl = (n) => (n <= 1 ? baseUrl : `/page${n}/`);

  return {
    posts: pagePosts,
    page: current,
    per_page: perPage,
    total_posts: totalPosts,
    total_pages: totalPages,
    previous_page: current > 1 ? current - 1 : null,
    previous_page_path: current > 1 ? pageUrl(current - 1) : null,
    next_page: current < totalPages ? current + 1 : null,
    next_page_path: current < totalPages ? pageUrl(current + 1) : null,
  };
}

/** Séries de artigos: mapa slug → nome, a partir do campo `serie`. */
function seriePages(site) {
  const names = new Map();
  for (const post of site.posts) {
    if (typeof post.serie !== 'string' || !post.serie.trim()) continue;
    const slug = slugify(post.serie);
    if (slug && !names.has(slug)) names.set(slug, post.serie.trim());
  }
  return names;
}

function formatSitemapDate(val) {
  const d = toDate(val);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}+00:00`;
}

export function buildSitemapXml(site) {
  const entries = new Map();
  const add = (url, lastmod = null) => {
    if (!url || entries.has(url)) return;
    entries.set(url, lastmod);
  };

  for (const item of site.homepageitems) add(item.url, item.date);
  for (const item of [...site.apps, ...site.docs]) add(item.detail_url, item.date);
  for (const post of site.posts) add(post.url, post.date);
  const tagSlugs = new Set();
  for (const item of [...site.posts, ...site.apps, ...site.docs]) {
    for (const tag of item.tags || []) {
      const slug = slugify(tag);
      if (slug) tagSlugs.add(slug);
    }
  }
  for (const slug of tagSlugs) add(`/tags/${slug}/`);
  for (const slug of seriePages(site).keys()) add(`/series/${slug}/`);
  for (const page of site.pages) {
    if (page.sitemap === false || page.isRawTemplate || page.url === '/404.html') continue;
    if (!page.url.endsWith('/')) continue;
    add(page.url);
  }
  for (const url of site.staticHtmlUrls || []) add(url);

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd" xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];
  for (const [url, lastmod] of entries) {
    lines.push('<url>');
    lines.push(`<loc>${site.url}${url}</loc>`);
    if (lastmod) lines.push(`<lastmod>${formatSitemapDate(lastmod)}</lastmod>`);
    lines.push('</url>');
  }
  lines.push('</urlset>');
  return lines.join('\n') + '\n';
}

export function buildRobotsTxt(site) {
  return `Sitemap: ${site.url}/sitemap.xml\n`;
}

export function collectRoutes(site) {
  const routes = new Map();
  const perPage = Number(site.paginate) || 8;
  const totalPages = Math.max(1, Math.ceil(site.posts.length / perPage));

  // Posts
  for (const post of site.posts) {
    routes.set(post.url, { type: 'post', item: post, contentType: 'text/html; charset=utf-8' });
  }

  // Páginas de detalhe das apps e dos documentos (usam o corpo da coleção)
  for (const item of [...site.apps, ...site.docs]) {
    if (!item.detail_url || routes.has(item.detail_url)) continue;
    routes.set(item.detail_url, {
      type: 'page',
      item: { ...item, layout: 'item', url: item.detail_url },
      contentType: 'text/html; charset=utf-8',
    });
  }

  // Homepage items
  for (const item of site.homepageitems) {
    routes.set(item.url, { type: 'page', item, contentType: 'text/html; charset=utf-8' });
  }

  // Pages (including index.html, blog/index.html, search.json, feed.xml, pages/*.md)
  for (const page of site.pages) {
    if (page.url === '/search.json') {
      routes.set('/search.json', {
        type: 'raw',
        item: { ...page, renderContentAsLiquid: true },
        contentType: 'application/json; charset=utf-8',
      });
    } else if (page.url === '/feed.xml') {
      routes.set('/feed.xml', {
        type: 'raw',
        item: page,
        contentType: 'application/rss+xml; charset=utf-8',
      });
    } else if (page.url === '/' || page.url === '/blog/') {
      const paginator = buildPaginator(site.posts, perPage, 1, page.url);
      routes.set(page.url, {
        type: 'blog',
        item: page,
        paginator,
        contentType: 'text/html; charset=utf-8',
      });
    } else {
      routes.set(page.url, {
        type: 'page',
        item: page,
        contentType: 'text/html; charset=utf-8',
      });
    }
  }

  // Uma página por tema: /tags/<tema>/. Junta artigos, apps e documentos.
  const tagNames = new Map();
  const collectTags = (items) => {
    for (const item of items) {
      for (const tag of item.tags || []) {
        const slug = slugify(tag);
        if (slug && !tagNames.has(slug)) tagNames.set(slug, tag);
      }
    }
  };
  collectTags(site.posts);
  collectTags(site.apps);
  collectTags(site.docs);
  const feedPage = site.pages.find((page) => page.url === '/feed.xml');
  for (const [slug, tag] of tagNames) {
    const url = `/tags/${slug}/`;
    if (!routes.has(url)) {
      routes.set(url, {
        type: 'page',
        item: { layout: 'tag', title: tag, tag, url },
        contentType: 'text/html; charset=utf-8',
      });
    }

    // Feed RSS do tema, com o mesmo layout do feed principal.
    const feedUrl = `${url}feed.xml`;
    if (feedPage && !routes.has(feedUrl)) {
      routes.set(feedUrl, {
        type: 'raw',
        item: { ...feedPage, url: feedUrl, tag, title: tag },
        contentType: 'application/rss+xml; charset=utf-8',
      });
    }
  }

  // Uma página por série de artigos: /series/<série>/. A ordem vem das datas.
  for (const [slug, name] of seriePages(site)) {
    const url = `/series/${slug}/`;
    if (!routes.has(url)) {
      routes.set(url, {
        type: 'page',
        item: { layout: 'serie', title: name, serie: name, url },
        contentType: 'text/html; charset=utf-8',
      });
    }
  }

  // Paginated pages (/page2/, /page3/, ...)
  const indexPage = site.pages.find((p) => p.url === '/') || { layout: 'blog', url: '/' };
  for (let n = 2; n <= totalPages; n++) {
    const pUrl = `/page${n}/`;
    const paginator = buildPaginator(site.posts, perPage, n, '/');
    routes.set(pUrl, {
      type: 'blog',
      item: { ...indexPage, url: pUrl },
      paginator,
      contentType: 'text/html; charset=utf-8',
    });
  }

  // Arquivos gerados que o Jekyll produzia via jekyll-sitemap
  routes.set('/sitemap.xml', {
    type: 'raw',
    item: { layout: 'null', url: '/sitemap.xml', content: buildSitemapXml(site) },
    contentType: 'application/xml; charset=utf-8',
  });
  routes.set('/robots.txt', {
    type: 'raw',
    item: { layout: 'null', url: '/robots.txt', content: buildRobotsTxt(site) },
    contentType: 'text/plain; charset=utf-8',
  });

  return routes;
}
