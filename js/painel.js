// =========================================
// DREVIK — PAINEL DA LOJA
// =========================================
import { DAY, cityOf, dayStart, money, plural, safe } from './painel-base.js';
import { renderLabels, renderShipping, setupLabels } from './painel-etiquetas.js';
import { PERIODS, renderSummary } from './painel-resumo.js';

const PASSWORD_KEY = 'drevik_painel';
const PAGE = 40;
const REMOVE_AT_ONCE = 5;
const $ = (selector) => document.querySelector(selector);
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

const request = async (options = {}, query = '') => {
    const response = await fetch(`/api/painel${query}`, {
        ...options,
        headers: { Authorization: `Bearer ${encodeURIComponent(password)}`, 'Content-Type': 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'O painel não respondeu. Tente de novo.'), { status: response.status });
    return data;
};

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
            <p>${money(order.total)}, frete ${order.shipping ? money(order.shipping) : 'grátis'}${order.discount ? `, ${money(order.discount)} de desconto em pontos` : ''}</p>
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

const refresh = () => {
    fillOptions();
    render();
    renderBoard();
    renderLabels(orders, shipping);
};

const VIEWS = { orders: '#panel-orders-view', labels: '#panel-labels-view', summary: '#panel-summary-view', shipping: '#panel-shipping-view' };
const showView = (view) => {
    Object.entries(VIEWS).forEach(([key, id]) => { $(id).hidden = key !== view; });
    document.querySelectorAll('[data-view]').forEach(button => {
        button.classList.toggle('active', button.dataset.view === view);
        button.setAttribute('aria-pressed', button.dataset.view === view);
    });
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
    ['#panel-views', '#panel-refresh', '#panel-exit'].forEach(id => { $(id).hidden = !open; });
    if (!open) Object.values(VIEWS).forEach(id => { $(id).hidden = true; });
};

const load = async () => {
    message.textContent = 'Carregando pedidos...';
    try {
        const all = new Map();
        let next = null;
        do {
            const page = await request({}, next ? `?depois=${next}` : '');
            page.orders.forEach(order => all.set(order.code, order));
            if (page.shipping) ({ shipping } = page);
            next = page.next;
        } while (next);
        orders = [...all.values()];
        sessionStorage.setItem(PASSWORD_KEY, password);
        const first = !login.hidden;
        setOpen(true);
        refresh();
        if (first) {
            renderShipping(shipping);
            showView('orders');
        }
        message.textContent = '';
    } catch (error) {
        if (error.status === 401) {
            sessionStorage.removeItem(PASSWORD_KEY);
            setOpen(false);
        }
        message.textContent = error.message;
    }
};

login.addEventListener('submit', (event) => {
    event.preventDefault();
    password = login.elements.password.value;
    load();
});
$('#panel-refresh').addEventListener('click', load);
$('#panel-exit').addEventListener('click', () => {
    sessionStorage.removeItem(PASSWORD_KEY);
    window.location.reload();
});

$('#panel-views').addEventListener('click', (event) => {
    const button = event.target.closest('[data-view]');
    if (button) showView(button.dataset.view);
});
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
            message.textContent = `Excluindo ${Math.min(i + REMOVE_AT_ONCE, codes.length)} de ${codes.length}...`;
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
    message.textContent = `${removed.size === 1 ? '1 pedido excluído.' : `${removed.size} pedidos excluídos.`}${
        kept.map(({ code, reason }) => ` ${code}: ${reason}`).join('')}${problem}`;
};

$('#panel-remove-all').addEventListener('click', () => removeOrders(findVisible().filter(isUnpaid).map(order => order.code)));

list.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const order = orders.find(({ code }) => code === button.closest('[data-code]').dataset.code);
    const { action } = button.dataset;
    if (action === 'remove') removeOrders([order.code]);
    if (action === 'customer') showOrders({ text: order.customer.phone });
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
// O apóstrofo impede que um nome começado em "=" vire fórmula no Excel
const cell = (value) => {
    const text = String(value ?? '');
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
const decimal = (value) => value.toFixed(2).replace('.', ',');

$('#panel-export').addEventListener('click', () => {
    const head = ['Pedido', 'Data', 'Pagamento', 'Etapa', 'Peças', 'Total', 'Frete', 'Desconto', 'Cliente', 'Telefone', 'E-mail', 'Endereço', 'Cidade', 'CEP', 'Rastreio', 'Observação'];
    const rows = findVisible().map(order => [
        order.code, date(order.createdAt), PAYMENTS[order.payment], order.payment === 'pago' ? STAGES[order.stage] : '',
        order.items.map(item => `${item.quantity}x ${item.name} ${item.size}`).join(', '),
        decimal(order.total), decimal(order.shipping || 0), decimal(order.discount || 0),
        order.customer.name, order.customer.phone, order.customer.email, order.customer.address, cityOf(order.customer),
        cepText(order.customer.cep), order.tracking, order.note
    ]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\ufeff${[head, ...rows].map(row => row.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    link.download = `pedidos-drevik-${new Date().toLocaleDateString('sv-SE')}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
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
        message.textContent = `Pedido ${code} atualizado.`;
    } catch (error) {
        message.textContent = error.message;
        button.disabled = false;
    }
});

setupLabels({ request, load, confirmAction, say: (text) => { message.textContent = text; }, getOrders: () => orders });

if (password) load();
