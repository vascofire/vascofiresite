// Servidor local (desenvolvimento ou VPS/Docker).
//
// Na Vercel o serviço corre como função serverless — ver api/[...route].mjs.
//
//   npm start
//   PORT=8787 APP_ID=dev ADMIN_TOKEN=dev MODERATION=off \
//     ALLOWED_ORIGINS=http://127.0.0.1:4000 node server.mjs

import http from 'node:http';
import {
  ADMIN_TOKEN,
  ALLOWED_ORIGINS,
  APP_ID,
  HOST,
  MODERATION,
  PORT,
  SUPABASE_URL,
} from './lib/config.mjs';
import { createRequestListener } from './lib/router.mjs';
import { driver, initStore } from './lib/store.mjs';
import { telegramEnabled } from './lib/telegram.mjs';

await initStore();

const server = http.createServer(createRequestListener());

server.listen(PORT, HOST, () => {
  console.log(`[comments] a escutar em http://${HOST}:${PORT}`);
  console.log(`[comments] armazenamento: ${driver === 'supabase' ? `Supabase (${SUPABASE_URL})` : 'ficheiro JSON local'}`);

  if (driver === 'file') {
    console.log('[comments] sem Supabase configurado: adequado só a desenvolvimento local.');
  }
  console.log(`[comments] moderação: ${MODERATION ? 'activa (novos comentários ficam pendentes)' : 'desligada'}`);
  console.log(`[comments] APP_ID: ${APP_ID ? 'definido' : 'VAZIO — qualquer app_id é aceite'}`);
  console.log(`[comments] ADMIN_TOKEN: ${ADMIN_TOKEN ? 'definido' : 'VAZIO — moderação indisponível'}`);
  console.log(`[comments] origens: ${ALLOWED_ORIGINS.join(', ') || '(nenhuma)'}`);
  console.log(`[comments] Telegram: ${telegramEnabled ? 'avisos ligados' : 'desligado (sem TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID)'}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`[comments] ${signal} recebido, a fechar.`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
