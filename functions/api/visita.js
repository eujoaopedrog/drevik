// =========================================
// DREVIK — CONTAGEM DE VISITAS (Cloudflare Pages Function)
// POST /api/visita { event, item }
// Soma um número por dia. Não guarda endereço, aparelho nem quem é a pessoa.
// =========================================
import '../../products.js';
import { TOO_MANY, clientAddress, hasDatabase, json, openDb, overLimit, refuse } from '../_lib/base.js';

const EVENTS = ['visita', 'peca', 'sacola', 'pagamento'];
export const dayOf = (time) => new Date(time - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!hasDatabase(env)) return json({ ok: false });
    const item = body.item === undefined ? '' : String(body.item);
    if (!EVENTS.includes(body.event) || !/^[a-z0-9-]{0,60}$/.test(item)) return refuse('Contagem inválida.');
    const db = await openDb(env);
    if (await overLimit(env, db, 'visita', clientAddress(request), 100, 10)) return refuse(TOO_MANY, 429);
    if (item && !await db.prepare('SELECT 1 FROM products WHERE id = ?').bind(item).first()
        && !globalThis.DREVIK_CATALOG.products.some(({ id }) => id === item)) return refuse('Contagem inválida.');
    await db.prepare('INSERT INTO traffic (day, event, item, count) VALUES (?, ?, ?, 1) ON CONFLICT (day, event, item) DO UPDATE SET count = count + 1')
        .bind(dayOf(Date.now()), body.event, item).run();
    return json({ ok: true });
};
