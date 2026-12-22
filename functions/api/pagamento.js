// =========================================
// DREVIK — PAGAMENTO (Cloudflare Pages Function)
// GET  /api/pagamento  diz se o pagamento está ligado
// POST /api/pagamento  guarda o pedido, cria a cobrança no Mercado Pago e devolve o endereço dela
// =========================================
import '../../products.js';
import { DAY, EMAIL, TOO_MANY, canSell, clientAddress, digits, hashFor, json, openDb, overLimit, refuse, seal, text } from '../_lib/base.js';
import { currentCustomer, saveCustomerData } from '../_lib/contas.js';
import { PAY_TIME, PAY_TIME_WITH_POINTS, POINTS_BALANCE, pointsOf, reservedSince } from '../_lib/pedidos.js';

const { products, store, findShipping, findDiscount, hasFreeShipping } = globalThis.DREVIK_CATALOG;
const MAX_QUANTITY = 10;

const createCode = () => {
    // Sem 0, 1, I e O: o código é ditado e digitado por pessoas
    const letters = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    return `DRV-${[...crypto.getRandomValues(new Uint8Array(6))].map(n => letters[n % letters.length]).join('')}`;
};

// O Mercado Pago recebe valores em texto, com duas casas: "159.90"
const money = (cents) => (cents / 100).toFixed(2);

// Preço, nome e estoque saem do catálogo; do navegador só vêm peça, tamanho e quantidade
const readItems = (list) => {
    if (!Array.isArray(list) || !list.length || list.length > 40) return null;
    const lines = new Map();
    for (const item of list) {
        const product = products.find(p => p.id === item?.id);
        const quantity = item?.quantity;
        if (!product || !Number.isInteger(quantity) || quantity < 1) return null;
        if (product.isSoldOut || !product.sizes.includes(item.size) || (product.sizesOutOfStock || []).includes(item.size)) return null;
        const key = `${product.id}|${item.size}`;
        const line = lines.get(key) || { product, size: item.size, quantity: 0 };
        line.quantity += quantity;
        if (line.quantity > MAX_QUANTITY) return null;
        lines.set(key, line);
    }
    return [...lines.values()];
};

export const onRequestGet = ({ env }) => json({ active: canSell(env) });

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse('O pagamento está fora do ar no momento.', 503);

    const lines = readItems(body.items);
    if (!lines) return refuse('Uma peça da sacola mudou ou esgotou. Confira a sacola e tente de novo.', 409);

    const customer = {
        name: text(body.customer?.name, 80),
        email: text(body.customer?.email, 120).toLowerCase(),
        phone: digits(body.customer?.phone),
        cep: digits(body.customer?.cep),
        address: text(body.customer?.address, 160),
        city: text(body.customer?.city, 160)
    };
    const note = text(body.note, 240);
    if (customer.name.length < 3 || !/^\d{10,11}$/.test(customer.phone) || customer.address.length < 5) {
        return refuse('Confira nome, WhatsApp e endereço.');
    }
    if (!EMAIL.test(customer.email)) return refuse('Confira o e-mail.');
    const zone = findShipping(customer.cep);
    if (!zone) return refuse('Confira o CEP: não encontramos essa região.');

    const db = await openDb(env);
    if (await overLimit(env, db, 'pagamento', clientAddress(request), 20, 60)) return refuse(TOO_MANY, 429);

    const account = await currentCustomer(env, db, request);
    const pieces = lines.reduce((sum, { product, quantity }) => sum + Math.round(product.price * 100) * quantity, 0);
    const shipping = hasFreeShipping(pieces / 100, lines.map(line => line.product.id)) ? 0 : zone.price;
    const discount = body.usePoints === true && account
        ? findDiscount(await pointsOf(db, account.id), pieces / 100)
        : { points: 0, value: 0 };
    const charged = pieces - discount.value * 100;
    const total = charged + Math.round(shipping * 100);
    // O cliente viu um total na tela: se o valor mudou desde então, ele precisa saber antes de pagar
    if (Number.isFinite(body.total) && Math.round(body.total * 100) !== total) {
        return refuse('O valor do pedido mudou. Atualize a página e confira a sacola.', 409);
    }

    const code = createCode();
    const now = Date.now();
    // Pedido que ninguém pagou em 30 dias sai do banco, com os dados da pessoa junto
    await db.prepare("DELETE FROM orders WHERE payment IN ('aguardando', 'recusado') AND updated_at < ?").bind(now - 30 * DAY).run();
    // O saldo é conferido dentro da própria gravação: dois pedidos ao mesmo tempo não gastam os mesmos pontos
    const { meta } = await db.prepare(`INSERT INTO orders
        (code, user_id, created_at, updated_at, payment, phone_hash, total, points_earned, points_used, data)
        SELECT ?3, ?2, ?4, ?4, 'aguardando', ?5, ?6, ?7, ?8, ?9 WHERE ?8 = 0 OR ${POINTS_BALANCE} >= ?8`)
        .bind(
            reservedSince(), account?.id ?? null, code, now, await hashFor(env, 'telefone', customer.phone), total,
            Math.floor(charged / 100 * store.loyalty.pointsPerReal), discount.points,
            await seal(env, code, {
                customer,
                note,
                shipping,
                discount: discount.value,
                items: lines.map(({ product, size, quantity }) => ({ id: product.id, name: product.name, size, quantity, price: product.price }))
            })
        ).run();
    if (!meta.changes) return refuse('Seus pontos mudaram. Atualize a página e tente de novo.', 409);

    const { origin } = new URL(request.url);
    const count = lines.reduce((sum, line) => sum + line.quantity, 0);
    const shippingCents = Math.round(shipping * 100);
    // O Mercado Pago não aceita item negativo: com desconto, as peças vão somadas em uma linha
    const items = discount.value ? [{
        external_code: code,
        title: `Pedido ${code}: ${count} ${count === 1 ? 'peça' : 'peças'}, com desconto de pontos`,
        category_id: 'fashion',
        quantity: 1,
        unit_price: money(charged)
    }] : lines.map(({ product, size, quantity }) => ({
        external_code: `${product.id}-${size}`.slice(0, 30),
        title: `${product.name}, tamanho ${size}`,
        picture_url: `${origin}/${product.images[product.printSide].src}`,
        category_id: 'fashion',
        quantity,
        unit_price: money(Math.round(product.price * 100))
    }));
    if (shipping > 0) {
        items.push({ external_code: 'frete', title: `Frete, ${zone.name}`, quantity: 1, unit_price: money(shippingCents) });
    }

    const back = `${origin}/pedidos`;
    const [firstName, ...otherNames] = customer.name.split(/\s+/);
    const days = (discount.points ? PAY_TIME_WITH_POINTS : PAY_TIME) / DAY;
    let url = null;
    let mpId = null;
    try {
        const response = await fetch('https://api.mercadopago.com/v1/orders', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
                'Content-Type': 'application/json',
                'X-Idempotency-Key': crypto.randomUUID()
            },
            body: JSON.stringify({
                type: 'online',
                processing_mode: 'manual',
                capture_mode: 'automatic_async',
                total_amount: money(total),
                external_reference: code,
                description: `Pedido ${code} na DREVIK`,
                expiration_time: `P${days}D`,
                items,
                payer: {
                    email: customer.email,
                    first_name: firstName,
                    ...(otherNames.length ? { last_name: otherNames.join(' ') } : {}),
                    phone: { area_code: customer.phone.slice(0, 2), number: customer.phone.slice(2) },
                    address: { zip_code: customer.cep, street_name: customer.address.slice(0, 100) }
                },
                config: {
                    statement_descriptor: 'DREVIK',
                    payment_method: { max_installments: store.maxInstallments },
                    online: { success_url: back, pending_url: back, failure_url: back, auto_return: 'approved' }
                }
            }),
            signal: AbortSignal.timeout(12000)
        });
        const data = await response.json().catch(() => null);
        if (response.ok && /^https:/.test(data?.checkout_url || '') && data.id) {
            url = data.checkout_url;
            mpId = String(data.id).toUpperCase();
        } else {
            // O motivo aparece nos registros da Cloudflare, sem dados do cliente
            console.error('Mercado Pago recusou a cobrança', response.status, JSON.stringify((data?.errors || []).map(({ code: reason }) => reason)));
        }
    } catch (error) {
        console.error('Mercado Pago não respondeu', error.name);
    }

    if (!url) {
        await db.prepare('DELETE FROM orders WHERE code = ?').bind(code).run();
        return refuse('Não foi possível abrir o pagamento. Tente de novo em alguns minutos.', 502);
    }
    await db.prepare('UPDATE orders SET pay_url = ?, mp_id = ? WHERE code = ?').bind(url, mpId, code).run();
    if (account) await saveCustomerData(env, db, { ...account, cep: customer.cep, address: customer.address });
    return json({ url, code });
};
