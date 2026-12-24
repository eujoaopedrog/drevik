// =========================================
// DREVIK — MONTAR O SITE
// node ferramentas/montar.mjs   (uma vez antes: npm install dentro de ferramentas/)
// Compacta js/, script.js, products.js e os CSS em min/<versão>/ e aponta as páginas para lá.
// O código para editar continua sendo o original. Rode sempre antes de publicar.
// =========================================
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...parts) => path.join(ROOT, ...parts);
const list = (folder) => fs.readdirSync(at(folder)).filter(name => name.endsWith('.js')).map(name => path.posix.join(folder, name));
const SOURCES = ['script.js', 'products.js', 'style.css', 'painel.css', ...list('js'), ...list('js/lib')];

// Na pasta nova fica tudo lado a lado, dois níveis abaixo da raiz
const move = (code, name) => name.endsWith('.css')
    ? code.replace(/url\("(img|fontes)\//g, 'url("../../$1/')
    : code.replace(/(['"])\.\/js\//g, '$1./').replace(/(['"])\.\/lib\//g, '$1./')
        .replace(/new URL\((['"])\.\.\//g, 'new URL($1../../')
        // A versão já está no nome da pasta
        .replace(/(['"]\.\/[\w-]+\.js)\?v=\d+/g, '$1');

const files = await Promise.all(SOURCES.map(async (name) => {
    const source = move(fs.readFileSync(at(name), 'utf8').replace(/\r\n/g, '\n'), name);
    const css = name.endsWith('.css');
    // script.js e products.js são scripts comuns: os nomes do topo são usados por outros arquivos
    const { code } = await transform(source, { loader: css ? 'css' : 'js', minify: true, charset: 'utf8', target: css ? ['chrome100', 'safari15', 'firefox100'] : 'es2022', legalComments: 'inline' });
    return { name: path.basename(name), code };
}));
if (new Set(files.map(({ name }) => name)).size !== files.length) throw new Error('Dois arquivos com o mesmo nome');

const version = createHash('sha256').update(files.map(({ name, code }) => name + code).join('\0')).digest('hex').slice(0, 10);
const folder = at('min', version);
fs.mkdirSync(folder, { recursive: true });
files.forEach(({ name, code }) => fs.writeFileSync(path.join(folder, name), code));
fs.readdirSync(at('min')).filter(name => /^[0-9a-f]{10}$/.test(name) && name !== version).forEach(name => fs.rmSync(at('min', name), { recursive: true }));

const names = new Set(files.map(({ name }) => name));
fs.readdirSync(ROOT).filter(name => name.endsWith('.html')).forEach((page) => {
    const before = fs.readFileSync(at(page), 'utf8');
    const after = before.replace(/(src|href)="(\/?)(?:js\/lib\/|js\/|min\/[0-9a-f]{10}\/)?([\w-]+\.(?:js|css))(?:\?v=\d+)?"/g,
        (all, attribute, slash, name) => names.has(name) ? `${attribute}="${slash}min/${version}/${name}"` : all);
    if (after !== before) fs.writeFileSync(at(page), after);
});
console.log(`min/${version}: ${files.length} arquivos`);
