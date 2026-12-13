#!/usr/bin/env node
/**
 * Configuração guiada do site.
 *
 *   npm run setup
 *   node tools/setup.mjs --yes --title "O meu blog" --repo utilizador/repo
 *
 * Escreve apenas os valores indicados, preservando comentários e o resto
 * dos ficheiros de configuração.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import readline from 'node:readline/promises'
import { stdin, stdout } from 'node:process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const FILES = {
  config: path.join(ROOT, '_config.yml'),
  settings: path.join(ROOT, '_data', 'settings.yml'),
  authors: path.join(ROOT, '_data', 'authors.yml'),
  theme: path.join(ROOT, '_data', 'theme.yml'),
  comments: path.join(ROOT, '_data', 'comments.yml'),
  admin: path.join(ROOT, 'admin', 'config.yml'),
}

const TEMPLATES = [
  'aurora',
  'magazine',
  'portfolio',
  'studio',
  'journal',
  'split',
  'grid',
  'gallery',
  'minimal',
  'timeline',
  'atlas',
  'mosaico',
]
const PALETTES = [
  'tech-saas',
  'dark-creative',
  'education-culture',
  'health-wellness',
  'finance-corporate',
  'ecommerce-minimal',
  'gastronomy-cafe',
  'sustainability',
  'architecture-engineering',
  'gaming-esports',
  'legal-consulting',
  'real-estate',
  'fitness-sports',
  'kids-learning',
  'digital-brutalism',
  'ardosia',
  'personalizar',
]
/* ----------------------------------------------------------- utilidades */

function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg.startsWith('--')) {
      out._.push(arg)
      continue
    }
    const [rawKey, inlineValue] = arg.slice(2).split('=')
    const key = rawKey.replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    if (inlineValue !== undefined) {
      out[key] = inlineValue
    } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
      out[key] = argv[i + 1]
      i += 1
    } else {
      out[key] = true
    }
  }
  return out
}

function unquote(value) {
  const trimmed = (value || '').trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\')
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/g, "'")
  }
  return trimmed.replace(/\s+#.*$/, '')
}

function getKey(text, key) {
  const match = text.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'))
  return match ? unquote(match[1]) : ''
}

/** Valor de uma chave dentro de um bloco (indentada, como backend.base_url). */
function getNestedKey(text, key) {
  const match = text.match(new RegExp(`^[ \\t]+${key}:[ \\t]*(.*)$`, 'm'))
  return match ? unquote(match[1]) : ''
}

function yamlString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

function setKey(text, key, value, { quote = true } = {}) {
  const rendered = quote ? yamlString(value) : String(value)
  const pattern = new RegExp(`^(${key}:[ \\t]*).*$`, 'm')
  if (!pattern.test(text)) {
    return `${text.replace(/\s*$/, '')}\n${key}: ${rendered}\n`
  }
  return text.replace(pattern, `$1${rendered}`)
}

async function readText(file) {
  return existsSync(file) ? readFile(file, 'utf8') : ''
}

async function writeText(file, text) {
  await writeFile(file, text, 'utf8')
}

function normaliseUrl(value) {
  return value.trim().replace(/\/+$/, '')
}

/* ----------------------------------------------------------- perguntas */

async function main() {
  const args = parseArgs(process.argv.slice(2))

  if (args.help) {
    console.log(`
Uso: npm run setup [-- opções]

Opções (todas opcionais):
  --title "Nome do site"        Nome apresentado no topo
  --description "Texto"         Descrição para motores de busca
  --author "Nome"               Autor principal (só usado ao criar _data/authors.yml)
  --url https://site.pt         Endereço final do site
  --repo utilizador/repo        Repositório no GitHub
  --branch main                 Ramo do repositório
  --cms-proxy https://...       Endereço do Worker do login do CMS (cms-oauth/)
  --template ${TEMPLATES.join('|')}
  --palette ${PALETTES.join('|')}
  --comments-host https://...   Servidor Cusdis
  --comments-app-id uuid        App ID do Cusdis
  --yes                         Não fazer perguntas (usa valores por omissão)
  --help                        Mostrar esta ajuda

Sem argumentos, o programa pergunta cada valor.
`)
    return
  }

  const [configText, settingsText, authorsText, themeText, commentsText, adminText] =
    await Promise.all([
      readText(FILES.config),
      readText(FILES.settings),
      readText(FILES.authors),
      readText(FILES.theme),
      readText(FILES.comments),
      readText(FILES.admin),
    ])

  if (!configText || !adminText) {
    console.error('Não encontrei _config.yml ou admin/config.yml. Execute na raiz do projeto.')
    process.exitCode = 1
    return
  }

  const repoDefault =
    args.repo || getKey(configText, 'repository') || 'utilizador/repositorio'
  const repoName = String(repoDefault).split('/').pop()

  const defaults = {
    title: args.title || getKey(settingsText, 'title') || 'O meu site',
    description:
      args.description ||
      getKey(settingsText, 'description') ||
      getKey(configText, 'description') ||
      'Um site pessoal com um gestor de conteúdos no navegador.',
    author: args.author || getKey(settingsText, 'author') || 'O meu nome',
    url:
      normaliseUrl(args.url || getKey(configText, 'url') || '') ||
      `https://${repoName}.pages.dev`,
    repo: repoDefault,
    branch: args.branch || getNestedKey(adminText, 'branch') || 'main',
    cmsProxy: normaliseUrl(args.cmsProxy || getNestedKey(adminText, 'base_url') || ''),
    template: args.template || getKey(themeText, 'template') || 'aurora',
    palette: args.palette || getKey(themeText, 'palette') || 'tech-saas',
    commentsHost: normaliseUrl(args.commentsHost || getKey(commentsText, 'host') || ''),
    commentsAppId: args.commentsAppId || getKey(commentsText, 'app_id') || '',
  }

  const values = { ...defaults }
  const interactive = !args.yes && stdin.isTTY
  let rl

  if (interactive) {
    rl = readline.createInterface({ input: stdin, output: stdout })
    const ask = async (question, fallback) => {
      const answer = (await rl.question(`  ${question} (${fallback}): `)).trim()
      return answer || fallback
    }

    console.log('\nConfiguração do site — Enter aceita o valor entre parênteses.\n')
    values.title = await ask('Nome do site', defaults.title)
    values.description = await ask('Descrição', defaults.description)
    values.author = await ask('Autor', defaults.author)
    values.repo = await ask('Repositório GitHub (utilizador/repo)', defaults.repo)
    values.url = normaliseUrl(await ask('Endereço final do site', defaults.url))
    values.branch = await ask('Ramo do repositório', defaults.branch)
    values.cmsProxy = normaliseUrl(
      await ask('Worker do login do CMS (cms-oauth)', defaults.cmsProxy || ''),
    )
    values.template = await ask(`Template (${TEMPLATES.join('/')})`, defaults.template)
    values.palette = await ask(`Paleta (${PALETTES.join('/')})`, defaults.palette)
    values.commentsHost = normaliseUrl(
      await ask('Servidor de comentários (vazio para desativar)', defaults.commentsHost || ''),
    )
    values.commentsAppId = await ask('App ID dos comentários', defaults.commentsAppId || '')
    rl.close()
  }

  /* --------------------------------------------------------- validação */

  const errors = []
  if (!/^[\w.-]+\/[\w.-]+$/.test(values.repo)) {
    errors.push('O repositório deve ter o formato utilizador/repositorio.')
  }
  if (!/^https?:\/\//.test(values.url)) {
    errors.push('O endereço do site deve começar por https://')
  }
  if (!TEMPLATES.includes(values.template)) {
    errors.push(`Template inválido: ${values.template} (use ${TEMPLATES.join(', ')}).`)
  }
  if (!PALETTES.includes(values.palette)) {
    errors.push(`Paleta inválida: ${values.palette} (use ${PALETTES.join(', ')}).`)
  }
  if (values.cmsProxy && !/^https?:\/\//.test(values.cmsProxy)) {
    errors.push('O endereço do Worker do CMS deve começar por https://')
  }
  if (values.commentsHost && !/^https?:\/\//.test(values.commentsHost)) {
    errors.push('O servidor de comentários deve começar por https://')
  }

  if (errors.length > 0) {
    console.error('\nNão alterei nada:\n' + errors.map((e) => `  - ${e}`).join('\n'))
    process.exitCode = 1
    return
  }

  /* ---------------------------------------------------------- escrita */

  let config = configText
  config = setKey(config, 'title', values.title)
  config = setKey(config, 'description', values.description)
  config = setKey(config, 'author', values.author)
  config = setKey(config, 'url', values.url)
  config = setKey(config, 'repository', values.repo)

  let settings = settingsText
  settings = setKey(settings, 'title', values.title)
  settings = setKey(settings, 'description', values.description)
  settings = setKey(
    settings,
    'footer_text',
    `© ${new Date().getFullYear()} ${values.author}. Todos os direitos reservados.`,
  )

  let theme = themeText
  theme = setKey(theme, 'template', values.template)
  theme = setKey(theme, 'palette', values.palette)

  let comments = commentsText
  comments = setKey(comments, 'host', values.commentsHost)
  comments = setKey(comments, 'app_id', values.commentsAppId)
  comments = setKey(
    comments,
    'enabled',
    Boolean(values.commentsHost && values.commentsAppId),
    { quote: false },
  )

  let admin = adminText
  const backendLines = [
    'backend:',
    '  name: github',
    `  repo: ${values.repo}`,
    `  branch: ${values.branch}`,
    values.cmsProxy ? `  base_url: ${values.cmsProxy}` : null,
    '  auth_endpoint: auth',
  ].filter(Boolean)
  admin = admin.replace(/^backend:\n(?:[ \t]+.*\n)*/m, `${backendLines.join('\n')}\n`)
  admin = setKey(admin, 'site_url', values.url)
  admin = setKey(admin, 'display_url', values.url)
  admin = setKey(admin, 'logo_url', `${values.url}/uploads/logo.jpg`)

  // O autor vive em _data/authors.yml. Só se cria quando ainda não existe,
  // para não apagar fotos e biografias já preenchidas no gestor de conteúdos.
  let authors = authorsText
  if (!authors.trim()) {
    authors =
      '# Autores do site. Editável em Autores, no gestor de conteúdos.\n' +
      '# O autor marcado com primary: true é usado quando um artigo não escolhe autores.\n' +
      'authors:\n' +
      `  - name: ${JSON.stringify(values.author)}\n` +
      '    bio: ""\n' +
      '    image: ""\n' +
      '    primary: true\n'
  }

  await Promise.all([
    writeText(FILES.config, config),
    writeText(FILES.settings, settings),
    writeText(FILES.authors, authors),
    writeText(FILES.theme, theme),
    writeText(FILES.comments, comments),
    writeText(FILES.admin, admin),
  ])

  /* ---------------------------------------------------------- resumo */

  console.log('\nConfiguração aplicada:\n')
  console.log(`  Site:        ${values.title}`)
  console.log(`  Autor:       ${values.author}`)
  console.log(`  Endereço:    ${values.url}`)
  console.log(`  Repositório: ${values.repo} (${values.branch})`)
  console.log(`  Template:    ${values.template} · paleta ${values.palette}`)
  console.log(
    `  Comentários: ${
      values.commentsHost && values.commentsAppId
        ? `${values.commentsHost} (${values.commentsAppId})`
        : 'desativados — preencha _data/comments.yml quando o servidor estiver pronto'
    }`,
  )
  console.log(`  CMS:         GitHub · login em ${values.cmsProxy || 'sem Worker definido'}`)
  console.log('\nPróximos passos:')
  console.log('  1. npm run dev                → ver em http://127.0.0.1:3000')
  console.log('  2. git add -A && git commit -m "Configuração inicial"')
  console.log(`  3. git remote add origin https://github.com/${values.repo}.git && git push -u origin ${values.branch}`)
  console.log('  4. Cloudflare → Workers & Pages → Create → Pages → Connect to Git')
  console.log('     · Build: npm run build:cloudflare   · Output: _site')
  console.log(`  5. Endereço do site: ${values.url}`)
  if (!values.cmsProxy) {
    console.log('     · CMS: publique o Worker de cms-oauth/ e repita com')
    console.log('       npm run setup -- --cms-proxy https://<worker>.<subdominio>.workers.dev')
  }
  console.log('  6. Comentários: siga comments-server/README.md')
  console.log('')
}

main().catch((error) => {
  console.error('\nErro inesperado:', error.message)
  process.exitCode = 1
})
