// =========================================
// DREVIK — PAINEL DE PEDIDOS (Cloudflare Pages Function)
// GET  /api/painel                                  lista os pedidos, do mais novo ao mais antigo
// GET  /api/painel?depois=<data>.<código>           continua a lista a partir de um pedido
// POST /api/painel { code, stage, tracking, eta }   marca a etapa da entrega
// POST /api/painel { remove: [códigos] }            exclui pedidos sem pagamento
// POST /api/painel { settings }                     salva remetente e embalagem
// POST /api/painel { label, service, invoice }      compra a etiqueta de um pedido
// POST /api/painel { print: [códigos] }             devolve o arquivo das etiquetas
// POST /api/painel { unlabel }                      cancela a etiqueta de um pedido
// Só responde com a senha guardada em PAINEL_SENHA.
// =========================================
import { TOO_MANY, canSell, clientAddress, countHit, digits, isBlocked, json, openDb, refuse, sameSecret, unseal } from '../_lib/base.js';
import { SERVICES, buyLabel, canShip, cancelLabel, hasMelhorEnvio, loadSettings, printLabels, saveSettings, syncShipments } from '../_lib/envio.js';
import { CODE_PATTERN, findOrder, removeUnpaid, syncOpenOrders } from '../_lib/pedidos.js';

const STAGES = ['preparando', 'enviado', 'entregue'];
const MAX_WRONG = 8;
const PAGE = 200;
// Cada exclusão faz até três consultas ao Mercado Pago, e a Cloudflare limita consultas por pedido
const MAX_REMOVE = 5;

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
    const cursor = (new URL(request.url).searchParams.get('depois') || '').match(/^(\d{1,15})\.(DRV-[A-Z0-9]{6})$/);
    const list = () => (cursor
        ? db.prepare('SELECT * FROM orders WHERE created_at < ?1 OR (created_at = ?1 AND code < ?2) ORDER BY created_at DESC, code DESC LIMIT ?3')
            .bind(Number(cursor[1]), cursor[2], PAGE)
        : db.prepare('SELECT * FROM orders ORDER BY created_at DESC, code DESC LIMIT ?').bind(PAGE)).all();
    let { results } = await list();
    if (!cursor && await syncOpenOrders(env, db, results, 8)) ({ results } = await list());
    if (!cursor && await syncShipments(env, db, results, true)) ({ results } = await list());
    const last = results.at(-1);
    const labels = new Map((await db.prepare("SELECT code, status, cost FROM shipments WHERE status <> 'nova'").all()).results.map(row => [row.code, row]));
    const settings = cursor ? null : await loadSettings(env, db);
    return json({
        shipping: settings && { active: hasMelhorEnvio(env), ready: canShip(settings), settings, services: SERVICES },
        next: results.length === PAGE ? `${last.created_at}.${last.code}` : null,
        orders: await Promise.all(results.map(async row => ({
            ...await unseal(env, row.code, row.data),
            code: row.code,
            payment: row.payment,
            paymentId: row.payment_id,
            stage: row.stage,
            tracking: row.tracking,
            eta: row.eta,
            createdAt: row.created_at,
            total: row.total / 100,
            label: labels.has(row.code) ? { status: labels.get(row.code).status, cost: (labels.get(row.code).cost ?? 0) / 100 } : null
        })))
    });
};

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const db = await openDb(env);
    const denied = await guard(request, env, db);
    if (denied) return denied;

    if (body.remove !== undefined) {
        const codes = Array.isArray(body.remove) ? [...new Set(body.remove)] : [];
        if (!codes.length || codes.length > MAX_REMOVE || !codes.every(item => typeof item === 'string' && CODE_PATTERN.test(item))) {
            return refuse('Pedido inválido.');
        }
        const removed = [];
        const kept = [];
        for (const item of codes) {
            const reason = await removeUnpaid(env, db, item);
            if (reason) kept.push({ code: item, reason });
            else removed.push(item);
        }
        return json({ removed, kept });
    }

    if (body.settings && typeof body.settings === 'object') {
        const reason = await saveSettings(env, db, body.settings);
        return reason ? refuse(reason) : json({ ok: true });
    }
    if (body.label !== undefined) {
        const order = CODE_PATTERN.test(String(body.label)) && await findOrder(db, String(body.label));
        if (!order) return refuse('Pedido inválido.');
        const reason = await buyLabel(env, db, order, { service: body.service, invoice: digits(body.invoice) });
        if (reason) return refuse(reason, 409);
        await syncShipments(env, db, [order], true);
        return json({ ok: true });
    }
    if (body.print !== undefined) {
        const codes = Array.isArray(body.print) ? [...new Set(body.print)] : [];
        if (!codes.length || codes.length > 40 || !codes.every(item => typeof item === 'string' && CODE_PATTERN.test(item))) return refuse('Pedido inválido.');
        const { url, reason } = await printLabels(env, db, codes);
        return reason ? refuse(reason, 409) : json({ url });
    }
    if (body.unlabel !== undefined) {
        const reason = await cancelLabel(env, db, String(body.unlabel));
        return reason ? refuse(reason, 409) : json({ ok: true });
    }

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
