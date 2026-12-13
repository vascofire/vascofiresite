// Router do serviço de comentários.
//
// O mesmo handler serve a função da Vercel (api/) e o servidor local
// (server.mjs): ambos recebem os objetos req/res do Node.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ADMIN_TOKEN,
  APP_ID,
  CRON_SECRET,
  FORM_RATE_LIMIT,
  IP_HASH_SECRET,
  MAX_CONTENT,
  MAX_FORM_EMAIL,
  MAX_FORM_ID,
  MAX_FORM_MESSAGE,
  MAX_FORM_NAME,
  MAX_FORM_SUBJECT,
  MAX_NICKNAME,
  MAX_PAGE_ID,
  MODERATION,
  NEWSLETTER_RATE_LIMIT,
  NEWSLETTER_TOKEN_SECRET,
  PUBLIC_DIR,
  SITE_URL,
  RATE_LIMIT,
  RATE_WINDOW_MS,
  TELEGRAM_CHAT_IDS,
  TELEGRAM_WEBHOOK_SECRET,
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
  countRecentFormsByIpHash,
  countRecentSubscribersByIpHash,
  countSubscribers,
  deleteComment,
  deleteFormMessage,
  driver,
  getComment,
  getSubscriberByEmail,
  getSubscriberByTokenHash,
  insertComment,
  insertFormMessage,
  listSubscribers,
  lastTelegramError,
  listAdmin,
  listApproved,
  listFormMessages,
  setFormMessageStatus,
  setSubscriberEstado,
  setStatus,
  stats,
  updateCommentContent,
  upsertSubscriber,
} from './store.mjs';
import { answerCallback, getTelegramChat, getTelegramMe, settleMessage, telegramEnabled } from './telegram.mjs';
import { flushTelegramQueue, queueCommentNotice, queueFormNotice } from './outbox.mjs';
import { emailEnabled, sendFormEmail } from './email.mjs';
import { background } from './background.mjs';

const LANGS = new Set(['pt-br', 'pt-pt', 'en', 'es', 'fr']);

// Os ids das mensagens do formulário são UUID (crypto.randomUUID). Um id com
// outra forma não pode corresponder a nenhuma linha, por isso é recusado antes
// de chegar ao armazenamento.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

// A fila de avisos pode ser esvaziada por um cron: aceita o ADMIN_TOKEN ou o
// CRON_SECRET que a Vercel envia nos pedidos agendados.
function requireFlushToken(req) {
  if (!ADMIN_TOKEN && !CRON_SECRET) {
    throw fail(503, 'Nem ADMIN_TOKEN nem CRON_SECRET estão definidos neste servidor.');
  }
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (
    (ADMIN_TOKEN && safeEqual(ADMIN_TOKEN, token)) ||
    (CRON_SECRET && safeEqual(CRON_SECRET, token))
  ) {
    return;
  }
  throw fail(401, 'Credenciais inválidas.');
}

// O hash dos IPs usa IP_HASH_SECRET (ou o ADMIN_TOKEN). Sem nenhum dos dois os
// envios são recusados: guardar um hash com um sal previsível deixaria os IPs
// fáceis de inverter (o espaço dos IPs é pequeno).
function requireIpSecret() {
  if (!IP_HASH_SECRET) {
    throw fail(503, 'IP_HASH_SECRET (ou ADMIN_TOKEN) não está definido neste servidor.');
  }
}

// Forma pública de uma mensagem do formulário. O hash do IP fica só no
// servidor: serve para o limite e não interessa a quem lê a caixa de entrada.
function formMessageView(message) {
  return {
    id: message.id,
    formId: message.formId,
    name: message.name,
    email: message.email || '',
    subject: message.subject || '',
    message: message.message,
    pageUrl: message.pageUrl || '',
    pageTitle: message.pageTitle || '',
    status: message.status,
    createdAt: message.createdAt,
  };
}

// Guarda o aviso na fila antes de responder e tenta enviá-lo a seguir: se a
// função terminar entretanto, a linha fica gravada e sai no próximo flush.
// Uma falha a guardar registra-se e não falha o pedido — o comentário já está
// salvo e continua a ser possível moderar pela API.
async function queueNotice(comment, kind) {
  try {
    await queueCommentNotice(comment, kind);
  } catch (err) {
    console.error(`[telegram] não foi possível guardar o aviso: ${err.message}`);
    return;
  }
  background(() => flushTelegramQueue());
}

// Moderação pelo Telegram: os botões de cada aviso chamam este webhook com
// "approve:<id>" ou "reject:<id>". Reprovar apaga o comentário (e as respostas,
// como na API de administração).
async function handleTelegramUpdate(update) {
  const query = update && update.callback_query;
  if (!query || !query.id) return;

  const message = query.message || {};
  const chatId = message.chat ? String(message.chat.id) : '';
  if (TELEGRAM_CHAT_IDS.length && !TELEGRAM_CHAT_IDS.includes(chatId)) {
    await answerCallback(query.id, 'Este aviso não pertence a este chat.');
    return;
  }

  const match = /^(approve|reject):([0-9a-fA-F-]{10,64})$/.exec(String(query.data || ''));
  if (!match) {
    await answerCallback(query.id, 'Ação desconhecida.');
    return;
  }

  const who = query.from && query.from.username ? ` por @${query.from.username}` : '';

  const comment = await getComment(match[2]);
  if (!comment) {
    await answerCallback(query.id, 'Este comentário já não existe.');
    await settleMessage(message, '🗑 Este comentário já não existe.');
    return;
  }

  if (match[1] === 'approve') {
    if (comment.status === 'approved') {
      await answerCallback(query.id, 'Este comentário já estava aprovado.');
      await settleMessage(message, '✅ Já estava aprovado.');
      return;
    }
    const approved = await setStatus(comment.id, 'approved');
    if (!approved) {
      await answerCallback(query.id, 'Este comentário já não existe.');
      return;
    }
    await answerCallback(query.id, 'Comentário aprovado.');
    await settleMessage(message, `✅ Aprovado${who}.`);
    return;
  }

  await deleteComment(comment.id);
  await answerCallback(query.id, 'Comentário reprovado e eliminado.');
  await settleMessage(message, `🚫 Reprovado e eliminado${who}.`);
}

// ---------------------------------------------------------------- newsletter

// Ligação de cancelamento: um token aleatório por inscrição. Só o SHA-256 fica
// na base de dados (token_hash); o token em claro vai na ligação do email e
// não é guardado. NEWSLETTER_TOKEN_SECRET não é usado para assinar: o token
// aleatório já é secreto — o hash basta para o verificar. O segredo existe
// para o serviço recusar (503) criar ligações quando não está configurado.
function requireNewsletterSecret() {
  if (!NEWSLETTER_TOKEN_SECRET) {
    throw fail(503, 'NEWSLETTER_TOKEN_SECRET não está definido neste servidor.');
  }
}

// Normaliza um email de inscrição: minúsculas e sem espaços. A tabela tem
// `lower(email)` único, por isso "Ana@Exemplo.PT" e "ana@exemplo.pt" são a
// mesma pessoa.
function normalizeEmail(value) {
  const email = String(value ?? '').trim().toLowerCase().slice(0, 160);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : '';
}

// Vista pública de um inscrito: nunca sai o token_hash nem o hash do IP.
function subscriberView(s) {
  return {
    email: s.email,
    estado: s.estado,
    origem: s.origem || '',
    createdAt: s.createdAt,
    updatedAt: s.updatedAt || s.createdAt,
    cancelledAt: s.cancelledAt || null,
  };
}

// Token da ligação de cancelamento: HMAC do email com o segredo da newsletter.
// É determinístico — a exportação pode reconstruir a ligação de cada ativo sem
// guardar tokens em claro, e só o SHA-256 dele fica na base de dados.
function unsubscribeTokenFor(email) {
  return crypto
    .createHmac('sha256', NEWSLETTER_TOKEN_SECRET)
    .update(`unsubscribe:${email}`)
    .digest('base64url');
}

function unsubscribeUrlFor(req, email) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  const base = host ? `https://${host}` : '';
  return `${base}/api/newsletter/unsubscribe?token=${unsubscribeTokenFor(email)}`;
}

// CSV dos ativos para o envio manual em Cco: email e ligação de cancelamento.
function subscribersCsv(list, req) {
  const lines = ['email,unsubscribe_url'];
  for (const s of list) {
    const url = unsubscribeUrlFor(req, s.email);
    lines.push(`"${String(s.email).replace(/"/g, '""')}","${url.replace(/"/g, '""')}"`);
  }
  return lines.join('\r\n') + '\r\n';
}

// Página simples do cancelamento: texto fixo, sem dados do inscrito (a ligação
// é pública — quem a tem pode cancelar, mas não vê o email).
function unsubscribeHtml(cancelled) {
  const title = cancelled ? 'Inscrição cancelada' : 'Ligação inválida';
  const body = cancelled
    ? '<p>A sua inscrição foi cancelada. Não vai receber mais avisos por email.</p>'
    : '<p>Esta ligação não é válida. Se chegou aqui por engano, ignore-a.</p>';
  return `<!doctype html><html lang="pt"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>${title} — Vascofire</title></head><body>` +
    `<h1>${title}</h1>${body}` +
    `<p><a href="${SITE_URL}/assinar/">Voltar à página de assinatura</a></p>` +
    `</body></html>`;
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'content-length': Buffer.byteLength(html),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  res.end(res.headOnly ? undefined : html);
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
    // O painel não pode ficar em cache partilhada: um proxy ou um disco
    // partilhado guardaria a página (e o formulário de login) para o próximo.
    'cache-control': clean === 'admin.html' ? 'no-store' : 'public, max-age=300',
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
      const content = textMultiline(body.content, MAX_CONTENT);
      const parentId = text(body.parentId, 80);

      if (!pageId) throw fail(400, 'Falta o identificador da página.');
      if (!nickname) throw fail(400, 'Indique um nome.');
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
      requireIpSecret();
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
        parentId: parent ? parent.id : null,
        content,
        createdAt: new Date().toISOString(),
        editedAt: null,
        status: MODERATION ? 'pending' : 'approved',
        ipHash,
        tokenHash: hashToken(token),
      };
      const saved = await insertComment(comment);

      // O aviso fica fora do caminho da resposta: um Telegram lento não pode
      // atrasar o envio do comentário. É primeiro gravado na fila, para não se
      // perder.
      await queueNotice(saved, saved.parentId ? 'reply' : 'new');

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
    // Com moderação ligada, editar um comentário já aprovado volta a pô-lo
    // pendente: o texto novo não aparece no site sem ser revisto. O autor é
    // avisado no widget de que a edição aguarda aprovação (campo `pending`).
    const reReview = MODERATION && comment.status === 'approved';
    const updated = await updateCommentContent(comment.id, content, reReview ? 'pending' : undefined);
    // Pode ter sido apagado entretanto (outro separador, moderação).
    if (!updated) throw fail(404, 'Comentário não encontrado.');
    // A edição que volta a pendente também é avisada no Telegram, com os
    // mesmos botões de aprovar/reprovar.
    if (reReview) await queueNotice(updated, 'edit');
    return sendJson(res, 200, {
      ok: true,
      pending: updated.status !== 'approved',
      comment: publicComment(updated),
    }, cors);
  }

  // ------------------------------------------------------------- newsletter
  // Inscrição: guarda o email na tabela `inscritos` e devolve uma ligação de
  // cancelamento para o email de confirmação/aviso. O token em claro não fica
  // guardado; só o SHA-256.
  if (route === '/api/newsletter/subscribe') {
    if (method !== 'POST') throw fail(405, 'Método não permitido.');
    if (!originAllowed(req)) throw fail(403, 'Origem não autorizada.');
    requireIpSecret();
    requireNewsletterSecret();
    const body = await readJson(req);

    // Campo armadilha: só os bots o preenchem.
    if (text(body.website, 100)) {
      return sendJson(res, 201, { ok: true }, cors);
    }

    const email = normalizeEmail(body.email);
    if (!email) throw fail(400, 'Indique um email válido.');

    const ipHash = hashIp(clientIp(req));
    const recent = await countRecentSubscribersByIpHash(ipHash);
    if (recent >= NEWSLETTER_RATE_LIMIT) {
      throw fail(429, 'Já fez vários pedidos de inscrição seguidos. Tente daqui a pouco.', {
        'retry-after': String(Math.ceil(RATE_WINDOW_MS / 1000)),
      });
    }

    const now = new Date().toISOString();
    const existing = await getSubscriberByEmail(email);
    const token = unsubscribeTokenFor(email);
    const saved = await upsertSubscriber({
      id: existing ? existing.id : crypto.randomUUID(),
      email,
      estado: 'ativo',
      origem: text(body.pageUrl, 1000) || text(req.headers.origin, 200),
      tokenHash: hashToken(token),
      ipHash,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
      cancelledAt: null,
    });

    return sendJson(res, 201, {
      ok: true,
      message: 'Inscrição confirmada. Vai receber um email quando sair um artigo novo.',
      unsubscribeUrl: unsubscribeUrlFor(req, saved.email),
    }, cors);
  }

  // Cancelamento: a ligação vem no email. GET mostra a página; POST também
  // funciona (para um botão futuro). Sem origem exigida: é uma navegação normal.
  if (route === '/api/newsletter/unsubscribe') {
    if (method !== 'GET' && method !== 'POST') throw fail(405, 'Método não permitido.');
    requireNewsletterSecret();
    const token = text(url.searchParams.get('token'), 500);
    if (!token) return sendHtml(res, 400, unsubscribeHtml(false));
    const subscriber = await getSubscriberByTokenHash(hashToken(token));
    if (!subscriber) return sendHtml(res, 404, unsubscribeHtml(false));
    if (subscriber.estado !== 'cancelado') {
      await setSubscriberEstado(subscriber.id, 'cancelado', new Date().toISOString());
    }
    return sendHtml(res, 200, unsubscribeHtml(true));
  }

  // ------------------------------------------------- newsletter (admin)
  if (parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'newsletter') {
    requireAdmin(req);

    if (method === 'GET' && parts.length === 3) {
      const status = (url.searchParams.get('status') || 'active').toLowerCase();
      const estado = status === 'all' ? 'all' : status === 'cancelled' ? 'cancelado' : 'ativo';
      const format = (url.searchParams.get('format') || 'json').toLowerCase();
      const list = await listSubscribers(estado);
      if (format === 'csv') {
        const csv = subscribersCsv(list, req);
        res.writeHead(200, {
          ...cors,
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="inscritos-${estado}.csv"`,
          'content-length': Buffer.byteLength(csv),
          'cache-control': 'no-store',
        });
        res.end(res.headOnly ? undefined : csv);
        return;
      }
      const counts = {
        active: await countSubscribers('ativo'),
        cancelled: await countSubscribers('cancelado'),
      };
      return sendJson(res, 200, {
        subscribers: list.map(subscriberView),
        total: list.length,
        counts,
      }, cors);
    }

    throw fail(405, 'Método não permitido.');
  }

  // ---------------------------------------------------- formulário de contacto
  // POST /api/forms/<id>: guarda a mensagem; ela aparece na caixa de entrada do
  // painel (/admin/), através da API de administração. O visitante só recebe
  // ok:true — não se confirma quem enviou o quê.
  if (parts[0] === 'api' && parts[1] === 'forms' && parts[2] && parts.length === 3) {
    if (method !== 'POST') throw fail(405, 'Método não permitido.');
    if (!originAllowed(req)) throw fail(403, 'Origem não autorizada.');
    requireIpSecret();
    const body = await readJson(req);

    // Campo armadilha: só os bots o preenchem. Responde como se tivesse sido
    // guardado, para o bot não tentar outra vez.
    if (text(body.website, 100)) return sendJson(res, 201, { ok: true }, cors);

    const formId = text(parts[2], MAX_FORM_ID);
    const name = text(body.name, MAX_FORM_NAME);
    const email = text(body.email, MAX_FORM_EMAIL);
    const subject = text(body.subject, MAX_FORM_SUBJECT);
    const content = textMultiline(body.message, MAX_FORM_MESSAGE);

    if (!name) throw fail(400, 'Indique um nome.');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw fail(400, 'O email parece inválido.');
    }
    if (!content) throw fail(400, 'Escreva uma mensagem.');

    const ipHash = hashIp(clientIp(req));
    const recent = await countRecentFormsByIpHash(ipHash);
    if (recent >= FORM_RATE_LIMIT) {
      throw fail(429, 'Já enviou várias mensagens seguidas. Tente daqui a pouco.', {
        'retry-after': String(Math.ceil(RATE_WINDOW_MS / 1000)),
      });
    }

    const saved = await insertFormMessage({
      id: crypto.randomUUID(),
      formId,
      name,
      email,
      subject,
      message: content,
      pageUrl: text(body.pageUrl, 1000),
      pageTitle: text(body.pageTitle, 300),
      status: 'unread',
      ipHash,
      createdAt: new Date().toISOString(),
    });
    // O aviso por email não atrasa a resposta e não a pode falhar: a
    // mensagem já está guardada e continua no painel mesmo que o email falhe.
    background(() => sendFormEmail(saved));
    // O aviso no Telegram também não atrasa a resposta: é primeiro gravado na
    // fila, para não se perder, e sai no flush seguinte.
    try {
      await queueFormNotice(saved);
    } catch (err) {
      console.error(`[telegram] não foi possível guardar o aviso: ${err.message}`);
    }
    background(() => flushTelegramQueue());
    return sendJson(res, 201, { ok: true, id: saved.id }, cors);
  }

  // ------------------------------------------ mensagens do formulário (admin)
  if (parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'forms') {
    requireAdmin(req);

    if (method === 'GET' && parts.length === 3) {
      const status = (url.searchParams.get('status') || 'unread').toLowerCase();
      const list = await listFormMessages(status);
      return sendJson(res, 200, { messages: list.map(formMessageView), total: list.length }, cors);
    }

    // Os ids das mensagens são UUID: um id com outra forma não corresponde a
    // nenhuma linha, por isso é recusado antes de chegar ao armazenamento.
    if ((method === 'PATCH' || method === 'DELETE') && parts[3] && !UUID_RE.test(parts[3])) {
      throw fail(400, 'ID da mensagem inválido.');
    }

    if (method === 'PATCH' && parts[3]) {
      const body = await readJson(req);
      const status = String(body.status || '').toLowerCase();
      if (!['unread', 'read'].includes(status)) {
        throw fail(400, 'status tem de ser "unread" ou "read".');
      }
      const updated = await setFormMessageStatus(parts[3], status);
      if (!updated) throw fail(404, 'Mensagem não encontrada.');
      return sendJson(res, 200, { ok: true, message: formMessageView(updated) }, cors);
    }

    if (method === 'DELETE' && parts[3]) {
      const removed = await deleteFormMessage(parts[3]);
      if (!removed) throw fail(404, 'Mensagem não encontrada.');
      return sendJson(res, 200, { ok: true }, cors);
    }

    throw fail(405, 'Método não permitido.');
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
      const comment = await setStatus(parts[3], status);
      if (!comment) throw fail(404, 'Comentário não encontrado.');
      return sendJson(res, 200, { ok: true, comment: adminComment(comment) }, cors);
    }

    if (method === 'DELETE' && parts[3]) {
      const removed = await deleteComment(parts[3]);
      if (!removed) throw fail(404, 'Comentário não encontrado.');
      return sendJson(res, 200, { ok: true }, cors);
    }

    throw fail(405, 'Método não permitido.');
  }

  // ---------------------------------------------------------- administração Telegram
  // Verifica a configuração do Telegram sem expor segredos: valida o token do
  // bot (getMe) e cada chat configurado (getChat). Serve para confirmar que o
  // TELEGRAM_CHAT_ID está certo antes de publicar um comentário.
  if (parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'telegram') {
    requireAdmin(req);
    if (method !== 'GET') throw fail(405, 'Método não permitido.');
    const bot = await getTelegramMe();
    const chats = [];
    for (const chatId of TELEGRAM_CHAT_IDS) {
      const info = await getTelegramChat(chatId);
      chats.push({ chatId, ...info });
    }
    let lastError = null;
    try {
      lastError = await lastTelegramError();
    } catch (err) {
      console.error(`[telegram] não foi possível ler o último erro: ${err.message}`);
    }
    return sendJson(res, 200, { ok: true, telegram: telegramEnabled, bot, chats, lastError }, cors);
  }

  // ---------------------------------------------------------- Telegram
  if (route === '/api/telegram/webhook') {
    if (method !== 'POST') throw fail(405, 'Método não permitido.');
    // Sem segredo, qualquer pessoa podia aprovar comentários: só funciona
    // quando TELEGRAM_WEBHOOK_SECRET está definido e o Telegram o envia no
    // cabeçalho que ele próprio acrescenta (setWebhook com secret_token).
    if (!telegramEnabled || !TELEGRAM_WEBHOOK_SECRET) {
      throw fail(503, 'O webhook do Telegram não está configurado.');
    }
    const secret = req.headers['x-telegram-bot-api-secret-token'];
    if (!safeEqual(TELEGRAM_WEBHOOK_SECRET, secret)) {
      throw fail(403, 'Segredo do webhook inválido.');
    }
    await handleTelegramUpdate(await readJson(req));
    // Aproveita o pedido para esvaziar avisos que tenham ficado na fila.
    background(() => flushTelegramQueue());
    // O Telegram repete o pedido enquanto não receber 200.
    return sendJson(res, 200, { ok: true }, cors);
  }

  // ---------------------------------------------------------- fila de avisos
  if (route === '/api/notifications/flush') {
    if (method !== 'GET' && method !== 'POST') throw fail(405, 'Método não permitido.');
    requireFlushToken(req);
    // Só este endpoint pede a contagem da fila: os flushes automáticos não
    // precisam de mais um pedido à base de dados.
    const result = await flushTelegramQueue({ limit: 50, count: true });
    return sendJson(res, 200, { ok: true, telegram: telegramEnabled, ...result }, cors);
  }

  // ---------------------------------------------------------- estado
  // `/health` é o URL público, mas na Vercel o rewrite de vercel.json entrega
  // o pedido à função já como `/api/health` (é o caminho do destino), e sem
  // esta segunda forma o estado dava 404 em produção. As duas respondem igual.
  if (route === '/health' || route === '/api/health') {
    if (method !== 'GET') throw fail(405, 'Método não permitido.');
    const counts = await stats();
    // Esta rota é pública: só devolve o estado genérico. A lista de origens e o
    // último erro do Telegram (com o chat e o motivo da falha) ficam na API de
    // administração (/api/admin/telegram), para não exporem aqui a configuração
    // do serviço a quem visite o URL.
    return sendJson(res, 200, {
      ok: true,
      comments: counts.comments,
      approving: MODERATION,
      moderation: MODERATION,
      telegram: telegramEnabled,
      email: emailEnabled,
      appIdConfigured: Boolean(APP_ID),
      store: counts.driver,
    }, cors);
  }

  if (method !== 'GET') throw fail(405, 'Método não permitido.');

  // ---------------------------------------------------------- ficheiros
  if (route === '/' || route === '/index.html') {
    return serveStatic(res, 'index.html');
  }

  if (route === '/admin' || route === '/admin.html') {
    return serveStatic(res, 'admin.html');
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
