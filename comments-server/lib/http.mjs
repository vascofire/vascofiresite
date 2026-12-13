// Utilitários HTTP partilhados pelo router.

import crypto from 'node:crypto';
import {
  ALLOWED_ORIGINS,
  IP_HASH_SECRET,
  MAX_BODY,
  TRUST_PROXY,
} from './config.mjs';

export function fail(status, message, headers) {
  const err = new Error(message);
  err.status = status;
  if (headers) err.headers = headers;
  return err;
}

export function corsHeaders(req) {
  const origin = (req.headers.origin || '').replace(/\/+$/, '');
  const headers = {
    vary: 'Origin',
    'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization, x-comment-token',
    'access-control-max-age': '86400',
  };
  if (ALLOWED_ORIGINS.includes('*')) {
    headers['access-control-allow-origin'] = origin || '*';
  } else if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['access-control-allow-origin'] = origin;
  }
  return headers;
}

// Falha fechado: só aceita um pedido cujo Origin esteja na lista. Sem Origin
// não há como confirmar a origem (um pedido de fora do browser pode omiti-lo),
// por isso é recusado — o widget do site envia-o sempre. Um `*` explícito em
// ALLOWED_ORIGINS continua a abrir a lista a qualquer origem.
export function originAllowed(req) {
  if (ALLOWED_ORIGINS.includes('*')) return true;
  const origin = (req.headers.origin || '').replace(/\/+$/, '');
  if (!origin) return false;
  return ALLOWED_ORIGINS.includes(origin);
}

// Lê o corpo como objeto. Aceita JSON (widget e fetch) e, quando o corpo não
// é JSON, o formato normal de um formulário HTML
// (application/x-www-form-urlencoded). Este segundo caso acontece quando o
// JavaScript não carregou e o browser envia o formulário diretamente —
// sem ele, uma simples caixa de email devolvia «JSON inválido».
export function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(fail(413, 'Corpo do pedido demasiado grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const value = JSON.parse(raw);
        resolve(value && typeof value === 'object' && !Array.isArray(value) ? value : {});
        return;
      } catch {
        // Não é JSON: tenta o formato de formulário mais abaixo.
      }
      try {
        const value = {};
        for (const [key, entry] of new URLSearchParams(raw).entries()) value[key] = entry;
        resolve(value);
      } catch {
        reject(fail(400, 'JSON inválido.'));
      }
    });
    req.on('error', reject);
  });
}

export function sendJson(res, status, payload, extra = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extra,
  });
  res.end(res.headOnly ? undefined : body);
}

export function text(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function textMultiline(value, max) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
}

// ------------------------------------------------------------------ IP real

// Uniformiza IPv4 mapeado em IPv6, IPv6 entre parênteses e espaços/quotes.
function normalizeIp(value) {
  let ip = String(value ?? '').trim().replace(/^"+|"+$/g, '');
  if (!ip) return '';
  ip = ip.replace(/^\[|\]$/g, '');
  ip = ip.replace(/^::ffff:/i, '');
  if (ip.includes(':')) ip = ip.toLowerCase();
  return ip;
}

// IP do visitante. Atrás de um proxy (Vercel/Render/Nginx) o socket mostra o
// proxy — igual para todos os visitantes — e o IP real chega em
// X-Forwarded-For. A Vercel reescreve esse cabeçalho com o IP público do
// cliente, pelo que a primeira entrada é a que interessa; noutros proxies a
// primeira entrada (mais à esquerda) é o cliente original e as seguintes são
// os saltos da infraestrutura.
export function clientIp(req) {
  if (TRUST_PROXY) {
    const raw = req.headers['x-forwarded-for'];
    const list = Array.isArray(raw) ? raw.join(',') : raw || '';
    for (const entry of list.split(',')) {
      const ip = normalizeIp(entry);
      if (ip) return ip;
    }
    const fallback = normalizeIp(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for']);
    if (fallback) return fallback;
  }
  return normalizeIp(req.socket && req.socket.remoteAddress) || 'desconhecido';
}

// Guarda-se só um HMAC do IP: serve para o limite por IP e não expõe endereços.
export function hashIp(ip) {
  return crypto.createHmac('sha256', IP_HASH_SECRET).update(ip).digest('hex').slice(0, 32);
}
