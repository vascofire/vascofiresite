// Router do serviço de comentários.
//
// O mesmo handler serve a função da Vercel (api/) e o servidor local
// (server.mjs): ambos recebem os objetos req/res do Node.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ADMIN_TOKEN,
  ALLOWED_ORIGINS,
  APP_ID,
  MAX_CONTENT,
  MAX_EMAIL,
  MAX_NICKNAME,
  MAX_PAGE_ID,
  MODERATION,
  PUBLIC_DIR,
  RATE_LIMIT,
  RATE_WINDOW_MS,
} from './config.mjs';
import {
  clientIp,
  corsHeaders,
  fail,
  hashIp,
  originAllowed,
  readJson,
  sendJson,
  text,
  textMultiline,
} from './http.mjs';
import {
  countRecentByIpHash,
  deleteComment,
  driver,
  getComment,
  insertComment,
  listAdmin,
  listApproved,
  setStatus,
  stats,
  updateCommentContent,
} from './store.mjs';
import { mailEnabled, notifyReply } from './mail.mjs';

const LANGS = new Set(['pt-br', 'pt-pt', 'en', 'es', 'fr']);

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function publicComment(c) {
  return {
    id: c.id,
    nickname: c.nickname,
    content: c.content,
    parentId: c.parentId || null,
    createdAt: c.createdAt,
    editedAt: c.editedAt || null,
  };
}

function adminComment(c) {
  return {
    ...publicComment(c),
    pageId: c.pageId,
    pageUrl: c.pageUrl,
    pageTitle: c.pageTitle,
    status: c.status,
  };
}

function requireAdmin(req) {
  if (!ADMIN_TOKEN) {
    throw fail(503, 'ADMIN_TOKEN não está definido neste servidor.');
  }
  const raw = req.headers.authorization || '';
  const token = raw.replace(/^Bearer\s+/i, '').trim();
  const a = Buffer.from(token);
  const b = Buffer.from(ADMIN_TOKEN);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw fail(401, 'Credenciais de administração inválidas.');
  }
}

// ---------------------------------------------------------------- validação

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validEmail(value) {
  const email = text(value, MAX_EMAIL).toLowerCase();
  return EMAIL_RE.test(email) ? email : '';
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function commentToken(req, body) {
  return String(req.headers['x-comment-token'] || (body && body.token) || '').trim();
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a || ''));
  const right = Buffer.from(String(b || ''));
  return left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
}

// Avisa por email quem escreveu o comentário respondido. Uma falha de email
// nunca impede a publicação.
async function notifyParentReply(reply) {
  if (!reply.parentId || !mailEnabled) return;
  try {
    const parent = await getComment(reply.parentId);
    await notifyReply({ parent, reply });
  } catch (err) {
    console.error(`[mail] falha ao avisar a resposta: ${err.message}`);
  }
}

// ---------------------------------------------------------------- estáticos

const staticCache = new Map();

async function serveStatic(res, relative) {
  const clean = path.normalize(relative).replace(/^[/\\]+/, '');
  const file = path.join(PUBLIC_DIR, clean);
  if (!clean || clean.startsWith('..') || !file.startsWith(PUBLIC_DIR + path.sep)) {
    throw fail(404, 'Ficheiro não encontrado.');
  }
  let body = staticCache.get(clean);
  if (!body) {
    try {
      body = await fs.readFile(file);
    } catch {
      throw fail(404, 'Ficheiro não encontrado.');
    }
    staticCache.set(clean, body);
  }
  res.writeHead(200, {
    'content-type': MIME[path.extname(clean).toLowerCase()] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'public, max-age=300',
    'x-content-type-options': 'nosniff',
  });
  res.end(res.headOnly ? undefined : body);
}

// ---------------------------------------------------------------- rotas

export async function handle(req, res) {
  const cors = corsHeaders(req);
  // HEAD é servido como GET, sem corpo.
  res.headOnly = req.method === 'HEAD';
  const method = res.headOnly ? 'GET' : req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, cors);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);
  const route = `/${parts.join('/')}`;

  // ---------------------------------------------------------- API pública
  if (route === '/api/comments') {
    if (method === 'GET') {
      const pageId = text(url.searchParams.get('pageId'), MAX_PAGE_ID);
      if (!pageId) throw fail(400, 'Falta o parâmetro pageId.');
      const { comments, total } = await listApproved(pageId);
      return sendJson(res, 200, {
        comments: comments.map(publicComment),
        total,
        // O widget só mostra a nota de moderação se o servidor retiver os
        // comentários; com MODERATION=off desaparece.
        moderation: MODERATION,
      }, cors);
    }

    if (method === 'POST') {
      if (!originAllowed(req)) throw fail(403, 'Origem não autorizada.');
      const body = await readJson(req);

      if (APP_ID && String(body.appId || '') !== APP_ID) {
        throw fail(403, 'app_id inválido.');
      }
      // Campo armadilha: só os bots o preenchem.
      if (text(body.website, 100)) {
        return sendJson(res, 201, { pending: MODERATION, ok: true }, cors);
      }

      const pageId = text(body.pageId, MAX_PAGE_ID);
      const nickname = text(body.nickname, MAX_NICKNAME);
      const email = validEmail(body.email);
      const content = textMultiline(body.content, MAX_CONTENT);
      const parentId = text(body.parentId, 80);

      if (!pageId) throw fail(400, 'Falta o identificador da página.');
      if (!nickname) throw fail(400, 'Indique um nome.');
      if (!email) throw fail(400, 'Indique um email válido (não é publicado).');
      if (!content) throw fail(400, 'Escreva um comentário.');

      let parent = null;
      if (parentId) {
        parent = await getComment(parentId);
        if (!parent || parent.pageId !== pageId) {
          throw fail(400, 'O comentário a que está a responder já não existe.');
        }
      }

      // O IP é o do visitante (X-Forwarded-For atrás do proxy), não o do proxy
      // do alojamento — senão todos os visitantes partilhavam o mesmo limite.
      const ipHash = hashIp(clientIp(req));
      const recent = await countRecentByIpHash(ipHash);
      if (recent >= RATE_LIMIT) {
        const minutes = Math.ceil(RATE_WINDOW_MS / 60000);
        throw fail(
          429,
          `Demasiados comentários seguidos. Tente novamente dentro de ${minutes} minutos.`,
          { 'retry-after': String(Math.ceil(RATE_WINDOW_MS / 1000)) }
        );
      }

      // Token secreto do autor: só o portador pode editar ou apagar. Guarda-se
      // apenas o SHA-256, para a base de dados não conter o segredo.
      const token = crypto.randomBytes(32).toString('base64url');
      const comment = {
        id: crypto.randomUUID(),
        pageId,
        pageUrl: text(body.pageUrl, 1000),
        pageTitle: text(body.pageTitle, 300),
        nickname,
        email,
        parentId: parent ? parent.id : null,
        content,
        createdAt: new Date().toISOString(),
        editedAt: null,
        status: MODERATION ? 'pending' : 'approved',
        ipHash,
        tokenHash: hashToken(token),
      };
      const saved = await insertComment(comment);

      if (saved.status === 'approved') await notifyParentReply(saved);

      if (MODERATION) {
        return sendJson(res, 202, { ok: true, pending: true, id: saved.id, token }, cors);
      }
      return sendJson(res, 201, { ok: true, pending: false, comment: publicComment(saved), token }, cors);
    }

    throw fail(405, 'Método não permitido.');
  }

  // ------------------------------------------------- comentário do próprio autor
  if (parts[0] === 'api' && parts[1] === 'comments' && parts[2] && parts.length === 3) {
    if (!originAllowed(req)) throw fail(403, 'Origem não autorizada.');
    if (method !== 'PATCH' && method !== 'DELETE') throw fail(405, 'Método não permitido.');

    const comment = await getComment(parts[2]);
    if (!comment) throw fail(404, 'Comentário não encontrado.');

    const body = method === 'PATCH' ? await readJson(req) : {};
    const supplied = commentToken(req, body);
    if (!comment.tokenHash || !safeEqual(comment.tokenHash, hashToken(supplied))) {
      throw fail(403, 'Só quem escreveu o comentário o pode alterar.');
    }

    if (method === 'DELETE') {
      await deleteComment(comment.id);
      return sendJson(res, 200, { ok: true }, cors);
    }

    const content = textMultiline(body.content, MAX_CONTENT);
    if (!content) throw fail(400, 'Escreva um comentário.');
    const updated = await updateCommentContent(comment.id, content);
    // Pode ter sido apagado entretanto (outro separador, moderação).
    if (!updated) throw fail(404, 'Comentário não encontrado.');
    return sendJson(res, 200, { ok: true, comment: publicComment(updated) }, cors);
  }

  // ---------------------------------------------------------- administração
  if (parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'comments') {
    requireAdmin(req);

    if (method === 'GET' && parts.length === 3) {
      const status = (url.searchParams.get('status') || 'pending').toLowerCase();
      const list = await listAdmin(status);
      return sendJson(res, 200, { comments: list.map(adminComment), total: list.length }, cors);
    }

    if (method === 'PATCH' && parts[3]) {
      const body = await readJson(req);
      const status = String(body.status || '').toLowerCase();
      if (!['approved', 'pending'].includes(status)) {
        throw fail(400, 'status tem de ser "approved" ou "pending".');
      }
      const before = await getComment(parts[3]);
      const comment = await setStatus(parts[3], status);
      if (!comment) throw fail(404, 'Comentário não encontrado.');
      // Ao aprovar uma resposta, avisa-se o autor do comentário respondido —
      // mas só na primeira aprovação, para esconder/aprovar de novo não
      // reenviar o mesmo email.
      if (status === 'approved' && (!before || before.status !== 'approved')) {
        await notifyParentReply(comment);
      }
      return sendJson(res, 200, { ok: true, comment: adminComment(comment) }, cors);
    }

    if (method === 'DELETE' && parts[3]) {
      const removed = await deleteComment(parts[3]);
      if (!removed) throw fail(404, 'Comentário não encontrado.');
      return sendJson(res, 200, { ok: true }, cors);
    }

    throw fail(405, 'Método não permitido.');
  }

  // ---------------------------------------------------------- estado
  if (route === '/health') {
    if (method !== 'GET') throw fail(405, 'Método não permitido.');
    const counts = await stats();
    return sendJson(res, 200, {
      ok: true,
      comments: counts.comments,
      approving: MODERATION,
      moderation: MODERATION,
      mail: mailEnabled,
      appIdConfigured: Boolean(APP_ID),
      store: counts.driver,
      origins: ALLOWED_ORIGINS,
    }, cors);
  }

  if (method !== 'GET') throw fail(405, 'Método não permitido.');

  // ---------------------------------------------------------- ficheiros
  if (route === '/' || route === '/index.html') {
    return serveStatic(res, 'index.html');
  }

  if (parts[0] === 'js') {
    if (parts[1] === 'widget' && parts[2] === 'lang' && parts[3]) {
      const lang = parts[3].replace(/\.js$/i, '').toLowerCase();
      const file = `${LANGS.has(lang) ? lang : 'en'}.js`;
      return serveStatic(res, path.join('js', 'widget', 'lang', file));
    }
    return serveStatic(res, parts.join('/'));
  }

  throw fail(404, 'Rota não encontrada.');
}

// Listener usado pelo servidor local e pela função da Vercel.
export function createRequestListener() {
  return (req, res) => {
    const started = Date.now();
    const pathname = (req.url || '/').split('?')[0];
    res.on('finish', () => {
      console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
    });
    handle(req, res).catch((err) => {
      const status = err.status || 500;
      if (status >= 500) console.error(`[erro] ${req.method} ${pathname}:`, err);
      if (res.headersSent) {
        res.end();
        return;
      }
      sendJson(res, status, { error: err.message || 'Erro interno.' }, {
        ...corsHeaders(req),
        ...(err.headers || {}),
      });
    });
  };
}
