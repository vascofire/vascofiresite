// Trabalho que não deve atrasar a resposta ao visitante (avisos de Telegram e
// email, por exemplo).
//
// Responder primeiro e avisar depois exige que o alojamento deixe a função
// viva depois de a resposta sair. Na Vercel isso faz-se com o `waitUntil` do
// contexto do pedido, que o runtime expõe em `globalThis`; sem ele (servidor
// local, Docker, VPS) o processo Node continua vivo enquanto o `fetch` decorre,
// por isso basta não esperar. Uma falha do aviso é registada, nunca propagada:
// o comentário já está guardado.

const REQUEST_CONTEXT = Symbol.for('@vercel/request-context');

function requestContext() {
  try {
    const holder = globalThis[REQUEST_CONTEXT];
    return holder && typeof holder.get === 'function' ? holder.get() : null;
  } catch {
    return null;
  }
}

export function background(task) {
  const promise = Promise.resolve()
    .then(task)
    .catch((err) => console.error(`[background] ${(err && err.message) || err}`));

  const context = requestContext();
  if (context && typeof context.waitUntil === 'function') {
    try {
      context.waitUntil(promise);
      return promise;
    } catch (err) {
      console.error(`[background] waitUntil: ${err.message}`);
    }
  }
  return promise;
}
