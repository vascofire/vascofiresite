import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { fileURLToPath } from 'node:url';
import {
  collectRoutes,
  createLiquidEngine,
  loadSite,
  renderWithLayouts,
} from './lib/jekyll.mjs';
import { syncImages } from './lib/images.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
// A origem do site não vem do cabeçalho Host: um Host inventado ia parar ao
// canonical, ao og:url e ao feed. Usa SITE_URL, ou o url de _config.yml.
async function siteOrigin() {
  if (process.env.SITE_URL) return process.env.SITE_URL.trim().replace(/\/+$/, '');
  try {
    const config = yaml.load(await fs.readFile(path.join(ROOT, '_config.yml'), 'utf8')) || {};
    if (config.url) return String(config.url).trim().replace(/\/+$/, '');
  } catch (err) {
    console.error('[server] não foi possível ler o url de _config.yml:', err.message);
  }
  return `http://localhost:${PORT}`;
}

const ORIGIN = await siteOrigin();

// Prepara as versões redimensionadas das imagens e _data/images.yml uma vez,
// para as páginas servidas já poderem usar srcset.
await syncImages(ROOT);

const app = express();
app.disable('x-powered-by');

// Os mesmos cabeçalhos de cloudflare/_headers, para o servidor local mostrar o
// que a produção mostra. A lista de origens do site é só o próprio site.
const SITE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
};

app.use((req, res, next) => {
  res.set(SITE_HEADERS);
  if (req.path === '/admin' || req.path.startsWith('/admin/')) {
    res.set('X-Frame-Options', 'DENY');
    res.set(
      'Content-Security-Policy',
      "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
    );
  }
  // Um SVG ou HTML carregado pelo CMS abre sem scripts e sem acesso à origem.
  if (req.path.startsWith('/uploads/')) {
    res.set('Content-Security-Policy', "sandbox; default-src 'none'");
  }
  next();
});

// Static directories copied by the build
const STATIC_DIRS = ['uploads', 'assets', 'styles', 'apps', 'admin', 'aboutme', 'documentos'];
for (const dir of STATIC_DIRS) {
  app.use(`/${dir}`, express.static(path.join(ROOT, dir)));
}

function findMatchingRoute(routes, reqPath) {
  if (routes.has(reqPath)) return routes.get(reqPath);
  if (!reqPath.endsWith('/') && routes.has(`${reqPath}/`)) {
    return routes.get(`${reqPath}/`);
  }
  if (reqPath.endsWith('/index.html')) {
    const trimmed = reqPath.slice(0, -'index.html'.length);
    if (routes.has(trimmed)) return routes.get(trimmed);
  }
  return null;
}

app.use(async (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }

  try {
    const site = await loadSite(ROOT, ORIGIN);
    const engine = createLiquidEngine(ROOT, site);
    const routes = collectRoutes(site);

    const route = findMatchingRoute(routes, req.path);
    if (!route) {
      const notFound = routes.get('/404.html');
      if (notFound) {
        const html = await renderWithLayouts(ROOT, engine, site, notFound.item, notFound.item.content);
        return res.status(404).type('text/html; charset=utf-8').send(html);
      }
      return res.status(404).send('Not Found');
    }

    const extraScope = route.paginator ? { paginator: route.paginator } : {};
    const output = await renderWithLayouts(
      ROOT,
      engine,
      site,
      route.item,
      route.item.content,
      extraScope
    );

    res.type(route.contentType).send(output);
  } catch (err) {
    console.error('[server] Render error:', err);
    next(err);
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Site server listening on http://${HOST}:${PORT}`);
});
