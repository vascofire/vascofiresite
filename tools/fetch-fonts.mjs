#!/usr/bin/env node
/**
 * Descarrega as famílias de _data/fonts.yml para dentro do projeto e gera
 * assets/fonts/local/<chave>.css com @font-face a apontar para os ficheiros
 * locais. Assim o site deixa de depender do Google Fonts em runtime.
 *
 * Uso:
 *   node tools/fetch-fonts.mjs              # todas as famílias do fonts.yml
 *   node tools/fetch-fonts.mjs inter lora   # só algumas
 *
 * Só é guardado o subset "latin", que cobre o português (ã, ç, é, õ…).
 * Correr outra vez quando se mudar _data/fonts.yml.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONTS_DIR = path.join(ROOT, 'assets', 'fonts', 'local');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SUBSETS = new Set(['latin']);

function familyCssUrl(family) {
  return `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
}

function parseRules(css) {
  const rules = [];
  const regex = /\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
  let match;
  while ((match = regex.exec(css)) !== null) {
    const subset = match[1];
    const body = match[2];
    const read = (prop) => {
      const found = body.match(new RegExp(`font-${prop}:\\s*([^;]+);`));
      return found ? found[1].trim() : '';
    };
    const src = body.match(/url\((https:[^)]+\.woff2)\)/);
    if (!src) continue;
    rules.push({
      subset,
      style: read('style') || 'normal',
      weight: read('weight') || '400',
      display: read('display') || 'swap',
      family: read('family').replace(/^["']|["']$/g, ''),
      unicodeRange: (body.match(/unicode-range:\s*([^;]+);/) || [, ''])[1].trim(),
      url: src[1],
    });
  }
  return rules;
}

/* O fetch do Node falha nesta rede (TLS cortado), por isso usamos o curl. */
async function download(url) {
  const body = await new Promise((resolve, reject) => {
    execFile(
      'curl',
      ['-sS', '-L', '--max-time', '90', '-A', UA, url],
      { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 },
      (err, stdout) => (err ? reject(new Error(`curl: ${err.message} (${url})`)) : resolve(stdout))
    );
  });
  if (!body || body.length === 0) throw new Error(`Resposta vazia em ${url}`);
  return body;
}

function fileBaseName(rule) {
  const weight = rule.weight.replace(/\s+/g, '-').replace(/\.\./g, '-');
  const style = rule.style === 'italic' ? '-italic' : '';
  const subset = rule.subset === 'latin-ext' ? '-latin-ext' : '';
  return `${weight}${style}${subset}`;
}

async function fetchFamily(key, family) {
  const css = (await download(familyCssUrl(family))).toString('utf8');
  const rules = parseRules(css).filter((rule) => SUBSETS.has(rule.subset));
  if (rules.length === 0) {
    throw new Error(`Sem subsets latin para "${key}" (${family})`);
  }

  const outDir = path.join(FONTS_DIR, key);
  await fs.mkdir(outDir, { recursive: true });

  for (const rule of rules) {
    const name = `${key}-${fileBaseName(rule)}.woff2`;
    const filePath = path.join(outDir, name);
    let exists = false;
    try {
      const stat = await fs.stat(filePath);
      exists = stat.size > 0;
    } catch {
      exists = false;
    }
    if (!exists) {
      await fs.writeFile(filePath, await download(rule.url));
    }
    rule.local = `${key}/${name}`;
  }

  // Remove ficheiros de execuções anteriores que já não são usados.
  const used = new Set(rules.map((rule) => `${key}-${fileBaseName(rule)}.woff2`));
  for (const name of await fs.readdir(outDir)) {
    if (name.endsWith('.woff2') && !used.has(name)) {
      await fs.rm(path.join(outDir, name), { force: true });
    }
  }

  const blocks = rules.map((rule) => {
    const lines = [
      '@font-face {',
      `  font-family: "${rule.family}";`,
      `  font-style: ${rule.style};`,
      `  font-weight: ${rule.weight};`,
      '  font-display: swap;',
      `  src: url("./${rule.local}") format("woff2");`,
    ];
    if (rule.unicodeRange) lines.push(`  unicode-range: ${rule.unicodeRange};`);
    lines.push('}');
    return lines.join('\n');
  });

  const header = `/* Gerado por tools/fetch-fonts.mjs a partir de _data/fonts.yml. */\n`;
  await fs.writeFile(
    path.join(FONTS_DIR, `${key}.css`),
    header + blocks.join('\n') + '\n',
    'utf8'
  );

  const preload = rules
    .filter((rule) => rule.subset === 'latin' && rule.style === 'normal' && /^400$/.test(rule.weight))
    .map((rule) => `assets/fonts/local/${rule.local}`)[0];

  return {
    key,
    family: rules[0].family,
    css: `assets/fonts/local/${key}.css`,
    preload: preload || '',
  };
}

async function main() {
  const data = yaml.load(await fs.readFile(path.join(ROOT, '_data', 'fonts.yml'), 'utf8'));
  const catalog = data?.fonts || {};
  const requested = process.argv.slice(2);
  const keys = requested.length > 0 ? requested : Object.keys(catalog);

  const families = [];
  for (const key of keys) {
    const entry = catalog[key];
    if (!entry) {
      console.warn(`- ${key}: não existe em _data/fonts.yml, ignorado`);
      continue;
    }
    if (!entry.family) {
      console.log(`- ${key}: fonte do sistema, nada a descarregar`);
      continue;
    }
    const result = await fetchFamily(key, entry.family);
    console.log(`- ${key}: ${result.family}`);
    families.push(result);
  }

  const header =
    '# GERADO por tools/fetch-fonts.mjs — não editar à mão.\n' +
    '# Lista das famílias de _data/fonts.yml que estão guardadas no projeto.\n';
  await fs.writeFile(
    path.join(ROOT, '_data', 'fonts_local.yml'),
    header + yaml.dump({ families }, { lineWidth: 120 }),
    'utf8'
  );
  console.log(`\n${families.length} famílias locais em _data/fonts_local.yml`);
}

main().catch((err) => {
  console.error('Falhou:', err.message);
  process.exit(1);
});
