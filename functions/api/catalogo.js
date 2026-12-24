// =========================================
// DREVIK — CATÁLOGO PARA O NAVEGADOR (Cloudflare Pages Function)
// GET /api/catalogo  script que atualiza as peças de products.js com o que está no banco
// Fica 20 segundos na memória da Cloudflare: uma visita não espera pelo banco.
// =========================================
import { hasDatabase, openDb } from '../_lib/base.js';
import { wakeAutomations } from '../_lib/automacoes.js';
import { loadCatalog, publicCatalog } from '../_lib/catalogo.js';

const FRESH = 20 * 1000;

const build = async (env, db) => {
    const data = JSON.stringify(publicCatalog(await loadCatalog(env, db))).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
    return new Response(`DREVIK_APPLY(${data});`, {
        headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=600', 'X-Feito': String(Date.now()) }
    });
};
export const catalogKey = (request) => new Request(new URL('/api/catalogo', request.url));

export const onRequestGet = async (context) => {
    const { request, env, data } = context;
    // O navegador sempre pergunta de novo; quem guarda é a Cloudflare
    data.cache = 'public, max-age=0, must-revalidate';
    const script = (body) => new Response(body, { headers: { 'Content-Type': 'text/javascript; charset=utf-8' } });
    if (!hasDatabase(env)) return script('/* sem banco: valem as peças de products.js */');
    const cache = globalThis.caches?.default;
    const key = catalogKey(request);
    const saved = await cache?.match(key);
    const renew = async () => {
        const db = await openDb(env);
        const fresh = await build(env, db);
        await cache?.put(key, fresh.clone());
        return { db, fresh };
    };
    if (saved) {
        if (Date.now() - Number(saved.headers.get('X-Feito')) > FRESH) {
            context.waitUntil(renew().then(({ db }) => wakeAutomations(context, db)).catch(error => console.error('Catálogo', error.message)));
        }
        return script(saved.body);
    }
    try {
        const { db, fresh } = await renew();
        wakeAutomations(context, db);
        return script(fresh.body);
    } catch (error) {
        console.error('Catálogo', error.message);
        return script('/* banco fora do ar: valem as peças de products.js */');
    }
};
