// =========================================
// DREVIK — ESTOQUE
// Tamanho sem quantidade cadastrada não é contado: vende como antes, até alguém contar.
// =========================================
import { RESERVED, SIZES, reservedTimes } from './catalogo.js';
import { text } from './base.js';

const move = (db, { product, size, change, reason, code = null }) => db.prepare('INSERT INTO stock_moves (at, product_id, size, change, reason, code) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), product, size, change, reason, code);

// Peça que ficou sem saldo por causa deste pedido: dois pedidos ao mesmo tempo não levam a última
export const oversold = async (db, code) => {
    const { results } = await db.prepare(`SELECT i.product_id FROM order_items i
        JOIN stock s ON s.product_id = i.product_id AND s.size = i.size AND s.quantity IS NOT NULL
        LEFT JOIN (${RESERVED}) h ON h.product_id = i.product_id AND h.size = i.size
        WHERE i.code = ?3 AND s.quantity - COALESCE(h.held, 0) < 0`).bind(...reservedTimes(), code).all();
    return results.length > 0;
};

export const itemStatements = (db, code, lines) => lines.map(({ product, size, quantity }) =>
    db.prepare('INSERT INTO order_items (code, product_id, size, quantity) VALUES (?, ?, ?, ?)').bind(code, product.id, size, quantity));

// Baixa o estoque de um pedido pago, uma vez só: "taken" muda na mesma gravação
export const takeStock = async (db, code) => {
    const pending = await db.prepare('SELECT 1 FROM order_items WHERE code = ? AND taken = 0 LIMIT 1').bind(code).first();
    if (!pending) return;
    await db.batch([
        db.prepare(`INSERT INTO stock_moves (at, product_id, size, change, reason, code)
            SELECT ?1, i.product_id, i.size, -i.quantity, 'Venda', i.code FROM order_items i
            JOIN stock s ON s.product_id = i.product_id AND s.size = i.size AND s.quantity IS NOT NULL
            WHERE i.code = ?2 AND i.taken = 0`).bind(Date.now(), code),
        db.prepare(`UPDATE stock SET quantity = quantity - (SELECT SUM(i.quantity) FROM order_items i WHERE i.code = ?1 AND i.taken = 0 AND i.product_id = stock.product_id AND i.size = stock.size)
            WHERE quantity IS NOT NULL AND EXISTS (SELECT 1 FROM order_items i WHERE i.code = ?1 AND i.taken = 0 AND i.product_id = stock.product_id AND i.size = stock.size)`).bind(code),
        db.prepare('UPDATE order_items SET taken = 1 WHERE code = ? AND taken = 0').bind(code)
    ]);
};

// Peça devolvida que voltou para a prateleira
export const returnStock = async (db, code) => {
    const order = await db.prepare("SELECT payment FROM orders WHERE code = ?").bind(code).first();
    if (order?.payment !== 'devolvido') return 'Só dá para devolver ao estoque as peças de um pedido devolvido.';
    const pending = await db.prepare('SELECT 1 FROM order_items WHERE code = ? AND taken = 1 LIMIT 1').bind(code).first();
    if (!pending) return 'As peças deste pedido já voltaram, ou são de antes do controle de estoque.';
    await db.batch([
        db.prepare(`INSERT INTO stock_moves (at, product_id, size, change, reason, code)
            SELECT ?1, i.product_id, i.size, i.quantity, 'Devolução', i.code FROM order_items i
            JOIN stock s ON s.product_id = i.product_id AND s.size = i.size AND s.quantity IS NOT NULL
            WHERE i.code = ?2 AND i.taken = 1`).bind(Date.now(), code),
        db.prepare(`UPDATE stock SET quantity = quantity + (SELECT SUM(i.quantity) FROM order_items i WHERE i.code = ?1 AND i.taken = 1 AND i.product_id = stock.product_id AND i.size = stock.size)
            WHERE quantity IS NOT NULL AND EXISTS (SELECT 1 FROM order_items i WHERE i.code = ?1 AND i.taken = 1 AND i.product_id = stock.product_id AND i.size = stock.size)`).bind(code),
        db.prepare('UPDATE order_items SET taken = 2 WHERE code = ? AND taken = 1').bind(code)
    ]);
    return null;
};

// "add" soma ou tira; "set" troca pela contagem nova; null para de contar
export const changeStock = async (db, products, list) => {
    if (!Array.isArray(list) || !list.length || list.length > 60) return 'Nada para salvar.';
    const statements = [];
    for (const { id, size, set, add, reason } of list) {
        const product = products.find(item => item.id === id);
        if (!product || !SIZES.includes(size) || !product.sizes.includes(size)) return 'Uma peça ou tamanho mudou. Atualize o painel.';
        const now = product.stock[size]?.quantity ?? null;
        if (set === null) {
            statements.push(db.prepare('DELETE FROM stock WHERE product_id = ? AND size = ?').bind(id, size));
            continue;
        }
        const value = set !== undefined ? set : add;
        if (!Number.isInteger(value) || Math.abs(value) > 100000 || (set !== undefined && set < 0)) return 'Confira a quantidade.';
        const why = text(reason, 60).replace(/[<>]/g, '') || (set !== undefined ? 'Contagem' : value > 0 ? 'Entrada' : 'Saída');
        // A diferença é somada no banco: uma venda que entre agora não se perde
        const change = set !== undefined ? set - (now ?? 0) : value;
        if (!change && now !== null) continue;
        statements.push(
            db.prepare(`INSERT INTO stock (product_id, size, quantity) VALUES (?1, ?2, ?3)
                ON CONFLICT (product_id, size) DO UPDATE SET quantity = COALESCE(quantity, 0) + ?3, warned = 0`).bind(id, size, change),
            move(db, { product: id, size, change, reason: why })
        );
    }
    if (statements.length) await db.batch(statements);
    return null;
};
