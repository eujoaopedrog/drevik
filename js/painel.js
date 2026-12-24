// =========================================
// DREVIK — PAINEL DA LOJA
// =========================================
import { $, DAY, cityOf, dayStart, decimal, downloadSheet, money, plural, safe } from './painel-base.js?v=23';
import { setupCommand } from './painel-comando.js?v=23';
import { renderStock, setupStock, stockAlerts } from './painel-estoque.js?v=23';
import { renderLabels, renderShipping, setupLabels } from './painel-etiquetas.js?v=23';
import { renderToday, setupToday } from './painel-hoje.js?v=23';
import { renderStore, setupStore } from './painel-loja.js?v=23';
import { renderProducts, setupProducts } from './painel-pecas.js?v=23';
import { PERIODS, renderSummary } from './painel-resumo.js?v=23';

const PASSWORD_KEY = 'drevik_painel';
const PAGE = 40;
const REMOVE_AT_ONCE = 5;
const REFRESH_EVERY = 90 * 1000;
const login = $('#panel-login');
const list = $('#panel-orders');
const search = $('#panel-search');
const message = $('#panel-message');

const date = (time) => new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const cepText = (cep) => cep.replace(/(\d{5})(\d{3})/, '$1-$2');

const PAYMENTS = { aguardando: 'Aguardando pagamento', recusado: 'Pagamento não aprovado', pago: 'Pago', devolvido: 'Valor devolvido' };
const STAGES = { preparando: 'Em preparação', enviado: 'Enviado', entregue: 'Entregue' };
const isUnpaid = (order) => order.payment === 'aguardando' || order.payment === 'recusado';
const TABS = {
    enviar: ['Para enviar', order => order.payment === 'pago' && order.stage === 'preparando'],
    enviados: ['Enviados', order => order.payment === 'pago' && order.stage === 'enviado'],
    entregues: ['Entregues', order => order.payment === 'pago' && order.stage === 'entregue'],
    abertos: ['Sem pagamento', isUnpaid],
    devolvidos: ['Devolvidos', order => order.payment === 'devolvido'],
    todos: ['Todos', () => true]
};
const SORTS = {
    new: (a, b) => b.createdAt - a.createdAt,
    old: (a, b) => a.createdAt - b.createdAt,
    high: (a, b) => b.total - a.total,
    low: (a, b) => a.total - b.total
};

let password = sessionStorage.getItem(PASSWORD_KEY) || '';
let orders = [];
let shipping = null;
let tab = 'enviar';
let days = 30;
let shown = PAGE;
let store = null;
let view = 'today';
let known = null;

const say = (text) => {
    message.textContent = text;
    clearTimeout(say.timer);
    if (text && !text.endsWith('...')) say.timer = setTimeout(() => { message.textContent = ''; }, 9000);
};

const request = async (options = {}, query = '', path = 'painel') => {
    const response = await fetch(`/api/${path}${query}`, {
        ...options,
        headers: { Authorization: `Bearer ${encodeURIComponent(password)}`, 'Content-Type': 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'O painel não respondeu. Tente de novo.'), { status: response.status });
    return data;
};
const manage = (body) => request({ method: 'POST', body: JSON.stringify(body) }, '', 'gestao');

// =========================================
// BUSCA E FILTROS
// =========================================
const plain = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const searchable = (order) => plain([
    order.code, order.customer.name, order.customer.email, order.customer.address, order.customer.city, cityOf(order.customer),
    order.tracking, order.note, ...order.items.map(item => item.name)
].join(' '));
// Telefone e CEP são achados com ou sem pontos e traços
const numbers = (order) => [order.customer.phone, order.customer.cep];

const matchesText = (order, text) => {
    const digits = text.replace(/\D/g, '');
    if (digits.length >= 4 && /^[\d\s().+-]+$/.test(text)) {
        const local = digits.length > 11 ? digits.replace(/^55/, '') : digits;
        if (numbers(order).some(number => number.includes(local))) return true;
    }
    const content = searchable(order);
    return plain(text).split(/\s+/).every(word => content.includes(word));
};

// Tudo menos a aba: os números das abas acompanham a busca
const findOrders = () => {
    const { text, period, product, size, sort } = Object.fromEntries(new FormData(search));
    const start = Number(period) ? dayStart(Date.now()) - (period - 1) * DAY : 0;
    return orders.filter(order => order.createdAt >= start
        && order.items.some(item => (!product || item.id === product) && (!size || item.size === size))
        && matchesText(order, text.trim())).sort(SORTS[sort]);
};
const findVisible = () => findOrders().filter(TABS[tab][1]);

const fillOptions = () => {
    const items = orders.flatMap(order => order.items);
    const fill = (select, entries) => {
        const { value } = select;
        select.length = 1;
        entries.forEach(([key, label]) => select.add(new Option(label, key)));
        select.value = entries.some(([key]) => key === value) ? value : '';
    };
    fill(search.elements.product, [...new Map(items.map(item => [item.id, item.name]))]);
    const order = globalThis.DREVIK_CATALOG.products.flatMap(product => product.sizes);
    const sizes = [...new Set(items.map(item => item.size))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    fill(search.elements.size, sizes.map(size => [size, size]));
};

// =========================================
// LISTA DE PEDIDOS
// =========================================
const orderCard = (order) => `
    <article class="panel-order" data-code="${order.code}">
        <header>
            <h2>${order.code}</h2>
            <p>${date(order.createdAt)}</p>
            <p><strong>${PAYMENTS[order.payment]}</strong>${order.payment === 'pago' ? `, ${STAGES[order.stage].toLowerCase()}` : ''}</p>
        </header>
        <div>
            <ul>${order.items.map(item => `<li>${item.quantity}x ${safe(item.name)}, tamanho <strong>${safe(item.size)}</strong></li>`).join('')}</ul>
            ${order.delivery ? `<p>Entrega: ${safe(order.delivery.name)}</p>` : ''}
            <p>${money(order.total)}, frete ${order.shipping ? money(order.shipping) : 'grátis'}${order.discount ? `, ${money(order.discount)} de desconto em pontos` : ''}${order.coupon ? `, cupom ${safe(order.coupon.code)}` : ''}</p>
            ${order.note ? `<p>Observação: ${safe(order.note)}</p>` : ''}
        </div>
        <address>
            <strong>${safe(order.customer.name)}</strong><br>
            ${safe(order.customer.address)}<br>
            ${order.customer.city ? `${safe(order.customer.city)}<br>` : ''}
            CEP ${safe(cepText(order.customer.cep))}<br>
            <a href="https://wa.me/55${safe(order.customer.phone)}" target="_blank" rel="noopener">WhatsApp ${safe(order.customer.phone)}</a>${order.customer.email ? `<br>${safe(order.customer.email)}` : ''}
            <div class="panel-actions">
                <button type="button" class="filter-btn" data-action="copy">Copiar endereço</button>
                <button type="button" class="filter-btn" data-action="customer">Pedidos deste cliente</button>
            </div>
        </address>
        ${order.payment === 'pago' ? `
            <form>
                <label>Etapa
                    <select name="stage">${Object.entries(STAGES).map(([key, label]) => `<option value="${key}" ${key === order.stage ? 'selected' : ''}>${label}</option>`).join('')}</select>
                </label>
                <label>Código de rastreio
                    <input name="tracking" maxlength="40" autocomplete="off" value="${safe(order.tracking)}">
                </label>
                <label>Previsão de chegada
                    <input type="date" name="eta" value="${safe(order.eta)}">
                </label>
                <button type="submit" class="btn btn-primary">Salvar</button>
            </form>` : isUnpaid(order) ? '<div><button type="button" class="btn" data-action="remove">Excluir pedido</button></div>' : ''}
        ${store?.returnable.includes(order.code) ? '<div><p>O valor foi devolvido. As peças já voltaram para a prateleira?</p><button type="button" class="btn" data-action="restock">Devolver ao estoque</button></div>' : ''}
    </article>
`;

const render = () => {
    const found = findOrders();
    $('#panel-filters').innerHTML = Object.entries(TABS).map(([key, [label, test]]) =>
        `<button type="button" class="filter-btn${key === tab ? ' active' : ''}" aria-pressed="${key === tab}" data-tab="${key}">${label} (${found.filter(test).length})</button>`).join('');
    const visible = found.filter(TABS[tab][1]);
    const total = visible.reduce((sum, order) => sum + order.total, 0);
    list.innerHTML = visible.slice(0, shown).map(orderCard).join('');
    $('#panel-count').textContent = visible.length
        ? `${plural(visible.length, 'pedido', 'pedidos')}, ${money(total)}`
        : 'Nenhum pedido aqui.';
    $('#panel-more').hidden = visible.length <= shown;
    $('#panel-export').hidden = !visible.length;
    $('#panel-picking').hidden = tab !== 'enviar' || !visible.length;
    $('#panel-clear').hidden = ![...new FormData(search)].some(([key, value]) => key !== 'sort' && value && value !== '0');
    $('#panel-remove-all').hidden = tab !== 'abertos' || !visible.length;
    $('#panel-remove-all').textContent = visible.length === 1 ? 'Excluir este pedido' : `Excluir estes ${visible.length}`;
};

const renderBoard = () => {
    $('#summary-periods').innerHTML = Object.entries(PERIODS)
        .sort(([a], [b]) => (Number(a) || Infinity) - (Number(b) || Infinity))
        .map(([key, label]) => `<button type="button" class="filter-btn${Number(key) === days ? ' active' : ''}" aria-pressed="${Number(key) === days}" data-days="${key}">${label}</button>`).join('');
    renderSummary($('#summary'), orders, days);
};

const badge = (name, count) => { $(`[data-badge="${name}"]`).textContent = count || ''; };

const refresh = () => {
    fillOptions();
    render();
    renderBoard();
    renderLabels(orders, shipping);
    renderToday();
    renderProducts();
    renderStock();
    renderStore();
    const toSend = orders.filter(TABS.enviar[1]);
    badge('orders', toSend.length);
    badge('labels', shipping.active && shipping.ready ? toSend.filter(order => order.label?.status !== 'pronta').length : 0);
    badge('stock', stockAlerts().length);
    badge('reviews', store.reviews.filter(({ status }) => status === 'nova').length);
};

// Cada área tem endereço próprio: dá para salvar nos favoritos e voltar com o navegador
const VIEWS = {
    today: ['hoje', 'Hoje'], orders: ['pedidos', 'Pedidos'], labels: ['etiquetas', 'Etiquetas'], products: ['pecas', 'Peças'], stock: ['estoque', 'Estoque'],
    coupons: ['cupons', 'Cupons'], reviews: ['avaliacoes', 'Avaliações'], customers: ['clientes', 'Clientes'], summary: ['relatorios', 'Relatórios'],
    rules: ['automacoes', 'Automações'], shop: ['loja', 'Dados da loja'], shipping: ['envio', 'Envio']
};
const viewOf = (hash) => Object.keys(VIEWS).find(key => `#${VIEWS[key][0]}` === hash) || 'today';
const closeSide = () => document.body.classList.remove('side-open');

const showView = (next) => {
    const moved = next !== view;
    view = next;
    const [hash, title] = VIEWS[view];
    Object.keys(VIEWS).forEach(key => { $(`#panel-${key}-view`).hidden = key !== view; });
    document.querySelectorAll('button[data-view]').forEach(button => {
        if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
    });
    $('#view-title').textContent = title;
    $('#view-actions').replaceChildren(...[...document.querySelectorAll(`template[data-actions="${view}"]`)].map(({ content }) => content.cloneNode(true)));
    if (window.location.hash !== `#${hash}`) window.history.pushState(null, '', `#${hash}`);
    closeSide();
    if (moved) window.scrollTo(0, 0);
};

// Abre a lista já filtrada, a partir do resumo ou de um pedido
const showOrders = ({ text = '', size = '' }, key = 'todos') => {
    search.reset();
    search.elements.text.value = text;
    search.elements.size.value = size;
    tab = key;
    shown = PAGE;
    render();
    showView('orders');
    window.scrollTo(0, 0);
};

// =========================================
// ENTRAR E CARREGAR
// =========================================
const setOpen = (open) => {
    login.hidden = open;
    ['#panel-side', '#panel-stage', '#panel-dock'].forEach(id => { $(id).hidden = !open; });
};

// Venda que entrou com o painel aberto: aviso na tela e número no título da aba
const noticeSales = () => {
    const paid = orders.filter(order => order.payment === 'pago').map(order => order.code);
    const fresh = known ? orders.filter(order => order.payment === 'pago' && !known.has(order.code)) : [];
    known = new Set(paid);
    if (!fresh.length) return;
    say(fresh.length === 1 ? `Venda nova: ${money(fresh[0].total)}, de ${fresh[0].customer.name}.` : `${fresh.length} vendas novas, ${money(fresh.reduce((sum, order) => sum + order.total, 0))}.`);
    if (document.hidden) document.title = `(${fresh.length}) Venda nova | DREVIK`;
};

const load = async ({ quiet = false } = {}) => {
    if (!quiet) say('Carregando...');
    try {
        const all = new Map();
        let next = null;
        do {
            const page = await request({}, next ? `?depois=${next}` : '');
            page.orders.forEach(order => all.set(order.code, order));
            if (page.shipping) ({ shipping } = page);
            next = page.next;
        } while (next);
        const data = await request({}, '', 'gestao');
        // Quem começou a mexer em algo durante a espera não perde o que escreveu
        if (quiet && isBusy()) return;
        orders = [...all.values()];
        store = data;
        globalThis.DREVIK_CATALOG.products.splice(0, Infinity, ...store.products);
        sessionStorage.setItem(PASSWORD_KEY, password);
        const first = !login.hidden;
        setOpen(true);
        refresh();
        if (first) {
            renderShipping(shipping);
            showView(viewOf(window.location.hash));
        }
        if (!quiet) say('');
        noticeSales();
        $('#panel-live').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch (error) {
        if (error.status === 401) {
            sessionStorage.removeItem(PASSWORD_KEY);
            setOpen(false);
        }
        if (!quiet || error.status === 401) say(error.message);
        else $('#panel-live').textContent = 'Sem conexão. Tentando de novo.';
    }
};

// Com um formulário aberto ou preenchido, a atualização automática espera
const isBusy = () => Boolean(document.querySelector('dialog[open], [data-dirty]')
    || document.activeElement?.closest('.stage :is(input, select, textarea, form)'));
setInterval(() => {
    if (login.hidden && !document.hidden && !isBusy()) load({ quiet: true });
}, REFRESH_EVERY);
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) document.title = 'Painel | DREVIK';
});

login.addEventListener('submit', (event) => {
    event.preventDefault();
    password = login.elements.password.value;
    load();
});
$('#panel-refresh').addEventListener('click', () => load());
$('#panel-exit').addEventListener('click', () => {
    sessionStorage.removeItem(PASSWORD_KEY);
    window.location.reload();
});

document.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-view]');
    if (button) showView(button.dataset.view);
});
window.addEventListener('popstate', () => { if (login.hidden) showView(viewOf(window.location.hash)); });
$('#side-open').addEventListener('click', () => document.body.classList.add('side-open'));
$('#side-close').addEventListener('click', closeSide);
$('#panel-filters').addEventListener('click', (event) => {
    const button = event.target.closest('[data-tab]');
    if (!button) return;
    tab = button.dataset.tab;
    shown = PAGE;
    render();
    $(`[data-tab="${tab}"]`).focus();
});
search.addEventListener('submit', (event) => event.preventDefault());
search.addEventListener('input', () => {
    shown = PAGE;
    render();
});
$('#panel-clear').addEventListener('click', () => {
    search.reset();
    render();
    search.elements.text.focus();
});
$('#panel-more').addEventListener('click', () => {
    shown += PAGE;
    render();
});
$('#summary-periods').addEventListener('click', (event) => {
    const button = event.target.closest('[data-days]');
    if (!button) return;
    days = Number(button.dataset.days);
    renderBoard();
    $(`[data-days="${days}"]`).focus();
});
$('#summary').addEventListener('click', (event) => {
    const button = event.target.closest('.rank button');
    if (!button) return;
    showOrders({ text: button.dataset.search, size: button.dataset.size });
});

// =========================================
// CONFIRMAR E EXCLUIR PEDIDOS SEM PAGAMENTO
// =========================================
const confirmAction = ({ title, text, yes, no }) => new Promise((resolve) => {
    const dialog = $('#panel-confirm');
    $('#confirm-title').textContent = title;
    $('#confirm-text').textContent = text;
    $('#confirm-yes').textContent = yes;
    $('#confirm-no').textContent = no;
    dialog.returnValue = 'no';
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true });
    dialog.showModal();
});

const removeOrders = async (codes) => {
    if (!codes.length || !await confirmAction({
        title: codes.length === 1 ? `Excluir o pedido ${codes[0]}?` : `Excluir ${codes.length} pedidos sem pagamento?`,
        text: 'A cobrança é cancelada no Mercado Pago e os dados saem do banco. Não dá para desfazer.',
        yes: 'Excluir',
        no: 'Manter'
    })) return;
    const removed = new Set();
    const kept = [];
    let problem = '';
    $('#panel-remove-all').disabled = true;
    try {
        for (let i = 0; i < codes.length; i += REMOVE_AT_ONCE) {
            say(`Excluindo ${Math.min(i + REMOVE_AT_ONCE, codes.length)} de ${codes.length}...`);
            const result = await request({ method: 'POST', body: JSON.stringify({ remove: codes.slice(i, i + REMOVE_AT_ONCE) }) });
            result.removed.forEach(code => removed.add(code));
            kept.push(...result.kept);
        }
    } catch (error) {
        problem = ` ${error.message}`;
    }
    $('#panel-remove-all').disabled = false;
    orders = orders.filter(order => !removed.has(order.code));
    refresh();
    // Um pedido mantido pode ter sido pago agora: a lista precisa mostrar isso
    if (kept.length) await load();
    say(`${removed.size === 1 ? '1 pedido excluído.' : `${removed.size} pedidos excluídos.`}${
        kept.map(({ code, reason }) => ` ${code}: ${reason}`).join('')}${problem}`);
};

$('#panel-remove-all').addEventListener('click', () => removeOrders(findVisible().filter(isUnpaid).map(order => order.code)));

list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const order = orders.find(({ code }) => code === button.closest('[data-code]').dataset.code);
    const { action } = button.dataset;
    if (action === 'remove') removeOrders([order.code]);
    if (action === 'customer') showOrders({ text: order.customer.phone });
    if (action === 'restock') {
        try {
            await manage({ action: 'returnStock', code: order.code });
            await load();
            say(`As peças de ${order.code} voltaram para o estoque.`);
        } catch (error) {
            say(error.message);
        }
    }
    if (action === 'copy') {
        const { name, address, city, cep } = order.customer;
        try {
            await navigator.clipboard.writeText([name, address, city, `CEP ${cepText(cep)}`].filter(Boolean).join('\n'));
            button.textContent = 'Endereço copiado';
        } catch {
            button.textContent = 'Não deu para copiar';
        }
        setTimeout(() => { button.textContent = 'Copiar endereço'; }, 2000);
    }
});

// =========================================
// PLANILHA
// =========================================
$('#panel-export').addEventListener('click', () => {
    const head = ['Pedido', 'Data', 'Pagamento', 'Etapa', 'Peças', 'Total', 'Frete', 'Desconto', 'Cliente', 'Telefone', 'E-mail', 'Endereço', 'Cidade', 'CEP', 'Rastreio', 'Observação'];
    const rows = findVisible().map(order => [
        order.code, date(order.createdAt), PAYMENTS[order.payment], order.payment === 'pago' ? STAGES[order.stage] : '',
        order.items.map(item => `${item.quantity}x ${item.name} ${item.size}`).join(', '),
        decimal(order.total), decimal(order.shipping || 0), decimal(order.discount || 0),
        order.customer.name, order.customer.phone, order.customer.email, order.customer.address, cityOf(order.customer),
        cepText(order.customer.cep), order.tracking, order.note
    ]);
    downloadSheet('pedidos', [head, ...rows]);
});

// Folha para separar e embalar: primeiro o total de cada peça, depois pedido por pedido
$('#panel-picking').addEventListener('click', () => {
    const list = findVisible().filter(TABS.enviar[1]);
    const pieces = new Map();
    list.flatMap(order => order.items).forEach(item => {
        const key = `${item.name}, tamanho ${item.size}`;
        pieces.set(key, (pieces.get(key) || 0) + item.quantity);
    });
    const page = document.createElement('div');
    page.className = 'picking';
    page.innerHTML = `<h1>Separação, ${date(Date.now())}</h1>
        <ul>${[...pieces].sort().map(([name, count]) => `<li><b>${count}</b> ${safe(name)}</li>`).join('')}</ul>
        ${list.map(order => `<section><h2>${order.code}</h2><p>${safe(order.customer.name)}<br>${safe(order.customer.address)}<br>${safe(order.customer.city || '')} CEP ${safe(cepText(order.customer.cep))}</p>
            <ul>${order.items.map(item => `<li><i></i>${item.quantity}x ${safe(item.name)}, tamanho <b>${safe(item.size)}</b></li>`).join('')}</ul>${order.note ? `<p>Observação: ${safe(order.note)}</p>` : ''}</section>`).join('')}`;
    document.body.append(page);
    window.addEventListener('afterprint', () => page.remove(), { once: true });
    window.print();
});

// =========================================
// ETAPA DA ENTREGA
// =========================================
list.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const { code } = form.closest('[data-code]').dataset;
    const button = form.querySelector('[type="submit"]');
    const changes = { stage: form.elements.stage.value, tracking: form.elements.tracking.value.replace(/\s/g, '').toUpperCase(), eta: form.elements.eta.value };
    button.disabled = true;
    try {
        await request({ method: 'POST', body: JSON.stringify({ code, ...changes }) });
        Object.assign(orders.find(order => order.code === code), changes);
        refresh();
        say(`Pedido ${code} atualizado.`);
    } catch (error) {
        say(error.message);
        button.disabled = false;
    }
});

const shared = {
    request, manage, load, confirmAction, say, showView, showOrders,
    getOrders: () => orders, getStore: () => store, getShipping: () => shipping, getPassword: () => password,
    showTab: (key) => showOrders({}, key)
};
setupLabels(shared);
setupToday(shared);
setupProducts(shared);
setupStock(shared);
setupStore(shared);
setupCommand(shared);

if (password) load();
