// =========================================
// DREVIK — ENVIO DE FOTOS (Cloudflare Pages Function)
// POST /api/foto?id=<24 letras>&tamanho=<versão>   com a senha do painel, foto de uma peça
// POST /api/foto?id=<24 letras>&tamanho=avaliacao&chave=<pedido>   foto de quem comprou
// O corpo é a imagem em base64. Só entra WebP ou JPEG de verdade, conferido pelos primeiros bytes.
// =========================================
import { TOO_MANY, canSell, clientAddress, json, openDb, overLimit, refuse } from '../_lib/base.js';
import { NOT_READY, guard } from '../_lib/guarda.js';
import { orderOfKey } from './avaliacao.js';

const VARIANTS = ['colecao', 'colecao-560', 'galeria-160', 'galeria-1200', 'galeria-2000', 'tinta'];
const MAX_SHOP = 1300 * 1024;
const MAX_CUSTOMER = 500 * 1024;

const typeOf = (data) => {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4) return null;
    const start = atob(data.slice(0, 16));
    if (start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP') return 'image/webp';
    return start.startsWith('\xff\xd8\xff') ? 'image/jpeg' : null;
};

const readText = async (request, max) => {
    if (Number(request.headers.get('Content-Length')) > max) return null;
    const reader = request.body?.getReader();
    const decoder = new TextDecoder();
    let body = '';
    for (let part = await reader?.read(); part && !part.done; part = await reader.read()) {
        body += decoder.decode(part.value, { stream: true });
        if (body.length > max) {
            await reader.cancel();
            return null;
        }
    }
    return body;
};

export const onRequestPost = async ({ request, env }) => {
    if (!canSell(env)) return refuse(NOT_READY, 503);
    const params = new URL(request.url).searchParams;
    const id = params.get('id') || '';
    const variant = params.get('tamanho') || '';
    const fromCustomer = variant === 'avaliacao';
    if (!/^[a-f0-9]{24}$/.test(id) || !(fromCustomer || VARIANTS.includes(variant))) return refuse('Foto inválida.');
    const db = await openDb(env);
    // A permissão vem antes de ler a imagem
    let owner = 'loja';
    if (fromCustomer) {
        if (await overLimit(env, db, 'foto', clientAddress(request), 10, 60)) return refuse(TOO_MANY, 429);
        const order = await orderOfKey(env, db, params.get('chave'));
        if (!order) return refuse('Este link de avaliação não vale.', 404);
        owner = order.code;
        const { count } = await db.prepare('SELECT COUNT(*) AS count FROM photos WHERE owner = ?').bind(owner).first();
        if (count >= 6) return refuse('Este pedido já tem fotos demais.', 409);
    } else {
        const denied = await guard(request, env, db);
        if (denied) return denied;
    }
    const data = await readText(request, fromCustomer ? MAX_CUSTOMER : MAX_SHOP);
    if (data === null) return refuse('A foto ficou grande demais. Tente outra.', 413);
    const type = typeOf(data);
    if (!type) return refuse('Este arquivo não é uma foto que a loja aceita.', 415);
    const { meta } = await db.prepare('INSERT INTO photos (id, variant, owner, created_at, type, data) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id, variant) DO NOTHING')
        .bind(id, variant, owner, Date.now(), type, data).run();
    return meta.changes ? json({ ok: true }) : refuse('Esta foto já existe.', 409);
};
