/**
 * Form mailer — o aviso por email de cada mensagem do formulário de contacto.
 *
 * O serviço dos comentários (`comments-server`, na Vercel) só recebe e guarda as
 * mensagens: depois de guardar uma, chama este Worker com `POST /send` e o
 * segredo partilhado, e é aqui que o email sai, com o binding `send_email` do
 * Email Service da Cloudflare. A Vercel não tem esse binding e o site é
 * estático, por isso o envio vive num Worker à parte.
 *
 * Variáveis (ver README.md nesta pasta):
 * - `FORM_SHARED_SECRET` (secret): segredo partilhado com o `FORM_MAILER_SECRET`
 *   do serviço. Sem ele o Worker recusa tudo (503) em vez de aceitar qualquer
 *   pedido.
 * - `FORM_EMAIL_FROM`: remetente; tem de ser um endereço do domínio onboarded
 *   no Email Service.
 * - `FORM_NOTIFY_EMAIL`: destino do aviso; no plano Free tem de ser um endereço
 *   de destino verificado na conta.
 *
 * O texto do visitante nunca é interpretado como HTML no email: os caracteres
 * especiais são substituídos.
 */

const TIMEOUT_MS = 8000;

// Os mesmos limites do serviço dos comentários; aqui são validados outra vez
// porque o endereço é público (o segredo é a única proteção).
const LIMITS = {
  name: 80,
  email: 160,
  subject: 120,
  message: 4000,
  pageUrl: 1000,
  pageTitle: 300,
};

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

// Comparação que não sai nos primeiros bytes diferentes: o tempo da resposta
// não diz quantos caracteres do segredo estão certos. Igual em Workers e em
// Node, por isso os testes correm sem tratar do `crypto.subtle`.
function safeEqual(a, b) {
  const left = new TextEncoder().encode(String(a || ''));
  const right = new TextEncoder().encode(String(b || ''));
  let diff = left.length ^ right.length;
  for (let i = 0; i < left.length && i < right.length; i += 1) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

// O texto do visitante nunca é interpretado como HTML no email.
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pageLine(message) {
  const title = message.pageTitle;
  const url = message.pageUrl;
  if (title && url) return `${title} — ${url}`;
  return title || url || '(página desconhecida)';
}

function subjectLine(message) {
  return `[Contacto] ${message.subject || 'sem assunto'} — ${message.name || 'sem nome'}`;
}

// O corpo do aviso, em texto simples (leitores sem HTML) e em HTML.
function buildEmail(message) {
  const page = pageLine(message);
  const note = message.email
    ? `Responda a este email para responder a ${message.name}: a resposta vai direto para o endereço do visitante.`
    : 'O visitante não deixou email: para responder, use o formulário de contacto ou o email de outra mensagem.';

  const text = [
    'Nova mensagem no formulário de contacto do site.',
    '',
    `Nome: ${message.name}`,
    `Email: ${message.email || '(não deixou)'}`,
    `Assunto: ${message.subject || '(sem assunto)'}`,
    `Página: ${page}`,
    '',
    message.message,
    '',
    '--',
    note,
  ].join('\n');

  const rows = [
    ['Nome', message.name],
    ['Email', message.email || '(não deixou)'],
    ['Assunto', message.subject || '(sem assunto)'],
    ['Página', page],
  ]
    .map(([label, value]) => `<tr><th align="left">${esc(label)}</th><td>${esc(value)}</td></tr>`)
    .join('');

  const html = [
    '<p>Nova mensagem no formulário de contacto do site.</p>',
    `<table cellpadding="4">${rows}</table>`,
    `<p>${message.message.split('\n').map(esc).join('<br>')}</p>`,
    '<hr>',
    `<p>${esc(note)}</p>`,
  ].join('\n');

  return { subject: subjectLine(message), text, html };
}

// Devolve a mensagem já limitada, ou null quando falta o nome, falta o texto ou
// um campo não é texto.
function readMessage(body) {
  if (!body || typeof body !== 'object') return null;
  const message = {};
  for (const [field, limit] of Object.entries(LIMITS)) {
    const value = body[field];
    if (value !== undefined && typeof value !== 'string') return null;
    message[field] = (value || '').trim().slice(0, limit);
  }
  // Um campo de uma linha não pode levar CR, LF ou TAB. No assunto do email,
  // uma quebra de linha criava um cabeçalho novo (Bcc, por exemplo).
  for (const field of ['name', 'email', 'subject', 'pageUrl', 'pageTitle']) {
    message[field] = message[field].replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  if (!message.name || !message.message) return null;
  if (message.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(message.email)) return null;
  return message;
}

async function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`o envio demorou mais de ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/' || url.pathname === '/health') {
      if (request.method !== 'GET') {
        return jsonResponse(405, { error: 'Método não permitido.' });
      }
      // Só se diz se o Worker está pronto; os endereços e o segredo não saem.
      return jsonResponse(200, {
        ok: true,
        ready: Boolean(env.FORM_SHARED_SECRET && env.EMAIL),
      });
    }

    if (url.pathname !== '/send') {
      return jsonResponse(404, { error: 'Rota não encontrada.' });
    }
    if (request.method !== 'POST') {
      return jsonResponse(405, { error: 'Método não permitido.' });
    }

    if (!env.FORM_SHARED_SECRET || !env.EMAIL) {
      return jsonResponse(503, { error: 'O aviso por email não está configurado.' });
    }
    const token = String(request.headers.get('authorization') || '')
      .replace(/^Bearer\s+/i, '')
      .trim();
    if (!safeEqual(env.FORM_SHARED_SECRET, token)) {
      return jsonResponse(401, { error: 'Segredo inválido.' });
    }
    if (!env.FORM_EMAIL_FROM || !env.FORM_NOTIFY_EMAIL) {
      return jsonResponse(503, { error: 'Falta o remetente ou o destino do aviso.' });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(400, { error: 'O corpo não é JSON.' });
    }
    const message = readMessage(body);
    if (!message) {
      return jsonResponse(400, { error: 'Mensagem inválida.' });
    }

    const content = buildEmail(message);
    const payload = {
      from: env.FORM_EMAIL_FROM,
      to: env.FORM_NOTIFY_EMAIL,
      subject: content.subject,
      text: content.text,
      html: content.html,
    };
    // Sem o email do visitante não há Reply-To; com ele, responder ao aviso
    // responde-lhe.
    if (message.email) payload.replyTo = message.email;

    try {
      await withTimeout(env.EMAIL.send(payload), TIMEOUT_MS);
    } catch (err) {
      const code = err && err.code;
      console.error(`[email] o envio falhou: ${code || ''} ${(err && err.message) || err}`);
      // Destino não verificado (plano Free) ou fora da lista do binding: é um
      // problema de configuração, não do pedido.
      if (code === 'E_RECIPIENT_NOT_ALLOWED' || code === 'E_RECIPIENT_PLAN_RESTRICTED') {
        return jsonResponse(403, { error: 'O destino do aviso não está verificado na conta.' });
      }
      return jsonResponse(502, { error: 'O email não foi aceite.' });
    }

    return jsonResponse(200, { ok: true });
  },
};
