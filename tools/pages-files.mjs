#!/usr/bin/env node
/**
 * Copia para _site os ficheiros que o Cloudflare Pages lê na raiz do site
 * publicado (por agora, `_headers`).
 *
 * O Jekyll não publica pastas nem ficheiros que comecem por "_", por isso estes
 * ficheiros vivem em `cloudflare/` e são copiados depois do build:
 *
 *   npm run build:cloudflare
 */
import { copyFile, mkdir, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = path.join(ROOT, 'cloudflare')
const TARGET = path.join(ROOT, '_site')

const files = await readdir(SOURCE)
await mkdir(TARGET, { recursive: true })
await Promise.all(files.map((file) => copyFile(path.join(SOURCE, file), path.join(TARGET, file))))

console.log(`Cloudflare Pages: ${files.join(', ')} copiados para _site/.`)
