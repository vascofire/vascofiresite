import fs from 'node:fs/promises';
import path from 'node:path';
import * as yaml from 'js-yaml';
import sharp from 'sharp';

/** Larguras geradas para cada imagem de uploads/ (a original fica incluída). */
const WIDTHS = [480, 960, 1440];
const SOURCE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const VARIANTS_DIR = '_variants';

/**
 * Gera versões mais pequenas das imagens de uploads/ e escreve
 * _data/images.yml com as dimensões de cada uma, para o include media.html
 * poder construir srcset/sizes. As versões antigas são reaproveitadas; só as
 * imagens novas (ou alteradas) voltam a ser convertidas.
 */
export async function syncImages(rootDir, { widths = WIDTHS } = {}) {
  const uploadsDir = path.join(rootDir, 'uploads');
  const variantsDir = path.join(uploadsDir, VARIANTS_DIR);
  const dataFile = path.join(rootDir, '_data', 'images.yml');

  let entries = [];
  try {
    entries = await fs.readdir(uploadsDir, { withFileTypes: true });
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }

  if (entries.length > 0) {
    await fs.mkdir(variantsDir, { recursive: true });
  }

  const index = {};

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SOURCE_EXTENSIONS.has(ext)) continue;

    const originPath = path.join(uploadsDir, entry.name);
    const originStat = await fs.stat(originPath);

    let meta;
    try {
      meta = await sharp(originPath).metadata();
    } catch {
      continue;
    }
    if (!meta.width || !meta.height) continue;

    const isPng = ext === '.png';
    const base = path.basename(entry.name, path.extname(entry.name));
    const variants = [];

    for (const width of widths) {
      if (width >= meta.width) continue;
      const name = `${base}-${width}${isPng ? '.png' : '.jpg'}`;
      const variantPath = path.join(variantsDir, name);

      let stale = true;
      try {
        const stat = await fs.stat(variantPath);
        stale = stat.mtimeMs < originStat.mtimeMs;
      } catch {
        stale = true;
      }

      if (stale) {
        const resized = sharp(originPath).resize({ width, withoutEnlargement: true });
        const buffer = isPng
          ? await resized.png({ compressionLevel: 9 }).toBuffer()
          : await resized.jpeg({ quality: 78, progressive: true, mozjpeg: true }).toBuffer();
        await fs.writeFile(variantPath, buffer);
      }

      variants.push({
        src: `/uploads/${VARIANTS_DIR}/${name}`,
        width,
        height: Math.round((meta.height * width) / meta.width),
      });
    }

    index[`/uploads/${entry.name}`] = {
      src: `/uploads/${entry.name}`,
      width: meta.width,
      height: meta.height,
      variants,
    };
  }

  const header =
    '# GERADO por lib/images.mjs — não editar à mão.\n' +
    '# Dimensões e versões redimensionadas das imagens de uploads/.\n';
  await fs.mkdir(path.dirname(dataFile), { recursive: true });
  await fs.writeFile(dataFile, header + yaml.dump(index, { lineWidth: 200 }), 'utf8');

  return index;
}
