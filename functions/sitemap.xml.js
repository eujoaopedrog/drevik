// =========================================
// DREVIK — MAPA DO SITE PARA O GOOGLE (Cloudflare Pages Function)
// As páginas fixas vêm de sitemap.xml; as peças, do banco.
// =========================================
import { hasDatabase, openDb } from './_lib/base.js';
import { loadCatalog } from './_lib/catalogo.js';

export const onRequestGet = async (context) => {
    const fixed = await context.next();
    if (!fixed.ok || !hasDatabase(context.env)) return fixed;
    const page = await fixed.text();
    let body = page;
    try {
        const { products } = await loadCatalog(context.env, await openDb(context.env));
        body = page.replace(/\s*<url><loc>[^<]*product\.html[^<]*<\/loc><\/url>/g, '')
            .replace('</urlset>', `${products.map(({ id }) => `    <url><loc>https://drevik.com.br/product.html?id=${id}</loc></url>\n`).join('')}</urlset>`);
    } catch (error) {
        console.error('Mapa do site', error.message);
    }
    return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
};
