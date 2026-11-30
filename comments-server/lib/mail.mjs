// Notificações por email das respostas.
//
// Opcional: só envia quando RESEND_API_KEY e MAIL_FROM estão definidos. Sem
// eles os comentários funcionam na mesma — apenas não se avisa ninguém por
// email. O envio é feito com fetch (API do Resend), sem dependências.

import { MAIL_FROM, RESEND_API_KEY, SITE_URL } from './config.mjs';

export const mailEnabled = Boolean(RESEND_API_KEY && MAIL_FROM);

const ENDPOINT = 'https://api.resend.com/emails';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Link público do artigo, sempre com a âncora da secção de comentários.
function pageLink(pageUrl) {
  const base = SITE_URL.replace(/\/+$/, '');
  const raw = String(pageUrl || '');
  const pathname = raw.startsWith('http') ? raw.replace(/^https?:\/\/[^/]+/i, '') : raw;
  return `${base}${pathname.startsWith('/') ? pathname : `/${pathname}`}#comentarios`;
}

async function send({ to, subject, text, html }) {
  if (!mailEnabled) return false;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${RESEND_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ from: MAIL_FROM, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error(`[mail] Resend ${res.status}: ${detail.slice(0, 200)}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[mail] não foi possível enviar: ${err.message}`);
    return false;
  }
}

// Avisa o autor do comentário respondido. Nunca lança: uma falha de email não
// pode impedir a publicação do comentário.
export async function notifyReply({ parent, reply }) {
  if (!mailEnabled || !parent || !parent.email) return false;
  if (reply.email && reply.email === parent.email) return false;

  const link = pageLink(reply.pageUrl || parent.pageUrl);
  const pageTitle = reply.pageTitle || parent.pageTitle || 'o site';
  const subject = `Nova resposta ao seu comentário — ${pageTitle}`;
  const text = [
    `${reply.nickname} respondeu ao seu comentário:`,
    '',
    reply.content,
    '',
    `Ver no site: ${link}`,
    '',
    'Recebeu este email porque deixou o seu endereço ao comentar.',
  ].join('\n');
  const html = `<!doctype html><html lang="pt"><body style="font-family:system-ui,sans-serif;color:#14161c;line-height:1.6;max-width:36rem">
  <p><strong>${escapeHtml(reply.nickname)}</strong> respondeu ao seu comentário:</p>
  <blockquote style="margin:1rem 0;padding:.5rem 1rem;border-left:3px solid #2563eb;color:#14161c">${escapeHtml(reply.content).replace(/\n/g, '<br>')}</blockquote>
  <p><a href="${escapeHtml(link)}">Ver a conversa em ${escapeHtml(pageTitle)}</a></p>
  <p style="font-size:.8rem;color:#5c6472">Recebeu este email porque deixou o seu endereço ao comentar.</p>
</body></html>`;

  return send({ to: parent.email, subject, text, html });
}
