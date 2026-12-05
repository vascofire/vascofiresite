// Aviso por email de cada mensagem do formulário de contacto.
//
// O envio não é feito neste serviço: o serviço guarda os formulários e entrega
// o aviso ao Worker `form-mailer` (pasta ../form-mailer), que envia o email
// com o binding `send_email` do Email Service da Cloudflare. A Vercel não tem
// esse binding e o site é estático, por isso o envio vive num Worker à parte.
//
// O Worker é chamado com FORM_MAILER_URL e FORM_MAILER_SECRET. Sem os dois não
// se envia nada: a mensagem continua na caixa de entrada do painel. O envio é
// feito fora do caminho da resposta (lib/background.mjs) e uma falha é
// registada, nunca propagada: a mensagem já está guardada, tal como nos avisos
// do Telegram.

import { FORM_MAILER_SECRET, FORM_MAILER_URL } from './config.mjs';

const TIMEOUT_MS = 8000;

export const emailEnabled = Boolean(FORM_MAILER_URL && FORM_MAILER_SECRET);

// O que o Worker precisa para compor o aviso. Só viajam os campos do
// formulário: o hash do IP fica no servidor.
export function mailerPayload(message) {
  return {
    name: message.name || '',
    email: message.email || '',
    subject: message.subject || '',
    message: message.message || '',
    pageUrl: message.pageUrl || '',
    pageTitle: message.pageTitle || '',
  };
}

// Entrega o aviso ao Worker. Devolve true quando ele aceita o pedido e false
// quando não há configuração, a rede falha ou o Worker recusa. Nunca lança:
// quem chama está fora do caminho da resposta e a mensagem já está guardada.
export async function sendFormEmail(message) {
  if (!emailEnabled) return false;
  let res;
  try {
    res = await fetch(`${FORM_MAILER_URL}/send`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${FORM_MAILER_SECRET}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify(mailerPayload(message)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    console.error(`[email] não foi possível avisar o Worker: ${err.message}`);
    return false;
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    console.error(`[email] o Worker respondeu ${res.status}: ${raw.slice(0, 300)}`);
    return false;
  }
  return true;
}
