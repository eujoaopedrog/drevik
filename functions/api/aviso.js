// =========================================
// DREVIK — AVISO DO MERCADO PAGO (Cloudflare Pages Function)
// POST /api/aviso
// Endereço para cadastrar no Mercado Pago, em Suas integrações > Webhooks, evento "Order".
// Nada do que vem no aviso é aceito como verdade: só o número da cobrança é usado, e a
// situação dela é conferida direto com o Mercado Pago. Um aviso falso não muda nada.
// =========================================
import { TOO_MANY, canSell, clientAddress, json, openDb, overLimit, refuse } from '../_lib/base.js';
import { wakeAutomations } from '../_lib/automacoes.js';
import { syncOrder } from '../_lib/pedidos.js';

export const onRequestPost = async (context) => {
    const { request, env, data: { body } } = context;
    if (!canSell(env)) return json({ ok: false }, 503);
    const params = new URL(request.url).searchParams;
    const id = String(body.data?.id ?? params.get('data.id') ?? '').toUpperCase();
    if (!/^ORD[A-Z0-9]{10,60}$/.test(id)) return json({ ok: true });

    const db = await openDb(env);
    if (await overLimit(env, db, 'aviso', clientAddress(request), 300, 5)) return refuse(TOO_MANY, 429);
    const order = await db.prepare('SELECT * FROM orders WHERE mp_id = ?').bind(id).first();
    // Com erro na resposta, o Mercado Pago tenta avisar de novo mais tarde
    if (order) {
        await syncOrder(env, db, order);
        wakeAutomations(context, db, { force: true });
    }
    return json({ ok: true });
};
