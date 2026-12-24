// =========================================
// DREVIK — AVALIAÇÕES (Cloudflare Pages Function)
// GET  /api/avaliacao?peca=<id>     avaliações publicadas de uma peça
// POST /api/avaliacao { key }       o que dá para avaliar em um pedido entregue
// POST /api/avaliacao { key, id, rating, fit, body, photo }   guarda uma avaliação
// A chave vem no e-mail e em Meus pedidos: só quem comprou consegue avaliar.
// =========================================
import { TOO_MANY, canSell, clientAddress, hasDatabase, json, openDb, overLimit, randomToken, refuse, sameSecret, unseal } from '../_lib/base.js';
import { loadRules } from '../_lib/automacoes.js';
import { tidy } from '../_lib/catalogo.js';
import { firstName } from '../_lib/email.js';
import { CODE_PATTERN, findOrder, reviewKey } from '../_lib/pedidos.js';

const FITS = ['pequeno', 'certo', 'grande'];

// Pedido da chave, ou null se ela for falsa ou o pedido ainda não tiver chegado
export const orderOfKey = async (env, db, key) => {
    const code = String(key ?? '').split('.')[0];
    if (!CODE_PATTERN.test(code) || !await sameSecret(String(key), await reviewKey(env, code))) return null;
    const order = await findOrder(db, code);
    return order?.payment === 'pago' && order.stage === 'entregue' ? order : null;
};

export const onRequestGet = async ({ request, env, data }) => {
    const id = new URL(request.url).searchParams.get('peca') || '';
    if (!hasDatabase(env) || !/^[a-z0-9-]{3,60}$/.test(id)) return json({ reviews: [] });
    const db = await openDb(env);
    data.cache = 'public, max-age=60';
    const { results } = await db.prepare(`SELECT rating, fit, body, name, size, photo, reply, created_at FROM reviews
        WHERE product_id = ? AND status = 'publicada' ORDER BY (photo IS NOT NULL) DESC, created_at DESC LIMIT 40`).bind(id).all();
    return json({ reviews: results.map(({ created_at: at, ...review }) => ({ ...review, at })) });
};

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse('As avaliações estão fora do ar no momento.', 503);
    const db = await openDb(env);
    if (await overLimit(env, db, 'avaliacao', clientAddress(request), 40, 15)) return refuse(TOO_MANY, 429);
    const order = await orderOfKey(env, db, body.key);
    if (!order) return refuse('Este link de avaliação não vale. Abra o pedido em Meus pedidos.', 404);
    const { items, customer } = await unseal(env, order.code, order.data);
    const done = new Set((await db.prepare('SELECT product_id FROM reviews WHERE code = ?').bind(order.code).all()).results.map(row => row.product_id));

    if (body.id === undefined) {
        const seen = new Set();
        return json({
            name: firstName(customer.name),
            items: items.filter(({ id }) => !seen.has(id) && seen.add(id)).map(({ id, name, size }) => ({ id, name, size, done: done.has(id) }))
        });
    }
    const item = items.find(({ id }) => id === body.id);
    if (!item) return refuse('Esta peça não está neste pedido.');
    if (done.has(item.id)) return refuse('Você já avaliou esta peça.', 409);
    if (!Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) return refuse('Escolha de 1 a 5.');
    if (!FITS.includes(body.fit)) return refuse('Diga como vestiu.');
    const photo = /^[a-f0-9]{24}$/.test(body.photo || '')
        && await db.prepare('SELECT id FROM photos WHERE id = ? AND owner = ? LIMIT 1').bind(body.photo, order.code).first() ? body.photo : null;
    const { rules } = await loadRules(env, db);
    await db.prepare(`INSERT INTO reviews (id, code, product_id, size, rating, fit, body, name, photo, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (code, product_id) DO NOTHING`)
        .bind(randomToken().slice(0, 24), order.code, item.id, item.size, body.rating, body.fit, tidy(body.body, 600), firstName(customer.name) || 'Cliente DREVIK',
            photo, rules.publicar.on ? 'publicada' : 'nova', Date.now()).run();
    return json({ ok: true });
};
