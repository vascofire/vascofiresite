import express from 'express';
import path from 'node:path';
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

// Prepara as versões redimensionadas das imagens e _data/images.yml uma vez,
// para as páginas servidas já poderem usar srcset.
await syncImages(ROOT);

const app = express();
app.disable('x-powered-by');

// Static directories copied by the build
const STATIC_DIRS = ['uploads', 'assets', 'styles', 'apps', 'admin', 'aboutme', 'documentos'];
for (const dir of STATIC_DIRS) {
  app.use(`/${dir}`, express.static(path.join(ROOT, dir)));
}

function getRequestOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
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
    const origin = getRequestOrigin(req);
    const site = await loadSite(ROOT, origin);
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
