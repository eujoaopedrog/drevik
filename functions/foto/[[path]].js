// =========================================
// DREVIK — FOTOS ENVIADAS PELO PAINEL (Cloudflare Pages Function)
// GET /foto/colecao/<id>.webp, /foto/colecao/560/<id>.webp, /foto/galeria/1200/<id>.webp...
// O endereço imita o das fotos em img/, então a loja troca o tamanho do mesmo jeito.
// Uma foto nunca muda: outra foto ganha outro número, e esta pode ficar guardada para sempre.
// =========================================
import { hasDatabase, openDb } from '../_lib/base.js';

const HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cross-Origin-Resource-Policy': 'same-site',
    'Strict-Transport-Security': 'max-age=31536000'
};
const missing = () => new Response('', { status: 404, headers: { ...HEADERS, 'Cache-Control': 'no-store' } });

export const onRequestGet = async (context) => {
    const { request, env, params } = context;
    const parts = [params.path].flat();
    const id = String(parts.at(-1)).match(/^([a-f0-9]{24})\.webp$/)?.[1];
    if (!id || !hasDatabase(env)) return missing();
    const cache = globalThis.caches?.default;
    const key = new Request(new URL(new URL(request.url).pathname, request.url));
    const saved = await cache?.match(key);
    if (saved) return saved;
    const db = await openDb(env);
    const row = await db.prepare('SELECT type, data FROM photos WHERE id = ? AND variant = ?').bind(id, parts.slice(0, -1).join('-')).first();
    if (!row) return missing();
    const response = new Response(Uint8Array.from(atob(row.data), c => c.charCodeAt(0)), {
        headers: { ...HEADERS, 'Content-Type': row.type, 'Cache-Control': 'public, max-age=31536000, immutable' }
    });
    if (cache) context.waitUntil(cache.put(key, response.clone()));
    return response;
};
