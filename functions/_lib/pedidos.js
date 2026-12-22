// =========================================
// DREVIK — PEDIDOS
// =========================================
import { DAY, unseal } from './base.js';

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

// Confere a cobrança direto no Mercado Pago e atualiza o pedido
export const syncOrder = async (env, db, order) => {
    if (!order.mp_id) return;
    const response = await fetch(`https://api.mercadopago.com/v1/orders/${order.mp_id}`, {
        headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}` },
        signal: AbortSignal.timeout(12000)
    });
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
};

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

// O que o cliente pode ver: sem nome, telefone ou endereço
export const publicOrder = async (env, order) => {
    const { items, shipping, discount } = await unseal(env, order.code, order.data);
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
        discount: discount || 0,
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
