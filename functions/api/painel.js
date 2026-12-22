// =========================================
// DREVIK — PAINEL DE PEDIDOS (Cloudflare Pages Function)
// GET  /api/painel                                  lista os pedidos
// POST /api/painel { code, stage, tracking, eta }   marca a etapa da entrega
// Só responde com a senha guardada em PAINEL_SENHA.
// =========================================
import { TOO_MANY, canSell, clientAddress, countHit, isBlocked, json, openDb, refuse, sameSecret, unseal } from '../_lib/base.js';
import { CODE_PATTERN, syncOpenOrders } from '../_lib/pedidos.js';

const STAGES = ['preparando', 'enviado', 'entregue'];
const MAX_WRONG = 8;

// Errar a senha oito vezes bloqueia o endereço por 30 minutos, mesmo com a senha certa depois
const guard = async (request, env, db) => {
    const ip = clientAddress(request);
    if (await isBlocked(env, db, 'painel', ip, MAX_WRONG)) return refuse(TOO_MANY, 429);
    let password = '';
    try {
        password = decodeURIComponent((request.headers.get('Authorization') || '').replace(/^Bearer /, ''));
    } catch { /* senha ilegível conta como errada */ }
    if (await sameSecret(password, env.PAINEL_SENHA)) return null;
    await countHit(env, db, 'painel', ip, 30);
    return refuse('Senha incorreta.', 401);
};

const NOT_READY = 'Falta configurar o banco ou uma das chaves na Cloudflare.';

export const onRequestGet = async ({ request, env }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const db = await openDb(env);
    const denied = await guard(request, env, db);
    if (denied) return denied;
    const list = () => db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200').all();
    let { results } = await list();
    if (await syncOpenOrders(env, db, results, 8)) ({ results } = await list());
    return json({
        orders: await Promise.all(results.map(async row => ({
            ...await unseal(env, row.code, row.data),
            code: row.code,
            payment: row.payment,
            paymentId: row.payment_id,
            stage: row.stage,
            tracking: row.tracking,
            eta: row.eta,
            createdAt: row.created_at,
            total: row.total / 100
        })))
    });
};

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const db = await openDb(env);
    const denied = await guard(request, env, db);
    if (denied) return denied;

    const code = String(body.code ?? '');
    const tracking = String(body.tracking ?? '').replace(/\s/g, '').toUpperCase();
    const eta = String(body.eta ?? '');
    if (!CODE_PATTERN.test(code) || !STAGES.includes(body.stage)) return refuse('Pedido inválido.');
    if (tracking && !/^[A-Z0-9-]{5,40}$/.test(tracking)) return refuse('Confira o código de rastreio.');
    if (eta && !/^\d{4}-\d{2}-\d{2}$/.test(eta)) return refuse('Confira a previsão de entrega.');

    const { meta } = await db.prepare("UPDATE orders SET stage = ?, tracking = ?, eta = ?, updated_at = ? WHERE code = ? AND payment = 'pago'")
        .bind(body.stage, tracking || null, eta || null, Date.now(), code).run();
    return meta.changes ? json({ ok: true }) : refuse('Só dá para mudar a etapa de um pedido pago.', 409);
};
