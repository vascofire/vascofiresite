// Função serverless da Vercel.
//
// Captura /api/* e serve o mesmo router do servidor local. Os ficheiros
// estáticos (widget e etiquetas) são servidos pela Vercel a partir de public/.

import { createRequestListener } from '../lib/router.mjs';

export default createRequestListener();
