// =========================================
// DREVIK — PAINEL DE PEDIDOS (uso da loja)
// =========================================
const PASSWORD_KEY = 'drevik_painel';
const $ = (selector) => document.querySelector(selector);
const login = $('#panel-login');
const board = $('#panel-board');
const list = $('#panel-orders');
const message = $('#panel-message');

const money = (value) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const date = (time) => new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
// Nome, endereço e observação são escritos pelo cliente: nunca entram na página como HTML
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

const PAYMENTS = { aguardando: 'Aguardando pagamento', recusado: 'Pagamento não aprovado', pago: 'Pago', devolvido: 'Valor devolvido' };
const STAGES = { preparando: 'Em preparação', enviado: 'Enviado', entregue: 'Entregue' };
const FILTERS = {
    enviar: ['Para enviar', order => order.payment === 'pago' && order.stage === 'preparando'],
    enviados: ['Enviados', order => order.payment === 'pago' && order.stage !== 'preparando'],
    abertos: ['Sem pagamento', order => order.payment !== 'pago']
};

let password = sessionStorage.getItem(PASSWORD_KEY) || '';
let orders = [];
let filter = 'enviar';

const request = async (options = {}) => {
    const response = await fetch('/api/painel', {
        ...options,
        headers: { Authorization: `Bearer ${encodeURIComponent(password)}`, 'Content-Type': 'application/json' }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || 'O painel não respondeu. Tente de novo.'), { status: response.status });
    return data;
};

const orderCard = (order) => `
    <article class="panel-order" data-code="${order.code}">
        <header>
            <h2>${order.code}</h2>
            <p>${date(order.createdAt)}</p>
            <p><strong>${PAYMENTS[order.payment]}</strong>${order.payment === 'pago' ? `, ${STAGES[order.stage].toLowerCase()}` : ''}</p>
        </header>
        <div>
            <ul>${order.items.map(item => `<li>${item.quantity}x ${safe(item.name)}, tamanho <strong>${safe(item.size)}</strong></li>`).join('')}</ul>
            <p>${money(order.total)}, frete ${order.shipping ? money(order.shipping) : 'grátis'}${order.discount ? `, ${money(order.discount)} de desconto em pontos` : ''}</p>
            ${order.note ? `<p>Observação: ${safe(order.note)}</p>` : ''}
        </div>
        <address>
            <strong>${safe(order.customer.name)}</strong><br>
            ${safe(order.customer.address)}<br>
            ${order.customer.city ? `${safe(order.customer.city)}<br>` : ''}
            CEP ${safe(order.customer.cep.replace(/(\d{5})(\d{3})/, '$1-$2'))}<br>
            <a href="https://wa.me/55${safe(order.customer.phone)}" target="_blank" rel="noopener">WhatsApp ${safe(order.customer.phone)}</a>${order.customer.email ? `<br>${safe(order.customer.email)}` : ''}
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
            </form>` : ''}
    </article>
`;

const render = () => {
    $('#panel-filters').innerHTML = Object.entries(FILTERS).map(([key, [label, test]]) =>
        `<button type="button" class="filter-btn${key === filter ? ' active' : ''}" aria-pressed="${key === filter}" data-filter="${key}">${label} (${orders.filter(test).length})</button>`).join('');
    const visible = orders.filter(FILTERS[filter][1]);
    list.innerHTML = visible.length ? visible.map(orderCard).join('') : '<p>Nenhum pedido aqui.</p>';
};

const load = async () => {
    message.textContent = 'Carregando pedidos...';
    try {
        ({ orders } = await request());
        sessionStorage.setItem(PASSWORD_KEY, password);
        login.hidden = true;
        board.hidden = false;
        message.textContent = '';
        render();
    } catch (error) {
        if (error.status === 401) {
            sessionStorage.removeItem(PASSWORD_KEY);
            login.hidden = false;
            board.hidden = true;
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
$('#panel-filters').addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    render();
});

list.addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    const { code } = form.closest('[data-code]').dataset;
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        await request({
            method: 'POST',
            body: JSON.stringify({ code, stage: form.elements.stage.value, tracking: form.elements.tracking.value, eta: form.elements.eta.value })
        });
        await load();
        message.textContent = `Pedido ${code} atualizado.`;
    } catch (error) {
        message.textContent = error.message;
        button.disabled = false;
    }
});

if (password) load();
