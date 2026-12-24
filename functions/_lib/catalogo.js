// =========================================
// DREVIK — CATÁLOGO DA LOJA
// products.js traz as peças de fábrica. O que o painel muda fica no banco, em cima delas:
// se o banco falhar, a loja continua abrindo com as peças de products.js.
// =========================================
import '../../products.js';
import { DAY, seal, text, unseal } from './base.js';

const seed = globalThis.DREVIK_CATALOG;
const HOUR = 60 * 60 * 1000;
const SHOP_ID = 'loja';
export const SIZES = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', '2XGG'];
export const PHOTO_SLOTS = ['frente', 'costas', 'frenteFlat', 'costasFlat'];

// O texto do painel entra no HTML da loja: sem <, > e aspas retas, não há como virar código
export const tidy = (value, max) => text(value, max).replace(/[<>`]/g, '').replace(/"/g, '”').replace(/\\/g, '/');

// =========================================
// REGRAS E DADOS DA LOJA
// =========================================
const SHOP_DEFAULTS = {
    notice: '', noticeLink: '',
    company: '', document: '', address: '', instagram: 'https://www.instagram.com/drevik.co/',
    freeShippingMin: seed.store.freeShippingMin,
    maxInstallments: seed.store.maxInstallments,
    ...seed.store.loyalty,
    zonePrices: {},
    lowStock: 3, showLeft: true,
    ownerEmail: '', feePercent: 0, monthGoal: 0
};
export const zoneNames = seed.zones.map(({ name, price }) => ({ name, price }));

const readShop = async (env, row) => ({ ...SHOP_DEFAULTS, ...(row ? await unseal(env, SHOP_ID, row.data) : {}) });
export const loadShop = async (env, db) => readShop(env, await db.prepare('SELECT data FROM settings WHERE id = ?').bind(SHOP_ID).first());

const number = (value, min, max) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= min && parsed <= max ? Math.round(parsed * 100) / 100 : null;
};
const whole = (value, min, max) => {
    const parsed = number(value, min, max);
    return Number.isInteger(parsed) ? parsed : null;
};
const siteLink = (value) => {
    const link = text(value, 200);
    return /^(?:[a-z-]+\.html(?:[?#][\w=&#-]*)?|https:\/\/[^\s"'<>]+)$/.test(link) ? link : '';
};

// Devolve o que precisa ser corrigido, ou null quando salvou
export const saveShop = async (env, db, input) => {
    const shop = {
        notice: tidy(input.notice, 120), noticeLink: siteLink(input.noticeLink),
        company: tidy(input.company, 120), document: tidy(input.document, 20), address: tidy(input.address, 200),
        instagram: siteLink(input.instagram), ownerEmail: text(input.ownerEmail, 120).toLowerCase(),
        freeShippingMin: number(input.freeShippingMin, 1, 100000), maxInstallments: whole(input.maxInstallments, 1, 12),
        pointsPerReal: number(input.pointsPerReal, 0, 100), pointsBlock: whole(input.pointsBlock, 1, 100000),
        blockValue: number(input.blockValue, 0, 10000), maxShare: number(input.maxShare, 0, 0.9),
        lowStock: whole(input.lowStock, 0, 100), showLeft: input.showLeft === true,
        feePercent: number(input.feePercent, 0, 30), monthGoal: number(input.monthGoal ?? 0, 0, 1e7), zonePrices: {}
    };
    if (input.noticeLink && !shop.noticeLink) return 'O link do aviso precisa ser uma página da loja (shop.html) ou começar com https://.';
    if (input.instagram && !shop.instagram.startsWith('https://www.instagram.com/')) return 'O Instagram precisa começar com https://www.instagram.com/.';
    if (shop.document && ![11, 14].includes(shop.document.replace(/\D/g, '').length)) return 'Confira o CNPJ ou CPF da empresa.';
    if (shop.ownerEmail && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(shop.ownerEmail)) return 'Confira o e-mail que recebe os avisos.';
    for (const { name } of seed.zones) {
        shop.zonePrices[name] = number(input.zonePrices?.[name], 0, 1000);
        if (shop.zonePrices[name] === null) return `Confira o frete de ${name}.`;
    }
    const wrong = Object.entries(shop).find(([, value]) => value === null);
    if (wrong) return 'Confira os números: um deles está fora do permitido.';
    await db.prepare('INSERT INTO settings (id, data) VALUES (?1, ?2) ON CONFLICT (id) DO UPDATE SET data = ?2')
        .bind(SHOP_ID, await seal(env, SHOP_ID, shop)).run();
    return null;
};

// =========================================
// PEÇAS
// =========================================
// Quantas peças estão presas em pedidos que ainda podem ser pagos: uma hora para quem só abriu
// o pagamento, e o prazo todo para quem já gerou o Pix ou o boleto
export const RESERVED = `SELECT i.product_id, i.size, SUM(i.quantity) AS held FROM order_items i JOIN orders o ON o.code = i.code
    WHERE i.taken = 0 AND ((o.payment = 'aguardando' AND o.payment_id IS NOT NULL AND o.created_at > ?1)
        OR (o.payment IN ('aguardando', 'recusado') AND o.created_at > ?2)) GROUP BY i.product_id, i.size`;
export const reservedTimes = (now = Date.now()) => [now - 8 * DAY, now - HOUR];

const promotionOf = ({ promo }, now) => (promo && now >= promo.from && now < promo.until ? promo : null);

const mergeProducts = (rows, stockRows, heldRows, reviewRows, shop, now) => {
    const saved = new Map(rows.map(row => [row.id, row]));
    const held = new Map(heldRows.map(row => [`${row.product_id}|${row.size}`, row.held]));
    const reviews = new Map(reviewRows.map(row => [row.product_id, { count: row.count, average: Math.round(row.average * 10) / 10 }]));
    const stock = {};
    stockRows.forEach(({ product_id: id, size, quantity }) => {
        (stock[id] ??= {})[size] = { quantity, held: held.get(`${id}|${size}`) || 0 };
    });
    const list = seed.products.map((product, i) => ({ ...product, position: i, active: true, home: true, seed: true, removed: false, ...JSON.parse(saved.get(product.id)?.data || '{}') }));
    rows.filter(row => !seed.products.some(({ id }) => id === row.id)).forEach(row => list.push({ position: 999, ...JSON.parse(row.data), id: row.id, seed: false }));
    return list.filter(product => !product.removed).sort((a, b) => a.position - b.position).map(product => {
        const counted = stock[product.id] || {};
        const leftOf = (size) => (counted[size] ? counted[size].quantity - counted[size].held : null);
        const sizesOutOfStock = product.sizes.filter(size => (counted[size] ? leftOf(size) <= 0 : (product.sizesOutOfStock || []).includes(size)));
        const promotion = promotionOf(product, now);
        return {
            ...product,
            ...(promotion ? { price: promotion.price, oldPrice: product.price } : {}),
            basePrice: product.price,
            baseOldPrice: product.oldPrice || null,
            baseOut: product.sizesOutOfStock || [],
            baseSoldOut: Boolean(product.isSoldOut),
            sizesOutOfStock,
            isSoldOut: Boolean(product.isSoldOut) || sizesOutOfStock.length === product.sizes.length,
            stock: counted,
            left: Object.fromEntries(product.sizes.map(size => [size, leftOf(size)]).filter(([, left]) => left !== null && left > 0 && left <= shop.lowStock)),
            reviews: reviews.get(product.id) || null,
            visible: product.active && !(product.launchAt > now)
        };
    });
};

export const loadCatalog = async (env, db) => {
    const now = Date.now();
    const [rows, stock, held, reviews, settings] = await db.batch([
        db.prepare('SELECT id, data FROM products'),
        db.prepare('SELECT product_id, size, quantity FROM stock WHERE quantity IS NOT NULL'),
        db.prepare(RESERVED).bind(...reservedTimes(now)),
        db.prepare("SELECT product_id, COUNT(*) AS count, AVG(rating) AS average FROM reviews WHERE status = 'publicada' GROUP BY product_id"),
        db.prepare('SELECT data FROM settings WHERE id = ?').bind(SHOP_ID)
    ]);
    const shop = await readShop(env, settings.results[0]);
    const all = mergeProducts(rows.results, stock.results, held.results, reviews.results, shop, now);
    const store = {
        freeShippingMin: shop.freeShippingMin, maxInstallments: shop.maxInstallments,
        loyalty: { pointsPerReal: shop.pointsPerReal, pointsBlock: shop.pointsBlock, blockValue: shop.blockValue, maxShare: shop.maxShare }
    };
    const zones = seed.zones.map(zone => ({ ...zone, price: shop.zonePrices[zone.name] ?? zone.price }));
    return {
        all, shop, store, zones,
        products: all.filter(({ visible }) => visible),
        findShipping: (cep) => seed.findShipping(cep, zones),
        findDiscount: (points, subtotal) => seed.findDiscount(points, subtotal, store.loyalty)
    };
};

// O que vai para o navegador de quem visita: custo, estoque exato e agenda ficam de fora
const PUBLIC = ['id', 'slug', 'ink', 'print', 'studio', 'name', 'price', 'oldPrice', 'category', 'tagline', 'step', 'story', 'printSide', 'isNew', 'isSoldOut',
    'colors', 'sizes', 'sizesOutOfStock', 'images', 'description', 'details', 'fabric', 'model', 'home', 'reviews'];
export const publicCatalog = ({ products, shop, store, zones }) => ({
    products: products.map(product => ({
        ...Object.fromEntries(PUBLIC.filter(key => product[key] !== undefined && product[key] !== null).map(key => [key, product[key]])),
        ...(shop.showLeft ? { left: product.left } : {})
    })),
    store,
    zones: Object.fromEntries(zones.map(({ name, price }) => [name, price])),
    shop: Object.fromEntries(['notice', 'noticeLink', 'company', 'document', 'address', 'instagram'].map(key => [key, shop[key]]))
});

const lines = (value, count, size) => (Array.isArray(value) ? value : []).map(item => tidy(item, size)).filter(Boolean).slice(0, count);
const fraction = (value) => number(value, 0, 1);
const HEX = /^#[0-9a-f]{6}$/i;
const time = (value) => (Number.isInteger(value) && value > 0 && value < 4e12 ? value : null);

const readPhoto = (input, old, name, slot) => {
    if (!input && !old) return null;
    const src = /^foto\/colecao\/[a-f0-9]{24}\.webp$/.test(input?.src || '') ? input.src : old?.src;
    if (!src) return null;
    const changed = src !== old?.src;
    const wall = Array.isArray(input?.fundo) && [1, 6].includes(input.fundo.length) && input.fundo.every(color => HEX.test(color)) ? input.fundo : changed ? undefined : old?.fundo;
    const target = Array.isArray(input?.estampa) && input.estampa.length === 3 && input.estampa.every(value => fraction(value) !== null) ? input.estampa.map(fraction) : old?.estampa || [0.5, 0.45, 0.35];
    return {
        src,
        alt: tidy(input?.alt, 160) || (changed ? `${name} - ${slot.startsWith('frente') ? 'frente' : 'costas'} ${slot.endsWith('Flat') ? 'da peça' : 'no modelo'}` : old.alt),
        ...(wall ? { fundo: wall } : {}),
        ...(!changed && old.cortada ? { cortada: true } : {}),
        estampa: target
    };
};

const slugOf = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

export const saveProduct = async (env, db, input) => {
    const { all } = await loadCatalog(env, db);
    const old = all.find(({ id }) => id === input.id);
    if (input.id && !old) return { reason: 'Esta peça não existe mais. Atualize o painel.' };

    const name = tidy(input.name, 60);
    const price = number(input.price, 1, 100000);
    const oldPrice = input.oldPrice ? number(input.oldPrice, 1, 100000) : null;
    const sizes = SIZES.filter(size => Array.isArray(input.sizes) && input.sizes.includes(size));
    const colors = (Array.isArray(input.colors) ? input.colors : []).map(color => ({ name: tidy(color?.name, 30), hex: String(color?.hex || '') })).filter(color => color.name && HEX.test(color.hex)).slice(0, 6);
    if (name.length < 2) return { reason: 'Escreva o nome da peça.' };
    if (price === null) return { reason: 'Confira o preço.' };
    if (input.oldPrice && (oldPrice === null || oldPrice <= price)) return { reason: 'O preço antigo precisa ser maior que o preço atual.' };
    if (!sizes.length) return { reason: 'Escolha pelo menos um tamanho.' };
    if (!colors.length) return { reason: 'Escolha a cor da peça.' };
    if (!['oversized', 'regular'].includes(input.category)) return { reason: 'Escolha a modelagem.' };

    let promo = null;
    if (input.promo) {
        promo = { price: number(input.promo.price, 1, 100000), from: time(input.promo.from), until: time(input.promo.until) };
        if (promo.price === null || promo.price >= price) return { reason: 'O preço da promoção precisa ser menor que o preço normal.' };
        if (!promo.from || !promo.until || promo.until <= promo.from) return { reason: 'Confira o começo e o fim da promoção.' };
    }

    const images = {};
    for (const slot of PHOTO_SLOTS) {
        const photo = readPhoto(input.images?.[slot], old?.images?.[slot], name, slot);
        if (photo) images[slot] = photo;
    }
    const active = input.active === true;
    const printSide = input.printSide === 'frente' ? 'frente' : 'costas';
    if (active && !(images.frente && images.costas)) return { reason: 'Para aparecer na loja, a peça precisa da foto de frente e da de costas.' };

    let slug = old?.slug;
    if (!slug) {
        const base = slugOf(name).replace(/-tee$/, '') || 'peca';
        const taken = new Set([...seed.products.map(product => product.slug), ...(await db.prepare('SELECT id FROM products').all()).results.map(({ id }) => id.replace(/-tee$/, ''))]);
        slug = base;
        for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
    }
    const wall = images[printSide]?.fundo?.[2] || old?.studio?.floor || '#ece8df';
    const product = {
        slug, name, price, oldPrice, promo, category: input.category, printSide, active, colors, sizes, images,
        tagline: tidy(input.tagline, 80), step: tidy(input.step, 24) || name, story: tidy(input.story, 240),
        description: lines(input.description, 12, 900), details: lines(input.details, 12, 120),
        fabric: lines(input.fabric, 12, 160), model: tidy(input.model, 120),
        isNew: input.isNew === true, isSoldOut: input.isSoldOut === true, home: input.home === true,
        launchAt: time(input.launchAt), cost: number(input.cost || 0, 0, 100000) ?? 0,
        position: old?.position ?? all.length,
        sizesOutOfStock: old ? old.baseOut.filter(size => sizes.includes(size)) : [],
        ...(old?.seed ? {} : { studio: { backdrop: wall, floor: wall, fade: '8%', ratio: '4 / 5' }, print: { cx: 0.5, cy: 0.45, h: 0.35, rot: 0, art: 1 } }),
        ...(/^foto\/tinta\/[a-f0-9]{24}\.webp$/.test(input.ink || '') ? { ink: input.ink } : old?.ink ? { ink: old.ink } : {})
    };
    const id = old?.id || `${slug}-tee`;
    await db.prepare('INSERT INTO products (id, updated_at, data) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET updated_at = ?2, data = ?3')
        .bind(id, Date.now(), JSON.stringify(product)).run();
    return { id };
};

const patch = async (db, id, change) => {
    const row = await db.prepare('SELECT data FROM products WHERE id = ?').bind(id).first();
    return db.prepare('INSERT INTO products (id, updated_at, data) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET updated_at = ?2, data = ?3')
        .bind(id, Date.now(), JSON.stringify({ ...JSON.parse(row?.data || '{}'), ...change }));
};

// Os pedidos antigos guardam nome e preço da peça, então continuam inteiros
export const removeProduct = async (env, db, id) => {
    const { all } = await loadCatalog(env, db);
    const product = all.find(item => item.id === id);
    if (!product) return 'Esta peça não existe mais.';
    if (all.length === 1) return 'A loja precisa de pelo menos uma peça.';
    await db.batch([
        product.seed ? await patch(db, id, { removed: true }) : db.prepare('DELETE FROM products WHERE id = ?').bind(id),
        db.prepare('DELETE FROM stock WHERE product_id = ?').bind(id),
        db.prepare('DELETE FROM waitlist WHERE product_id = ?').bind(id)
    ]);
    if (!product.seed) await dropUnusedPhotos(env, db);
    return null;
};

export const orderProducts = async (env, db, ids) => {
    const { all } = await loadCatalog(env, db);
    if (!Array.isArray(ids) || ids.length !== all.length || !all.every(({ id }) => ids.includes(id))) return 'A lista de peças mudou. Atualize o painel.';
    await db.batch(await Promise.all(ids.map((id, position) => patch(db, id, { position }))));
    return null;
};

export const showProduct = async (env, db, id, active) => {
    const { all } = await loadCatalog(env, db);
    const product = all.find(item => item.id === id);
    if (!product) return 'Esta peça não existe mais.';
    if (active && !(product.images.frente && product.images.costas)) return 'Falta a foto de frente ou a de costas.';
    await (await patch(db, id, { active })).run();
    return null;
};

// Foto enviada que nenhuma peça usa sai do banco depois de um dia
export const dropUnusedPhotos = async (env, db) => {
    const { results } = await db.prepare('SELECT data FROM products').all();
    const used = [...new Set(results.flatMap(({ data }) => data.match(/foto\/(?:colecao|tinta)\/[a-f0-9]{24}/g) || []).map(path => path.slice(-24)))];
    const old = (await db.prepare("SELECT DISTINCT id FROM photos WHERE owner = 'loja' AND created_at < ?").bind(Date.now() - DAY).all()).results.map(({ id }) => id).filter(id => !used.includes(id)).slice(0, 20);
    if (old.length) await db.batch(old.map(id => db.prepare('DELETE FROM photos WHERE id = ?').bind(id)));
};
