// =========================================
// DREVIK — FRETE E ETIQUETAS (Melhor Envio)
// O Melhor Envio calcula Correios e transportadoras e vende a etiqueta, paga com o
// saldo da carteira da loja. Sem a chave dele, ou se ele não responder, a loja usa o
// frete fixo por região de products.js, para nunca parar de vender.
// =========================================
import '../../products.js';
import { digits, hashFor, seal, text, unseal } from './base.js';
import { piecesTotal } from './sacola.js';

const { findShipping } = globalThis.DREVIK_CATALOG;
const SETTINGS_ID = 'envio';
const QUOTE_TIME = 30 * 60 * 1000;
const CHECK_EVERY = 30 * 60 * 1000;
const MAX_OPTIONS = 4;

// "invoice": só aceita envio com nota fiscal. As outras aceitam declaração de conteúdo.
export const SERVICES = {
    1: { name: 'Correios PAC' },
    2: { name: 'Correios SEDEX' },
    17: { name: 'Correios Mini Envios' },
    31: { name: 'Loggi Express' },
    33: { name: 'J&T Express' },
    3: { name: 'Jadlog Package', invoice: true },
    4: { name: 'Jadlog .Com', invoice: true }
};

export const DEFAULTS = {
    name: '', document: '', phone: '', email: '',
    cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '',
    // Uma camiseta dobrada e embalada
    weight: 300, height: 3, width: 22, length: 28,
    prepDays: 2,
    services: ['1', '2', '17', '31', '33']
};

export const hasMelhorEnvio = (env) => Boolean(env.MELHOR_ENVIO_TOKEN);

// =========================================
// DADOS DE ENVIO DA LOJA
// =========================================
export const loadSettings = async (env, db) => {
    const row = await db.prepare('SELECT data FROM settings WHERE id = ?').bind(SETTINGS_ID).first();
    return row ? { ...DEFAULTS, ...await unseal(env, SETTINGS_ID, row.data) } : { ...DEFAULTS };
};

const isReady = (settings) => settings.cep.length === 8;
export const canShip = (settings) => isReady(settings)
    && ['name', 'document', 'phone', 'street', 'number', 'district', 'city', 'uf'].every(key => settings[key]);

const whole = (value, min, max) => {
    const number = Math.round(Number(value));
    return Number.isFinite(number) && number >= min && number <= max ? number : null;
};

// Devolve o que precisa ser corrigido, ou null quando salvou
export const saveSettings = async (env, db, input) => {
    const settings = {
        name: text(input.name, 80), document: digits(input.document), phone: digits(input.phone), email: text(input.email, 120),
        cep: digits(input.cep), street: text(input.street, 80), number: text(input.number, 10), complement: text(input.complement, 40),
        district: text(input.district, 50), city: text(input.city, 50), uf: text(input.uf, 2).toUpperCase(),
        weight: whole(input.weight, 50, 5000), height: whole(input.height, 1, 60), width: whole(input.width, 11, 60), length: whole(input.length, 16, 100),
        prepDays: whole(input.prepDays, 0, 30),
        services: Object.keys(SERVICES).filter(id => Array.isArray(input.services) && input.services.includes(id))
    };
    if (!findShipping(settings.cep)) return 'Confira o CEP de onde as peças saem.';
    if (![11, 14].includes(settings.document.length)) return 'Confira o CPF ou CNPJ do remetente.';
    if (!/^\d{10,11}$/.test(settings.phone)) return 'Confira o telefone com DDD.';
    if (!canShip(settings) || !/^[A-Z]{2}$/.test(settings.uf)) return 'Preencha nome e endereço completos do remetente.';
    if (settings.weight === null || settings.height === null) return 'Confira o peso (50 a 5000 g) e a altura (1 a 60 cm).';
    if (settings.width === null || settings.length === null) return 'Confira a largura (11 a 60 cm) e o comprimento (16 a 100 cm).';
    if (settings.prepDays === null) return 'Confira o prazo de preparo.';
    if (!settings.services.length) return 'Escolha pelo menos uma forma de envio.';
    await db.prepare('INSERT INTO settings (id, data) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET data = ?2')
        .bind(SETTINGS_ID, await seal(env, SETTINGS_ID, settings)).run();
    await db.prepare('DELETE FROM quotes').run();
    return null;
};

// =========================================
// CONVERSA COM O MELHOR ENVIO
// =========================================
class ShippingError extends Error {}

const ask = async (env, path, body, timeout = 15000) => {
    let response;
    try {
        response = await fetch(`https://melhorenvio.com.br/api/v2/me/${path}`, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${env.MELHOR_ENVIO_TOKEN}`,
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'User-Agent': `Loja (${env.MELHOR_ENVIO_EMAIL || 'contato'})`
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeout)
        });
    } catch {
        throw new ShippingError('O Melhor Envio não respondeu. Tente de novo em alguns minutos.');
    }
    const data = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 403) {
        throw new ShippingError('O Melhor Envio não aceitou a chave. Gere outra e troque MELHOR_ENVIO_TOKEN na Cloudflare.');
    }
    if (!response.ok || !data) {
        const reasons = Object.values(data?.errors || {}).flat().filter(reason => typeof reason === 'string');
        throw new ShippingError(`Melhor Envio: ${text(reasons.join(' ') || data?.message || data?.error || `erro ${response.status}`, 300)}`);
    }
    return data;
};

// =========================================
// OPÇÕES DE FRETE
// =========================================
const parcelOf = ({ dimensions, weight }) => ({
    height: Math.ceil(Number(dimensions?.height)), width: Math.ceil(Number(dimensions?.width)),
    length: Math.ceil(Number(dimensions?.length)), weight: Number(weight)
});

const readOptions = (settings, data) => data.map((item) => {
    const cost = Math.round(Number(item.custom_price ?? item.price) * 100);
    const days = Number(item.custom_delivery_time ?? item.delivery_time);
    // Uma etiqueta serve para um pacote só: opção que divide o pedido em dois fica de fora
    if (item.error || !SERVICES[item.id] || !(cost > 0) || !(days >= 0) || item.packages?.length !== 1) return null;
    const parcel = parcelOf(item.packages[0]);
    if (!Object.values(parcel).every(value => value > 0)) return null;
    return { id: String(item.id), name: SERVICES[item.id].name, cost, days: days + settings.prepDays, parcel };
}).filter(Boolean);

const askQuote = async (env, settings, cep, lines) => readOptions(settings, await ask(env, 'shipment/calculate', {
    from: { postal_code: settings.cep },
    to: { postal_code: cep },
    products: lines.map(({ product, size, quantity }) => ({
        id: `${product.id}-${size}`, width: settings.width, height: settings.height, length: settings.length,
        weight: settings.weight / 1000, insurance_value: product.price, quantity
    })),
    options: { receipt: false, own_hand: false },
    services: settings.services.join(',')
}, 9000));

// Mais barata primeiro. Uma opção mais cara e mais lenta que outra não ajuda ninguém.
const bestOptions = (options) => options
    .sort((a, b) => a.cost - b.cost || a.days - b.days)
    .filter((option, i, list) => !list.slice(0, i).some(other => other.days <= option.days))
    .slice(0, MAX_OPTIONS);

const withPrices = (options, pieces, store) => {
    // No frete grátis, a opção mais barata sai de graça e as outras cobram só a diferença
    const gift = pieces >= store.freeShippingMin * 100 ? options[0].cost : 0;
    return options.map(({ cost, ...option }) => ({ ...option, cost: cost / 100, price: (cost - gift) / 100 }));
};

// As regras vêm do catálogo do banco: valor do frete grátis e preço por região
export const quoteShipping = async (env, db, cep, lines, catalog) => {
    const pieces = piecesTotal(lines);
    if (hasMelhorEnvio(env)) {
        const settings = await loadSettings(env, db);
        if (isReady(settings)) {
            const key = await hashFor(env, 'frete', `${cep}|${lines.map(({ product, size, quantity }) => `${product.id}-${size}-${quantity}`).sort().join('|')}`);
            const now = Date.now();
            const saved = await db.prepare('SELECT data FROM quotes WHERE id = ? AND expires_at > ?').bind(key, now).first();
            if (saved) return withPrices(JSON.parse(saved.data), pieces, catalog.store);
            try {
                const options = bestOptions(await askQuote(env, settings, cep, lines));
                if (options.length) {
                    await db.prepare('DELETE FROM quotes WHERE expires_at <= ?').bind(now).run();
                    await db.prepare('INSERT INTO quotes (id, expires_at, data) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET expires_at = ?2, data = ?3')
                        .bind(key, now + QUOTE_TIME, JSON.stringify(options)).run();
                    return withPrices(options, pieces, catalog.store);
                }
                console.error('Nenhuma opção de frete para a consulta');
            } catch (error) {
                console.error('Frete fixo usado', error.message);
            }
        }
    }
    const zone = catalog.findShipping(cep);
    return zone ? withPrices([{ id: 'fixo', name: 'Entrega padrão', cost: zone.price * 100, days: null }], pieces, catalog.store) : [];
};

// =========================================
// ETIQUETAS
// =========================================
const addressOf = (name, document, phone, email, cep, place) => ({
    name, phone, email,
    ...(document.length === 14 ? { company_document: document } : { document }),
    state_register: 'ISENTO',
    address: place.street, number: place.number, complement: place.complement, district: place.district,
    city: place.city, state_abbr: place.uf, country_id: 'BR', postal_code: cep
});

const saveShipment = (db, code, meId, status, cost = null) => db.prepare(`UPDATE shipments
    SET me_id = ?, status = ?, cost = COALESCE(?, cost) WHERE code = ?`).bind(meId, status, cost, code).run();

// Situação no Melhor Envio, já com o nome usado no painel
const statusOf = (item) => {
    if (!item) return null;
    if (item.canceled_at || item.status === 'canceled' || item.status === 'cancelled') return 'cancelada';
    if (item.expired_at || item.status === 'expired') return 'vencida';
    if (item.delivered_at || item.status === 'delivered') return 'entregue';
    if (item.posted_at || item.status === 'posted') return 'postada';
    if (item.generated_at || item.status === 'generated') return 'pronta';
    if (item.paid_at || item.status === 'released') return 'paga';
    return 'carrinho';
};

const track = async (env, ids) => ask(env, 'shipment/tracking', { orders: ids });

const addToCart = async (env, order, settings, serviceId, invoice) => {
    const { customer, items, delivery } = await unseal(env, order.code, order.data);
    if (!customer.place || !customer.cpf) {
        throw new ShippingError('Este pedido é de antes do frete automático e não tem CPF nem endereço separado. Faça a etiqueta no site do Melhor Envio.');
    }
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const parcel = delivery?.parcel || {
        height: settings.height * count, width: settings.width, length: settings.length, weight: settings.weight * count / 1000
    };
    const { id } = await ask(env, 'cart', {
        service: Number(serviceId),
        from: addressOf(settings.name, settings.document, settings.phone, settings.email, settings.cep, settings),
        to: addressOf(customer.name, customer.cpf, customer.phone, customer.email, customer.cep, customer.place),
        products: items.map(item => ({ name: `${item.name}, tamanho ${item.size}`, quantity: String(item.quantity), unitary_value: item.price.toFixed(2) })),
        volumes: [parcel],
        options: {
            insurance_value: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
            receipt: false, own_hand: false, reverse: false,
            non_commercial: !invoice,
            ...(invoice ? { invoice: { key: invoice } } : {}),
            tags: [{ tag: order.code }]
        }
    });
    if (!/^[0-9a-f-]{36}$/i.test(id || '')) throw new ShippingError('O Melhor Envio não devolveu o número da etiqueta.');
    return id;
};

// Coloca no carrinho, paga com o saldo e gera. Cada passo fica anotado: se um falhar, a
// próxima tentativa continua de onde parou e não compra a mesma etiqueta duas vezes.
export const buyLabel = async (env, db, order, { service, invoice }) => {
    if (order.payment !== 'pago' || order.stage !== 'preparando') return 'Só dá para comprar etiqueta de pedido pago e ainda não enviado.';
    const settings = await loadSettings(env, db);
    if (!hasMelhorEnvio(env) || !canShip(settings)) return 'Preencha os dados de envio antes de comprar etiquetas.';
    const { delivery } = await unseal(env, order.code, order.data);
    const serviceId = String(service || delivery?.id || '');
    if (!SERVICES[serviceId]) return 'Escolha a forma de envio desta etiqueta.';
    if (invoice && !/^\d{44}$/.test(invoice)) return 'A chave da nota fiscal tem 44 números.';
    if (SERVICES[serviceId].invoice && !invoice) return `${SERVICES[serviceId].name} só aceita envio com nota fiscal.`;

    const now = Date.now();
    await db.prepare("INSERT INTO shipments (code, status) VALUES (?, 'nova') ON CONFLICT (code) DO NOTHING").bind(order.code).run();
    // Dois cliques ou duas abas: só um segue
    const { meta } = await db.prepare('UPDATE shipments SET busy_until = ?1 WHERE code = ?2 AND busy_until < ?3').bind(now + 90000, order.code, now).run();
    if (!meta.changes) return 'Esta etiqueta já está sendo comprada. Atualize em um minuto.';
    try {
        const row = await db.prepare('SELECT * FROM shipments WHERE code = ?').bind(order.code).first();
        let id = row.me_id;
        let status = id ? statusOf((await track(env, [id]))[id]) : null;
        if (id && status === null) throw new ShippingError('Não deu para conferir a etiqueta anterior. Veja no site do Melhor Envio antes de comprar outra.');
        if (!id || status === 'cancelada' || status === 'vencida') {
            id = await addToCart(env, order, settings, serviceId, invoice);
            status = 'carrinho';
            await saveShipment(db, order.code, id, status);
        }
        if (status === 'carrinho') {
            const { purchase } = await ask(env, 'shipment/checkout', { orders: [id] }, 25000);
            status = 'paga';
            const paid = Math.round(Number(purchase?.total) * 100);
            await saveShipment(db, order.code, id, status, Number.isFinite(paid) ? paid : null);
        }
        if (status === 'paga') {
            const result = (await ask(env, 'shipment/generate', { orders: [id] }, 25000))[id];
            if (result?.status === false) throw new ShippingError(`Melhor Envio: ${text(result.message, 200)}`);
            status = 'pronta';
            await saveShipment(db, order.code, id, status);
        }
        return null;
    } catch (error) {
        if (!(error instanceof ShippingError)) throw error;
        return error.message;
    } finally {
        await db.prepare('UPDATE shipments SET busy_until = 0 WHERE code = ?').bind(order.code).run();
    }
};

const PRINTABLE = "'pronta', 'postada'";

// Um arquivo só com todas as etiquetas. O endereço pede login no Melhor Envio, porque
// a etiqueta mostra os dados do cliente.
export const printLabels = async (env, db, codes) => {
    const marks = codes.map(() => '?').join(', ');
    const { results } = await db.prepare(`SELECT me_id FROM shipments WHERE code IN (${marks}) AND status IN (${PRINTABLE})`).bind(...codes).all();
    if (results.length !== codes.length) return { reason: 'Uma das etiquetas ainda não está pronta. Atualize a lista.' };
    try {
        const { url } = await ask(env, 'shipment/print', { mode: 'private', orders: results.map(row => row.me_id) });
        const safe = URL.canParse(url) && new URL(url);
        if (!safe || safe.protocol !== 'https:' || !/(^|\.)melhorenvio\.com\.br$/.test(safe.hostname)) return { reason: 'O Melhor Envio não devolveu o arquivo.' };
        return { url };
    } catch (error) {
        if (!(error instanceof ShippingError)) throw error;
        return { reason: error.message };
    }
};

export const cancelLabel = async (env, db, code) => {
    const row = await db.prepare(`SELECT * FROM shipments WHERE code = ? AND status IN ('paga', 'pronta')`).bind(code).first();
    if (!row) return 'Esta etiqueta não pode mais ser cancelada.';
    try {
        const result = (await ask(env, 'shipment/cancel', { order: { id: row.me_id, reason_id: '2', description: 'Cancelada pela loja' } }))[row.me_id];
        if (!result?.canceled) return 'O Melhor Envio não deixou cancelar esta etiqueta.';
    } catch (error) {
        if (!(error instanceof ShippingError)) throw error;
        return error.message;
    }
    await saveShipment(db, code, row.me_id, 'cancelada');
    await db.prepare("UPDATE orders SET tracking = NULL WHERE code = ? AND stage = 'preparando'").bind(code).run();
    return null;
};

// Data que cai depois de tantos dias úteis
const addWorkdays = (time, count) => {
    const day = new Date(time);
    for (let left = count; left > 0;) {
        day.setUTCDate(day.getUTCDate() + 1);
        if (day.getUTCDay() % 6 !== 0) left--;
    }
    return day.toISOString().slice(0, 10);
};

// Rastreio, "enviado", "entregue" e previsão entram sozinhos nos pedidos.
// Devolve true se algum pedido mudou.
export const syncShipments = async (env, db, orders, now = false) => {
    const open = orders.filter(order => order.payment === 'pago' && order.stage !== 'entregue').slice(0, 60);
    if (!hasMelhorEnvio(env) || !open.length) return false;
    const { results } = await db.prepare(`SELECT * FROM shipments WHERE code IN (${open.map(() => '?').join(', ')})
        AND me_id IS NOT NULL AND status NOT IN ('entregue', 'cancelada', 'vencida')`).bind(...open.map(order => order.code)).all();
    const rows = results.filter(row => Date.now() - row.checked_at > (now ? 0 : CHECK_EVERY)).slice(0, 40);
    if (!rows.length) return false;
    let data;
    try {
        data = await track(env, rows.map(row => row.me_id));
    } catch (error) {
        console.error('Rastreio não atualizado', error.message);
        return false;
    }
    const byCode = new Map(open.map(order => [order.code, order]));
    const updates = [];
    for (const row of rows) {
        const item = data[row.me_id];
        const status = statusOf(item);
        if (!status) continue;
        updates.push(db.prepare('UPDATE shipments SET status = ?, checked_at = ? WHERE code = ?').bind(status, Date.now(), row.code));
        const order = byCode.get(row.code);
        const tracking = /^[A-Z0-9-]{5,40}$/i.test(item.tracking || '') ? item.tracking.toUpperCase() : order.tracking;
        const stage = status === 'entregue' ? 'entregue' : status === 'postada' ? 'enviado' : order.stage;
        let { eta } = order;
        if (!eta && stage === 'enviado') {
            const { delivery } = await unseal(env, order.code, order.data);
            if (delivery?.days) eta = addWorkdays(Date.now(), delivery.days);
        }
        if (tracking !== order.tracking || stage !== order.stage || eta !== order.eta) {
            updates.push(db.prepare("UPDATE orders SET tracking = ?, stage = ?, eta = ?, updated_at = ? WHERE code = ? AND payment = 'pago'")
                .bind(tracking, stage, eta, Date.now(), order.code));
        }
    }
    if (updates.length) await db.batch(updates);
    return updates.length > 0;
};
