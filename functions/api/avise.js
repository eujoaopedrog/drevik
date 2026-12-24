// =========================================
// DREVIK — AVISE QUANDO VOLTAR (Cloudflare Pages Function)
// POST /api/avise { product, size, email }
// O e-mail fica cifrado, serve para um aviso só e é apagado depois dele.
// =========================================
import { EMAIL, TOO_MANY, clientAddress, hasDatabase, hashFor, json, openDb, overLimit, refuse, seal, text } from '../_lib/base.js';
import { loadCatalog } from '../_lib/catalogo.js';
import { hasEmail } from '../_lib/email.js';

export const onRequestPost = async ({ request, env, data: { body } }) => {
    if (!hasDatabase(env) || !hasEmail(env)) return refuse('Os avisos estão fora do ar no momento.', 503);
    const email = text(body.email, 120).toLowerCase();
    if (!EMAIL.test(email)) return refuse('Confira o e-mail.');
    const db = await openDb(env);
    if (await overLimit(env, db, 'avise', clientAddress(request), 12, 60)) return refuse(TOO_MANY, 429);
    const product = (await loadCatalog(env, db)).products.find(({ id }) => id === body.product);
    if (!product || !product.sizes.includes(body.size)) return refuse('Esta peça ou tamanho não existe mais.', 409);
    if (!product.isSoldOut && !product.sizesOutOfStock.includes(body.size)) return refuse('Este tamanho acabou de voltar. Atualize a página.', 409);
    const id = await hashFor(env, 'avise', `${product.id}|${body.size}|${email}`);
    await db.prepare('INSERT INTO waitlist (id, product_id, size, created_at, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING')
        .bind(id, product.id, body.size, Date.now(), await seal(env, id, { email })).run();
    return json({ ok: true });
};
