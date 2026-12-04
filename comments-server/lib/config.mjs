// Configuração do serviço, lida das variáveis de ambiente.
//
// Usada pela função da Vercel (api/), pelo servidor local (server.mjs) e pelo
// armazenamento (lib/store.mjs). Nada aqui depende de um alojamento específico.

import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Raiz de comments-server/ (este ficheiro vive em lib/).
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PUBLIC_DIR = path.join(HERE, 'public');

export const PORT = Number(process.env.PORT || 8787);
export const HOST = (process.env.HOST || '0.0.0.0').trim();

// Identificador público do serviço; o site envia-o em data-app-id.
export const APP_ID = (process.env.APP_ID || '').trim();

// Segredo da API de administração (aprovar/apagar).
export const ADMIN_TOKEN = (process.env.ADMIN_TOKEN || '').trim();

// Sal para o hash dos IPs. Se não existir, usa o ADMIN_TOKEN.
export const IP_HASH_SECRET = (process.env.IP_HASH_SECRET || ADMIN_TOKEN || 'comments-server').trim();

export const MODERATION = !/^(off|0|false|no)$/i.test((process.env.MODERATION || 'on').trim());

// Atrás do proxy do alojamento (Vercel, Render, Nginx…) o IP real vem em
// X-Forwarded-For. Só desligue se o serviço estiver exposto diretamente.
export const TRUST_PROXY = !/^(off|0|false|no)$/i.test((process.env.TRUST_PROXY || 'on').trim());

const SITE_URL_NORMALIZED = (process.env.SITE_URL || 'https://vascofire.eu.org')
  .trim()
  .replace(/\/+$/, '');

export const ALLOWED_ORIGINS = (() => {
  const list = (process.env.ALLOWED_ORIGINS || '*')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  // Garante que a origem do próprio site (SITE_URL) está sempre autorizada,
  // mesmo que ALLOWED_ORIGINS tenha sido definido sem ela.
  if (!list.includes('*') && SITE_URL_NORMALIZED && !list.includes(SITE_URL_NORMALIZED)) {
    list.push(SITE_URL_NORMALIZED);
  }
  return list;
})();

// Avisos no Telegram (Bot API). Sem TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID não
// se envia nada e os comentários funcionam na mesma. Os botões de
// aprovar/reprovar só existem quando TELEGRAM_WEBHOOK_SECRET está definido.
export const TELEGRAM_BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
export const TELEGRAM_CHAT_IDS = (process.env.TELEGRAM_CHAT_ID || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
export const TELEGRAM_WEBHOOK_SECRET = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
// Segredo dos pedidos agendados da Vercel (cron), para esvaziar a fila de
// avisos. Também serve para chamar /api/notifications/flush em vez do
// ADMIN_TOKEN.
export const CRON_SECRET = (process.env.CRON_SECRET || '').trim();
// Quanto tempo (em minutos) um aviso que falha sempre fica na fila antes de ser
// descartado. 30 por omissão: um apagão curto do Telegram não pode apagar
// avisos. 0 descarta assim que as tentativas acabarem.
const retryWindowMin = Number(process.env.TELEGRAM_RETRY_WINDOW_MIN || 30);
export const TELEGRAM_RETRY_WINDOW_MS = Number.isFinite(retryWindowMin)
  ? Math.max(0, retryWindowMin) * 60 * 1000
  : 30 * 60 * 1000;
// Base da Bot API; só se altera para um servidor local da Bot API (testes).
export const TELEGRAM_API_BASE = (process.env.TELEGRAM_API_BASE || 'https://api.telegram.org')
  .trim()
  .replace(/\/+$/, '');

// Base do site, para os links dos avisos do Telegram (sem barra no fim).
export const SITE_URL = (process.env.SITE_URL || 'https://vascofire.eu.org')
  .trim()
  .replace(/\/+$/, '');

// Só usado quando não há Supabase configurado (desenvolvimento local).
export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(HERE, 'data'));

// Supabase (PostgreSQL através da API REST/PostgREST).
export const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
export const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.SUPABASE_KEY ||
  ''
).trim();

export const MAX_BODY = 16 * 1024;
export const MAX_CONTENT = 2000;
export const MAX_NICKNAME = 40;
export const MAX_PAGE_ID = 500;
export const RATE_LIMIT = Number(process.env.RATE_LIMIT || 6);
export const RATE_WINDOW_MS = 10 * 60 * 1000;
