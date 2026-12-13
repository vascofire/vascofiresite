// Armazenamento dos comentários.
//
// Dois motores com a mesma interface:
//   supabase — PostgreSQL do Supabase, através da API REST (PostgREST).
//              É o motor de produção na Vercel, onde o disco é efémero.
//   file     — ficheiro JSON em DATA_DIR. Só para desenvolvimento local.
//
// Sem dependências: a API REST do Supabase é chamada com fetch.

import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DATA_DIR,
  RATE_WINDOW_MS,
  SUPABASE_KEY,
  SUPABASE_URL,
} from './config.mjs';

const DATA_FILE = path.join(DATA_DIR, 'comments.json');
const TABLE = 'comments';
const OUTBOX = 'telegram_outbox';
const FORM_TABLE = 'form_messages';
const SUBSCRIBER_TABLE = 'inscritos';
const SUPABASE_TIMEOUT_MS = 8000;

export const driver = SUPABASE_URL && SUPABASE_KEY ? 'supabase' : 'file';

// ------------------------------------------------------------------ Supabase

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_KEY,
    authorization: `Bearer ${SUPABASE_KEY}`,
    'content-type': 'application/json',
    ...extra,
  };
}

async function supabaseRequest(query, init = {}) {
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/rest/v1/${query}`, {
      ...init,
      headers: supabaseHeaders(init.headers),
      signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`Supabase inacessível (${err.message}).`);
  }
  const raw = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${raw.slice(0, 300)}`);
  }
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }
  return { data, headers: res.headers };
}

function totalFrom(headers) {
  const range = headers.get('content-range') || '';
  const total = Number(range.split('/')[1]);
  return Number.isFinite(total) ? total : 0;
}

function fromRow(row) {
  return {
    id: row.id,
    pageId: row.page_id,
    pageUrl: row.page_url || '',
    pageTitle: row.page_title || '',
    nickname: row.nickname,
    content: row.content,
    parentId: row.parent_id || null,
    createdAt: row.created_at,
    editedAt: row.edited_at || null,
    status: row.status,
    ipHash: row.ip_hash || '',
    tokenHash: row.token_hash || '',
  };
}

function toRow(comment) {
  return {
    id: comment.id,
    page_id: comment.pageId,
    page_url: comment.pageUrl || null,
    page_title: comment.pageTitle || null,
    nickname: comment.nickname,
    content: comment.content,
    parent_id: comment.parentId || null,
    ip_hash: comment.ipHash || null,
    token_hash: comment.tokenHash || null,
    status: comment.status,
    created_at: comment.createdAt,
    edited_at: comment.editedAt || null,
  };
}

const enc = encodeURIComponent;

// ------------------------------------------------------------------ ficheiro

let comments = [];
// Fila de avisos do Telegram: fica gravada só enquanto não é enviada.
let notifications = [];
// Mensagens do formulário de contacto (caixa de entrada da moderação).
let formMessages = [];
// Subscritores da newsletter própria (tabela `inscritos` no Supabase).
let subscribers = [];
let loaded = false;
let writeChain = Promise.resolve();

async function loadFileStore() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw || '{}');
    comments = Array.isArray(parsed.comments) ? parsed.comments : [];
    notifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
    formMessages = Array.isArray(parsed.formMessages) ? parsed.formMessages : [];
    subscribers = Array.isArray(parsed.subscribers) ? parsed.subscribers : [];
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(`[store] não foi possível ler ${DATA_FILE}: ${err.message}`);
    }
    comments = [];
  }
  console.log(`[store] ficheiro: ${comments.length} comentário(s) em ${DATA_FILE}`);
}

// Grava sem deixar o ficheiro meio escrito: escreve num temporário e renomeia.
function saveFileStore() {
  const snapshot = JSON.stringify({ comments, notifications, formMessages, subscribers }, null, 2);
  writeChain = writeChain
    .then(async () => {
      const tmp = `${DATA_FILE}.tmp`;
      await fs.writeFile(tmp, snapshot, 'utf8');
      await fs.rename(tmp, DATA_FILE);
    })
    .catch((err) => console.error(`[store] falha ao gravar: ${err.message}`));
  return writeChain;
}

function byNewest(a, b) {
  return a.createdAt < b.createdAt ? 1 : -1;
}

function byOldest(a, b) {
  return a.createdAt > b.createdAt ? 1 : -1;
}

// Um comentário apagado leva consigo as respostas (cascade na base de dados).
function withDescendants(id) {
  const ids = new Set([id]);
  let added = true;
  while (added) {
    added = false;
    for (const comment of comments) {
      if (comment.parentId && ids.has(comment.parentId) && !ids.has(comment.id)) {
        ids.add(comment.id);
        added = true;
      }
    }
  }
  return ids;
}

// ------------------------------------------------------------------ interface

let ready;

export async function initStore() {
  ready = ready || (async () => {
    if (driver === 'supabase') {
      console.log(`[store] Supabase: ${SUPABASE_URL}`);
      return;
    }
    console.log('[store] SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY em falta — a usar ficheiro JSON local.');
    if (process.env.VERCEL) {
      console.warn('[store] na Vercel o disco é efémero: configure o Supabase antes de receber tráfego.');
    }
    await loadFileStore();
  })();
  return ready;
}

export async function stats() {
  await initStore();
  if (driver === 'supabase') {
    const { headers } = await supabaseRequest(`${TABLE}?select=id&limit=1`, {
      headers: { prefer: 'count=exact' },
    });
    return { driver, comments: totalFrom(headers) };
  }
  return { driver, comments: comments.length };
}

// Devolve a conversa toda de uma página (ordem cronológica, para as respostas
// ficarem depois do comentário a que respondem).
export async function listApproved(pageId, limit = 500) {
  await initStore();
  if (driver === 'supabase') {
    const { data, headers } = await supabaseRequest(
      `${TABLE}?page_id=eq.${enc(pageId)}&status=eq.approved` +
        `&select=*&order=created_at.asc&limit=${limit}`,
      { headers: { prefer: 'count=exact' } }
    );
    return { comments: (data || []).map(fromRow), total: totalFrom(headers) };
  }
  const all = comments.filter((c) => c.status === 'approved' && c.pageId === pageId).sort(byOldest);
  return {
    comments: all.slice(0, limit),
    total: all.length,
  };
}

export async function getComment(id) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${TABLE}?id=eq.${enc(id)}&select=*&limit=1`);
    return data && data[0] ? fromRow(data[0]) : null;
  }
  return comments.find((c) => c.id === id) || null;
}

export async function listAdmin(status, limit = 200) {
  await initStore();
  if (driver === 'supabase') {
    const filter = status === 'all' ? '' : `status=eq.${enc(status)}&`;
    const { data } = await supabaseRequest(
      `${TABLE}?${filter}select=*&order=created_at.desc&limit=${limit}`
    );
    return (data || []).map(fromRow);
  }
  return comments
    .filter((c) => status === 'all' || c.status === status)
    .sort(byNewest)
    .slice(0, limit);
}

export async function insertComment(comment) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${TABLE}?select=*`, {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify([toRow(comment)]),
    });
    return data && data[0] ? fromRow(data[0]) : comment;
  }
  comments.push(comment);
  await saveFileStore();
  return comment;
}

export async function setStatus(id, status) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${TABLE}?id=eq.${enc(id)}&select=*`, {
      method: 'PATCH',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ status }),
    });
    return data && data[0] ? fromRow(data[0]) : null;
  }
  const comment = comments.find((c) => c.id === id);
  if (!comment) return null;
  comment.status = status;
  await saveFileStore();
  return comment;
}

// Edita o texto de um comentário e marca-o como editado. Com `status`, muda
// também o estado (uma edição com moderação volta a pendente).
export async function updateCommentContent(id, content, status) {
  await initStore();
  const editedAt = new Date().toISOString();
  const patch = { content, edited_at: editedAt };
  if (status) patch.status = status;
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${TABLE}?id=eq.${enc(id)}&select=*`, {
      method: 'PATCH',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify(patch),
    });
    return data && data[0] ? fromRow(data[0]) : null;
  }
  const comment = comments.find((c) => c.id === id);
  if (!comment) return null;
  comment.content = content;
  comment.editedAt = editedAt;
  if (status) comment.status = status;
  await saveFileStore();
  return comment;
}

export async function deleteComment(id) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${TABLE}?id=eq.${enc(id)}&select=id`, {
      method: 'DELETE',
      headers: { prefer: 'return=representation' },
    });
    return Boolean(data && data.length);
  }
  const ids = withDescendants(id);
  const before = comments.length;
  comments = comments.filter((c) => !ids.has(c.id));
  if (comments.length === before) return false;
  await saveFileStore();
  return true;
}

// Conta os comentários recentes de um IP (em hash), para o limite de envios.
export async function countRecentByIpHash(ipHash) {
  await initStore();
  if (!ipHash) return 0;
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  if (driver === 'supabase') {
    const { headers } = await supabaseRequest(
      `${TABLE}?ip_hash=eq.${enc(ipHash)}&created_at=gte.${enc(since)}&select=id&limit=1`,
      { headers: { prefer: 'count=exact' } }
    );
    return totalFrom(headers);
  }
  return comments.filter((c) => c.ipHash === ipHash && c.createdAt >= since).length;
}

// ------------------------------------------------- fila de avisos do Telegram

// O aviso é gravado antes da resposta ao visitante. Se a função terminar antes
// de o enviar, a linha fica na base de dados e sai no flush seguinte.
export async function enqueueTelegramMessages(rows) {
  if (!rows.length) return 0;
  await initStore();
  if (driver === 'supabase') {
    const body = rows.map((row) => ({
      id: row.id,
      chat_id: row.chatId,
      message: row.text,
      keyboard: row.keyboard || null,
    }));
    await supabaseRequest(`${OUTBOX}?select=id`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return body.length;
  }
  const createdAt = new Date().toISOString();
  for (const row of rows) {
    notifications.push({
      id: row.id,
      chatId: row.chatId,
      text: row.text,
      keyboard: row.keyboard || null,
      createdAt,
    });
  }
  await saveFileStore();
  return rows.length;
}

// Quantas linhas estão por enviar (o flush devolve este número, não o tamanho
// do lote que leu).
export async function countTelegramMessages() {
  await initStore();
  if (driver === 'supabase') {
    const { headers } = await supabaseRequest(`${OUTBOX}?select=id&dropped_at=is.null&limit=1`, {
      headers: { prefer: 'count=exact' },
    });
    return totalFrom(headers);
  }
  return notifications.filter((row) => !row.droppedAt).length;
}

// Último erro registado na fila, para o /health mostrar porque é que os avisos
// não estão a sair. Só existe enquanto a linha que falhou estiver na fila: as
// descartadas levam o erro consigo. Não devolve o chat, porque o /health é
// público; para o ver, consulte telegram_outbox.
export async function lastTelegramError() {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(
      `${OUTBOX}?select=last_error,attempts,first_failed_at&last_error=not.is.null` +
        '&order=created_at.desc&limit=1'
    );
    const row = data && data[0];
    if (!row) return null;
    return {
      error: row.last_error,
      attempts: row.attempts || 0,
      since: row.first_failed_at || null,
    };
  }
  const failed = notifications.filter((row) => row.lastError);
  if (!failed.length) return null;
  const row = failed.reduce((a, b) => (a.createdAt >= b.createdAt ? a : b));
  return { error: row.lastError, attempts: row.attempts || 0, since: row.firstFailedAt || null };
}

// As linhas que já falharam vão para o fim: um chat mal configurado não fica à
// frente dos avisos novos, que assim saem logo no flush seguinte.
export async function pendingTelegramMessages(limit = 20) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(
      `${OUTBOX}?select=id,chat_id,message,keyboard,attempts,first_failed_at` +
        `&dropped_at=is.null&order=attempts.asc,created_at.asc&limit=${limit}`
    );
    return (data || []).map((row) => ({
      id: row.id,
      chatId: row.chat_id,
      text: row.message,
      keyboard: row.keyboard || null,
      attempts: row.attempts || 0,
      firstFailedAt: row.first_failed_at || null,
    }));
  }
  return notifications
    .filter((row) => !row.droppedAt)
    .map((row, index) => ({ row, index }))
    .sort((a, b) => (a.row.attempts || 0) - (b.row.attempts || 0) || a.index - b.index)
    .slice(0, limit)
    .map(({ row }) => ({ ...row, attempts: row.attempts || 0 }));
}

// Conta uma tentativa falhada, para a fila saber quando desistir do aviso.
// `firstFailedAt` marca o início da série de falhas: o descarte exige que ela
// dure, e não só que haja três tentativas.
export async function recordTelegramFailure(id, attempts, error, firstFailedAt) {
  await initStore();
  const lastError = String(error || '').slice(0, 300);
  const since = firstFailedAt || new Date().toISOString();
  if (driver === 'supabase') {
    await supabaseRequest(`${OUTBOX}?id=eq.${enc(id)}&select=id`, {
      method: 'PATCH',
      body: JSON.stringify({ attempts, last_error: lastError, first_failed_at: since }),
    });
    return;
  }
  const row = notifications.find((r) => r.id === id);
  if (!row) return;
  row.attempts = attempts;
  row.lastError = lastError;
  row.firstFailedAt = since;
  await saveFileStore();
}

// Marca um aviso como descartado (erro permanente ou série esgotada) em vez de
// o apagar, para o erro ficar consultável (na tabela e em /health). A linha
// deixa de contar como pendente e não é reenviada.
export async function dropTelegramMessage(id, attempts, error, firstFailedAt) {
  await initStore();
  const lastError = String(error || '').slice(0, 300);
  const since = firstFailedAt || new Date().toISOString();
  const droppedAt = new Date().toISOString();
  if (driver === 'supabase') {
    await supabaseRequest(`${OUTBOX}?id=eq.${enc(id)}&select=id`, {
      method: 'PATCH',
      body: JSON.stringify({
        attempts,
        last_error: lastError,
        first_failed_at: since,
        dropped_at: droppedAt,
      }),
    });
    return;
  }
  const row = notifications.find((r) => r.id === id);
  if (!row) return;
  row.attempts = attempts;
  row.lastError = lastError;
  row.firstFailedAt = since;
  row.droppedAt = droppedAt;
  await saveFileStore();
}

export async function removeTelegramMessage(id) {
  await initStore();
  if (driver === 'supabase') {
    await supabaseRequest(`${OUTBOX}?id=eq.${enc(id)}&select=id`, { method: 'DELETE' });
    return;
  }
  const before = notifications.length;
  notifications = notifications.filter((row) => row.id !== id);
  if (notifications.length !== before) await saveFileStore();
}

// ------------------------------------------------------- formulário de contacto

function fromFormRow(row) {
  return {
    id: row.id,
    formId: row.form_id,
    name: row.name,
    email: row.email || '',
    subject: row.subject || '',
    message: row.message,
    pageUrl: row.page_url || '',
    pageTitle: row.page_title || '',
    ipHash: row.ip_hash || '',
    status: row.status,
    createdAt: row.created_at,
  };
}

function toFormRow(message) {
  return {
    id: message.id,
    form_id: message.formId,
    name: message.name,
    email: message.email || null,
    subject: message.subject || null,
    message: message.message,
    page_url: message.pageUrl || null,
    page_title: message.pageTitle || null,
    ip_hash: message.ipHash || null,
    status: message.status,
    created_at: message.createdAt,
  };
}

export async function insertFormMessage(message) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${FORM_TABLE}?select=*`, {
      method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify([toFormRow(message)]),
    });
    return data && data[0] ? fromFormRow(data[0]) : message;
  }
  formMessages.push(message);
  await saveFileStore();
  return message;
}

export async function listFormMessages(status = 'all', limit = 200) {
  await initStore();
  if (driver === 'supabase') {
    const filter = status === 'all' ? '' : `status=eq.${enc(status)}&`;
    const { data } = await supabaseRequest(
      `${FORM_TABLE}?${filter}select=*&order=created_at.desc&limit=${limit}`
    );
    return (data || []).map(fromFormRow);
  }
  return formMessages
    .filter((m) => status === 'all' || m.status === status)
    .sort(byNewest)
    .slice(0, limit);
}

export async function setFormMessageStatus(id, status) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${FORM_TABLE}?id=eq.${enc(id)}&select=*`, {
      method: 'PATCH',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ status }),
    });
    return data && data[0] ? fromFormRow(data[0]) : null;
  }
  const message = formMessages.find((m) => m.id === id);
  if (!message) return null;
  message.status = status;
  await saveFileStore();
  return message;
}

export async function deleteFormMessage(id) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${FORM_TABLE}?id=eq.${enc(id)}&select=id`, {
      method: 'DELETE',
      headers: { prefer: 'return=representation' },
    });
    return Boolean(data && data.length);
  }
  const before = formMessages.length;
  formMessages = formMessages.filter((m) => m.id !== id);
  if (formMessages.length === before) return false;
  await saveFileStore();
  return true;
}

// Limite do formulário por IP: conta as mensagens recentes de um hash de IP.
export async function countRecentFormsByIpHash(ipHash) {
  await initStore();
  if (!ipHash) return 0;
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  if (driver === 'supabase') {
    const { headers } = await supabaseRequest(
      `${FORM_TABLE}?ip_hash=eq.${enc(ipHash)}&created_at=gte.${enc(since)}&select=id&limit=1`,
      { headers: { prefer: 'count=exact' } }
    );
    return totalFrom(headers);
  }
  return formMessages.filter((m) => m.ipHash === ipHash && m.createdAt >= since).length;
}

// ------------------------------------------------------------------ migração

// Copia o comments.json local para o Supabase (usar uma vez, ao migrar).
//   node --input-type=module -e "import('./lib/store.mjs').then(m => m.migrateFileToSupabase())"
export async function migrateFileToSupabase() {
  if (driver !== 'supabase') {
    throw new Error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para migrar.');
  }
  await loadFileStore();
  if (!comments.length) {
    console.log('[migração] nada para migrar.');
    return 0;
  }
  const rows = comments.map((c) => toRow({ ...c, ipHash: c.ipHash || '' }));
  const { data } = await supabaseRequest(`${TABLE}?select=id`, {
    method: 'POST',
    headers: { prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify(rows),
  });
  const count = Array.isArray(data) ? data.length : 0;
  console.log(`[migração] ${count} de ${rows.length} comentário(s) inseridos.`);
  return count;
}

// ---------------------------------------------------------- newsletter (inscritos)
//
// A tabela `inscritos` tem `email` único em minúsculas e `estado` em
// ('ativo','cancelado'). Inscrever quem já existe reativa a linha (estado
// 'ativo', nova data) em vez de criar duplicado; cancelar marca 'cancelado'
// com data — a linha fica, para a exportação e o histórico não misturarem
// cancelados com ativos. O token_hash é o SHA-256 do token da ligação de
// cancelamento; o token em claro nunca é guardado.

function fromSubscriberRow(row) {
  return {
    id: row.id,
    email: row.email,
    estado: row.estado,
    origem: row.origem || '',
    tokenHash: row.token_hash || '',
    ipHash: row.ip_hash || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at || row.created_at,
    cancelledAt: row.cancelled_at || null,
  };
}

function toSubscriberRow(s) {
  return {
    id: s.id,
    email: s.email,
    estado: s.estado,
    origem: s.origem || null,
    token_hash: s.tokenHash || null,
    ip_hash: s.ipHash || null,
    created_at: s.createdAt,
    updated_at: s.updatedAt || s.createdAt,
    cancelled_at: s.cancelledAt || null,
  };
}

export async function getSubscriberByEmail(email) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${SUBSCRIBER_TABLE}?email=eq.${enc(email)}&select=*&limit=1`);
    return data && data[0] ? fromSubscriberRow(data[0]) : null;
  }
  return subscribers.find((s) => s.email === email) || null;
}

export async function getSubscriberByTokenHash(tokenHash) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${SUBSCRIBER_TABLE}?token_hash=eq.${enc(tokenHash)}&select=*&limit=1`);
    return data && data[0] ? fromSubscriberRow(data[0]) : null;
  }
  return subscribers.find((s) => s.tokenHash && s.tokenHash === tokenHash) || null;
}

// Insere ou reativa: um email já cancelado que volta a inscrever-se fica ativo
// outra vez, com token novo (o antigo deixa de servir para cancelar).
export async function upsertSubscriber(subscriber) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${SUBSCRIBER_TABLE}?on_conflict=email&select=*`, {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify([toSubscriberRow(subscriber)]),
    });
    return data && data[0] ? fromSubscriberRow(data[0]) : subscriber;
  }
  const index = subscribers.findIndex((s) => s.email === subscriber.email);
  if (index >= 0) subscribers[index] = subscriber;
  else subscribers.push(subscriber);
  await saveFileStore();
  return subscriber;
}

export async function setSubscriberEstado(id, estado, cancelledAt) {
  await initStore();
  if (driver === 'supabase') {
    const { data } = await supabaseRequest(`${SUBSCRIBER_TABLE}?id=eq.${enc(id)}&select=*`, {
      method: 'PATCH',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ estado, cancelled_at: cancelledAt || null, updated_at: new Date().toISOString() }),
    });
    return data && data[0] ? fromSubscriberRow(data[0]) : null;
  }
  const sub = subscribers.find((s) => s.id === id);
  if (!sub) return null;
  sub.estado = estado;
  sub.cancelledAt = cancelledAt || null;
  sub.updatedAt = new Date().toISOString();
  await saveFileStore();
  return sub;
}

export async function listSubscribers(estado, limit = 10000) {
  await initStore();
  if (driver === 'supabase') {
    const filter = estado === 'all' ? '' : `estado=eq.${enc(estado)}&`;
    const { data } = await supabaseRequest(
      `${SUBSCRIBER_TABLE}?${filter}select=*&order=created_at.asc&limit=${limit}`
    );
    return (data || []).map(fromSubscriberRow);
  }
  return subscribers
    .filter((s) => estado === 'all' || s.estado === estado)
    .sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1))
    .slice(0, limit);
}

export async function countSubscribers(estado) {
  await initStore();
  if (driver === 'supabase') {
    const filter = estado === 'all' ? '' : `estado=eq.${enc(estado)}&`;
    const { headers } = await supabaseRequest(`${SUBSCRIBER_TABLE}?${filter}select=id&limit=1`, {
      headers: { prefer: 'count=exact' },
    });
    return totalFrom(headers);
  }
  return subscribers.filter((s) => estado === 'all' || s.estado === estado).length;
}

// Limite da newsletter por IP: conta as inscrições recentes de um hash de IP.
export async function countRecentSubscribersByIpHash(ipHash) {
  await initStore();
  if (!ipHash) return 0;
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  if (driver === 'supabase') {
    const { headers } = await supabaseRequest(
      `${SUBSCRIBER_TABLE}?ip_hash=eq.${enc(ipHash)}&created_at=gte.${enc(since)}&select=id&limit=1`,
      { headers: { prefer: 'count=exact' } }
    );
    return totalFrom(headers);
  }
  return subscribers.filter((s) => s.ipHash === ipHash && s.createdAt >= since).length;
}
