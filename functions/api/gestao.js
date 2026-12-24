// =========================================
// DREVIK — GESTÃO DA LOJA (Cloudflare Pages Function)
// GET  /api/gestao   peças, estoque, cupons, avaliações, visitas, automações e dados da loja
// POST /api/gestao { action, ... }   uma mudança por vez; a lista está em ACTIONS
// Só responde com a senha guardada em PAINEL_SENHA.
// =========================================
import { DAY, canSell, json, openDb, refuse, seal, unseal } from '../_lib/base.js';
import { loadRules, runAutomations, saveRule } from '../_lib/automacoes.js';
import { SIZES, loadCatalog, orderProducts, removeProduct, saveProduct, saveShop, showProduct, tidy, zoneNames } from '../_lib/catalogo.js';
import { couponCode, listCoupons, saveCoupon } from '../_lib/cupons.js';
import { hasEmail } from '../_lib/email.js';
import { changeStock, returnStock } from '../_lib/estoque.js';
import { NOT_READY, guard } from '../_lib/guarda.js';
import { catalogKey } from './catalogo.js';
import { dayOf } from './visita.js';

const NOTES_ID = 'anotacoes';

export const onRequestGet = async ({ request, env }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const db = await openDb(env);
    const denied = await guard(request, env, db);
    if (denied) return denied;
    await runAutomations(env, db).catch(error => console.error('Automações', error.message));
    const { all, shop, zones } = await loadCatalog(env, db);
    const [moves, reviews, waiting, traffic, mails, returned, notes, costs] = (await db.batch([
        db.prepare('SELECT at, product_id, size, change, reason, code FROM stock_moves ORDER BY id DESC LIMIT 120'),
        db.prepare("SELECT * FROM reviews ORDER BY (status = 'nova') DESC, created_at DESC LIMIT 200"),
        db.prepare('SELECT product_id, size, COUNT(*) AS count FROM waitlist GROUP BY product_id, size ORDER BY count DESC'),
        db.prepare('SELECT day, event, item, count FROM traffic WHERE day >= ?').bind(dayOf(Date.now() - 90 * DAY)),
        db.prepare("SELECT kind, COUNT(*) AS count, MAX(at) AS last FROM mails WHERE at > ? AND kind <> 'pulado' GROUP BY kind").bind(Date.now() - 30 * DAY),
        db.prepare("SELECT DISTINCT i.code FROM order_items i JOIN orders o ON o.code = i.code WHERE i.taken = 1 AND o.payment = 'devolvido'"),
        db.prepare('SELECT data FROM settings WHERE id = ?').bind(NOTES_ID),
        db.prepare('SELECT code, cost FROM shipments WHERE cost IS NOT NULL')
    ])).map(({ results }) => results);
    const { rules } = await loadRules(env, db);
    return json({
        products: all, sizes: SIZES, shop: { ...shop, zonePrices: Object.fromEntries(zones.map(({ name, price }) => [name, price])) }, zones: zoneNames,
        moves, waiting, traffic, coupons: await listCoupons(db), rules, email: hasEmail(env),
        reviews: reviews.map(({ created_at: at, product_id: product, ...review }) => ({ ...review, at, product })),
        mails: Object.fromEntries(mails.map(({ kind, count, last }) => [kind, { count, last }])),
        returnable: returned.map(({ code }) => code),
        labelCosts: Object.fromEntries(costs.map(({ code, cost }) => [code, cost / 100])),
        notes: notes[0] ? await unseal(env, NOTES_ID, notes[0].data) : {}
    });
};

// Cada ação devolve o motivo quando não deu certo, ou nada
const ACTIONS = {
    product: ({ env, db, body }) => saveProduct(env, db, body.product || {}),
    show: ({ env, db, body }) => showProduct(env, db, body.id, body.active === true),
    remove: ({ env, db, body }) => removeProduct(env, db, body.id),
    order: ({ env, db, body }) => orderProducts(env, db, body.ids),
    stock: async ({ env, db, body }) => changeStock(db, (await loadCatalog(env, db)).all, body.changes),
    returnStock: ({ db, body }) => returnStock(db, String(body.code ?? '')),
    coupon: ({ db, body }) => saveCoupon(db, body.coupon || {}),
    removeCoupon: async ({ db, body }) => { await db.prepare('DELETE FROM coupons WHERE code = ?').bind(couponCode(body.code)).run(); },
    review: async ({ db, body }) => {
        if (!['publicada', 'escondida'].includes(body.status)) return 'Avaliação inválida.';
        const { meta } = await db.prepare('UPDATE reviews SET status = ?, reply = ? WHERE id = ?').bind(body.status, tidy(body.reply, 400) || null, String(body.id ?? '')).run();
        return meta.changes ? null : 'Esta avaliação não existe mais.';
    },
    removeReview: async ({ db, body }) => {
        const id = String(body.id ?? '');
        await db.batch([db.prepare('DELETE FROM photos WHERE id = (SELECT photo FROM reviews WHERE id = ?)').bind(id), db.prepare('DELETE FROM reviews WHERE id = ?').bind(id)]);
    },
    shop: ({ env, db, body }) => saveShop(env, db, body.shop || {}),
    rule: ({ env, db, body }) => saveRule(env, db, body),
    // Anotação sobre um cliente, só para a loja. A chave é o resumo do telefone.
    note: async ({ env, db, body }) => {
        const phone = String(body.phone ?? '').replace(/\D/g, '');
        if (phone.length < 10 || phone.length > 11) return 'Cliente inválido.';
        const row = await db.prepare('SELECT data FROM settings WHERE id = ?').bind(NOTES_ID).first();
        const notes = row ? await unseal(env, NOTES_ID, row.data) : {};
        const note = tidy(body.note, 300);
        if (note) notes[phone] = note; else delete notes[phone];
        if (Object.keys(notes).length > 1500) return 'Há anotações demais. Apague algumas antes.';
        await db.prepare('INSERT INTO settings (id, data) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET data = ?2').bind(NOTES_ID, await seal(env, NOTES_ID, notes)).run();
    }
};

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const db = await openDb(env);
    const denied = await guard(request, env, db);
    if (denied) return denied;
    if (body.action === 'run') return json(await runAutomations(env, db, { force: true }));
    if (!Object.hasOwn(ACTIONS, String(body.action))) return refuse('Ação desconhecida.');
    const result = await ACTIONS[body.action]({ env, db, body });
    const reason = typeof result === 'string' ? result : result?.reason;
    if (reason) return refuse(reason, 409);
    // A loja mostra a mudança na próxima visita, sem esperar os 20 segundos
    await globalThis.caches?.default?.delete(catalogKey(request));
    return json({ ok: true, ...(result?.id ? { id: result.id } : {}) });
};
