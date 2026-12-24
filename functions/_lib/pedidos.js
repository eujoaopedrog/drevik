// =========================================
// DREVIK — PEDIDOS
// =========================================
import { DAY, hashFor, unseal } from './base.js';
import { takeStock } from './estoque.js';

export const CODE_PATTERN = /^DRV-[A-Z0-9]{6}$/;
// Tempo para pagar: menor quando há pontos reservados no pedido
export const PAY_TIME = 7 * DAY;
export const PAY_TIME_WITH_POINTS = DAY;

export const findOrder = (db, code) => db.prepare('SELECT * FROM orders WHERE code = ?').bind(code).first();

// Situações da API de Orders do Mercado Pago. "created" fica de fora: a cobrança
// existe, mas ninguém tentou pagar ainda, então o pedido continua como está.
const PAYMENT_NAMES = {
    processed: 'pago',
    action_required: 'aguardando',
    processing: 'aguardando',
    failed: 'recusado',
    canceled: 'recusado',
    expired: 'recusado',
    refunded: 'devolvido',
    charged_back: 'devolvido'
};

const askMercadoPago = (env, path, options = {}) => fetch(`https://api.mercadopago.com/v1/orders/${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, ...options.headers },
    signal: AbortSignal.timeout(12000)
});

// Confere a cobrança direto no Mercado Pago e atualiza o pedido
export const syncOrder = async (env, db, order) => {
    if (!order.mp_id) return;
    const response = await askMercadoPago(env, order.mp_id);
    if (!response.ok) throw new Error(`Mercado Pago respondeu ${response.status}`);

    const data = await response.json();
    const payment = PAYMENT_NAMES[data.status];
    if (!payment) return;
    const sameOrder = data.external_reference === order.code
        && Math.round(Number(data.total_amount) * 100) === order.total
        && (data.currency || 'BRL') === 'BRL';
    if (!sameOrder) {
        console.error('A cobrança não confere com o pedido', order.code);
        return;
    }
    const paymentId = data.transactions?.payments?.at(-1)?.id || order.mp_id;
    await db.prepare(`UPDATE orders
        SET payment = ?1, payment_id = ?2, updated_at = ?3,
            stage = CASE WHEN ?1 = 'pago' THEN COALESCE(stage, 'preparando') ELSE stage END
        WHERE code = ?4 AND (payment <> ?1 OR payment_id IS NOT ?2)`)
        .bind(payment, String(paymentId), Date.now(), order.code).run();
    if (payment === 'pago') await takeStock(db, order.code);
};

// Chave do link de avaliação: só a loja consegue gerar
export const reviewKey = async (env, code) => `${code}.${(await hashFor(env, 'avaliacao', code)).replace(/[^A-Za-z0-9]/g, '').slice(0, 32)}`;

// O aviso do Mercado Pago pode atrasar ou falhar: quem abre a lista também confere
// os pedidos em aberto. Devolve true se conferiu algum.
export const syncOpenOrders = async (env, db, orders, max) => {
    const open = orders.filter(order => ['aguardando', 'recusado'].includes(order.payment)
        && order.mp_id && Date.now() - order.created_at < PAY_TIME + 3 * DAY).slice(0, max);
    const results = await Promise.allSettled(open.map(order => syncOrder(env, db, order)));
    results.filter(result => result.status === 'rejected')
        .forEach(({ reason }) => console.error('Não deu para conferir um pedido', reason.message));
    return open.length > 0;
};

// Exclui um pedido que ninguém pagou. A cobrança é cancelada antes no Mercado Pago:
// sem isso, o cliente ainda poderia pagar um pedido que não existe mais.
// Devolve o motivo quando não dá para excluir, ou null quando excluiu.
export const removeUnpaid = async (env, db, code) => {
    const order = await findOrder(db, code);
    if (!order) return null;
    if (!['aguardando', 'recusado'].includes(order.payment)) return 'Só dá para excluir pedido sem pagamento.';
    if (order.mp_id) {
        const response = await askMercadoPago(env, order.mp_id);
        if (!response.ok && response.status !== 404) return 'O Mercado Pago não respondeu. Tente de novo em alguns minutos.';
        const status = response.ok ? (await response.json()).status : 'canceled';
        if (['processed', 'refunded', 'charged_back'].includes(status)) {
            await syncOrder(env, db, order);
            return 'Este pedido acabou de ser pago.';
        }
        if (!['canceled', 'expired'].includes(status)) {
            const canceled = await askMercadoPago(env, `${order.mp_id}/cancel`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': crypto.randomUUID() }
            });
            // Cobrança recusada já não pode ser paga, mesmo que o cancelamento não seja aceito
            if (!canceled.ok && status !== 'failed') return 'O Mercado Pago não deixou cancelar esta cobrança agora.';
        }
    }
    const { meta } = await db.prepare("DELETE FROM orders WHERE code = ? AND payment IN ('aguardando', 'recusado')").bind(code).run();
    if (meta.changes) await db.batch([db.prepare('DELETE FROM order_items WHERE code = ?').bind(code), db.prepare('DELETE FROM coupon_uses WHERE order_code = ?').bind(code)]);
    return meta.changes ? null : 'O pedido mudou. Atualize a lista.';
};

// O que o cliente pode ver: sem nome, telefone ou endereço
export const publicOrder = async (env, order) => {
    const { items, shipping, delivery, discount, coupon } = await unseal(env, order.code, order.data);
    const paid = order.payment === 'pago';
    const canPay = order.payment === 'aguardando' && !order.payment_id;
    const payTime = order.points_used ? PAY_TIME_WITH_POINTS : PAY_TIME;
    return {
        code: order.code,
        createdAt: order.created_at,
        payment: order.payment,
        stage: paid ? order.stage : null,
        tracking: paid ? order.tracking : null,
        eta: paid && order.stage !== 'entregue' ? order.eta : null,
        payUrl: canPay && Date.now() - order.created_at < payTime ? order.pay_url : null,
        total: order.total / 100,
        shipping,
        // Opção de frete escolhida, sem o custo da loja
        delivery: delivery ? { name: delivery.name, days: delivery.days } : null,
        discount: discount || 0,
        coupon: coupon || null,
        // Recebeu a peça: já pode avaliar
        reviewKey: paid && order.stage === 'entregue' ? await reviewKey(env, order.code) : null,
        points: paid ? order.points_earned : 0,
        items
    };
};

// Saldo de pontos, calculado a partir dos pedidos: não existe um número solto para alguém alterar.
// Pontos usados em pedido ainda não pago ficam reservados enquanto ele puder ser pago.
export const POINTS_BALANCE = `(SELECT COALESCE(SUM(CASE
        WHEN payment = 'pago' THEN points_earned - points_used
        WHEN payment IN ('aguardando', 'recusado') AND (created_at > ?1 OR (payment = 'aguardando' AND payment_id IS NOT NULL)) THEN -points_used
        ELSE 0 END), 0) FROM orders WHERE user_id = ?2)`;
export const reservedSince = () => Date.now() - PAY_TIME_WITH_POINTS - 60 * 60 * 1000;

export const pointsOf = async (db, userId) => {
    const row = await db.prepare(`SELECT ${POINTS_BALANCE} AS points`).bind(reservedSince(), userId).first();
    return Math.max(0, row.points);
};
