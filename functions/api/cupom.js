// =========================================
// DREVIK — CONFERIR CUPOM (Cloudflare Pages Function)
// POST /api/cupom { code, items }  o desconto é calculado de novo na cobrança
// =========================================
import { TOO_MANY, clientAddress, hasDatabase, json, openDb, overLimit, refuse } from '../_lib/base.js';
import { loadCatalog } from '../_lib/catalogo.js';
import { useCoupon } from '../_lib/cupons.js';
import { piecesTotal, readItems } from '../_lib/sacola.js';

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!hasDatabase(env)) return refuse('Os cupons estão fora do ar no momento.', 503);
    const db = await openDb(env);
    if (await overLimit(env, db, 'cupom', clientAddress(request), 40, 15)) return refuse(TOO_MANY, 429);
    const lines = readItems(body.items, (await loadCatalog(env, db)).products);
    if (!lines) return refuse('Uma peça da sacola mudou ou esgotou.', 409);
    const { reason, ...coupon } = await useCoupon(db, body.code, piecesTotal(lines));
    return reason ? refuse(reason, 404) : json({ ...coupon, value: coupon.value / 100 });
};
