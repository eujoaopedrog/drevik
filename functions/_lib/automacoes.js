// =========================================
// DREVIK — AUTOMAÇÕES
// Rodam sozinhas quando alguém entra na loja, quando um pagamento é confirmado e quando o
// painel é aberto, no máximo uma vez a cada cinco minutos. Cada e-mail é anotado antes de
// sair, então ninguém recebe o mesmo aviso duas vezes.
// =========================================
import { DAY, EMAIL, seal, unseal } from './base.js';
import { dropUnusedPhotos, loadCatalog } from './catalogo.js';
import { emailMessage, firstName, hasEmail, sendEmail } from './email.js';
import { PAY_TIME, PAY_TIME_WITH_POINTS, removeUnpaid, reviewKey } from './pedidos.js';

const SITE = 'https://drevik.com.br';
const HOUR = 60 * 60 * 1000;
const EVERY = 5 * 60 * 1000;
const RULES_ID = 'automacoes';
// A Cloudflare limita as consultas de cada visita: o que sobrar sai na próxima rodada
const MAX_MAILS = 6;

export const AUTOMATIONS = {
    pago: { on: true },
    enviado: { on: true },
    lembrete: { on: true, value: 4, min: 1, max: 72 },
    avaliacao: { on: true, value: 3, min: 0, max: 30 },
    publicar: { on: false },
    volta: { on: true },
    cancelar: { on: true },
    dono_pedido: { on: true },
    dono_estoque: { on: true },
    dono_semana: { on: true }
};

export const loadRules = async (env, db) => {
    const row = await db.prepare('SELECT data FROM settings WHERE id = ?').bind(RULES_ID).first();
    if (row) {
        const saved = await unseal(env, RULES_ID, row.data);
        return { since: saved.since, rules: Object.fromEntries(Object.entries(AUTOMATIONS).map(([id, rule]) => [id, { ...rule, ...saved.rules[id] }])) };
    }
    // Primeira vez: só vale do agora em diante, para não escrever a quem comprou antes
    const fresh = { since: Date.now(), rules: {} };
    await db.prepare('INSERT INTO settings (id, data) VALUES (?, ?) ON CONFLICT (id) DO NOTHING').bind(RULES_ID, await seal(env, RULES_ID, fresh)).run();
    return { since: fresh.since, rules: structuredClone(AUTOMATIONS) };
};

export const saveRule = async (env, db, { id, on, value }) => {
    const rule = AUTOMATIONS[id];
    if (!Object.hasOwn(AUTOMATIONS, String(id)) || typeof on !== 'boolean') return 'Automação inválida.';
    if (rule.value !== undefined && !(Number.isInteger(value) && value >= rule.min && value <= rule.max)) return `Escolha um número de ${rule.min} a ${rule.max}.`;
    const { since, rules } = await loadRules(env, db);
    // Religada depois de um tempo, ela não corre atrás do que aconteceu enquanto estava desligada
    const from = on && !rules[id].on ? Date.now() : rules[id].from;
    rules[id] = { on, ...(rule.value !== undefined ? { value } : {}), ...(from ? { from } : {}) };
    await db.prepare('INSERT INTO settings (id, data) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET data = ?2')
        .bind(RULES_ID, await seal(env, RULES_ID, { since, rules })).run();
    return null;
};

const money = (value) => `R$ ${value.toFixed(2).replace('.', ',')}`;
const rowsOf = ({ items, shipping, discount, coupon }, total) => [
    ...items.map(item => [`${item.quantity}x ${item.name}, tamanho ${item.size}`, money(item.price * item.quantity)]),
    ...(coupon?.value ? [[`Cupom ${coupon.code}`, `− ${money(coupon.value)}`]] : []),
    ...(discount ? [['Desconto dos pontos', `− ${money(discount)}`]] : []),
    ['Frete', shipping ? money(shipping) : 'Grátis'], ['Total', money(total / 100)]
];
const hello = (name) => (firstName(name) ? `Oi, ${firstName(name)}. ` : '');

const trackLink = (code) => (/^[A-Z]{2}\d{9}[A-Z]{2}$/.test(code)
    ? `https://rastreamento.correios.com.br/app/index.php?objetos=${code}`
    : `https://www.melhorrastreio.com.br/app/${encodeURIComponent(code)}`);

export const runAutomations = async (env, db, { force = false } = {}) => {
    const now = Date.now();
    const turn = await db.prepare(`INSERT INTO limits (id, count, reset_at) VALUES ('automacoes', 1, ?1)
        ON CONFLICT (id) DO UPDATE SET reset_at = ?1 WHERE reset_at <= ?2 OR ?3 = 1 RETURNING id`).bind(now + EVERY, now, force ? 1 : 0).first();
    if (!turn) return { ran: false, sent: 0 };
    const { since, rules } = await loadRules(env, db);
    const catalog = await loadCatalog(env, db);
    const { shop } = catalog;
    const start = (id) => Math.max(since, rules[id].from || 0);
    let sent = 0;

    // A anotação entra antes do envio; se o envio falhar, ela sai e a próxima rodada tenta de novo
    const send = async (kind, key, to, content) => {
        if (sent >= MAX_MAILS || !EMAIL.test(to || '')) return false;
        const id = `${kind}:${key}`;
        const { meta } = await db.prepare('INSERT INTO mails (id, kind, at) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(id, kind, Date.now()).run();
        if (!meta.changes) return false;
        sent++;
        if (await sendEmail(env, to, emailMessage(content))) return true;
        await db.prepare('DELETE FROM mails WHERE id = ?').bind(id).run();
        return false;
    };
    const pending = async (kind, where, ...values) => (await db.prepare(`SELECT * FROM orders WHERE created_at > ? AND ${where}
        AND NOT EXISTS (SELECT 1 FROM mails WHERE mails.id = ? || orders.code) ORDER BY created_at LIMIT ${MAX_MAILS}`)
        .bind(start(kind), ...values, `${kind}:`).all()).results;

    if (hasEmail(env)) {
        const owner = shop.ownerEmail;
        if (rules.pago.on || (rules.dono_pedido.on && owner)) {
            const paid = [...(rules.pago.on ? (await pending('pago', "payment = 'pago'")).map(order => ['pago', order]) : []),
                ...(rules.dono_pedido.on && owner ? (await pending('dono_pedido', "payment = 'pago'")).map(order => ['dono_pedido', order]) : [])];
            for (const [kind, order] of paid) {
                const data = await unseal(env, order.code, order.data);
                if (kind === 'pago') {
                    await send(kind, order.code, data.customer.email, {
                        subject: `Pedido ${order.code} confirmado`, title: 'Pagamento confirmado',
                        lead: `${hello(data.customer.name)}Recebemos seu pagamento e já estamos preparando o pedido ${order.code}. Avisamos por aqui quando ele sair.`,
                        rows: rowsOf(data, order.total), button: 'Acompanhar o pedido', link: `${SITE}/pedidos.html`,
                        note: `Para acompanhar, use o código ${order.code} e o WhatsApp da compra.`
                    });
                } else {
                    await send(kind, order.code, owner, {
                        subject: `Venda nova: ${money(order.total / 100)}, pedido ${order.code}`, title: 'Venda nova',
                        lead: `O pedido ${order.code} foi pago e está pronto para separar.`,
                        rows: rowsOf(data, order.total), button: 'Abrir o painel', link: `${SITE}/painel.html`, note: 'Aviso automático do painel. Para desligar, abra Automações.'
                    });
                }
            }
        }
        if (rules.enviado.on) {
            for (const order of await pending('enviado', "payment = 'pago' AND stage = 'enviado' AND tracking IS NOT NULL")) {
                const { customer } = await unseal(env, order.code, order.data);
                await send('enviado', order.code, customer.email, {
                    subject: `Seu pedido ${order.code} está a caminho`, title: 'Está a caminho',
                    lead: `${hello(customer.name)}Seu pedido ${order.code} foi enviado. O código de rastreio é ${order.tracking}.`,
                    button: 'Rastrear a entrega', link: trackLink(order.tracking),
                    note: `${order.eta ? `A previsão de chegada é ${order.eta.split('-').reverse().join('/')}. ` : ''}O rastreio pode levar algumas horas para mostrar a primeira movimentação.`
                });
            }
        }
        if (rules.lembrete.on) {
            const wait = rules.lembrete.value * HOUR;
            const list = await pending('lembrete', "payment IN ('aguardando', 'recusado') AND pay_url IS NOT NULL AND created_at < ?", now - wait);
            for (const order of list) {
                const limit = order.created_at + (order.points_used ? PAY_TIME_WITH_POINTS : PAY_TIME);
                // Quem comprou depois, ou pediu algo que já acabou, não é lembrado
                const later = await db.prepare('SELECT 1 FROM orders WHERE phone_hash = ? AND created_at > ? LIMIT 1').bind(order.phone_hash, order.created_at).first();
                const data = await unseal(env, order.code, order.data);
                const there = data.items.every(item => {
                    const product = catalog.products.find(({ id }) => id === item.id);
                    return product && !product.isSoldOut && product.sizes.includes(item.size) && !product.sizesOutOfStock.includes(item.size);
                });
                if (now > limit - HOUR || later || !there) {
                    await db.prepare('INSERT INTO mails (id, kind, at) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING').bind(`lembrete:${order.code}`, 'pulado', now).run();
                    continue;
                }
                await send('lembrete', order.code, data.customer.email, {
                    subject: 'Seu pedido ainda está esperando', title: 'Faltou só pagar',
                    lead: `${hello(data.customer.name)}Seu pedido ${order.code} está montado, com endereço e tudo. Falta só o pagamento.`,
                    rows: rowsOf(data, order.total), button: 'Terminar a compra', link: order.pay_url,
                    note: 'Já pagou por Pix ou boleto? A confirmação pode levar um tempo, então pode ignorar este e-mail. Este é o único lembrete.'
                });
            }
        }
        if (rules.avaliacao.on) {
            for (const order of await pending('avaliacao', "payment = 'pago' AND stage = 'entregue' AND updated_at < ?", now - rules.avaliacao.value * DAY)) {
                const { customer, items } = await unseal(env, order.code, order.data);
                await send('avaliacao', order.code, customer.email, {
                    subject: 'Como ficou em você?', title: 'Como ficou?',
                    lead: `${hello(customer.name)}${items.length === 1 ? `A ${items[0].name} já chegou` : 'Suas peças já chegaram'}. Conta como vestiu: leva um minuto e ajuda quem está escolhendo o tamanho.`,
                    button: 'Avaliar a compra', link: `${SITE}/avaliar.html#${await reviewKey(env, order.code)}`,
                    note: 'Se algo veio errado, responda este e-mail que a gente resolve.'
                });
            }
        }
        if (rules.volta.on) {
            const { results } = await db.prepare('SELECT * FROM waitlist ORDER BY created_at LIMIT 200').all();
            for (const row of results) {
                const product = catalog.products.find(({ id }) => id === row.product_id);
                if (sent >= MAX_MAILS) break;
                if (!product || product.isSoldOut || !product.sizes.includes(row.size) || product.sizesOutOfStock.includes(row.size)) continue;
                const { email } = await unseal(env, row.id, row.data);
                if (await send('volta', `${row.id}:${row.created_at}`, email, {
                    subject: `A ${product.name} voltou no ${row.size}`, title: 'Voltou',
                    lead: `Você pediu para avisar: a ${product.name} tem de novo no tamanho ${row.size}.`,
                    button: 'Ver a peça', link: `${SITE}/product.html?id=${product.id}`,
                    note: 'As quantidades são limitadas, e a peça não fica reservada. Seu e-mail já saiu da nossa lista de aviso.'
                })) await db.prepare('DELETE FROM waitlist WHERE id = ?').bind(row.id).run();
            }
        }
        if (rules.dono_estoque.on && owner) {
            const low = catalog.products.flatMap(product => Object.entries(product.stock).map(([size, { quantity, held }]) => ({ product, size, left: quantity - held }))).filter(({ left }) => left <= shop.lowStock);
            const fresh = low.length ? new Set((await db.prepare('SELECT product_id, size FROM stock WHERE warned = 0 AND quantity IS NOT NULL').all()).results.map(row => `${row.product_id}|${row.size}`)) : new Set();
            const list = low.filter(({ product, size }) => fresh.has(`${product.id}|${size}`)).slice(0, 20);
            if (list.length && await send('dono_estoque', now, owner, {
                subject: list.length === 1 ? `Estoque no fim: ${list[0].product.name} ${list[0].size}` : `Estoque no fim em ${list.length} tamanhos`, title: 'Estoque no fim',
                lead: 'Estes tamanhos chegaram no limite que você definiu:',
                rows: list.map(({ product, size, left }) => [`${product.name}, tamanho ${size}`, left > 0 ? `${left} no estoque` : 'Esgotou']),
                button: 'Abrir o estoque', link: `${SITE}/painel.html#estoque`, note: 'Aviso automático do painel. Cada tamanho é avisado uma vez, até você repor.'
            })) await db.batch(list.map(({ product, size }) => db.prepare('UPDATE stock SET warned = 1 WHERE product_id = ? AND size = ?').bind(product.id, size)));
        }
        if (rules.dono_semana.on && owner) {
            // Semana fechada, de segunda a domingo, no horário de Brasília
            const local = new Date(now - 3 * HOUR);
            const monday = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - (local.getUTCDay() + 6) % 7) + 3 * HOUR;
            const week = (from) => db.prepare("SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS revenue FROM orders WHERE payment = 'pago' AND created_at >= ? AND created_at < ?").bind(from, from + 7 * DAY).first();
            if (since < monday && !await db.prepare('SELECT 1 FROM mails WHERE id = ?').bind(`dono_semana:${monday}`).first()) {
                const [last, before] = [await week(monday - 7 * DAY), await week(monday - 14 * DAY)];
                const waiting = await db.prepare("SELECT COUNT(*) AS count FROM orders WHERE payment = 'pago' AND stage = 'preparando'").first();
                await send('dono_semana', monday, owner, {
                    subject: `Sua semana: ${money(last.revenue / 100)} em vendas`, title: 'Sua semana',
                    lead: 'O fechamento da última semana, de segunda a domingo.',
                    rows: [['Vendas', money(last.revenue / 100)], ['Pedidos pagos', String(last.orders)], ['Vendas na semana anterior', money(before.revenue / 100)], ['Pedidos para enviar agora', String(waiting.count)]],
                    button: 'Abrir o painel', link: `${SITE}/painel.html`, note: 'Aviso automático do painel. Para desligar, abra Automações.'
                });
            }
        }
    }

    // Peça que esgotou: quem só abriu o pagamento, há mais de uma hora, não consegue mais pagar por ela
    if (rules.cancelar.on) {
        const { results } = await db.prepare(`SELECT DISTINCT o.code FROM orders o JOIN order_items i ON i.code = o.code AND i.taken = 0
            JOIN stock s ON s.product_id = i.product_id AND s.size = i.size AND s.quantity < i.quantity
            WHERE o.payment IN ('aguardando', 'recusado') AND o.payment_id IS NULL AND o.created_at < ? LIMIT 3`).bind(now - HOUR).all();
        for (const { code } of results) await removeUnpaid(env, db, code);
    }

    if (Math.random() < 0.05) {
        await db.batch([
            db.prepare('DELETE FROM order_items WHERE taken = 0 AND code NOT IN (SELECT code FROM orders)'),
            db.prepare('DELETE FROM coupon_uses WHERE order_code NOT IN (SELECT code FROM orders)'),
            db.prepare('DELETE FROM waitlist WHERE created_at < ?').bind(now - 365 * DAY),
            db.prepare('DELETE FROM traffic WHERE day < ?').bind(new Date(now - 400 * DAY).toISOString().slice(0, 10)),
            db.prepare("DELETE FROM photos WHERE owner LIKE 'DRV-%' AND created_at < ? AND id NOT IN (SELECT photo FROM reviews WHERE photo IS NOT NULL)").bind(now - DAY)
        ]);
        await dropUnusedPhotos(env, db);
    }
    return { ran: true, sent };
};

// Falha de automação nunca derruba a visita que a acordou
export const wakeAutomations = (context, db, options) => context.waitUntil?.(
    runAutomations(context.env, db, options).catch(error => console.error('Automações', error.message))
);
