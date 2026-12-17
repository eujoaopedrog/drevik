// =========================================
// DREVIK — SCRIPT.JS COMPLETO
// =========================================

// =========================================
// UTILITÁRIOS
// =========================================
const WHATSAPP_NUMBER = '554199463742';
const FREE_SHIPPING_MIN = 299;
const MAX_INSTALLMENTS = 6;

const formatPrice = (price) => `R$ ${price.toFixed(2).replace('.', ',')}`;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const whatsappUrl = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
const findProduct = (id) => PRODUCTS.find(p => p.id === id);
const colors0IsDark = (product) => product.colors[0].name === 'Preto';

const HEART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path></svg>';

// =========================================
// STORAGE
// =========================================
const STORAGE_KEYS = {
    cart: 'drevik_cart',
    wishlist: 'drevik_wishlist'
};

const readList = (key) => {
    try {
        const value = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(value) ? value : [];
    } catch { return []; }
};

const writeList = (key, list) => {
    try {
        localStorage.setItem(key, JSON.stringify(list));
    } catch { /* sem storage, a sacola vale só para esta página */ }
    updateBadges();
};

const getCart = () => readList(STORAGE_KEYS.cart);
const setCart = (cart) => writeList(STORAGE_KEYS.cart, cart);
const getWishlist = () => readList(STORAGE_KEYS.wishlist);
const setWishlist = (list) => writeList(STORAGE_KEYS.wishlist, list);

// Nome, preço e foto vêm sempre do catálogo atual, nunca do que ficou salvo no navegador.
const getCartLines = () => getCart()
    .map((item, index) => ({ ...item, index, product: findProduct(item.id) }))
    .filter(line => line.product);

const getCartTotal = (lines) => lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);

// =========================================
// PAINÉIS (busca, sacola, salvas, menu)
// =========================================
// Injetados aqui para não repetir o mesmo HTML nas três páginas.
document.body.insertAdjacentHTML('beforeend', `
    <dialog class="panel panel-search" id="search-panel" aria-label="Buscar peças">
        <div class="panel-header">
            <label class="panel-title" for="search-input">Buscar</label>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <input type="search" class="search-input" id="search-input" placeholder="Nome ou estampa" autocomplete="off">
        <div class="search-results" id="search-results" aria-live="polite"></div>
    </dialog>

    <dialog class="panel panel-drawer" id="cart-panel" aria-labelledby="cart-title">
        <div class="panel-header">
            <h2 class="panel-title" id="cart-title">Sacola</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="cart-items"></div>
        <div class="cart-footer" id="cart-footer">
            <p class="shipping-note" id="shipping-note"></p>
            <div class="shipping-bar" aria-hidden="true"><span id="shipping-bar-fill"></span></div>
            <div class="cep-field">
                <label class="selector-label" for="cep-input">CEP de entrega (opcional)</label>
                <input type="text" class="cep-input" id="cep-input" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000">
                <p class="cep-result" id="cep-result" aria-live="polite"></p>
            </div>
            <div class="cart-subtotal">
                <span>Subtotal</span>
                <strong id="cart-subtotal">R$ 0,00</strong>
            </div>
            <a class="btn btn-primary btn-block" id="cart-whatsapp" target="_blank" rel="noopener">Finalizar no WhatsApp</a>
            <p class="cart-footnote">Abre uma mensagem pronta. Pagamento e frete são combinados por lá.</p>
        </div>
    </dialog>

    <dialog class="panel panel-drawer" id="saved-panel" aria-labelledby="saved-title">
        <div class="panel-header">
            <h2 class="panel-title" id="saved-title">Salvas</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="saved-items"></div>
    </dialog>

    <dialog class="panel panel-drawer" id="quick-panel" aria-labelledby="quick-title">
        <div class="panel-header">
            <h2 class="panel-title" id="quick-title">Compra rápida</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="quick-body"></div>
    </dialog>

    <dialog class="panel panel-drawer" id="size-panel" aria-labelledby="size-title">
        <div class="panel-header">
            <h2 class="panel-title" id="size-title">Guia de medidas</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="panel-body" id="size-body"></div>
    </dialog>

    <dialog class="panel panel-photo" id="photo-panel" aria-label="Foto ampliada">
        <div class="panel-header">
            <span class="panel-title" id="photo-counter"></span>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="photo-view">
            <button type="button" class="photos-arrow" id="photo-prev" aria-label="Foto anterior">←</button>
            <img id="photo-image" alt="">
            <button type="button" class="photos-arrow" id="photo-next" aria-label="Próxima foto">→</button>
        </div>
    </dialog>

    <dialog class="panel panel-menu" id="menu-panel" aria-label="Menu">
        <div class="panel-header">
            <span class="logo-mark" aria-hidden="true"></span>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <nav class="menu-links" aria-label="Menu">
            <a href="index.html">Início</a>
            <a href="shop.html">Coleção</a>
            <a href="index.html#manifesto">Manifesto</a>
            <a href="index.html#como-comprar">Como comprar</a>
            <a href="ajuda.html">Dúvidas</a>
            <button type="button" id="menu-search">Buscar</button>
            <button type="button" id="menu-saved">Salvas</button>
        </nav>
    </dialog>

    <div class="toast-container" id="toast-container" role="status"></div>
`);

const openPanel = (panel) => {
    if (!panel || panel.open) return;
    $$('dialog[open]').forEach(other => other.close());
    panel.showModal();
};

$$('dialog.panel').forEach(panel => {
    panel.addEventListener('click', (e) => {
        // Clique fora do conteúdo cai no próprio dialog (backdrop)
        if (e.target === panel || e.target.closest('[data-close]')) panel.close();
    });
    panel.querySelectorAll('a[href]').forEach(link => {
        link.addEventListener('click', () => panel.close());
    });
});

// =========================================
// TOASTS
// =========================================
const showToast = (message) => {
    const container = $('#toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => toast.remove(), 3000);
};

// =========================================
// CONTADORES (Sacola + Salvas)
// =========================================
const updateBadges = () => {
    const cartCount = getCartLines().reduce((sum, line) => sum + line.quantity, 0);
    const savedCount = getWishlist().length;

    const cartBadge = $('#cart-count');
    const savedBadge = $('#saved-count');

    if (cartBadge) {
        cartBadge.textContent = cartCount;
        cartBadge.classList.toggle('active', cartCount > 0);
    }
    if (savedBadge) {
        savedBadge.textContent = savedCount;
        savedBadge.classList.toggle('active', savedCount > 0);
    }
};

// =========================================
// LINKS DE WHATSAPP COM MENSAGEM PRONTA
// =========================================
const applyWhatsappLinks = (root = document) => {
    root.querySelectorAll('[data-wa]').forEach(link => {
        link.href = whatsappUrl(link.dataset.wa);
    });
};

// =========================================
// VIRA — a camiseta gira para mostrar o outro lado
// =========================================
const sideLabel = (side) => side === 'frente' ? 'Ver frente' : 'Ver costas';

const viraHTML = (product, options = {}) => {
    const printSide = product.printSide;
    const otherSide = printSide === 'costas' ? 'frente' : 'costas';
    const printImage = product.images[printSide];
    const otherImage = product.images[otherSide];
    const loading = options.eager ? '' : 'loading="lazy"';

    return `
        <div class="vira" data-vira data-other="${otherSide}" data-print="${printSide}">
            <img class="vira-face" style="view-transition-name: tee-${product.slug}" src="${printImage.src}" alt="${printImage.alt}" ${loading}>
            <img class="vira-face vira-face-back" src="${otherImage.src}" alt="" ${loading}>
            <a class="vira-hit" href="product.html?id=${product.id}" tabindex="-1" aria-hidden="true"></a>
            <button type="button" class="vira-btn" aria-label="${sideLabel(otherSide)} da ${product.name}">${sideLabel(otherSide)}</button>
        </div>
    `;
};

const setViraTurned = (vira, turned) => {
    vira.classList.toggle('is-turned', turned);
    const nextSide = turned ? vira.dataset.print : vira.dataset.other;
    const button = vira.querySelector('.vira-btn');
    if (!button) return;
    button.textContent = sideLabel(nextSide);
    button.setAttribute('aria-label', button.getAttribute('aria-label').replace(/^Ver \w+/, sideLabel(nextSide)));
};

document.addEventListener('click', (e) => {
    const button = e.target.closest('.vira-btn');
    if (!button) return;
    const vira = button.closest('[data-vira]');
    setViraTurned(vira, !vira.classList.contains('is-turned'));
});

// pointerover/out atravessam os filhos; só mouse vira no hover (toque usa o botão)
document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const vira = e.target.closest?.('[data-vira]');
    if (vira && !vira.contains(e.relatedTarget)) setViraTurned(vira, true);
});

document.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const vira = e.target.closest?.('[data-vira]');
    if (vira && !vira.contains(e.relatedTarget)) setViraTurned(vira, false);
});

// =========================================
// CARD DE PRODUTO (coleção, relacionados)
// =========================================
const productCardHTML = (product) => {
    const isSaved = getWishlist().includes(product.id);
    const stepNumber = PRODUCTS.indexOf(product) + 1;

    return `
        <article class="product-card">
            ${viraHTML(product)}
            <button type="button" class="save-btn ${isSaved ? 'active' : ''}" data-save="${product.id}"
                    aria-pressed="${isSaved}" aria-label="Salvar ${product.name}">${HEART_ICON}</button>
            ${product.isSoldOut ? '<span class="card-badge">Esgotado</span>' : ''}
            <div class="card-info">
                <span class="card-step">Etapa ${stepNumber} · ${product.step}</span>
                <h3><a href="product.html?id=${product.id}">${product.name}</a></h3>
                <p class="card-price">
                    ${product.oldPrice ? `<s>${formatPrice(product.oldPrice)}</s>` : ''}
                    ${formatPrice(product.price)}
                </p>
                ${product.isSoldOut ? '' : `<button type="button" class="quick-btn" data-quick="${product.id}" aria-label="Comprar ${product.name}">Comprar</button>`}
            </div>
        </article>
    `;
};

// =========================================
// SALVAS
// =========================================
const toggleSaved = (productId) => {
    const list = getWishlist();
    const idx = list.indexOf(productId);
    const added = idx < 0;

    if (added) {
        list.push(productId);
    } else {
        list.splice(idx, 1);
    }
    setWishlist(list);
    return added;
};

const syncSaveButtons = (productId, saved) => {
    $$(`[data-save="${productId}"]`).forEach(btn => {
        btn.classList.toggle('active', saved);
        btn.setAttribute('aria-pressed', String(saved));
    });
};

document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-save]');
    if (!button) return;
    const added = toggleSaved(button.dataset.save);
    syncSaveButtons(button.dataset.save, added);
    showToast(added ? 'Peça salva' : 'Peça removida das salvas');
});

const renderSaved = () => {
    const container = $('#saved-items');
    if (!container) return;
    const products = getWishlist().map(findProduct).filter(Boolean);

    if (products.length === 0) {
        container.innerHTML = `
            <div class="panel-empty">
                <p>Nenhuma peça salva. Toque no coração de uma peça para guardar aqui.</p>
                <a class="btn" href="shop.html">Ver a coleção</a>
            </div>
        `;
    } else {
        container.innerHTML = products.map(product => `
            <div class="line-item">
                <a class="line-item-img" href="product.html?id=${product.id}" tabindex="-1" aria-hidden="true">
                    <img src="${product.images[product.printSide].src}" alt="">
                </a>
                <div class="line-item-info">
                    <h3><a href="product.html?id=${product.id}">${product.name}</a></h3>
                    <span class="line-item-price">${formatPrice(product.price)}</span>
                    <button type="button" class="line-item-remove" data-saved-remove="${product.id}">Remover</button>
                </div>
            </div>
        `).join('');
    }
    container.querySelectorAll('a[href]').forEach(link => {
        link.addEventListener('click', () => $('#saved-panel').close());
    });
};

const savedPanel = $('#saved-panel');
if (savedPanel) {
    savedPanel.addEventListener('click', (e) => {
        const button = e.target.closest('[data-saved-remove]');
        if (!button) return;
        toggleSaved(button.dataset.savedRemove);
        syncSaveButtons(button.dataset.savedRemove, false);
        renderSaved();
    });
}

const openSaved = () => {
    renderSaved();
    openPanel(savedPanel);
};

const savedToggle = $('#saved-toggle');
if (savedToggle) savedToggle.addEventListener('click', openSaved);

// =========================================
// SACOLA
// =========================================
const cartPanel = $('#cart-panel');
const cartItemsEl = $('#cart-items');
const cartFooter = $('#cart-footer');

// CEP de entrega: o endereço vai junto no pedido. O valor do frete segue combinado no WhatsApp.
const CEP_STORAGE_KEY = 'drevik_cep';
let delivery = null;
let cepLookupId = 0;

const saveDelivery = () => {
    try {
        if (delivery) localStorage.setItem(CEP_STORAGE_KEY, JSON.stringify(delivery));
        else localStorage.removeItem(CEP_STORAGE_KEY);
    } catch { /* sem storage, o CEP vale só para esta página */ }
};

const refreshOrderLink = () => {
    const lines = getCartLines();
    if (lines.length) $('#cart-whatsapp').href = whatsappUrl(buildOrderMessage(lines));
};

const lookupCep = async (digits) => {
    const id = ++cepLookupId;
    const result = $('#cep-result');
    const cep = `${digits.slice(0, 5)}-${digits.slice(5)}`;
    result.textContent = 'Buscando endereço...';
    try {
        const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        if (!response.ok) throw new Error('Falha na busca do CEP');
        const data = await response.json();
        if (id !== cepLookupId) return;
        if (data.erro) {
            delivery = null;
            result.textContent = 'CEP não encontrado. Confira os números.';
        } else {
            const city = `${data.localidade}/${data.uf}`;
            delivery = { cep, address: [data.logradouro, data.bairro, city].filter(Boolean).join(', ') };
            result.textContent = delivery.address;
        }
    } catch {
        if (id !== cepLookupId) return;
        // Sem o endereço, o CEP continua valendo para o pedido
        delivery = { cep, address: '' };
        result.textContent = 'Não foi possível buscar o endereço, mas o CEP vai no pedido.';
    }
    saveDelivery();
    refreshOrderLink();
};

const cepInput = $('#cep-input');
try {
    const saved = JSON.parse(localStorage.getItem(CEP_STORAGE_KEY));
    if (saved && saved.cep) {
        delivery = saved;
        cepInput.value = saved.cep;
        $('#cep-result').textContent = saved.address;
    }
} catch { /* CEP salvo ilegível: começa sem CEP */ }

cepInput.addEventListener('input', () => {
    const digits = cepInput.value.replace(/\D/g, '').slice(0, 8);
    cepInput.value = digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits;
    if (digits.length === 8) {
        lookupCep(digits);
        return;
    }
    cepLookupId++;
    delivery = null;
    $('#cep-result').textContent = '';
    saveDelivery();
    refreshOrderLink();
});

const buildOrderMessage = (lines) => {
    const total = getCartTotal(lines);
    const orderLines = lines.map(({ quantity, product, color, size }) =>
        `${quantity}x ${product.name} - ${size} - ${formatPrice(product.price)} cada${color ? ` (${color})` : ''}`
    );

    return [
        'Olá, DREVIK! Quero fazer um pedido:',
        '',
        ...orderLines,
        '',
        `Total dos produtos: ${formatPrice(total)}`,
        ...(delivery ? [`Entrega: CEP ${delivery.cep}${delivery.address ? ` (${delivery.address})` : ''}`] : []),
        total >= FREE_SHIPPING_MIN
            ? 'Pedido com frete grátis. Gostaria de confirmar a disponibilidade.'
            : 'Gostaria de confirmar a disponibilidade e combinar o frete.'
    ].join('\n');
};

const renderCart = () => {
    if (!cartItemsEl) return;
    const lines = getCartLines();

    if (lines.length === 0) {
        cartItemsEl.innerHTML = `
            <div class="panel-empty">
                <p>Sua sacola está vazia. Cada processo começa com uma peça.</p>
                <a class="btn" href="shop.html">Ver a coleção</a>
            </div>
        `;
        cartItemsEl.querySelector('a').addEventListener('click', () => cartPanel.close());
        cartFooter.hidden = true;
        return;
    }

    cartFooter.hidden = false;

    cartItemsEl.innerHTML = lines.map(({ index, product, color, size, quantity }) => `
        <div class="line-item">
            <div class="line-item-img">
                <img src="${product.images[product.printSide].src}" alt="">
            </div>
            <div class="line-item-info">
                <h3>${product.name}</h3>
                <span class="line-item-meta">${color} / ${size}</span>
                <span class="line-item-price">${formatPrice(product.price)}</span>
                <div class="qty">
                    <button type="button" class="qty-btn" data-action="minus" data-index="${index}" aria-label="Tirar uma ${product.name}">−</button>
                    <span class="qty-value" aria-label="Quantidade">${quantity}</span>
                    <button type="button" class="qty-btn" data-action="plus" data-index="${index}" aria-label="Adicionar mais uma ${product.name}">+</button>
                    <button type="button" class="line-item-remove" data-action="remove" data-index="${index}">Remover</button>
                </div>
            </div>
        </div>
    `).join('');

    const total = getCartTotal(lines);
    const missing = FREE_SHIPPING_MIN - total;

    const inCart = lines.map(line => line.id);
    const suggestions = missing > 0
        ? PRODUCTS.filter(p => !inCart.includes(p.id) && !p.isSoldOut && p.price >= missing).slice(0, 2)
        : [];
    if (suggestions.length > 0) {
        cartItemsEl.insertAdjacentHTML('beforeend', `
            <div class="cart-suggest">
                <p class="label">Mais uma e o frete sai grátis</p>
                ${suggestions.map(p => `
                    <button type="button" class="suggest-item" data-quick="${p.id}" aria-label="Comprar ${p.name}">
                        <img src="${p.images[p.printSide].src}" alt="">
                        <span><strong>${p.name}</strong>${formatPrice(p.price)}</span>
                        <span class="suggest-add" aria-hidden="true">+</span>
                    </button>
                `).join('')}
            </div>
        `);
    }
    $('#cart-subtotal').textContent = formatPrice(total);
    $('#shipping-note').textContent = missing > 0
        ? `Faltam ${formatPrice(missing)} para o frete grátis`
        : 'Frete grátis garantido';
    $('#shipping-note').classList.toggle('done', missing <= 0);
    $('#shipping-bar-fill').style.width = `${Math.min(100, (total / FREE_SHIPPING_MIN) * 100)}%`;
    $('#cart-whatsapp').href = whatsappUrl(buildOrderMessage(lines));
};

if (cartItemsEl) {
    cartItemsEl.addEventListener('click', (e) => {
        const button = e.target.closest('[data-action]');
        if (!button) return;

        const cart = getCart();
        const idx = Number(button.dataset.index);
        if (!cart[idx]) return;

        if (button.dataset.action === 'plus') {
            cart[idx].quantity += 1;
        } else if (button.dataset.action === 'minus' && cart[idx].quantity > 1) {
            cart[idx].quantity -= 1;
        } else {
            cart.splice(idx, 1);
        }
        setCart(cart);
        renderCart();
    });
}

const openCart = () => {
    renderCart();
    openPanel(cartPanel);
};

const addToCart = (product, color, size, quantity = 1) => {
    const cart = getCart();
    const existing = cart.find(item => item.id === product.id && item.color === color && item.size === size);

    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({ id: product.id, color, size, quantity });
    }

    setCart(cart);
};

const cartToggle = $('#cart-toggle');
if (cartToggle) cartToggle.addEventListener('click', openCart);

// =========================================
// GUIA DE MEDIDAS
// =========================================
const SIZE_MEASURES = [['largura', 'Largura'], ['altura', 'Altura'], ['manga', 'Manga']];

const sizeTableHTML = (product) => {
    const guide = SIZE_GUIDE[product.category];
    const sizes = product.sizes;
    // Tamanho à venda sem medida na tabela aparece vazio, em vez de sumir
    const missing = sizes.filter(size => !guide.sizes[size]);
    const outClass = (size) => product.sizesOutOfStock.includes(size) ? ' is-out' : '';
    return `
        <div class="size-table-wrap">
            <table class="size-table">
                <caption class="sr-only">Medidas da ${product.name} por tamanho, em centímetros</caption>
                <thead>
                    <tr>
                        <td></td>
                        ${sizes.map(size => `<th scope="col" class="${outClass(size)}" data-guide-size="${size}">${size}${product.sizesOutOfStock.includes(size) ? '<span class="sr-only"> (esgotado)</span>' : ''}</th>`).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${SIZE_MEASURES.map(([key, label]) => `
                        <tr>
                            <th scope="row">${label}</th>
                            ${sizes.map(size => `<td class="${outClass(size)}" data-guide-size="${size}">${guide.sizes[size] ? guide.sizes[size][key] : '–'}</td>`).join('')}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
        <p class="size-table-note">${guide.note}${missing.length ? ` Medidas do ${missing.join(', ')} sob consulta.` : ''}</p>
    `;
};

// Destaca na tabela o tamanho escolhido
const markGuideSize = (root, size) => {
    root.querySelectorAll('[data-guide-size]').forEach(cell => {
        cell.classList.toggle('is-selected', cell.dataset.guideSize === size);
    });
};

const sizeDiagramHTML = (widthY) => `
    <svg class="size-diagram" viewBox="0 0 350 300" role="img" aria-label="Camiseta com as três medidas: largura de um lado ao outro do corpo, altura do ombro até a barra e manga do ombro até o punho.">
        <defs>
            <marker id="size-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path class="size-diagram-tip" d="M0 0 8 4 0 8z"></path>
            </marker>
        </defs>
        <path class="size-diagram-tee" d="M130 30Q160 50 190 30L240 44 300 120 262 148 232 110V275H88V110L58 148 20 120 80 44Z"></path>
        <path class="size-diagram-seam" d="M130 30Q160 18 190 30M240 44 232 110M80 44 88 110"></path>
        <g class="size-diagram-measure">
            <line x1="92" y1="${widthY}" x2="228" y2="${widthY}" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
            <line x1="190" y1="34" x2="190" y2="271" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
            <line x1="252" y1="36" x2="312" y2="112" marker-start="url(#size-arrow)" marker-end="url(#size-arrow)"></line>
        </g>
        <g class="size-diagram-label">
            <text x="140" y="${widthY - 9}" text-anchor="middle">Largura</text>
            <text transform="translate(181 200) rotate(-90)" text-anchor="middle">Altura</text>
            <text transform="translate(293 64) rotate(52)" text-anchor="middle">Manga</text>
        </g>
    </svg>
`;

// =========================================
// COMPRA RÁPIDA
// =========================================
const quickPanel = $('#quick-panel');
const quickBody = $('#quick-body');

const openQuickBuy = (productId) => {
    const product = findProduct(productId);
    if (!product) return;
    const image = product.images[product.printSide];

    quickBody.innerHTML = `
        <div class="quick-head">
            <img src="${image.src}" alt="${image.alt}">
            <div>
                <h3 class="quick-name">${product.name}</h3>
                <p class="script quick-tagline">${product.tagline}</p>
                <p class="quick-price">${formatPrice(product.price)}</p>
                <p class="quick-installments">ou ${MAX_INSTALLMENTS}x de ${formatPrice(product.price / MAX_INSTALLMENTS)} sem juros</p>
            </div>
        </div>
        <fieldset class="selector-group">
            <legend class="selector-label">Tamanho</legend>
            <div class="size-options">
                ${product.sizes.map(size => {
                    const out = product.sizesOutOfStock.includes(size);
                    return `<button type="button" class="size-btn" data-quick-size="${size}" aria-pressed="false" ${out ? `disabled aria-label="${size}, esgotado"` : ''}>${size}</button>`;
                }).join('')}
            </div>
        </fieldset>
        ${SIZE_GUIDE[product.category] ? `
            <details class="quick-sizes">
                <summary>Ver medidas</summary>
                ${sizeTableHTML(product)}
            </details>
        ` : ''}
        <button type="button" class="btn btn-primary btn-block" id="quick-add" disabled>Escolha um tamanho</button>
        <a class="quick-more" href="product.html?id=${product.id}">Ver detalhes e girar em 3D <span aria-hidden="true">→</span></a>
    `;

    let size = null;
    const addButton = $('#quick-add');
    quickBody.querySelectorAll('[data-quick-size]').forEach(btn => {
        btn.addEventListener('click', () => {
            size = btn.dataset.quickSize;
            quickBody.querySelectorAll('[data-quick-size]').forEach(b => {
                b.classList.toggle('active', b === btn);
                b.setAttribute('aria-pressed', String(b === btn));
            });
            markGuideSize(quickBody, size);
            addButton.disabled = false;
            addButton.textContent = `Colocar ${size} na sacola`;
        });
    });
    addButton.addEventListener('click', () => {
        addToCart(product, product.colors[0].name, size);
        openCart();
    });
    quickBody.querySelector('.quick-more').addEventListener('click', () => quickPanel.close());

    openPanel(quickPanel);
};

document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-quick]');
    if (button) openQuickBuy(button.dataset.quick);
});

// =========================================
// BUSCA
// =========================================
const searchPanel = $('#search-panel');
const searchInput = $('#search-input');
const searchResults = $('#search-results');

const openSearch = () => {
    searchInput.value = '';
    searchResults.innerHTML = '';
    openPanel(searchPanel);
    searchInput.focus();
};

const searchToggle = $('#search-toggle');
if (searchToggle) searchToggle.addEventListener('click', openSearch);

searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim().toLowerCase();
    if (!query) {
        searchResults.innerHTML = '';
        return;
    }

    const matches = PRODUCTS.filter(p =>
        p.name.toLowerCase().includes(query) ||
        p.tagline.toLowerCase().includes(query) ||
        p.step.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query)
    );

    if (matches.length === 0) {
        searchResults.innerHTML = '<p class="search-empty">Nenhuma peça com esse nome. Tente "scar", "process" ou "oversized".</p>';
        return;
    }

    searchResults.innerHTML = matches.map(p => `
        <a href="product.html?id=${p.id}" class="search-result">
            <img src="${p.images[p.printSide].src}" alt="">
            <span class="search-result-name">${p.name}</span>
            <span class="search-result-price">${formatPrice(p.price)}</span>
        </a>
    `).join('');
});

// =========================================
// MENU MOBILE
// =========================================
const menuToggle = $('#menu-toggle');
if (menuToggle) menuToggle.addEventListener('click', () => openPanel($('#menu-panel')));
$('#menu-search').addEventListener('click', openSearch);
$('#menu-saved').addEventListener('click', openSaved);

// =========================================
// O PERCURSO (index.html)
// =========================================
const routeStages = $('#route-stages');
if (routeStages) {
    routeStages.innerHTML = PRODUCTS.map((product, i) => {
        const tone = product.colors[0].name === 'Preto' ? 'tone-dark' : 'tone-light';
        const photo = product.images[product.printSide];
        return `
            <article class="chapter ${tone}" id="etapa-${i + 1}">
                <div class="chapter-pin">
                    <div class="chapter-stage" aria-hidden="true">
                        <div class="art-slot"><img class="chapter-art" src="${product.ink}" alt="" loading="lazy"></div>
                    </div>
                    <div class="chapter-side chapter-side-left">
                        <p class="label">Etapa ${i + 1} de ${PRODUCTS.length}</p>
                        <p class="script chapter-tagline">${product.tagline}</p>
                    </div>
                    <div class="chapter-side chapter-side-right">
                        <p class="chapter-story">${product.story}</p>
                        <a class="chip" href="product.html?id=${product.id}">
                            <img src="${photo.src}" alt="${photo.alt}" loading="lazy">
                            <span class="chip-text">
                                <strong>${product.name}</strong>
                                <span>${formatPrice(product.price)}</span>
                                <span class="chip-cta">Ver a peça <span aria-hidden="true">→</span></span>
                            </span>
                        </a>
                        <button type="button" class="btn btn-primary chapter-buy" data-quick="${product.id}" aria-label="Comprar ${product.name}">Comprar</button>
                    </div>
                    <h3 class="chapter-verb">${product.step}</h3>
                </div>
            </article>
        `;
    }).join('');
}

const journeyNav = $('#journey-nav');
if (journeyNav) {
    journeyNav.innerHTML = `
        <ol>
            ${PRODUCTS.map((product, i) => `
                <li><a href="#etapa-${i + 1}" data-step="${i}"><span class="journey-number">${i + 1}</span><span class="journey-name">${product.step}</span></a></li>
            `).join('')}
        </ol>
        <a class="journey-skip" href="#colecao">Pular para a coleção <span aria-hidden="true">→</span></a>
    `;
}

const railTrack = $('#rail-products');
if (railTrack) railTrack.innerHTML = PRODUCTS.map(productCardHTML).join('');

// =========================================
// COLEÇÃO (shop.html)
// =========================================
const shopGrid = $('#shop-grid');

if (shopGrid) {
    let currentFilter = 'all';
    let currentSort = 'relevance';
    const shopResults = $('#shop-results');

    const renderShop = () => {
        const filtered = currentFilter === 'all'
            ? [...PRODUCTS]
            : currentFilter === 'new'
                ? PRODUCTS.filter(p => p.isNew)
                : PRODUCTS.filter(p => p.category === currentFilter);

        switch (currentSort) {
            case 'price-asc':
                filtered.sort((a, b) => a.price - b.price);
                break;
            case 'price-desc':
                filtered.sort((a, b) => b.price - a.price);
                break;
            case 'name':
                filtered.sort((a, b) => a.name.localeCompare(b.name));
                break;
        }

        shopResults.textContent = `${filtered.length} ${filtered.length === 1 ? 'peça' : 'peças'}`;
        shopGrid.innerHTML = filtered.length
            ? filtered.map(productCardHTML).join('')
            : '<p class="shop-empty">Nenhuma peça nesse filtro. Toque em "Todas" para ver a coleção inteira.</p>';
    };

    $$('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            $$('.filter-btn').forEach(b => {
                b.classList.toggle('active', b === btn);
                b.setAttribute('aria-pressed', String(b === btn));
            });
            currentFilter = btn.dataset.filter;
            renderShop();
        });
    });

    $('#sort-select').addEventListener('change', (e) => {
        currentSort = e.target.value;
        renderShop();
    });

    renderShop();
}

// =========================================
// PÁGINA DE PRODUTO (product.html)
// =========================================
const productLayout = $('#product-layout');

if (productLayout) {
    const params = new URLSearchParams(window.location.search);
    const product = findProduct(params.get('id'));

    if (!product) {
        productLayout.innerHTML = `
            <div class="panel-empty product-missing">
                <h1>Peça não encontrada</h1>
                <p>Esse link não leva a nenhuma peça da coleção atual.</p>
                <a class="btn" href="shop.html">Ver a coleção</a>
            </div>
        `;
    } else {
        document.title = `${product.name} | DREVIK`;
        $('#breadcrumb-product').textContent = product.name;

        // Dados da peça para o Google, que lê a página depois de executar o script
        const productUrl = new URL(`product.html?id=${product.id}`, window.location.href).href;
        const canonical = document.createElement('link');
        canonical.rel = 'canonical';
        canonical.href = productUrl;
        document.head.appendChild(canonical);
        $('meta[name="description"]').content = product.story;
        const productData = document.createElement('script');
        productData.type = 'application/ld+json';
        productData.textContent = JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            description: product.story,
            image: new URL(product.images[product.printSide].src, window.location.href).href,
            brand: { '@type': 'Brand', name: 'DREVIK' },
            offers: {
                '@type': 'Offer',
                url: productUrl,
                priceCurrency: 'BRL',
                price: product.price.toFixed(2),
                itemCondition: 'https://schema.org/NewCondition',
                availability: `https://schema.org/${product.isSoldOut ? 'SoldOut' : 'InStock'}`
            }
        });
        document.head.appendChild(productData);

        const otherSide = product.printSide === 'costas' ? 'frente' : 'costas';
        const gallery = [
            product.images[product.printSide],
            product.images[otherSide],
            product.images[`${product.printSide}Flat`],
            product.images[`${otherSide}Flat`]
        ];
        // Fundo oposto à cor da peça: preta sobre claro, off white sobre escuro
        document.documentElement.dataset.tone = colors0IsDark(product) ? 'light' : 'dark';
        const stepNumber = PRODUCTS.indexOf(product) + 1;
        const colors = product.colors;
        const isSaved = getWishlist().includes(product.id);
        const installment = formatPrice(product.price / MAX_INSTALLMENTS);
        const pairForFreeShipping = product.price * 2 >= FREE_SHIPPING_MIN;
        const hasSizeGuide = Boolean(SIZE_GUIDE[product.category]);
        const sizeQuestion = hasSizeGuide
            ? `Olá, DREVIK! Estou em dúvida sobre o tamanho da ${product.name}. Pode me ajudar?`
            : `Olá, DREVIK! Quais são as medidas da ${product.name}? Quero escolher o tamanho certo.`;

        productLayout.innerHTML = `
            <div class="tee-column">
                <div class="tee-stage" id="tee-stage" tabindex="0"
                     aria-label="${product.name} em 3D. Arraste ou use as setas esquerda e direita para girar.">
                    <img class="tee-fallback" style="view-transition-name: tee-${product.slug}" src="${product.images[product.printSide].src}" alt="${product.images[product.printSide].alt}">
                    <p class="tee-hint" aria-hidden="true">Arraste para girar</p>
                </div>
                <div class="tee-controls" role="group" aria-label="Lado da camiseta">
                    <button type="button" class="tee-side" data-tee-side="frente" aria-pressed="false">Frente</button>
                    <button type="button" class="tee-side" data-tee-side="costas" aria-pressed="false">Costas</button>
                    <button type="button" class="tee-side" id="tee-zoom" aria-pressed="false">Aproximar</button>
                </div>
            </div>

            <div class="product-details">
                <p class="label">Etapa ${stepNumber} de ${PRODUCTS.length} · ${product.step}</p>
                <h1 class="product-name">${product.name}</h1>
                <p class="script product-tagline">${product.tagline}</p>

                <div class="product-price-row">
                    ${product.oldPrice ? `<s class="product-price-old">${formatPrice(product.oldPrice)}</s>` : ''}
                    <strong class="product-price">${formatPrice(product.price)}</strong>
                    <span class="product-installments">ou ${MAX_INSTALLMENTS}x de ${installment} sem juros</span>
                </div>

                ${colors.length > 1 ? `
                    <div class="selector-group">
                        <span class="selector-label">Cor: <strong id="selected-color-name">${colors[0].name}</strong></span>
                        <div class="color-options" id="color-options">
                            ${colors.map((color, i) => `
                                <button type="button" class="color-btn ${i === 0 ? 'active' : ''}"
                                        style="background-color: ${color.hex};"
                                        data-color="${color.name}"
                                        aria-pressed="${i === 0}"
                                        aria-label="${color.name}"></button>
                            `).join('')}
                        </div>
                    </div>
                ` : `
                    <p class="selector-label">Cor: <strong>${colors[0].name}</strong></p>
                `}

                <fieldset class="selector-group" id="size-group">
                    <div class="size-header">
                        <legend class="selector-label">Tamanho</legend>
                        ${hasSizeGuide
                            ? '<button type="button" class="size-help" id="size-guide-open">Ver medidas</button>'
                            : `<a class="size-help" href="${whatsappUrl(sizeQuestion)}" target="_blank" rel="noopener">Dúvida na medida? Pergunte</a>`}
                    </div>
                    <div class="size-options" id="size-options">
                        ${product.sizes.map(size => {
                            const outOfStock = product.sizesOutOfStock.includes(size);
                            return `<button type="button" class="size-btn" data-size="${size}" aria-pressed="false" ${outOfStock ? `disabled aria-label="${size}, esgotado"` : ''}>${size}</button>`;
                        }).join('')}
                    </div>
                    <p class="size-error" id="size-error" role="alert"></p>
                    ${product.sizesOutOfStock.length ? `<p class="size-note">${product.sizesOutOfStock.join(', ')} esgotado. <a href="${whatsappUrl(`Olá, DREVIK! Quero saber quando a ${product.name} volta no tamanho ${product.sizesOutOfStock.join(', ')}.`)}" target="_blank" rel="noopener">Avisar quando voltar</a></p>` : ''}
                </fieldset>

                <div class="product-actions" id="product-actions">
                    <button type="button" class="btn btn-primary btn-block" id="btn-buy-now" ${product.isSoldOut ? 'disabled' : ''}>${product.isSoldOut ? 'Esgotado' : 'Pedir no WhatsApp'}</button>
                    <div class="product-actions-row">
                        <button type="button" class="btn btn-block" id="btn-add-cart" ${product.isSoldOut ? 'disabled' : ''}>Colocar na sacola</button>
                        <button type="button" class="save-btn save-btn-inline ${isSaved ? 'active' : ''}" data-save="${product.id}"
                                aria-pressed="${isSaved}" aria-label="Salvar ${product.name}">${HEART_ICON}</button>
                    </div>
                    <ul class="product-hints">
                        <li>O pedido abre uma mensagem pronta. Pagamento e frete são combinados por lá.</li>
                        ${pairForFreeShipping ? '<li>Levando duas peças, o frete sai grátis.</li>' : ''}
                    </ul>
                    <button type="button" class="share-btn" id="share-product">Compartilhar esta peça</button>
                </div>

                <details class="product-desc" ${window.innerWidth > 1024 ? 'open' : ''}>
                    <summary>A história da estampa</summary>
                    ${product.description.map(paragraph => `<p>${paragraph}</p>`).join('')}
                </details>
                <details class="product-desc">
                    <summary>Detalhes da peça</summary>
                    <ul>${product.details.map(d => `<li>${d}</li>`).join('')}</ul>
                </details>
            </div>
        `;

        window.DREVIK_PRODUCT = product;

        // === Compartilhar ===
        // O link leva à página curta da peça, que traz a foto e o nome na prévia das conversas
        $('#share-product').addEventListener('click', async () => {
            const url = new URL(`peca/${product.slug}.html`, window.location.href).href;
            try {
                if (navigator.share) {
                    await navigator.share({ title: `${product.name} | DREVIK`, text: product.tagline, url });
                } else {
                    await navigator.clipboard.writeText(url);
                    showToast('Link copiado');
                }
            } catch (error) {
                // Fechar a janela de compartilhar não é erro
                if (error.name !== 'AbortError') showToast('Não foi possível compartilhar agora');
            }
        });

        // === Guia de medidas ===
        const sizeBody = $('#size-body');
        if (hasSizeGuide) {
            sizeBody.innerHTML = `
                ${sizeDiagramHTML(SIZE_GUIDE[product.category].widthLineY)}
                ${sizeTableHTML(product)}
                <p class="size-guide-tip">Na dúvida, estenda uma camiseta sua em uma superfície plana, meça e compare com a tabela.</p>
                <a class="size-guide-ask" href="${whatsappUrl(sizeQuestion)}" target="_blank" rel="noopener">Ainda em dúvida? Pergunte no WhatsApp</a>
            `;
            $('#size-guide-open').addEventListener('click', () => openPanel($('#size-panel')));
        }

        // === Seletores ===
        let selectedColor = colors[0].name;
        let selectedSize = null;
        const sizeBtns = $$('.size-btn');
        const sizeGroup = $('#size-group');
        const sizeError = $('#size-error');
        const buyBarBtn = $('#buy-bar-btn');

        $$('.color-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                $$('.color-btn').forEach(b => {
                    b.classList.toggle('active', b === btn);
                    b.setAttribute('aria-pressed', String(b === btn));
                });
                selectedColor = btn.dataset.color;
                $('#selected-color-name').textContent = selectedColor;
            });
        });

        sizeBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                sizeBtns.forEach(b => {
                    b.classList.toggle('active', b === btn);
                    b.setAttribute('aria-pressed', String(b === btn));
                });
                selectedSize = btn.dataset.size;
                markGuideSize(sizeBody, selectedSize);
                sizeGroup.classList.remove('has-error');
                sizeError.textContent = '';
                buyBarBtn.textContent = `Colocar ${selectedSize} na sacola`;
                if (!product.isSoldOut) {
                    $('#btn-buy-now').textContent = `Pedir ${selectedSize} no WhatsApp`;
                    $('#btn-add-cart').textContent = `Colocar ${selectedSize} na sacola`;
                }
            });
        });

        // Tamanho nunca vem pré-selecionado: evita pedido no tamanho errado
        const requireSize = () => {
            if (selectedSize) return true;
            sizeGroup.classList.add('has-error');
            sizeError.textContent = 'Escolha um tamanho para continuar.';
            sizeGroup.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const firstAvailable = [...sizeBtns].find(b => !b.disabled);
            if (firstAvailable) firstAvailable.focus({ preventScroll: true });
            return false;
        };

        const addSelectedToCart = () => {
            if (!requireSize()) return;
            addToCart(product, selectedColor, selectedSize);
            openCart();
        };

        if (!product.isSoldOut) {
            $('#btn-add-cart').addEventListener('click', addSelectedToCart);
            buyBarBtn.addEventListener('click', addSelectedToCart);

            $('#btn-buy-now').addEventListener('click', () => {
                if (!requireSize()) return;
                const line = { quantity: 1, product, color: selectedColor, size: selectedSize };
                window.open(whatsappUrl(buildOrderMessage([line])), '_blank', 'noopener');
            });
        }

        // === Barra de compra (mobile): aparece quando os botões saem da tela ===
        const buyBar = $('#buy-bar');
        $('#buy-bar-name').textContent = product.name;
        $('#buy-bar-price').textContent = formatPrice(product.price);

        if (!product.isSoldOut) {
            new IntersectionObserver(([entry]) => {
                buyBar.hidden = entry.isIntersecting;
            }).observe($('#product-actions'));
        }

        // === Segue o percurso: próximas etapas, em ordem ===
        const relatedSection = $('#related-section');
        $('#photo-strip').innerHTML = gallery.map((image, i) => `
            <figure class="embla-slide">
                <button type="button" class="photo-open" data-photo="${i}" aria-label="Ampliar: ${image.alt}">
                    <img src="${image.src}" alt="" loading="lazy" draggable="false">
                </button>
            </figure>
        `).join('');

        const photoPanel = $('#photo-panel');
        const photoImage = $('#photo-image');
        let photoIndex = 0;
        const showPhoto = (index) => {
            photoIndex = (index + gallery.length) % gallery.length;
            photoImage.src = gallery[photoIndex].src;
            photoImage.alt = gallery[photoIndex].alt;
            $('#photo-counter').textContent = `Foto ${photoIndex + 1} de ${gallery.length}`;
        };

        // Arrastar a faixa não pode abrir a foto
        let pressX = 0;
        $('#photo-strip').addEventListener('pointerdown', (event) => {
            pressX = event.clientX;
        });
        $('#photo-strip').addEventListener('click', (event) => {
            const button = event.target.closest('[data-photo]');
            if (!button || Math.abs(event.clientX - pressX) > 6) return;
            showPhoto(Number(button.dataset.photo));
            openPanel(photoPanel);
        });
        $('#photo-prev').addEventListener('click', () => showPhoto(photoIndex - 1));
        $('#photo-next').addEventListener('click', () => showPhoto(photoIndex + 1));
        photoPanel.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowLeft') showPhoto(photoIndex - 1);
            if (event.key === 'ArrowRight') showPhoto(photoIndex + 1);
        });

        const position = PRODUCTS.indexOf(product);
        const related = [...PRODUCTS.slice(position + 1), ...PRODUCTS.slice(0, position)];

        relatedSection.hidden = false;
        $('#related-grid').innerHTML = related.map(productCardHTML).join('');
    }
}

// =========================================
// INIT
// =========================================
applyWhatsappLinks();
updateBadges();
