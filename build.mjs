import fs from 'node:fs/promises';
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
const OUT_DIR = path.join(ROOT, '_site');
const STATIC_DIRS = ['uploads', 'assets', 'styles', 'apps', 'embutidos', 'admin', 'aboutme', 'documentos'];

async function copyDirIfExists(src, dest) {
  try {
    await fs.access(src);
  } catch {
    return;
  }
  await fs.cp(src, dest, { recursive: true });
}

function outputPathForRoute(urlPath) {
  if (urlPath === '/') return path.join(OUT_DIR, 'index.html');
  const clean = urlPath.replace(/^\/+/, '');
  if (urlPath.endsWith('/')) {
    return path.join(OUT_DIR, clean, 'index.html');
  }
  return path.join(OUT_DIR, clean);
}

async function build() {
  await fs.rm(OUT_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_DIR, { recursive: true });

  // Gera as versões redimensionadas antes de copiar uploads/ e antes de ler
  // _data, para o include media.html já ter as larguras disponíveis.
  await syncImages(ROOT);

  for (const dir of STATIC_DIRS) {
    await copyDirIfExists(path.join(ROOT, dir), path.join(OUT_DIR, dir));
  }

  const site = await loadSite(ROOT);
  const engine = createLiquidEngine(ROOT, site);
  const routes = collectRoutes(site);

  let count = 0;
  for (const [urlPath, route] of routes.entries()) {
    const extraScope = route.paginator ? { paginator: route.paginator } : {};
    const output = await renderWithLayouts(
      ROOT,
      engine,
      site,
      route.item,
      route.item.content,
      extraScope
    );

    const outFile = outputPathForRoute(urlPath);
    await fs.mkdir(path.dirname(outFile), { recursive: true });
    await fs.writeFile(outFile, output, 'utf8');
    count += 1;
  }

  console.log(`Built ${count} routes into _site/`);
}

build().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
