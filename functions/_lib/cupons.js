// =========================================
// DREVIK — CUPONS
// =========================================
import { DAY, text } from './base.js';
import { tidy } from './catalogo.js';

const HOUR = 60 * 60 * 1000;
export const couponCode = (value) => text(value, 24).toUpperCase().replace(/[^A-Z0-9]/g, '');

// Conta quem pagou e quem ainda pode pagar
const USES = `SELECT COUNT(*) AS total, COALESCE(SUM(u.cpf_hash = ?2), 0) AS mine FROM coupon_uses u JOIN orders o ON o.code = u.order_code
    WHERE u.coupon = ?1 AND (o.payment IN ('pago', 'devolvido') OR (o.payment = 'aguardando' AND o.payment_id IS NOT NULL AND o.created_at > ?3) OR (o.payment IN ('aguardando', 'recusado') AND o.created_at > ?4))`;
const countUses = (db, code, cpfHash) => db.prepare(USES).bind(code, cpfHash || '', Date.now() - 8 * DAY, Date.now() - HOUR).first();

// Valores em centavos. Devolve { reason } ou { code, kind, value }
export const useCoupon = async (db, input, pieces, cpfHash) => {
    const code = couponCode(input);
    const row = code && await db.prepare('SELECT * FROM coupons WHERE code = ? AND active = 1').bind(code).first();
    if (!row) return { reason: 'Este cupom não existe.' };
    if (row.starts_at && Date.now() < row.starts_at) return { reason: 'Este cupom ainda não começou a valer.' };
    if (row.ends_at && Date.now() >= row.ends_at) return { reason: 'Este cupom já venceu.' };
    if (pieces < row.min_pieces) return { reason: `Este cupom vale a partir de R$ ${(row.min_pieces / 100).toFixed(2).replace('.', ',')} em peças.` };
    const { total, mine } = await countUses(db, code, cpfHash);
    if (row.max_uses && total >= row.max_uses) return { reason: 'Este cupom já foi todo usado.' };
    if (row.once && mine > 0) return { reason: 'Você já usou este cupom.' };
    // O desconto nunca zera o pedido: a cobrança precisa de um valor
    const value = row.kind === 'percent' ? Math.floor(pieces * row.amount / 100) : row.kind === 'value' ? Math.min(row.amount, Math.floor(pieces * 0.9)) : 0;
    return { code, kind: row.kind, value, amount: row.kind === 'value' ? row.amount / 100 : row.amount };
};

// Depois de gravar o pedido: se dois usaram a última vez juntos, este volta atrás
export const overused = async (db, code, cpfHash) => {
    const row = await db.prepare('SELECT max_uses, once FROM coupons WHERE code = ?').bind(code).first();
    const { total, mine } = await countUses(db, code, cpfHash);
    return !row || Boolean((row.max_uses && total > row.max_uses) || (row.once && mine > 1));
};

export const listCoupons = async (db) => (await db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM coupon_uses u JOIN orders o ON o.code = u.order_code WHERE u.coupon = c.code AND o.payment = 'pago') AS paid,
    (SELECT COALESCE(SUM(o.total), 0) FROM coupon_uses u JOIN orders o ON o.code = u.order_code WHERE u.coupon = c.code AND o.payment = 'pago') AS revenue FROM coupons c ORDER BY c.created_at DESC`).all()).results
    .map(({ code, kind, amount, min_pieces: min, max_uses: max, once, starts_at: from, ends_at: until, active, note, paid, revenue }) => ({
        code, kind, amount: kind === 'value' ? amount / 100 : amount, min: min / 100, max, once: Boolean(once), from, until, active: Boolean(active), note, paid, revenue: revenue / 100
    }));

export const saveCoupon = async (db, input) => {
    const code = couponCode(input.code);
    const amount = Number(input.amount);
    const min = Math.round(Number(input.min || 0) * 100);
    const max = Number(input.max || 0);
    const dates = [input.from, input.until].map(value => (Number.isInteger(value) && value > 0 && value < 4e12 ? value : null));
    if (code.length < 3) return 'O código precisa de pelo menos 3 letras ou números.';
    if (!['percent', 'value', 'frete'].includes(input.kind)) return 'Escolha o tipo do cupom.';
    if (input.kind === 'percent' && !(Number.isInteger(amount) && amount >= 1 && amount <= 90)) return 'A porcentagem vai de 1 a 90.';
    if (input.kind === 'value' && !(amount >= 1 && amount <= 10000)) return 'Confira o valor do desconto.';
    if (!(min >= 0 && min <= 1e8) || !Number.isInteger(max) || max < 0 || max > 1e6) return 'Confira o valor mínimo e o limite de usos.';
    if (dates[0] && dates[1] && dates[1] <= dates[0]) return 'O cupom termina antes de começar.';
    await db.prepare(`INSERT INTO coupons (code, kind, amount, min_pieces, max_uses, once, starts_at, ends_at, active, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
        ON CONFLICT (code) DO UPDATE SET kind = ?2, amount = ?3, min_pieces = ?4, max_uses = ?5, once = ?6, starts_at = ?7, ends_at = ?8, active = ?9, note = ?10`)
        .bind(code, input.kind, input.kind === 'value' ? Math.round(amount * 100) : input.kind === 'percent' ? amount : 0, min, max, input.once === true ? 1 : 0, dates[0], dates[1], input.active === false ? 0 : 1, tidy(input.note, 80), Date.now()).run();
    return null;
};
