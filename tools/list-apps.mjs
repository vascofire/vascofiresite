// Escreve as listas que o gestor de conteúdos mostra no campo «Ficheiro no
// GitHub» e no campo «App embutido», a partir das pastas apps/, documentos/ e
// embutidos/. O workflow «Lista de ficheiros para o CMS» corre este script a
// cada push.
//
//   apps/<nome>.html       app de um ficheiro
//   apps/<nome>/index.html app com vários ficheiros (o cartão aponta à pasta)
//   documentos/<nome>.pdf  documento do repositório
//   embutidos/<nome>.html  app para embutir em artigos e páginas
//
// .exe, .apk e .zip nunca entram aqui: ficam nos Releases.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DOC_EXTENSIONS = new Set(['.pdf', '.epub', '.md', '.txt', '.doc', '.docx', '.odt']);

async function readDir(dir) {
  try {
    return await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

async function appsItems(dirName = 'apps', urlPrefix = '/apps') {
  const root = path.join(ROOT, dirName);
  const items = [];

  for (const entry of await readDir(root)) {
    if (entry.name.startsWith('.') || entry.name === 'index.html') continue;

    if (entry.isFile()) {
      if (entry.name.toLowerCase().endsWith('.html')) {
        items.push({ label: entry.name, value: `${urlPrefix}/${entry.name}` });
      }
      continue;
    }

    const files = (await readDir(path.join(root, entry.name))).filter(
      (f) => f.isFile() && f.name.toLowerCase().endsWith('.html')
    );
    const index = files.find((f) => f.name === 'index.html');

    if (index) {
      items.push({ label: `${entry.name}/`, value: `${urlPrefix}/${entry.name}/` });
    } else {
      for (const file of files) {
        items.push({ label: `${entry.name}/${file.name}`, value: `${urlPrefix}/${entry.name}/${file.name}` });
      }
    }
  }

  return items;
}

async function docsItems() {
  const items = [];

  for (const entry of await readDir(path.join(ROOT, 'documentos'))) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    if (!DOC_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
    items.push({ label: entry.name, value: `/documentos/${entry.name}` });
  }

  return items;
}

function yamlFor(items) {
  const lines = [
    '# Gerada por tools/list-apps.mjs a cada push. Não edite à mão.',
  ];

  if (items.length === 0) {
    lines.push('items: []');
  } else {
    lines.push('items:');
    for (const item of items) {
      lines.push(`  - label: ${JSON.stringify(item.label)}`);
      lines.push(`    value: ${JSON.stringify(item.value)}`);
    }
  }

  return lines.join('\n') + '\n';
}

async function writeList(file, items) {
  await fs.writeFile(path.join(ROOT, '_data', file), yamlFor(items), 'utf8');
  console.log(`${file}: ${items.length} ficheiro(s).`);
}

const byValue = (a, b) => a.value.localeCompare(b.value, 'pt');

await writeList('apps_ficheiros.yml', (await appsItems()).sort(byValue));
await writeList('documentos_ficheiros.yml', (await docsItems()).sort(byValue));
await writeList('embutidos_ficheiros.yml', (await appsItems('embutidos', '/embutidos')).sort(byValue));
