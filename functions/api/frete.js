// =========================================
// DREVIK — OPÇÕES DE FRETE (Cloudflare Pages Function)
// POST /api/frete { cep, items }
// =========================================
import { TOO_MANY, canSell, clientAddress, digits, json, openDb, overLimit, refuse } from '../_lib/base.js';
import { loadCatalog } from '../_lib/catalogo.js';
import { quoteShipping } from '../_lib/envio.js';
import { readItems } from '../_lib/sacola.js';

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse('O cálculo de frete está fora do ar no momento.', 503);
    const cep = digits(body.cep);
    const db = await openDb(env);
    if (await overLimit(env, db, 'frete', clientAddress(request), 60, 10)) return refuse(TOO_MANY, 429);
    const catalog = await loadCatalog(env, db);
    const lines = readItems(body.items, catalog.products);
    if (!catalog.findShipping(cep)) return refuse('CEP não encontrado. Confira os números.');
    if (!lines) return refuse('Uma peça da sacola mudou ou esgotou.', 409);
    const options = await quoteShipping(env, db, cep, lines, catalog);
    // O custo da loja e o tamanho do pacote não interessam ao cliente
    return json({ options: options.map(({ id, name, price, days }) => ({ id, name, price, days })) });
};
