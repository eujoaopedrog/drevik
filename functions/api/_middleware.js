// =========================================
// DREVIK — PORTARIA DA API
// Toda chamada em /api passa por aqui antes de chegar às outras funções.
// =========================================
import { refuse } from '../_lib/base.js';

const MAX_BODY = 16 * 1024;
// A descrição de uma peça é o maior texto que a loja recebe
const MAX_PANEL_BODY = 64 * 1024;

const HEADERS = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Robots-Tag': 'noindex'
};

const readBody = async (request, max) => {
    if (Number(request.headers.get('Content-Length')) > max) return null;
    const reader = request.body?.getReader();
    if (!reader) return '';
    const decoder = new TextDecoder();
    let size = 0;
    let body = '';
    // Para de ler assim que passa do limite, mesmo que o tamanho declarado seja falso
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
        size += part.value.byteLength;
        if (size > max) {
            await reader.cancel();
            return null;
        }
        body += decoder.decode(part.value, { stream: true });
    }
    return body + decoder.decode();
};

const handle = async (context) => {
    const { request, data } = context;
    const { origin, pathname } = new URL(request.url);
    data.body = {};
    if (request.method === 'GET') return context.next();
    if (request.method !== 'POST') return refuse('Método não aceito.', 405);

    // O aviso do Mercado Pago vem de fora; todo o resto só vale a partir do próprio site
    if (pathname !== '/api/aviso') {
        if (request.headers.get('Origin') !== origin) return refuse('Pedido recusado.', 403);
        // A foto vem como texto e é lida em foto.js, só depois de conferir a permissão
        if (/^\/api\/foto\/?$/.test(pathname)) return /^text\/plain\b/i.test(request.headers.get('Content-Type') || '') ? context.next() : refuse('Formato não aceito.', 415);
        if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) return refuse('Formato não aceito.', 415);
    }
    const body = await readBody(request, pathname === '/api/gestao' ? MAX_PANEL_BODY : MAX_BODY);
    if (body === null) return refuse('Pedido grande demais.', 413);
    try {
        data.body = JSON.parse(body || '{}');
    } catch {
        return refuse('Não foi possível ler o pedido.');
    }
    if (!data.body || typeof data.body !== 'object' || Array.isArray(data.body)) return refuse('Não foi possível ler o pedido.');
    return context.next();
};

export const onRequest = async (context) => {
    let response;
    try {
        response = await handle(context);
    } catch (error) {
        // O motivo fica só nos registros da Cloudflare
        console.error('Falha na API', error.message);
        response = refuse('Algo deu errado por aqui. Tente de novo em alguns minutos.', 500);
    }
    const safe = new Response(response.body, response);
    Object.entries(HEADERS).forEach(([name, value]) => safe.headers.set(name, value));
    // Só o catálogo e as avaliações, que são públicos, podem ficar guardados
    if (response.ok && context.data.cache) safe.headers.set('Cache-Control', context.data.cache);
    return safe;
};
