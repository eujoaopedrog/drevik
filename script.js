// =========================================
// DREVIK — SCRIPT.JS COMPLETO
// =========================================

// =========================================
// UTILITÁRIOS
// =========================================
const WHATSAPP_NUMBER = '554199463742';
const FREE_SHIPPING_MIN = STORE.freeShippingMin;
const MAX_INSTALLMENTS = STORE.maxInstallments;

const formatPrice = (price) => `R$ ${price.toFixed(2).replace('.', ',')}`;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const whatsappUrl = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
// Texto que veio de fora do catálogo nunca entra na página como HTML
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const findProduct = (id) => PRODUCTS.find(p => p.id === id);
// Claro ou escuro vem da cor cadastrada, e não do nome dela
const colors0IsDark = (product) => {
    const [r, g, b] = product.colors[0].hex.match(/\w\w/g).map(part => parseInt(part, 16));
    return r * 0.3 + g * 0.59 + b * 0.11 < 110;
};

// =========================================
// DADOS DA LOJA: o que o painel mudou entra nos textos da página
// =========================================
const SHOP = window.DREVIK_SHOP || {};
const wholePrice = (value) => `R$ ${value % 1 ? value.toFixed(2).replace('.', ',') : value}`;
$$('[data-loja="frete"]').forEach(spot => { spot.textContent = wholePrice(FREE_SHIPPING_MIN); });
$$('[data-loja="parcelas"]').forEach(spot => { spot.textContent = `${MAX_INSTALLMENTS}x`; });
$$('[data-loja="instagram"]').forEach(link => {
    if (SHOP.instagram) link.href = SHOP.instagram;
    else if (window.DREVIK_SHOP) link.remove();
});
const seller = [SHOP.company, SHOP.document && `${SHOP.document.replace(/\D/g, '').length === 14 ? 'CNPJ' : 'CPF'} ${SHOP.document}`, SHOP.address].filter(Boolean).join(', ');
if (seller) $$('.footer-legal').forEach(line => {
    const text = document.createElement('p');
    text.className = 'footer-legal footer-seller';
    text.textContent = seller;
    line.before(text);
});
if (SHOP.notice && $('#header')) {
    const bar = document.createElement(SHOP.noticeLink ? 'a' : 'p');
    bar.className = 'shop-notice';
    bar.textContent = SHOP.notice;
    if (SHOP.noticeLink) bar.href = SHOP.noticeLink;
    $('#header').prepend(bar);
    document.documentElement.classList.add('has-notice');
}

// Contagem anônima: uma por aba, sem cookie e sem dizer quem é. O dono, com o painel aberto, não conta.
const countVisit = (event, item) => {
    try {
        const key = `drevik_v_${event}_${item || ''}`;
        if (sessionStorage.getItem(key) || sessionStorage.getItem('drevik_painel')) return;
        sessionStorage.setItem(key, '1');
        fetch('/api/visita', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, ...(item ? { item } : {}) }) }).catch(() => { });
    } catch { /* sem storage, a visita não é contada */ }
};
countVisit('visita');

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

    <dialog class="panel panel-drawer cart-panel" id="cart-panel" aria-labelledby="cart-title">
        <div class="panel-header">
            <h2 class="panel-title" id="cart-title">Sacola <span class="cart-heading-count" id="cart-heading-count"></span></h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <div class="cart-progress" id="cart-progress">
            <p class="shipping-note" id="shipping-note"></p>
            <div class="shipping-bar" aria-hidden="true"><span id="shipping-bar-fill"></span></div>
        </div>
        <div class="panel-body cart-body">
            <div class="cart-items" id="cart-items"></div>
            <div class="cart-extras" id="cart-extras">
                <div class="cart-section">
                    <div class="cart-section-head">
                        <label class="selector-label" for="cep-input">CEP de entrega</label>
                        <a class="cart-help" data-keep-open href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener">Não sei meu CEP</a>
                    </div>
                    <input type="text" class="cep-input" id="cep-input" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000">
                    <p class="cep-result" id="cep-result" aria-live="polite"></p>
                    <fieldset class="delivery-options" id="cart-delivery" hidden></fieldset>
                </div>
                <div class="cart-section">
                    <div class="cart-section-head">
                        <label class="selector-label" for="cart-note">Observação</label>
                        <span class="cart-help" id="cart-note-count">opcional</span>
                    </div>
                    <textarea class="cart-note" id="cart-note" rows="2" maxlength="240" placeholder="Presente, melhor horário para entrega, dúvida de tamanho..."></textarea>
                </div>
                <div class="cart-suggest" id="cart-suggest"></div>
            </div>
        </div>
        <div class="cart-footer" id="cart-footer">
            <dl class="cart-summary">
                <div><dt>Subtotal <span id="cart-summary-count"></span></dt><dd id="cart-subtotal">R$ 0,00</dd></div>
                <div class="cart-saving" id="cart-saving-row" hidden><dt>Economia</dt><dd id="cart-saving"></dd></div>
                <div><dt>Frete</dt><dd id="cart-shipping"></dd></div>
                <div class="cart-total"><dt>Total</dt><dd><strong id="cart-total">R$ 0,00</strong><span id="cart-installments"></span></dd></div>
            </dl>
            <button type="button" class="btn btn-primary btn-block cart-checkout" id="cart-pay">Finalizar compra</button>
            <p class="cart-offline" id="cart-offline" hidden>O pagamento está fora do ar no momento. <a data-keep-open data-wa="Olá, DREVIK! Não consegui pagar pelo site." target="_blank" rel="noopener">Falar com o suporte</a></p>
            <ul class="cart-trust">
                <li>Sem cadastro</li>
                <li>Até ${MAX_INSTALLMENTS}x sem juros</li>
                <li><a href="trocas.html">Trocas e devoluções</a></li>
            </ul>
        </div>
    </dialog>

    <dialog class="panel panel-drawer pay-panel" id="pay-panel" aria-labelledby="pay-title">
        <div class="panel-header">
            <h2 class="panel-title" id="pay-title">Entrega</h2>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <form class="pay-form" id="pay-form" novalidate>
            <div class="panel-body pay-fields">
                <label class="pay-field"><span>Nome completo</span>
                    <input class="cep-input" name="name" autocomplete="name" maxlength="80" required data-error="Escreva seu nome completo."></label>
                <label class="pay-field"><span>CPF</span>
                    <input class="cep-input" name="cpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00" required data-error="Confira o CPF: a transportadora exige na etiqueta."></label>
                <label class="pay-field"><span>E-mail</span>
                    <input class="cep-input" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required data-error="Confira o e-mail."></label>
                <label class="pay-field"><span>WhatsApp com DDD</span>
                    <input class="cep-input" name="phone" type="tel" inputmode="tel" autocomplete="tel-national" maxlength="20" placeholder="(00) 00000-0000" required data-error="Confira o WhatsApp: DDD e o número com 9 na frente."></label>
                <label class="pay-field"><span>CEP</span>
                    <input class="cep-input" name="cep" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" required data-error="Confira o CEP: são 8 números."></label>
                <fieldset class="delivery-options" id="pay-delivery" hidden></fieldset>
                <label class="pay-field"><span>Rua</span>
                    <input class="cep-input" name="street" autocomplete="address-line1" maxlength="80" required data-error="Escreva o nome da rua."></label>
                <div class="pay-pair">
                <label class="pay-field"><span>Número</span>
                    <input class="cep-input" name="number" autocomplete="off" maxlength="10" placeholder="Ou S/N" required data-error="Escreva o número, ou S/N."></label>
                <label class="pay-field"><span>Complemento</span>
                    <input class="cep-input" name="complement" autocomplete="address-line2" maxlength="40" placeholder="Opcional"></label>
                </div>
                <label class="pay-field"><span>Bairro</span>
                    <input class="cep-input" name="district" autocomplete="address-level3" maxlength="50" required data-error="Escreva o bairro."></label>
                <div class="pay-pair pay-city">
                <label class="pay-field"><span>Cidade</span>
                    <input class="cep-input" name="city" autocomplete="address-level2" maxlength="50" required data-error="Escreva a cidade."></label>
                <label class="pay-field"><span>Estado</span>
                    <input class="cep-input" name="uf" autocomplete="address-level1" maxlength="2" placeholder="PR" required data-error="Escreva a sigla do estado, como PR."></label>
                </div>
            </div>
            <div class="cart-footer">
                <dl class="cart-summary">
                    <div class="pay-coupon">
                        <dt><label for="pay-coupon">Cupom</label></dt>
                        <dd><input class="cep-input" id="pay-coupon" maxlength="24" autocomplete="off" autocapitalize="characters" placeholder="Se tiver"><button type="button" id="coupon-apply">Aplicar</button></dd>
                    </div>
                    <p class="coupon-result" id="coupon-result" role="status"></p>
                    <div id="pay-points-row" hidden>
                        <dt><label class="pay-points"><input type="checkbox" id="pay-points"> <span id="pay-points-label"></span></label></dt>
                        <dd id="pay-points-value"></dd>
                    </div>
                    <div><dt>Frete</dt><dd id="pay-shipping"></dd></div>
                    <div class="cart-total"><dt>Total</dt><dd><strong id="pay-total"></strong></dd></div>
                </dl>
                <p class="pay-error" id="pay-error" role="alert"></p>
                <button type="submit" class="btn btn-primary btn-block cart-checkout" id="pay-submit">Pagar com Pix ou cartão</button>
                <p class="pay-note">O pagamento abre em uma página segura. <button type="button" id="pay-back">Voltar à sacola</button></p>
            </div>
        </form>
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
        <div class="visor-wall" aria-hidden="true"></div>
        <div class="visor-track"></div>
        <button type="button" class="visor-arrow visor-prev" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4 7 12l8 8"/></svg></button>
        <button type="button" class="visor-arrow visor-next" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 8 8-8 8"/></svg></button>
        <button type="button" class="visor-close" aria-label="Fechar foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4 20 20M20 4 4 20"/></svg></button>
        <div class="visor-bar">
            <p class="sr-only visor-name" aria-live="polite"></p>
            <div class="visor-steps"><span class="visor-frame" aria-hidden="true"></span></div>
            <button type="button" class="visor-zoom">Chegar perto</button>
        </div>
    </dialog>

    <dialog class="panel panel-menu" id="menu-panel" aria-label="Menu">
        <div class="panel-header">
            <a class="logo" href="index.html" aria-label="DREVIK, página inicial"><span class="logo-mark" aria-hidden="true"></span></a>
            <button type="button" class="panel-close" data-close>Fechar</button>
        </div>
        <nav class="menu-nav" aria-label="Menu">
            <div class="menu-main">
                <a href="index.html">Início</a>
                <a href="shop.html">Coleção</a>
                <a href="index.html#manifesto">Manifesto</a>
                <a href="index.html#como-comprar">Como comprar</a>
            </div>
            <div class="menu-more">
                <div>
                    <a href="conta.html">Minha conta</a>
                    <a href="pedidos.html">Meus pedidos</a>
                    <button type="button" id="menu-saved">Peças salvas</button>
                </div>
                <div>
                    <button type="button" id="menu-search">Buscar</button>
                    <a href="ajuda.html">Dúvidas</a>
                    <a href="https://wa.me/554199463742" data-wa="Olá, DREVIK! Tenho uma dúvida." target="_blank" rel="noopener">Suporte</a>
                </div>
            </div>
        </nav>
    </dialog>

    <div class="toast-container" id="toast-container" role="status"></div>
`);

const openPanel = (panel) => {
    if (!panel || panel.open) return;
    $$('dialog[open]').forEach(other => other.close());
    panel.showModal();
    // O foco começa no painel, não no "Fechar": no iPhone o botão abria com um contorno em volta
    panel.tabIndex = -1;
    panel.focus();
};

$$('dialog.panel').forEach(panel => {
    panel.addEventListener('click', (e) => {
        // Clique fora do conteúdo cai no próprio dialog (backdrop)
        if (e.target === panel || e.target.closest('[data-close]')) panel.close();
        // Links levam para outra página: o painel fecha junto (inclusive os criados depois)
        const link = e.target.closest('a[href]');
        if (link && !link.hasAttribute('data-keep-open') && !link.classList.contains('is-disabled')) panel.close();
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

// Versão de 560px das fotos da coleção; a tela escolhe qual precisa
const smallPhoto = (src) => src.replace('/colecao/', '/colecao/560/');
const CARD_SIZES = '(max-width: 768px) 68vw, (max-width: 1024px) 50vw, 34vw';
const photoSet = (src) => `src="${smallPhoto(src)}" srcset="${smallPhoto(src)} 560w, ${src} 1000w" sizes="${CARD_SIZES}"`;

const viraHTML = (product, options = {}) => {
    const printSide = product.printSide;
    const otherSide = printSide === 'costas' ? 'frente' : 'costas';
    const printImage = product.images[printSide];
    const otherImage = product.images[otherSide];
    const loading = options.eager ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';

    return `
        <div class="vira" data-vira data-other="${otherSide}" data-print="${printSide}">
            <img class="vira-face" style="view-transition-name: tee-${product.slug}" ${photoSet(printImage.src)} alt="${printImage.alt}" ${loading}>
            <img class="vira-face vira-face-back" ${photoSet(otherImage.src)} alt="" loading="lazy" decoding="async">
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
// TAMANHO DIRETO: um toque no tamanho coloca a peça na sacola
// =========================================
// Tamanho de sempre, escolhido em Minha conta. Só marca a opção: quem escolhe é a pessoa.
const SIZES_STORAGE_KEY = 'drevik_sizes';
const usualSize = (product) => {
    try {
        const size = JSON.parse(localStorage.getItem(SIZES_STORAGE_KEY))?.[product.category];
        return product.sizes.includes(size) && !product.sizesOutOfStock.includes(size) ? size : null;
    } catch { return null; }
};
const saveUsualSizes = (sizes) => {
    try {
        if (Object.values(sizes || {}).some(Boolean)) localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(sizes));
        else localStorage.removeItem(SIZES_STORAGE_KEY);
    } catch { /* sem storage, nada fica marcado */ }
};

// Lembrete de cadastro incompleto. Guarda só quando lembrar de novo, nenhum dado da pessoa.
const CADASTRO_KEY = 'drevik_cadastro';
const cadastroNote = {
    read() { try { return JSON.parse(localStorage.getItem(CADASTRO_KEY)); } catch { return null; } },
    write(from) { try { localStorage.setItem(CADASTRO_KEY, JSON.stringify({ from })); } catch { /* sem storage, sem lembrete */ } },
    mark() { if (!this.read()) this.write(0); },
    later(time) { this.write(Date.now() + time); },
    due() { const note = this.read(); return Boolean(note) && Date.now() >= note.from; },
    clear() { try { localStorage.removeItem(CADASTRO_KEY); } catch { /* nada a apagar */ } }
};

const sizePickHTML = (product) => product.isSoldOut ? '' : `
    <div class="size-pick" role="group" aria-label="Tamanhos da ${product.name}">
        <p>Toque no seu tamanho para pôr na sacola</p>
        <div>
            ${product.sizes.map(size => {
                const out = product.sizesOutOfStock.includes(size);
                return `<button type="button" data-pick="${product.id}" data-pick-size="${size}" ${size === usualSize(product) ? 'class="is-usual"' : ''} ${out ? 'disabled' : ''}
                    aria-label="${out ? `${size}, esgotado` : `Pôr ${product.name} tamanho ${size} na sacola`}">${size}</button>`;
            }).join('')}
        </div>
    </div>
`;

document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-pick]');
    if (!button) return;
    const product = findProduct(button.dataset.pick);
    if (!product) return;
    addToCart(product, product.colors[0].name, button.dataset.pickSize);
    openCart();
});

// =========================================
// CARD DE PRODUTO (coleção, relacionados)
// =========================================
const productCardHTML = (product, options) => {
    const isSaved = getWishlist().includes(product.id);

    return `
        <article class="product-card">
            ${viraHTML(product, options)}
            <button type="button" class="save-btn ${isSaved ? 'active' : ''}" data-save="${product.id}"
                    aria-pressed="${isSaved}" aria-label="Salvar ${product.name}">${HEART_ICON}</button>
            ${product.isSoldOut ? '<span class="card-badge">Esgotado</span>' : ''}
            <div class="card-info">
                <h3><a href="product.html?id=${product.id}">${product.name}</a></h3>
                <p class="card-price">
                    ${product.oldPrice ? `<s>${formatPrice(product.oldPrice)}</s>` : ''}
                    ${formatPrice(product.price)}
                </p>
                ${sizePickHTML(product)}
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
                    <img src="${smallPhoto(product.images[product.printSide].src)}" alt="">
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
const MAX_QUANTITY = 10;

const lineKey = (item) => `${item.id}|${item.color}|${item.size}`;
const pieceCount = (n) => `${n} ${n === 1 ? 'peça' : 'peças'}`;

// Uma linha só entra no pedido se a peça e o tamanho ainda existem em estoque
const isLineAvailable = ({ product, size }) =>
    !product.isSoldOut && product.sizes.includes(size) && !(product.sizesOutOfStock || []).includes(size);

// Conta de quem está conectado: { active, google, user }. O servidor confere tudo de novo ao cobrar.
let account = null;
const loadAccount = async (again = false) => {
    if (account && !again) return account;
    try {
        const response = await fetch('/api/conta');
        account = response.ok ? await response.json() : { active: false, user: null };
    } catch {
        account = { active: false, user: null };
    }
    return account;
};

// Cupom aplicado: { code, kind, amount, value }. O servidor faz a mesma conta ao cobrar.
const COUPON_KEY = 'drevik_cupom';
let coupon = null;
const couponOff = (subtotal) => {
    const cents = Math.round(subtotal * 100);
    if (coupon?.kind === 'percent') return Math.floor(cents * coupon.amount / 100) / 100;
    return coupon?.kind === 'value' ? Math.min(coupon.amount * 100, Math.floor(cents * 0.9)) / 100 : 0;
};
// Link de divulgação: shop.html?cupom=FASE10 já deixa o código pronto
try {
    const shared = new URLSearchParams(window.location.search).get('cupom');
    if (/^[a-z0-9]{3,24}$/i.test(shared || '')) sessionStorage.setItem(COUPON_KEY, shared.toUpperCase());
} catch { /* sem storage, o cupom é digitado */ }

const summarizeCart = (lines) => {
    const available = lines.filter(isLineAvailable);
    const subtotal = getCartTotal(available);
    const saving = available.reduce((sum, { product, quantity }) =>
        sum + (product.oldPrice ? (product.oldPrice - product.price) * quantity : 0), 0);
    const pieces = available.reduce((sum, line) => sum + line.quantity, 0);
    // null: falta o CEP, ou o frete ainda está sendo calculado
    const option = chosenOption();
    const shipping = option && coupon?.kind === 'frete' ? 0 : option?.price ?? null;
    const couponValue = couponOff(subtotal);
    const points = findDiscount(account?.user?.points || 0, subtotal - couponValue);
    const discount = $('#pay-points').checked ? points.value : 0;
    return { available, subtotal, saving, pieces, shipping, points, discount, total: subtotal - couponValue - discount + (shipping ?? 0) };
};

// CEP de entrega: define o frete e adianta o endereço do pagamento
const CEP_STORAGE_KEY = 'drevik_cep';
const NOTE_STORAGE_KEY = 'drevik_note';
let delivery = null;
let cepLookupId = 0;

const saveDelivery = () => {
    try {
        if (delivery) localStorage.setItem(CEP_STORAGE_KEY, JSON.stringify(delivery));
        else localStorage.removeItem(CEP_STORAGE_KEY);
    } catch { /* sem storage, o CEP vale só para esta página */ }
};

const lookupCep = async (digits) => {
    const id = ++cepLookupId;
    const result = $('#cep-result');
    const cep = `${digits.slice(0, 5)}-${digits.slice(5)}`;
    result.textContent = 'Buscando endereço...';
    result.classList.remove('is-error');
    try {
        const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
        if (!response.ok) throw new Error('Falha na busca do CEP');
        const data = await response.json();
        if (id !== cepLookupId) return;
        if (data.erro) {
            delivery = null;
            result.textContent = 'CEP não encontrado. Confira os números.';
            result.classList.add('is-error');
        } else {
            const city = `${data.localidade}/${data.uf}`;
            delivery = {
                cep,
                address: [data.logradouro, data.bairro, city].filter(Boolean).join(', '),
                place: { street: data.logradouro || '', district: data.bairro || '', city: data.localidade || '', uf: data.uf || '' }
            };
            result.textContent = delivery.address;
        }
    } catch {
        if (id !== cepLookupId) return;
        // Sem o endereço, o CEP continua valendo para o pedido
        delivery = { cep, address: '' };
        result.textContent = 'Não foi possível buscar o endereço, mas o CEP vale para o frete.';
    }
    saveDelivery();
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
    renderTotals();
    if (digits.length === 8) {
        lookupCep(digits);
        return;
    }
    cepLookupId++;
    delivery = null;
    $('#cep-result').textContent = '';
    saveDelivery();
});

// Observação livre: vai junto com o pedido
const noteInput = $('#cart-note');
const noteCount = $('#cart-note-count');
const updateNoteCount = () => {
    const length = noteInput.value.length;
    noteCount.textContent = length ? `${length}/${noteInput.maxLength}` : 'opcional';
};
try { noteInput.value = localStorage.getItem(NOTE_STORAGE_KEY) || ''; } catch { /* sem storage */ }
updateNoteCount();
noteInput.addEventListener('input', () => {
    try { localStorage.setItem(NOTE_STORAGE_KEY, noteInput.value); } catch { /* sem storage */ }
    updateNoteCount();
});

// =========================================
// OPÇÕES DE FRETE: o servidor calcula, a pessoa escolhe
// =========================================
const NO_QUOTE = { key: '', state: 'empty', options: [], error: '' };
let quote = NO_QUOTE;
let quoteTimer = 0;
let chosenDelivery = '';
const chosenOption = () => quote.options.find(option => option.id === chosenDelivery) || quote.options[0] || null;
const daysText = (days) => days === null ? '' : days === 1 ? 'até 1 dia útil' : `até ${days} dias úteis`;

const fetchQuote = async (key, cep, items) => {
    let next;
    try {
        const response = await fetch('/api/frete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cep, items })
        });
        const data = await response.json().catch(() => ({}));
        next = response.ok && data.options?.length
            ? { key, state: 'ready', options: data.options, error: '' }
            : { key, state: 'error', options: [], error: data.error || 'Não foi possível calcular o frete.' };
    } catch {
        next = { key, state: 'error', options: [], error: 'Não foi possível calcular o frete. Confira a internet.' };
    }
    // A sacola ou o CEP mudou enquanto o cálculo rodava: essa resposta já não vale
    if (quote.key !== key) return;
    quote = next;
    renderTotals();
};

const refreshQuote = (lines) => {
    const cep = cepInput.value.replace(/\D/g, '');
    const items = lines.filter(isLineAvailable).map(({ id, size, quantity }) => ({ id, size, quantity }));
    if (cep.length !== 8 || !items.length) {
        clearTimeout(quoteTimer);
        quote = NO_QUOTE;
        return;
    }
    const key = `${cep}|${items.map(item => `${item.id}-${item.size}-${item.quantity}`).sort().join('|')}`;
    if (quote.key === key) return;
    quote = { key, state: 'loading', options: [], error: '' };
    // Espera a pessoa terminar de mexer na quantidade antes de consultar
    clearTimeout(quoteTimer);
    quoteTimer = setTimeout(fetchQuote, 350, key, cep, items);
};

const renderDelivery = (box) => {
    const { state, options, error, key } = quote;
    box.hidden = state === 'empty';
    const version = `${key}|${state}`;
    if (box.dataset.version !== version) {
        box.dataset.version = version;
        box.innerHTML = state === 'loading' ? '<p role="status">Calculando o frete...</p>'
            : state === 'error' ? `<p role="alert">${escapeHTML(error)} <button type="button" data-requote>Tentar de novo</button></p>`
                : `<legend>Forma de entrega</legend>${options.map(option => `
                    <label class="delivery-option">
                        <input type="radio" name="${box.id}" value="${escapeHTML(option.id)}">
                        <span>${escapeHTML(option.name)}<small>${daysText(option.days)}</small></span>
                        <strong>${option.price ? formatPrice(option.price) : 'Grátis'}</strong>
                    </label>`).join('')}`;
    }
    box.querySelectorAll('input').forEach(input => { input.checked = input.value === chosenOption()?.id; });
};

['#cart-delivery', '#pay-delivery'].forEach(id => {
    $(id).addEventListener('change', (event) => {
        event.stopPropagation();
        chosenDelivery = event.target.value;
        renderTotals();
    });
    $(id).addEventListener('click', (event) => {
        if (!event.target.closest('[data-requote]')) return;
        quote = NO_QUOTE;
        renderTotals();
    });
});

const shippingLabel = (shipping) => {
    if (shipping !== null) return shipping ? formatPrice(shipping) : 'Grátis';
    return { empty: 'Informe o CEP', loading: 'Calculando...' }[quote.state] || 'Não calculado';
};

// Valores do pedido, na sacola e na entrega
const renderTotals = () => {
    refreshQuote(getCartLines());
    renderDelivery($('#cart-delivery'));
    renderDelivery($('#pay-delivery'));
    const { subtotal, shipping, points, discount, total } = summarizeCart(getCartLines());
    const label = shippingLabel(shipping);
    $('#cart-shipping').textContent = label;
    $('#cart-shipping').classList.toggle('is-free', shipping === 0);
    $('#pay-shipping').textContent = label;
    $('#cart-total').textContent = formatPrice(total);
    $('#pay-total').textContent = formatPrice(total);
    $('#pay-points-row').hidden = !points.value;
    $('#pay-points-label').textContent = `Usar ${points.points} pontos`;
    $('#pay-points-value').textContent = `${discount ? '− ' : ''}${formatPrice(points.value)}`;
    $('#cart-installments').textContent = subtotal > 0
        ? `${shipping === null ? '+ frete, ' : ''}até ${MAX_INSTALLMENTS}x de ${formatPrice(total / MAX_INSTALLMENTS)} sem juros`
        : '';
};

// O servidor diz se o pagamento está ligado; fora do ar, a sacola mostra o suporte
let paymentOffline = false;
let paymentCheck = null;
const checkOnlinePayment = () => {
    paymentCheck ??= fetch('/api/pagamento')
        .then(response => response.ok ? response.json() : null)
        .then(data => { paymentOffline = data?.active !== true; })
        .catch(() => {
            paymentOffline = true;
            paymentCheck = null;
        })
        .then(() => { if (cartPanel.open) renderCart(); });
    return paymentCheck;
};

// Peça removida fica alguns segundos no lugar, com a opção de desfazer
let removed = null;
let highlightKey = null;

const clearRemoved = () => {
    if (removed) clearTimeout(removed.timer);
    removed = null;
};

const lineItemHTML = (line) => {
    const { index, product, color, size, quantity } = line;
    const available = isLineAvailable(line);
    const url = `product.html?id=${product.id}`;
    const sizes = product.sizes.filter(s => s === size || !(product.sizesOutOfStock || []).includes(s));
    const lineTotal = product.price * quantity;
    return `
        <li class="line-item${available ? '' : ' is-unavailable'}${lineKey(line) === highlightKey ? ' is-new' : ''}" data-index="${index}">
            <a class="line-item-img" href="${url}" tabindex="-1" aria-hidden="true">
                <img src="${smallPhoto(product.images[product.printSide].src)}" alt="" loading="lazy">
            </a>
            <div class="line-item-info">
                <div class="line-item-top">
                    <h3><a href="${url}">${product.name}</a></h3>
                    <span class="line-item-price">
                        ${product.oldPrice && available ? `<s>${formatPrice(product.oldPrice * quantity)}</s>` : ''}
                        ${formatPrice(lineTotal)}
                    </span>
                </div>
                <div class="line-item-meta">
                    <span>${escapeHTML(color)}</span>
                    <label class="line-item-size">
                        <span class="sr-only">Tamanho de ${product.name}</span>
                        <select data-action="size" data-index="${index}">
                            ${sizes.map(s => `<option value="${escapeHTML(s)}" ${s === size ? 'selected' : ''}>Tam. ${escapeHTML(s)}</option>`).join('')}
                        </select>
                    </label>
                    ${quantity > 1 ? `<span>${formatPrice(product.price)} cada</span>` : ''}
                </div>
                ${available ? '' : `<p class="line-item-alert">${product.isSoldOut ? 'Esta peça esgotou' : 'Este tamanho esgotou'}. Ela não vai no pedido.</p>`}
                <div class="line-item-actions">
                    <div class="qty" role="group" aria-label="Quantidade de ${product.name}">
                        <button type="button" class="qty-btn" data-action="minus" data-index="${index}" ${quantity <= 1 ? 'disabled' : ''} aria-label="Tirar uma">−</button>
                        <span class="qty-value" aria-live="polite">${quantity}</span>
                        <button type="button" class="qty-btn" data-action="plus" data-index="${index}" ${quantity >= MAX_QUANTITY || !available ? 'disabled' : ''} aria-label="Adicionar mais uma">+</button>
                    </div>
                    <button type="button" class="line-item-remove" data-action="remove" data-index="${index}">Remover</button>
                </div>
            </div>
        </li>
    `;
};

const removedHTML = () => `
    <li class="line-removed">
        <span>${removed.product.name} (${escapeHTML(removed.item.size)}) saiu da sacola.</span>
        <button type="button" data-action="undo">Desfazer</button>
    </li>
`;

const suggestionHTML = (products, title) => `
    <p class="label">${title}</p>
    ${products.map(p => `
        <button type="button" class="suggest-item" data-quick="${p.id}" aria-label="Comprar ${p.name}">
            <img src="${smallPhoto(p.images[p.printSide].src)}" alt="">
            <span><strong>${p.name}</strong>${formatPrice(p.price)}</span>
            <span class="suggest-add" aria-hidden="true">+</span>
        </button>
    `).join('')}
`;

const renderCart = () => {
    if (!cartItemsEl) return;
    const lines = getCartLines();
    const extras = $('#cart-extras');
    const suggest = $('#cart-suggest');

    if (lines.length === 0) {
        const saved = getWishlist().length;
        cartItemsEl.innerHTML = `
            ${removed ? `<ul class="line-list">${removedHTML()}</ul>` : ''}
            <div class="panel-empty cart-empty">
                <p class="cart-empty-title">Sua sacola está vazia.</p>
                <p>Cada processo começa com uma peça.</p>
                <div class="cart-empty-actions">
                    <a class="btn btn-primary" href="shop.html">Ver a coleção</a>
                    ${saved ? `<button type="button" class="btn" id="cart-open-saved">Ver ${pieceCount(saved)} ${saved === 1 ? 'salva' : 'salvas'}</button>` : ''}
                </div>
            </div>
            <div class="cart-suggest">${suggestionHTML(PRODUCTS.filter(p => !p.isSoldOut).slice(0, 4), 'Comece por aqui')}</div>
        `;
        $('#cart-open-saved')?.addEventListener('click', () => openSaved());
        extras.hidden = true;
        cartFooter.hidden = true;
        $('#cart-progress').hidden = true;
        $('#cart-heading-count').textContent = '';
        return;
    }

    extras.hidden = false;
    cartFooter.hidden = false;
    $('#cart-progress').hidden = false;

    const rows = lines.map(lineItemHTML);
    if (removed) rows.splice(Math.min(removed.index, rows.length), 0, removedHTML());
    cartItemsEl.innerHTML = `<ul class="line-list">${rows.join('')}</ul>`;

    const { subtotal, saving, pieces } = summarizeCart(lines);
    const missing = FREE_SHIPPING_MIN - subtotal;

    const inCart = lines.map(line => line.id);
    const suggestions = missing > 0
        ? PRODUCTS.filter(p => !inCart.includes(p.id) && !p.isSoldOut && p.price >= missing).slice(0, 2)
        : [];
    suggest.hidden = suggestions.length === 0;
    suggest.innerHTML = suggestions.length ? suggestionHTML(suggestions, 'Mais uma e o frete sai grátis') : '';

    $('#cart-heading-count').textContent = `(${pieces})`;
    $('#cart-summary-count').textContent = `(${pieceCount(pieces)})`;
    $('#cart-subtotal').textContent = formatPrice(subtotal);
    $('#cart-saving-row').hidden = saving <= 0;
    $('#cart-saving').textContent = `− ${formatPrice(saving)}`;
    renderTotals();
    $('#shipping-note').textContent = missing > 0
        ? `Faltam ${formatPrice(missing)} para o frete grátis`
        : 'Você ganhou frete grátis';
    $('#shipping-note').classList.toggle('done', missing <= 0);
    $('#shipping-bar-fill').style.width = `${Math.min(100, (subtotal / FREE_SHIPPING_MIN) * 100)}%`;

    $('#cart-pay').disabled = pieces === 0 || paymentOffline;
    $('#cart-offline').hidden = !paymentOffline;
    highlightKey = null;
};

if (cartItemsEl) {
    cartItemsEl.addEventListener('click', (e) => {
        const button = e.target.closest('button[data-action]');
        if (!button) return;

        const cart = getCart();
        if (button.dataset.action === 'undo') {
            if (!removed) return;
            cart.splice(Math.min(removed.index, cart.length), 0, removed.item);
            clearRemoved();
            setCart(cart);
            renderCart();
            return;
        }

        const idx = Number(button.dataset.index);
        if (!cart[idx]) return;

        if (button.dataset.action === 'plus') {
            // Perto do fim do estoque, a sacola não passa do que existe
            const left = findProduct(cart[idx].id)?.left?.[cart[idx].size] ?? MAX_QUANTITY;
            if (cart[idx].quantity >= left) showToast(left === 1 ? 'Só resta uma neste tamanho' : `Só restam ${left} neste tamanho`);
            cart[idx].quantity = Math.max(1, Math.min(MAX_QUANTITY, left, cart[idx].quantity + 1));
        } else if (button.dataset.action === 'minus') {
            cart[idx].quantity = Math.max(1, cart[idx].quantity - 1);
        } else if (button.dataset.action === 'remove') {
            clearRemoved();
            const [item] = cart.splice(idx, 1);
            removed = { item, index: idx, product: findProduct(item.id) };
            removed.timer = setTimeout(() => { removed = null; if (cartPanel.open) renderCart(); }, 6000);
        }
        setCart(cart);
        renderCart();
    });

    // Trocar o tamanho sem tirar a peça da sacola; se já houver o mesmo tamanho, as quantidades se somam
    cartItemsEl.addEventListener('change', (e) => {
        const select = e.target.closest('select[data-action="size"]');
        if (!select) return;
        const cart = getCart();
        const idx = Number(select.dataset.index);
        const item = cart[idx];
        if (!item) return;
        const twin = cart.find((other, i) => i !== idx && other.id === item.id && other.color === item.color && other.size === select.value);
        if (twin) {
            twin.quantity = Math.min(MAX_QUANTITY, twin.quantity + item.quantity);
            cart.splice(idx, 1);
            highlightKey = lineKey(twin);
        } else {
            item.size = select.value;
            highlightKey = lineKey(item);
        }
        setCart(cart);
        renderCart();
    });
}

const openCart = () => {
    clearRemoved();
    $('#pay-points').checked = false;
    checkOnlinePayment();
    renderCart();
    openPanel(cartPanel);
};

// =========================================
// ENTREGA E PAGAMENTO (Mercado Pago)
// =========================================
const CUSTOMER_STORAGE_KEY = 'drevik_customer';
const LAST_ORDER_KEY = 'drevik_last_order';
const ORDERS_KEY = 'drevik_orders';
const payForm = $('#pay-form');
const payFields = payForm.elements;
const formatCep = (value) => {
    const cep = value.replace(/\D/g, '').slice(0, 8);
    return cep.length > 5 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep;
};

// O CEP preenche rua, bairro, cidade e estado. Cada CEP preenche uma vez só,
// para não apagar o que a pessoa corrigiu.
let filledCep = '';
const fillPlace = () => {
    if (!delivery?.place || delivery.cep === filledCep) return;
    if (filledCep) payFields.number.value = payFields.complement.value = '';
    filledCep = delivery.cep;
    Object.entries(delivery.place).forEach(([key, value]) => { payFields[key].value = value; });
};
new MutationObserver(fillPlace).observe($('#cep-result'), { childList: true });

const isCpf = (value) => {
    const cpf = value.replace(/\D/g, '');
    if (cpf.length !== 11 || /^(.)\1+$/.test(cpf)) return false;
    const digit = (size) => [...cpf.slice(0, size)].reduce((sum, n, i) => sum + n * (size + 1 - i), 0) * 10 % 11 % 10;
    return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
};
const formatCpf = (value) => value.replace(/\D/g, '').slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');

// Telefone do Brasil: DDD que existe, mais celular (9 na frente) ou fixo (2 a 5)
const DDD = /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])/;
const isPhone = (value) => {
    const number = value.replace(/\D/g, '');
    return DDD.test(number) && /^..(9\d{8}|[2-5]\d{7})$/.test(number);
};
const formatPhone = (value) => {
    let number = value.replace(/\D/g, '').replace(/^0+/, '');
    // Colado ou preenchido com o +55 do Brasil. O 55 também é DDD, no Rio Grande do Sul
    if (number.startsWith('55') && (number.length > 12 || (number.length === 12 && !isPhone(number.slice(0, 11))))) number = number.slice(2);
    number = number.slice(0, 11);
    if (number.length < 3) return number && `(${number}`;
    const cut = number.length > 10 ? 7 : 6;
    return `(${number.slice(0, 2)}) ${number.slice(2, cut)}${number.length > cut ? `-${number.slice(cut)}` : ''}`;
};

const MASKS = { cpf: formatCpf, phone: formatPhone };
const PHONE_CPF_CHECKS = {
    cpf: (digits, value) => digits.length < 11 ? ['Faltam números no CPF.', false] : isCpf(value) ? ['✓ CPF certo.', true] : ['Esse CPF não existe. Confira os números.', false],
    phone: (digits, value) => digits.length > 1 && !DDD.test(digits) ? ['Esse DDD não existe.', false]
        : isPhone(value) ? ['✓ Telefone certo.', true] : digits.length < 10 ? ['Faltam números no telefone.', false] : ['Confira o telefone. Celular começa com 9 depois do DDD.', false]
};
// Escreve o aviso embaixo do campo e impede o envio enquanto estiver errado
const checkField = (field, typing = false) => {
    const hint = field.closest('.pay-field')?.querySelector('[data-hint]');
    if (!hint) return;
    const digits = field.value.replace(/\D/g, '');
    const [message, right] = digits ? PHONE_CPF_CHECKS[field.name](digits, field.value) : ['', true];
    // No meio da digitação ainda não é erro faltar número
    const waiting = typing && message.startsWith('Faltam');
    field.setCustomValidity(right ? '' : message);
    field.toggleAttribute('aria-invalid', false);
    if (!right && !waiting) field.setAttribute('aria-invalid', 'true');
    hint.textContent = !digits || waiting ? hint.dataset.hint : message;
    hint.classList.toggle('is-ok', Boolean(digits) && right);
};
document.addEventListener('input', ({ target }) => {
    const mask = MASKS[target.name];
    if (!mask || !target.matches('input')) return;
    // O cursor continua depois do mesmo número, para dar para corrigir no meio
    const before = target.value.slice(0, target.selectionStart).replace(/\D/g, '').length;
    const atEnd = target.selectionStart === target.value.length;
    target.value = mask(target.value);
    if (!atEnd) {
        let at = 0;
        for (let seen = 0; at < target.value.length && seen < before; at++) if (/\d/.test(target.value[at])) seen++;
        target.setSelectionRange(at, at);
    }
    checkField(target, true);
});
document.addEventListener('change', ({ target }) => { if (MASKS[target.name]) checkField(target); });
// Campo errado dentro de uma parte recolhida: abre para a pessoa ver
document.addEventListener('invalid', ({ target }) => { target.closest('details')?.setAttribute('open', ''); }, true);

const fieldValid = (field) => {
    if (field.name === 'phone') return isPhone(field.value);
    if (field.name === 'cep') return Boolean(findShipping(field.value));
    if (field.name === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(field.value.trim());
    if (field.name === 'cpf') return isCpf(field.value);
    if (field.name === 'uf') return /^[a-z]{2}$/i.test(field.value.trim());
    const min = { complement: 0, number: 1, district: 2, city: 2 }[field.name] ?? 3;
    return field.value.trim().length >= min;
};

// Endereço da última compra: só serve se o CEP ainda for o mesmo
const fillSaved = (place, cep) => {
    if (!place?.street || filledCep || formatCep(cep || '') !== cepInput.value) return;
    filledCep = cepInput.value;
    ['street', 'number', 'complement', 'district', 'city', 'uf'].forEach(key => { payFields[key].value = place[key] || ''; });
};

const openPay = () => {
    try {
        const saved = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY)) || {};
        ['name', 'email'].forEach(key => { payFields[key].value ||= saved[key] || ''; });
        payFields.phone.value ||= formatPhone(saved.phone || '');
        fillSaved(saved.place, saved.cep);
    } catch { /* sem dados salvos, começa em branco */ }
    payFields.cep.value = cepInput.value;
    fillPlace();
    // A sacola pode ter mudado desde a última vez: o cupom é conferido de novo
    try { $('#pay-coupon').value ||= sessionStorage.getItem(COUPON_KEY) || ''; } catch { /* sem storage */ }
    if ($('#pay-coupon').value) applyCoupon();
    countVisit('pagamento');
    // CEP guardado por uma versão antiga da loja: busca o endereço de novo
    if (cepInput.value.length === 9 && !delivery?.place) lookupCep(cepInput.value.replace(/\D/g, ''));
    // Quem tem conta não digita tudo de novo
    loadAccount().then(({ user }) => {
        if (!user) return;
        payFields.name.value ||= user.name || '';
        payFields.email.value ||= user.email || '';
        payFields.phone.value ||= formatPhone(user.phone || '');
        if (!payFields.cep.value && user.cep) {
            payFields.cep.value = cepInput.value = formatCep(user.cep);
            fillSaved(user.place, user.cep);
            payFields.cep.dispatchEvent(new Event('input', { bubbles: true }));
        }
        renderTotals();
    });
    renderTotals();
    $('#pay-error').textContent = '';
    openPanel($('#pay-panel'));
};

$('#cart-pay').addEventListener('click', openPay);
$('#pay-back').addEventListener('click', openCart);

payForm.addEventListener('input', (e) => {
    if (e.target.id === 'pay-coupon') return;
    if (e.target.id === 'pay-points') {
        renderTotals();
        return;
    }
    if (e.target.type === 'radio') return;
    e.target.removeAttribute('aria-invalid');
    $('#pay-error').textContent = '';
    if (e.target.name === 'uf') e.target.value = e.target.value.toUpperCase();
    if (e.target.name !== 'cep') return;
    e.target.value = formatCep(e.target.value);
    cepInput.value = e.target.value;
    cepInput.dispatchEvent(new Event('input'));
});

const applyCoupon = async () => {
    const input = $('#pay-coupon');
    const code = input.value.trim().toUpperCase();
    const result = $('#coupon-result');
    coupon = null;
    result.textContent = '';
    try { if (code) sessionStorage.setItem(COUPON_KEY, code); else sessionStorage.removeItem(COUPON_KEY); } catch { /* sem storage */ }
    if (code) {
        $('#coupon-apply').disabled = true;
        try {
            const response = await fetch('/api/cupom', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code, items: getCartLines().filter(isLineAvailable).map(({ id, size, quantity }) => ({ id, size, quantity })) })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error);
            coupon = data;
            result.textContent = data.kind === 'frete' ? 'Frete grátis aplicado.' : `Desconto de ${formatPrice(data.value)} aplicado.`;
        } catch (error) {
            result.textContent = (error instanceof TypeError ? '' : error.message) || 'Não deu para conferir o cupom. Tente de novo.';
        }
        $('#coupon-apply').disabled = false;
    }
    result.classList.toggle('is-error', Boolean(code) && !coupon);
    renderTotals();
};
$('#coupon-apply').addEventListener('click', applyCoupon);
$('#pay-coupon').addEventListener('keydown', (event) => {
    // Enter confere o cupom, em vez de enviar o pedido
    if (event.key !== 'Enter') return;
    event.preventDefault();
    applyCoupon();
});

const setPaying = (busy) => {
    $('#pay-submit').disabled = busy;
    $('#pay-submit').textContent = busy ? 'Abrindo o pagamento...' : 'Pagar com Pix ou cartão';
};

payForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fields = [...payForm.querySelectorAll('.pay-field input')];
    const wrong = fields.filter(field => !fieldValid(field));
    fields.forEach(field => field.toggleAttribute('aria-invalid', false));
    if (wrong.length) {
        wrong.forEach(field => field.setAttribute('aria-invalid', 'true'));
        $('#pay-error').textContent = wrong[0].dataset.error;
        wrong[0].focus();
        return;
    }

    const { available: lines, discount, total, shipping } = summarizeCart(getCartLines());
    if (shipping === null) {
        $('#pay-error').textContent = quote.state === 'loading' ? 'Espere o cálculo do frete terminar.' : 'Falta calcular o frete. Confira o CEP.';
        return;
    }
    const place = Object.fromEntries(['street', 'number', 'complement', 'district', 'city', 'uf'].map(key => [key, payFields[key].value.trim()]));
    const customer = {
        name: payFields.name.value.trim(),
        email: payFields.email.value.trim(),
        phone: payFields.phone.value.trim(),
        cep: payFields.cep.value
    };
    setPaying(true);
    try {
        const response = await fetch('/api/pagamento', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                items: lines.map(({ id, size, quantity }) => ({ id, size, quantity })),
                customer: { ...customer, ...place, cpf: payFields.cpf.value },
                delivery: chosenOption().id,
                note: noteInput.value.trim(),
                usePoints: discount > 0,
                ...(coupon ? { coupon: coupon.code } : {}),
                total
            })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.url) {
            // Preço ou frete mudou: calcula de novo antes da próxima tentativa
            if (response.status === 409) {
                quote = NO_QUOTE;
                if (/cupom/i.test(data.error || '')) {
                    coupon = null;
                    $('#coupon-result').textContent = '';
                }
                renderTotals();
            }
            throw new Error(data.error);
        }
        // Este aparelho lembra do pedido e mostra em Meus pedidos sem pedir o código
        try {
            // O CPF não fica guardado no aparelho
            localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify({ ...customer, place }));
            localStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ code: data.code, cart: getCart() }));
        } catch { /* sem storage, o pedido é encontrado pelo código */ }
        writeList(ORDERS_KEY, [{ code: data.code, phone: customer.phone }, ...readList(ORDERS_KEY)].slice(0, 10));
        window.location.href = data.url;
    } catch (error) {
        setPaying(false);
        $('#pay-error').textContent = (error instanceof TypeError ? '' : error.message)
            || 'Não foi possível abrir o pagamento. Confira a internet e tente de novo.';
    }
});

// Voltou do Mercado Pago pelo botão do navegador: o formulário volta a funcionar
window.addEventListener('pageshow', () => setPaying(false));

const addToCart = (product, color, size, quantity = 1) => {
    countVisit('sacola');
    const cart = getCart();
    const existing = cart.find(item => item.id === product.id && item.color === color && item.size === size);

    if (existing) {
        existing.quantity = Math.min(MAX_QUANTITY, existing.quantity + quantity);
    } else {
        cart.push({ id: product.id, color, size, quantity });
    }

    highlightKey = lineKey({ id: product.id, color, size });
    setCart(cart);

    // O contador da sacola pulsa para mostrar que a peça entrou
    const badge = $('#cart-count');
    if (badge) {
        badge.classList.remove('bump');
        void badge.offsetWidth;
        badge.classList.add('bump');
    }
};

// Outra aba mexeu na sacola: atualiza contador e painel aberto
window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEYS.cart && e.key !== STORAGE_KEYS.wishlist) return;
    updateBadges();
    if (cartPanel?.open) renderCart();
});

const cartToggle = $('#cart-toggle');
if (cartToggle) cartToggle.addEventListener('click', openCart);

// =========================================
// SITUAÇÃO DO PEDIDO (Meus pedidos e exemplo da página inicial)
// =========================================
const ORDER_STEPS = ['Pago', 'Em preparação', 'Enviado', 'Entregue'];
const ORDER_STAGES = { preparando: 1, enviado: 2, entregue: 3 };
const ORDER_PROBLEMS = {
    aguardando: 'Aguardando o pagamento',
    recusado: 'Pagamento não aprovado',
    devolvido: 'Valor devolvido'
};

const trackingHTML = (tracking) => /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(tracking)
    ? `<a class="btn" href="https://rastreamento.correios.com.br/app/index.php?objetos=${tracking}" target="_blank" rel="noopener">Rastrear ${tracking}</a>`
    : `<a class="btn" href="https://www.melhorrastreio.com.br/app/${encodeURIComponent(tracking)}" target="_blank" rel="noopener">Rastrear ${escapeHTML(tracking)}</a>`;

const longDate = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

const orderHTML = ({ code, createdAt, payment, stage, tracking, eta, payUrl, items, shipping, delivery: way, discount, coupon: used, reviewKey, points, total }) => {
    const current = payment === 'pago' ? ORDER_STAGES[stage] ?? 1 : -1;
    return `
        <article class="order-card">
            <header class="order-head">
                <h3>Pedido ${code}</h3>
                ${createdAt ? `<p>${new Date(createdAt).toLocaleDateString('pt-BR')}</p>` : ''}
            </header>
            ${current < 0 ? `<p class="order-status">${ORDER_PROBLEMS[payment]}</p>` : `
                <ol class="order-steps" aria-label="Etapas do pedido">
                    ${ORDER_STEPS.map((step, i) => `<li class="${i <= current ? 'is-done' : ''}" ${i === current ? 'aria-current="step"' : ''}>${step}</li>`).join('')}
                </ol>`}
            ${way?.days && current >= 0 && current < 2 ? `<p>Chega em ${daysText(way.days)} depois do pagamento.</p>` : ''}
            ${eta ? `<p class="order-eta">Previsão de chegada: <strong>${longDate(eta)}</strong></p>` : ''}
            <ul class="order-items">
                ${items.map(item => `<li><span>${Number(item.quantity)}x ${escapeHTML(item.name)}, tamanho ${escapeHTML(item.size)}</span><span>${formatPrice(item.price * item.quantity)}</span></li>`).join('')}
                ${used?.value ? `<li><span>Cupom ${escapeHTML(used.code)}</span><span>− ${formatPrice(used.value)}</span></li>` : ''}
                ${discount ? `<li><span>Desconto dos pontos</span><span>− ${formatPrice(discount)}</span></li>` : ''}
                <li><span>Frete${way ? `, ${escapeHTML(way.name)}` : ''}</span><span>${shipping ? formatPrice(shipping) : 'Grátis'}</span></li>
                <li class="order-total"><span>Total</span><span>${formatPrice(total)}</span></li>
            </ul>
            ${points ? `<p>Este pedido rendeu ${points} pontos para quem tem conta.</p>` : ''}
            ${tracking ? trackingHTML(tracking) : ''}
            ${reviewKey ? `<a class="btn" href="avaliar.html#${escapeHTML(reviewKey)}">Avaliar a compra</a>` : ''}
            ${/^https:/.test(payUrl) ? `<a class="btn btn-primary" href="${escapeHTML(payUrl)}">Pagar agora</a>` : ''}
        </article>
    `;
};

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
                    return `<button type="button" class="size-btn${size === usualSize(product) ? ' is-usual' : ''}" data-quick-size="${size}" aria-pressed="false" ${out ? `disabled aria-label="${size}, esgotado"` : ''}>${size}</button>`;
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
        <a class="quick-more" href="product.html?id=${product.id}">Ver fotos, medidas e a história</a>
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
            <img src="${smallPhoto(p.images[p.printSide].src)}" alt="">
            <span class="search-result-name">${p.name}</span>
            <span class="search-result-price">${formatPrice(p.price)}</span>
        </a>
    `).join('');
});

// =========================================
// MENU MOBILE
// =========================================
// A página aberta fica marcada no menu
const pageName = (path) => path.split('/').pop().replace('.html', '') || 'index';
$$('#menu-panel .menu-nav a').forEach(link => {
    if (link.origin === location.origin && !link.hash && pageName(link.pathname) === pageName(location.pathname)) link.setAttribute('aria-current', 'page');
});

const menuToggle = $('#menu-toggle');
if (menuToggle) menuToggle.addEventListener('click', () => openPanel($('#menu-panel')));
$('#menu-search').addEventListener('click', openSearch);
$('#menu-saved').addEventListener('click', openSaved);

// =========================================
// O PERCURSO (index.html)
// =========================================
// Fases com estampa desenhada em grãos: o número é a forma dela em ink-journey.js. A cena só
// encaixa na foto original; peça nova, ou com a foto trocada, aparece em "Acabou de chegar".
const INK_SHAPES = { 'phase-one': [1, 'costas'], 'the-process': [2, 'costas'], 'every-scar': [3, 'costas'], 'stay-hard': [4, 'frente'] };
const COUNT = ['', 'Uma', 'Duas', 'Três', 'Quatro'];
const CHAPTERS = PRODUCTS.filter(({ slug, home, printSide, images }) => home !== false && INK_SHAPES[slug]?.[1] === printSide
    && images[printSide].src === `img/colecao/${slug}-${printSide}-modelo.webp`);
const routeStages = $('#route-stages');
if (routeStages) {
    $('#hero-count').textContent = CHAPTERS.length > 1
        ? `${COUNT[CHAPTERS.length]} camisetas, ${COUNT[CHAPTERS.length].toLowerCase()} fases.` : 'Uma camiseta, um processo.';
    const fresh = PRODUCTS.filter(product => product.home !== false && !CHAPTERS.includes(product));
    $('#novas').hidden = !fresh.length;
    $('#novas-grid').innerHTML = fresh.slice(0, 6).map(product => productCardHTML(product)).join('');
    routeStages.innerHTML = CHAPTERS.map((product, i) => {
        const photo = product.images[product.printSide];
        const { cx, cy } = product.print;
        return `
            <article class="chapter" id="etapa-${i + 1}" data-shape="${INK_SHAPES[product.slug][0]}" data-tone="${colors0IsDark(product) ? 'dark' : 'light'}" aria-labelledby="etapa-${i + 1}-titulo">
                <div class="chapter-pin">
                    <div class="chapter-stage" aria-hidden="true"><div class="art-slot"></div></div>
                    <div class="scene" style="background: ${product.studio.backdrop}">
                        <img class="scene-photo" src="${photo.src}" alt="${photo.alt}" loading="lazy" decoding="async"
                             style="aspect-ratio: ${product.studio.ratio}; transform-origin: ${cx * 100}% ${cy * 100}%; --fade: ${product.studio.fade}">
                    </div>
                    <div class="scene-info" style="--studio: ${product.studio.floor}">
                        <h2 class="display scene-verb" id="etapa-${i + 1}-titulo">${product.step}</h2>
                        <p class="scene-story">${product.story}</p>
                        <div class="scene-buy">
                            <div class="scene-product">
                                <a href="product.html?id=${product.id}">${product.name}</a>
                                <p>${product.oldPrice ? `<s>${formatPrice(product.oldPrice)}</s> ` : ''}${formatPrice(product.price)}</p>
                            </div>
                            ${sizePickHTML(product)}
                            <a class="scene-more" href="product.html?id=${product.id}">Ver fotos e medidas</a>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }).join('');
}

window.DREVIK_PRINTS = CHAPTERS;

const journeyNav = $('#journey-nav');
if (journeyNav) {
    journeyNav.innerHTML = `
        <ol>
            ${CHAPTERS.map((product, i) => `
                <li><a href="#etapa-${i + 1}" data-step="${i}"><span class="journey-bar"><span></span></span><span class="journey-name">${product.step}</span></a></li>
            `).join('')}
        </ol>
    `;
}

// O exemplo em "como comprar" é a mensagem de verdade que a sacola escreve
const orderExample = $('#order-example');
if (orderExample) {
    const items = PRODUCTS.slice(0, 2).map(({ name, price }) => ({ name, price, size: 'G', quantity: 1 }));
    orderExample.innerHTML = orderHTML({
        code: 'DRV-7K2M4X',
        payment: 'pago',
        stage: 'enviado',
        items,
        shipping: 0,
        total: items.reduce((sum, item) => sum + item.price, 0)
    });
}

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
            ? filtered.map((product, i) => productCardHTML(product, { eager: i < 2 })).join('')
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
// AVISE QUANDO VOLTAR
// =========================================
const setupRestock = (product) => {
    const form = $('#restock-form');
    const result = $('#restock-result');
    $('#restock-open').addEventListener('click', ({ currentTarget }) => {
        form.hidden = !form.hidden;
        currentTarget.setAttribute('aria-expanded', String(!form.hidden));
        if (!form.hidden) form.elements.email.focus();
    });
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const { size, email } = Object.fromEntries(new FormData(form));
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
            result.textContent = 'Confira o e-mail.';
            form.elements.email.focus();
            return;
        }
        const button = form.querySelector('button');
        button.disabled = true;
        try {
            const response = await fetch('/api/avise', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ product: product.id, size, email: email.trim() })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error);
            result.textContent = `Combinado. Quando o ${size} voltar, você recebe um e-mail.`;
        } catch (error) {
            result.textContent = (error instanceof TypeError ? '' : error.message) || 'Não deu para anotar agora. Tente de novo.';
        }
        button.disabled = false;
    });
};

// =========================================
// AVALIAÇÕES DA PEÇA: só de quem comprou e recebeu
// =========================================
const REVIEW_FITS = { pequeno: 'Ficou pequena', certo: 'Vestiu certo', grande: 'Ficou grande' };
const showReviews = async (product) => {
    const section = document.createElement('section');
    section.className = 'reviews-section';
    section.id = 'avaliacoes';
    section.setAttribute('aria-labelledby', 'reviews-title');
    section.innerHTML = '<h2 class="display related-title" id="reviews-title">Quem já veste</h2><div class="reviews-list" id="reviews-list"></div>';
    $('.story').after(section);
    try {
        const response = await fetch(`/api/avaliacao?peca=${product.id}`);
        const { reviews } = await response.json();
        if (!reviews.length) throw new Error();
        const right = reviews.filter(({ fit }) => fit === 'certo').length;
        section.querySelector('h2').insertAdjacentHTML('afterend', `<p class="reviews-sum"><strong>${String(product.reviews.average).replace('.', ',')} de 5</strong> ${reviews.length > 2 ? `Vestiu certo para ${right} de ${reviews.length}.` : ''}</p>`);
        $('#reviews-list').innerHTML = reviews.map(({ rating, fit, body, name, size, photo, reply, at }) => `
            <article class="review">
                ${photo ? `<img src="foto/avaliacao/${escapeHTML(photo)}.webp" alt="Foto de ${escapeHTML(name)} com a ${product.name}" loading="lazy">` : ''}
                <div class="stitches" role="img" aria-label="${rating} de 5">${[1, 2, 3, 4, 5].map(i => `<i${i <= rating ? ' class="is-on"' : ''}></i>`).join('')}</div>
                ${body ? `<p>${escapeHTML(body)}</p>` : ''}
                <p class="review-who">${escapeHTML(name)}, tamanho ${escapeHTML(size)}. ${REVIEW_FITS[fit] || ''}, em <time datetime="${new Date(at).toISOString().slice(0, 10)}">${new Date(at).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</time></p>
                ${reply ? `<p class="review-reply"><strong>DREVIK</strong> ${escapeHTML(reply)}</p>` : ''}
            </article>`).join('');
    } catch {
        section.remove();
        $('.product-rating')?.remove();
    }
};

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
            ...(product.reviews ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.reviews.average, reviewCount: product.reviews.count } } : {}),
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
        countVisit('peca', product.id);

        const otherSide = product.printSide === 'costas' ? 'frente' : 'costas';
        const gallery = [
            product.images[product.printSide],
            product.images[otherSide],
            product.images[`${product.printSide}Flat`],
            product.images[`${otherSide}Flat`]
            // Mesmas fotos, todas em 4:5: a pessoa e a peça aparecem inteiras no quadro
        ].filter(Boolean).map(image => ({ ...image, src: image.src.replace('/colecao/', '/galeria/1200/') }));
        const photoShape = (image) => image.cortada ? 'is-cropped' : image.fundo?.length === 6 ? 'is-soft' : '';
        // Fundo oposto à cor da peça: preta sobre claro, off white sobre escuro
        document.documentElement.dataset.tone = colors0IsDark(product) ? 'light' : 'dark';
        const colors = product.colors;
        const isSaved = getWishlist().includes(product.id);
        const sizesOut = product.isSoldOut ? product.sizes : product.sizesOutOfStock;
        const installment = formatPrice(product.price / MAX_INSTALLMENTS);
        const pairForFreeShipping = product.price * 2 >= FREE_SHIPPING_MIN;
        const hasSizeGuide = Boolean(SIZE_GUIDE[product.category]);
        const sizeQuestion = hasSizeGuide
            ? `Olá, DREVIK! Estou em dúvida sobre o tamanho da ${product.name}. Pode me ajudar?`
            : `Olá, DREVIK! Quais são as medidas da ${product.name}? Quero escolher o tamanho certo.`;

        // A página inteira pega a cor da parede da foto que está à mostra
        const paintStage = (index) => {
            const wall = gallery[index].fundo || [product.studio.floor];
            const six = wall.length === 6 ? wall : Array(6).fill(wall[0]);
            [productLayout, $('#photo-panel')].forEach(place => six.forEach((color, i) => place.style.setProperty(`--wall-${i + 1}`, color)));
            const [r, g, b] = six[1].match(/\w\w/g).map(part => parseInt(part, 16));
            document.body.dataset.stage = r * 0.3 + g * 0.59 + b * 0.11 < 110 ? 'dark' : 'light';
            document.body.toggleAttribute('data-cropped', Boolean(gallery[index].cortada));
        };
        paintStage(0);

        productLayout.innerHTML = `
            <div class="gallery" role="group" aria-label="Fotos da ${product.name}">
                <div class="gallery-stage" id="photo-strip" tabindex="0" aria-label="Foto da peça. Deslize ou use as setas para trocar.">
                    ${gallery.map((image, i) => `
                        <button type="button" class="photo-open ${photoShape(image)}" data-photo="${i}" tabindex="-1" aria-label="Ampliar: ${image.alt}">
                            <img ${i === 0 ? `style="view-transition-name: tee-${product.slug}" fetchpriority="high"` : 'loading="lazy" decoding="async"'} src="${image.src}" alt="" width="1000" height="1250" draggable="false">
                        </button>
                    `).join('')}
                </div>
                <div class="gallery-thumbs" id="photo-thumbs">
                    ${gallery.map((image, i) => `
                        <button type="button" data-thumb="${i}" aria-current="${i === 0}" aria-label="Mostrar: ${image.alt}">
                            <img src="${image.src.replace('/1200/', '/160/')}" alt="" width="160" height="200">
                        </button>
                    `).join('')}
                </div>
            </div>

            <div class="product-details">
                <h1 class="product-name">${product.name}</h1>
                <p class="script product-tagline">${product.tagline}</p>

                <div class="product-price-row">
                    ${product.oldPrice ? `<s class="product-price-old">${formatPrice(product.oldPrice)}</s>` : ''}
                    <strong class="product-price">${formatPrice(product.price)}</strong>
                    <span class="product-installments">ou ${MAX_INSTALLMENTS}x de ${installment} sem juros</span>
                </div>
                ${product.reviews ? `<a class="product-rating" href="#avaliacoes">${String(product.reviews.average).replace('.', ',')} de 5, ${product.reviews.count} ${product.reviews.count === 1 ? 'avaliação' : 'avaliações'}</a>` : ''}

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
                            return `<button type="button" class="size-btn${size === usualSize(product) ? ' is-usual' : ''}" data-size="${size}" aria-pressed="false" ${outOfStock ? `disabled aria-label="${size}, esgotado"` : ''}>${size}</button>`;
                        }).join('')}
                    </div>
                    <p class="size-fit" id="size-fit" aria-live="polite"></p>
                    <p class="size-error" id="size-error" role="alert"></p>
                    ${sizesOut.length ? `
                        <p class="size-note">${product.isSoldOut ? 'Todos os tamanhos esgotados.' : `${sizesOut.join(', ')} esgotado.`} <button type="button" id="restock-open" aria-expanded="false" aria-controls="restock-form">Avisar quando voltar</button></p>` : ''}
                </fieldset>

                ${sizesOut.length ? `
                    <form class="restock-form" id="restock-form" novalidate hidden>
                        <div class="restock-sizes" role="radiogroup" aria-label="Tamanho">${sizesOut.map((size, i) => `<label><input type="radio" name="size" value="${size}" ${i ? '' : 'checked'}><span>${size}</span></label>`).join('')}</div>
                        <label class="pay-field"><span>Seu e-mail</span><input class="cep-input" name="email" type="email" inputmode="email" autocomplete="email" maxlength="120" required></label>
                        <button type="submit" class="btn">Quero saber</button>
                        <p role="status" id="restock-result"></p>
                    </form>` : ''}

                <div class="product-actions" id="product-actions">
                    <div class="product-actions-row">
                        <button type="button" class="btn btn-primary btn-block" id="btn-add-cart" ${product.isSoldOut ? 'disabled' : ''}>${product.isSoldOut ? 'Esgotado' : 'Colocar na sacola'}</button>
                        <button type="button" class="save-btn save-btn-inline ${isSaved ? 'active' : ''}" data-save="${product.id}"
                                aria-pressed="${isSaved}" aria-label="Salvar ${product.name}">${HEART_ICON}</button>
                    </div>
                    ${product.isSoldOut ? '' : '<button type="button" class="btn btn-block" id="btn-buy-now">Comprar agora</button>'}
                    <ul class="product-hints">
                        <li>Pix, boleto ou cartão, em até ${MAX_INSTALLMENTS}x sem juros. O frete aparece na sacola, pelo CEP.</li>
                        ${product.model ? `<li>Na foto: ${product.model}.</li>` : ''}
                        ${pairForFreeShipping ? '<li>Levando duas peças, o frete sai grátis.</li>' : ''}
                    </ul>
                    ${product.fabric?.length ? `<details class="product-fabric"><summary>Tecido e cuidados</summary><ul>${product.fabric.map(line => `<li>${line}</li>`).join('')}</ul></details>` : ''}
                    <button type="button" class="share-btn" id="share-product">Compartilhar esta peça</button>
                </div>

            </div>
        `;

        // A história aparece sobre o tecido da própria peça, com a estampa em tamanho grande
        productLayout.insertAdjacentHTML('afterend', `
            <section class="story ${colors0IsDark(product) ? 'story-dark' : 'story-light'}" aria-labelledby="story-title">
                ${product.ink ? `<img class="story-art" src="${product.ink}" alt="Estampa da ${product.name}" loading="lazy">` : ''}
                <div class="story-text">
                    <h2 class="display" id="story-title">${product.step}</h2>
                    ${product.description.map(paragraph => `<p>${paragraph}</p>`).join('')}
                    <ul>${product.details.map(d => `<li>${d}</li>`).join('')}</ul>
                </div>
            </section>
        `);
        if (product.reviews) showReviews(product);
        if (sizesOut.length) setupRestock(product);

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
                <a class="size-guide-ask" href="medidas.html#${product.category}">Comparar com uma camiseta minha</a>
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
                const fit = SIZE_GUIDE[product.category]?.sizes[selectedSize];
                $('#size-fit').textContent = fit
                    ? `${selectedSize}: ${fit.largura} cm de largura, ${fit.altura} cm de altura, manga de ${fit.manga} cm.`
                    : '';
                const left = product.left?.[selectedSize];
                if (left) $('#size-fit').insertAdjacentHTML('beforeend', ` <strong>${left === 1 ? 'Última peça neste tamanho.' : `Últimas ${left} neste tamanho.`}</strong>`);
                sizeGroup.classList.remove('has-error');
                sizeError.textContent = '';
                buyBarBtn.textContent = `Colocar ${selectedSize} na sacola`;
                if (!product.isSoldOut) {
                    $('#btn-add-cart').textContent = `Colocar ${selectedSize} na sacola`;
                }
            });
        });

        if (usualSize(product)) $('#size-fit').textContent = `Seu tamanho de sempre é ${usualSize(product)}.`;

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

            $('#btn-buy-now').addEventListener('click', async () => {
                if (!requireSize()) return;
                addToCart(product, selectedColor, selectedSize);
                await checkOnlinePayment();
                if (paymentOffline) openCart(); else openPay();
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
        const stage = $('#photo-strip');
        const thumbs = $$('[data-thumb]');
        const currentPhoto = () => Math.round(stage.scrollLeft / stage.clientWidth);
        const goToPhoto = (index) => {
            const target = Math.min(Math.max(index, 0), gallery.length - 1);
            const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            stage.scrollTo({ left: target * stage.clientWidth, behavior: calm ? 'auto' : 'smooth' });
        };
        thumbs.forEach((thumb, i) => thumb.addEventListener('click', () => goToPhoto(i)));
        let shown = 0;
        stage.addEventListener('scroll', () => {
            const now = currentPhoto();
            if (now === shown || !gallery[now]) return;
            shown = now;
            paintStage(now);
            thumbs.forEach((thumb, i) => thumb.setAttribute('aria-current', String(i === now)));
        }, { passive: true });
        stage.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                goToPhoto(currentPhoto() + (event.key === 'ArrowRight' ? 1 : -1));
            }
            if (event.key === 'Enter' && event.target === stage) stage.children[currentPhoto()].click();
        });

        // === Visor: carrega sozinho depois da página, para abrir na hora do toque ===
        const sideName = { frente: 'Frente', costas: 'Costas' };
        let viewer;
        const loadViewer = () => viewer ||= import('./js/visor.js?v=2').then(({ createViewer }) => createViewer({
            panel: $('#photo-panel'),
            photos: gallery.map((image, i) => ({ ...image, big: image.src.replace('/1200/', '/2000/'), small: image.src.replace('/1200/', '/160/'), shape: photoShape(image), label: sideName[i % 2 ? otherSide : product.printSide] })),
            paint: paintStage,
            pageImage: (i) => {
                stage.scrollTo({ left: i * stage.clientWidth, behavior: 'instant' });
                return stage.children[i].querySelector('img');
            },
            open: openPanel
        })).catch(() => { viewer = null; });
        if (document.readyState === 'complete') loadViewer(); else window.addEventListener('load', loadViewer, { once: true });

        stage.addEventListener('click', async (event) => {
            const button = event.target.closest('[data-photo]');
            if (!button) return;
            // O mouse chega perto de onde clicou; dedo e teclado abrem a foto inteira
            const point = event.pointerType === 'mouse' && event.detail ? { x: event.clientX, y: event.clientY } : null;
            (await loadViewer())?.open(Number(button.dataset.photo), point);
        });

        const position = PRODUCTS.indexOf(product);
        const related = [...PRODUCTS.slice(position + 1), ...PRODUCTS.slice(0, position)];

        relatedSection.hidden = false;
        $('#related-grid').innerHTML = related.map(product => productCardHTML(product)).join('');
    }
}

// =========================================
// CABEÇALHO: sai da frente ao descer e volta ao subir
// =========================================
const siteHeader = $('#header');
let lastScroll = window.scrollY;
window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (Math.abs(y - lastScroll) < 6) return;
    const away = y > lastScroll && y > 80;
    siteHeader.classList.toggle('is-solid', y > 24);
    document.documentElement.classList.toggle('header-away', away);
    lastScroll = y;
}, { passive: true });

// =========================================
// INIT
// =========================================
applyWhatsappLinks();
updateBadges();

// =========================================
// MEUS PEDIDOS (e volta do Mercado Pago)
// =========================================
const ordersPage = $('#orders-page');
if (ordersPage) {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('external_reference') || '';
    const payment = params.get('order_id') || '';
    const cameBack = /^DRV-/.test(code);
    const title = $('#orders-title');
    const notice = $('#orders-notice');
    const list = $('#orders-list');
    const form = $('#order-form');
    const formError = $('#order-form-error');

    const fetchOrder = async (query) => {
        const response = await fetch('/api/pedido', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(query)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'A consulta de pedidos está fora do ar no momento.');
        return data;
    };

    // Pedido pago esvazia a sacola, mas só se ela ainda for a mesma da compra
    const settleCart = (order) => {
        try {
            const last = JSON.parse(localStorage.getItem(LAST_ORDER_KEY));
            const started = order.payment === 'pago' || (order.payment === 'aguardando' && !order.payUrl);
            if (last?.code !== order.code || !started) return;
            if (JSON.stringify(last.cart) === JSON.stringify(getCart())) setCart([]);
            localStorage.removeItem(LAST_ORDER_KEY);
        } catch { /* sem storage, a sacola fica como está */ }
    };

    const showReturn = (order) => {
        if (order.payment === 'pago') {
            title.textContent = 'Pagamento aprovado';
            notice.textContent = `Guarde o código ${order.code}: com ele e o seu WhatsApp você acompanha a entrega em qualquer aparelho.`;
        } else if (order.payment === 'aguardando' && !order.payUrl) {
            title.textContent = 'Falta confirmar';
            notice.textContent = 'Pix e boleto aparecem aqui assim que o pagamento é confirmado.';
        } else {
            title.textContent = 'Pagamento não concluído';
            notice.textContent = order.payUrl
                ? 'Suas peças continuam na sacola. Você pode tentar de novo pelo botão do pedido.'
                : 'Suas peças continuam na sacola. Abra a sacola para tentar de novo com outra forma de pagamento.';
        }
    };

    // Quem está na conta vê o histórico completo lá
    loadAccount().then(({ user }) => { $('#orders-account').hidden = Boolean(user) ? false : !account.active; });

    const loadOrders = async () => {
        const saved = readList(ORDERS_KEY);
        const known = saved.map(({ code: savedCode, phone }) => ({ code: savedCode, phone }));
        if (cameBack && /^ORD/i.test(payment) && !known.some(order => order.code === code)) {
            known.unshift({ code, payment });
        }
        if (!known.length) {
            ordersPage.removeAttribute('aria-busy');
            notice.textContent = 'Informe o código do pedido e o WhatsApp usado na compra.';
            return;
        }
        const results = await Promise.allSettled(known.map(fetchOrder));
        const orders = results.filter(result => result.status === 'fulfilled').map(result => result.value);
        list.innerHTML = orders.map(orderHTML).join('');
        orders.forEach(settleCart);
        ordersPage.removeAttribute('aria-busy');

        const returned = cameBack && orders.find(order => order.code === code);
        if (returned) showReturn(returned);
        else if (cameBack) {
            title.textContent = 'Não deu para confirmar agora';
            notice.textContent = `O pagamento do pedido ${code} pode ter sido feito. Atualize a página em alguns minutos antes de pagar de novo.`;
        } else {
            notice.textContent = orders.length ? '' : 'Não foi possível carregar os pedidos deste aparelho. Busque pelo código.';
        }
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const button = form.querySelector('button');
        const query = { code: form.elements.code.value.trim().toUpperCase(), phone: form.elements.phone.value };
        formError.textContent = '';
        button.disabled = true;
        try {
            const order = await fetchOrder(query);
            const others = readList(ORDERS_KEY).filter(item => item.code !== order.code);
            writeList(ORDERS_KEY, [{ code: order.code, phone: query.phone }, ...others].slice(0, 10));
            list.innerHTML = orderHTML(order);
            notice.textContent = '';
            list.scrollIntoView({ block: 'start' });
        } catch (error) {
            formError.textContent = error instanceof TypeError ? 'Confira a internet e tente de novo.' : error.message;
        } finally {
            button.disabled = false;
        }
    });

    loadOrders();
}

// =========================================
// COMPLETE SEU CADASTRO: lembra quem entrou na conta e não terminou
// =========================================
if (cadastroNote.due() && !$('#account-page')) {
    setTimeout(() => import('./js/cadastro.js?v=1').then(({ remind }) => remind()).catch(() => { /* sem o lembrete, a loja segue igual */ }), 2500);
}

// =========================================
// DÚVIDAS: o índice acompanha a leitura
// =========================================
const helpIndex = $('.help-index');
if (helpIndex) {
    const links = [...$$('.help-index a')];
    const topics = links.map(link => document.getElementById(link.hash.slice(1)));
    // O assunto tocado continua marcado até a pessoa rolar por conta própria
    let picked = -1;
    const follow = () => {
        const line = window.innerHeight * 0.3;
        const atEnd = window.scrollY + window.innerHeight >= topics.at(-1).offsetTop + topics.at(-1).offsetHeight;
        const current = picked >= 0 ? picked : atEnd ? topics.length - 1 : Math.max(0, topics.findLastIndex(topic => topic.getBoundingClientRect().top <= line));
        links.forEach((link, i) => {
            if (i === current) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
    };
    links.forEach((link, i) => link.addEventListener('click', () => { picked = i; follow(); }));
    ['wheel', 'touchmove', 'keydown'].forEach(type => window.addEventListener(type, (event) => {
        if (event.key !== 'Enter') picked = -1;
    }, { passive: true }));
    window.addEventListener('scroll', follow, { passive: true });
    follow();
}
