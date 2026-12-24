// =========================================
// DREVIK — LINK CURTO DA PEÇA (Cloudflare Pages Function)
// GET /peca/<peça>  traz a foto e o nome para a prévia das conversas e leva à página da peça.
// Se o banco falhar, valem as páginas prontas da pasta peca/.
// =========================================
import { hasDatabase, openDb } from '../_lib/base.js';
import { loadCatalog } from '../_lib/catalogo.js';

const SITE = 'https://drevik.com.br';
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export const onRequestGet = async (context) => {
    const { env, params } = context;
    const slug = String([params.slug].flat()[0] || '').replace(/\.html$/, '');
    let product = null;
    try {
        if (hasDatabase(env) && /^[a-z0-9-]{2,60}$/.test(slug)) product = (await loadCatalog(env, await openDb(env))).products.find(item => item.slug === slug);
    } catch (error) {
        console.error('Link da peça', error.message);
    }
    if (!product) return context.next();
    const page = `${SITE}/product.html?id=${product.id}`;
    const photo = product.images[product.printSide].src;
    const image = `${SITE}/${photo.startsWith('foto/') ? photo.replace('/colecao/', '/galeria/1200/') : `img/og/${product.slug}.jpg`}`;
    const text = safe(product.story || product.tagline || 'Camiseta DREVIK.');
    return new Response(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${safe(product.name)} | DREVIK</title>
<meta name="description" content="${text}">
<link rel="canonical" href="${page}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="DREVIK">
<meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${safe(product.name)} | DREVIK">
<meta property="og:description" content="${text}">
<meta property="og:url" content="${SITE}/peca/${product.slug}.html">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=/product.html?id=${product.id}">
</head>
<body><p><a href="/product.html?id=${product.id}">Ver a ${safe(product.name)}</a></p></body>
</html>`, {
        headers: {
            'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
            'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'Strict-Transport-Security': 'max-age=31536000'
        }
    });
};
