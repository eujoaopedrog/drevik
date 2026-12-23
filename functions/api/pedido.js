// =========================================
// DREVIK — ACOMPANHAR PEDIDO SEM CONTA (Cloudflare Pages Function)
// POST /api/pedido { code, phone }    busca pelo código e pelo WhatsApp da compra
// POST /api/pedido { code, payment }  volta do Mercado Pago, com o número da cobrança
// A resposta nunca traz nome, telefone ou endereço.
// =========================================
import { TOO_MANY, canSell, clientAddress, phoneOf, hashFor, json, openDb, overLimit, refuse, text } from '../_lib/base.js';
import { syncShipments } from '../_lib/envio.js';
import { CODE_PATTERN, findOrder, publicOrder, syncOpenOrders } from '../_lib/pedidos.js';

const NOT_FOUND = 'Não encontramos esse pedido. Confira o código e o WhatsApp usado na compra.';

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse('A consulta de pedidos está fora do ar no momento.', 503);
    const code = text(body.code, 12).toUpperCase();
    const phone = phoneOf(body.phone);
    const payment = text(body.payment, 64).toUpperCase();
    const byPayment = /^ORD[A-Z0-9]{10,60}$/.test(payment);
    if (!CODE_PATTERN.test(code) || (!byPayment && !phone)) return refuse(NOT_FOUND, 404);

    const db = await openDb(env);
    if (await overLimit(env, db, 'consulta', clientAddress(request), 80, 15)) return refuse(TOO_MANY, 429);
    const order = await findOrder(db, code);
    const allowed = order && (byPayment ? order.mp_id === payment : order.phone_hash === await hashFor(env, 'telefone', phone));
    if (!allowed) return refuse(NOT_FOUND, 404);
    const checked = await syncOpenOrders(env, db, [order], 1) || await syncShipments(env, db, [order]);
    return json(await publicOrder(env, checked ? await findOrder(db, code) : order));
};
