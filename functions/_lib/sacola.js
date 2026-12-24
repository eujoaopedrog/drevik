// =========================================
// DREVIK — PEÇAS DA SACOLA
// =========================================
const MAX_QUANTITY = 10;

// Preço, nome e estoque saem do catálogo; do navegador só vêm peça, tamanho e quantidade
export const readItems = (list, products) => {
    if (!Array.isArray(list) || !list.length || list.length > 40) return null;
    const lines = new Map();
    for (const item of list) {
        const product = products.find(p => p.id === item?.id);
        const quantity = item?.quantity;
        if (!product || !Number.isInteger(quantity) || quantity < 1) return null;
        if (product.isSoldOut || !product.sizes.includes(item.size) || (product.sizesOutOfStock || []).includes(item.size)) return null;
        const key = `${product.id}|${item.size}`;
        const line = lines.get(key) || { product, size: item.size, quantity: 0 };
        line.quantity += quantity;
        // Tamanho com estoque contado não passa do que sobrou
        const counted = product.stock?.[item.size];
        if (line.quantity > MAX_QUANTITY || (counted && line.quantity > counted.quantity - counted.held)) return null;
        lines.set(key, line);
    }
    return [...lines.values()];
};

// Total das peças, em centavos
export const piecesTotal = (lines) => lines.reduce((sum, { product, quantity }) => sum + Math.round(product.price * 100) * quantity, 0);
